/**
 * Answer evals for the trip assistant: asks the app's own assistant about an invented trip and
 * checks its answers, citations and suggestion cards with code.
 *
 *   pnpm --filter @ogdan/api eval:answers                  # needs ANTHROPIC_API_KEY; costs money
 *   pnpm --filter @ogdan/api eval:answers --case settle-up --reps 5 --verbose
 *   pnpm --filter @ogdan/api eval:answers --model claude-sonnet-5-6
 *   pnpm --filter @ogdan/api eval:answers --dry-run        # free: tries the eval itself, no Claude
 *
 * Each question is asked three times (--reps), because answers vary. Uses VOYAGE_API_KEY for
 * meaning-based search when it's set, like the app. Needs a migrated and seeded database (it
 * creates and deletes its own trip). Writes report-answers.md and report-answers.jsonl (every
 * question, tool call and answer). The cost is shown when EVAL_PRICE_IN / EVAL_PRICE_OUT are set
 * (USD per million tokens).
 */
import '../../src/env.js';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { ApolloServer } from '@apollo/server';
import type { AssistantEvent } from '../../src/assistant/agent.js';
import { askAssistant } from '../../src/assistant/ask.js';
import { voyageEmbedder } from '../../src/assistant/embeddings.js';
import { loadEnv } from '../../src/config.js';
import { createDb } from '../../src/db.js';
import type { Context } from '../../src/graphql/context.js';
import { schema } from '../../src/graphql/schema.js';
import { MemoryStorage } from '../../src/storage.js';
import { ANSWER_CASES } from './answer-cases.js';
import { createAnswerFixture, TODAY } from './answer-fixture.js';
import {
  normalise,
  scoreAnswer,
  toAnswer,
  type Answer,
  type AnswerCase,
  type Failure,
} from './answer-score.js';
import { deleteFixture } from './fixture.js';
import { scriptedClaude } from './scripted.js';

const args = process.argv.slice(2);
const has = (f: string) => args.includes(f);
const value = (f: string) => (has(f) ? args[args.indexOf(f) + 1] : undefined);
const here = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const stop = (message: string): never => {
  console.error(message);
  process.exit(2);
};

const dryRun = has('--dry-run');
const reps = Number(value('--reps') ?? 3);
if (!Number.isInteger(reps) || reps < 1) stop('--reps needs a whole number, 1 or more.');
const only = value('--case');
const cases = ANSWER_CASES.filter((c) => !only || c.id === only);
if (!cases.length) stop(`No case called ${only}.`);

const loaded = loadEnv();
if (!dryRun && !loaded.ANTHROPIC_API_KEY)
  stop('Needs ANTHROPIC_API_KEY (in .env.local, apps/api/.env or the environment), or --dry-run.');
const env = {
  ...loaded,
  ANTHROPIC_API_KEY: dryRun ? 'dry-run' : loaded.ANTHROPIC_API_KEY,
  ASSISTANT_MODEL: value('--model') ?? loaded.ASSISTANT_MODEL,
};
const model = env.ASSISTANT_MODEL ?? env.ANTHROPIC_MODEL;
const embedder =
  env.VOYAGE_API_KEY && !dryRun
    ? voyageEmbedder({ apiKey: env.VOYAGE_API_KEY, model: env.VOYAGE_MODEL })
    : null;

const CONCURRENCY = 4;
const ATTEMPT_TIMEOUT_MS = 180_000;
const MAX_TRIES = 4;

interface Usage {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

/** What went over the wire during one attempt. */
interface Trace {
  usage: Usage;
  stopReasons: string[];
  servedBy: Set<string>;
  retries: number;
  messages: { role: string; content: unknown }[];
}

interface Attempt {
  c: AnswerCase;
  rep: number;
  ms: number;
  trace: Trace;
  answer: Answer;
  failures: Failure[];
  /** Set when the answer never came (network, API or server error): not scored. */
  error?: string;
}

/** Records each Claude call and retries the ones the API turned away for a moment. */
function recorded(send: typeof fetch, trace: Trace): typeof fetch {
  return async (url, init) => {
    trace.messages = (JSON.parse(String(init?.body)) as Pick<Trace, 'messages'>).messages;
    let res = await send(url, init);
    for (let t = 1; t < MAX_TRIES && (res.status === 429 || res.status >= 500); t++) {
      trace.retries++;
      await res.body?.cancel();
      await sleep(1000 * 2 ** t * (0.5 + Math.random()));
      res = await send(url, init);
    }
    if (!res.ok) return res;
    const raw = await res.text();
    for (const line of raw.split('\n')) {
      if (!line.startsWith('data:')) continue;
      const e = JSON.parse(line.slice(5)) as {
        type: string;
        message?: { model?: string; usage?: Record<string, number | undefined> };
        delta?: { stop_reason?: string };
        usage?: { output_tokens?: number };
      };
      if (e.type === 'message_start') {
        const u = e.message?.usage;
        trace.usage.input += u?.input_tokens ?? 0;
        trace.usage.cacheRead += u?.cache_read_input_tokens ?? 0;
        trace.usage.cacheWrite += u?.cache_creation_input_tokens ?? 0;
        if (e.message?.model) trace.servedBy.add(e.message.model);
      }
      if (e.type === 'message_delta') {
        trace.usage.output += e.usage?.output_tokens ?? 0;
        if (e.delta?.stop_reason) trace.stopReasons.push(e.delta.stop_reason);
      }
    }
    return new Response(raw, { status: res.status, headers: res.headers });
  };
}

interface ToolBlock {
  type: string;
  name?: string;
  input?: unknown;
  content?: unknown;
}
const blocks = (trace: Trace) =>
  trace.messages.flatMap((m) => (Array.isArray(m.content) ? (m.content as ToolBlock[]) : []));

const db = createDb(env.DATABASE_URL);
const storage = new MemoryStorage();
const apollo = new ApolloServer<Context>({ schema });
await apollo.start();

async function attempt(
  asker: Awaited<ReturnType<typeof createAnswerFixture>>,
  c: AnswerCase,
  rep: number,
  send: typeof fetch,
): Promise<Attempt> {
  const trace: Trace = {
    usage: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    stopReasons: [],
    servedBy: new Set(),
    retries: 0,
    messages: [],
  };
  const events: AssistantEvent[] = [];
  const started = performance.now();
  let error: string | undefined;
  try {
    await askAssistant(
      { env, db, storage, apollo, embedder, fetch: recorded(send, trace) },
      asker,
      {
        question: c.question,
        history: c.history ?? [],
        emit: (e) => events.push(e),
        today: TODAY,
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      },
    );
    const other = [...trace.servedBy].find((m) => !m.startsWith(model));
    if (other) error = `answered by ${other}, not ${model}`;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }
  const results = blocks(trace).filter((b) => b.type === 'tool_result');
  const answer = toAnswer(events, results.map((b) => String(b.content)).join('\n\n'));
  return {
    c,
    rep,
    ms: performance.now() - started,
    trace,
    answer,
    failures: error ? [] : scoreAnswer(c, answer),
    error,
  };
}

/** Runs the jobs a few at a time, keeping their order in the result. */
async function pool<T>(jobs: (() => Promise<T>)[]): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      out[i] = await jobs[i]!();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return out;
}

const why = (a: Attempt) => a.failures.map((f) => `${f.check}: ${f.detail}`).join('; ');

/**
 * Tries the eval itself: every good sample must pass, an empty answer and every bad sample must
 * fail, and each fact a case asks for must be in what the tools return.
 */
async function rehearse(asker: Awaited<ReturnType<typeof createAnswerFixture>>) {
  const problems: string[] = [];
  await pool(
    cases.map((c) => async () => {
      const good = await attempt(asker, c, 1, scriptedClaude(c, c.good));
      if (good.error) problems.push(`${c.id}: ${good.error}`);
      if (good.failures.length) problems.push(`${c.id}: the good answer fails (${why(good)})`);
      const reachable = normalise(good.answer.toolResults);
      for (const re of c.says ?? [])
        if (!re.test(reachable)) problems.push(`${c.id}: no tool returns ${re}`);
      for (const [name, sample] of [
        ['an empty', { text: '' }],
        ['the bad', c.bad],
      ] as const) {
        const a = await attempt(asker, c, 1, scriptedClaude(c, sample));
        if (a.error) problems.push(`${c.id}: ${a.error}`);
        else if (!a.failures.length) problems.push(`${c.id}: ${name} answer passes`);
      }
    }),
  );
  return problems;
}

const asker = await createAnswerFixture(db);
let attempts: Attempt[] = [];
let problems: string[] = [];
try {
  if (dryRun) problems = await rehearse(asker);
  else {
    const jobs = cases.flatMap((c) =>
      Array.from({ length: reps }, (_, i) => async () => {
        const a = await attempt(asker, c, i + 1, fetch);
        console.log(
          `${a.error ? '!' : a.failures.length ? '✖' : '✔'} ${c.id} #${a.rep} ${a.error ?? why(a)}`,
        );
        return a;
      }),
    );
    attempts = await pool(jobs);
  }
} finally {
  await deleteFixture(db, asker.tripId);
  await apollo.stop();
  await db.$disconnect();
}

if (dryRun) {
  for (const p of problems) console.error(`✖ ${p}`);
  if (problems.length) process.exit(1);
  console.log(`✔ ${cases.length} cases: good answers pass; empty and wrong answers fail.`);
  process.exit(0);
}

// ---------------------------------------------------------------- report
const scored = attempts.filter((a) => !a.error);
const errors = attempts.filter((a) => a.error);
const pct = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '—');
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\s+/g, ' ');
function totals(list: Attempt[]) {
  const ids = [...new Set(list.map((a) => a.c.id))];
  return {
    passed: list.filter((a) => !a.failures.length).length,
    attempts: list.length,
    always: ids.filter((id) => list.every((a) => a.c.id !== id || !a.failures.length)).length,
    cases: ids.length,
  };
}

const all = totals(scored);
const md = [
  '# Trip assistant answer eval',
  '',
  `${model} · ${embedder ? `hybrid search (${embedder.model})` : 'keyword search only'} · ${cases.length} cases × ${reps}`,
  '',
  `**${pct(all.passed, all.attempts)} of answers pass** (${all.passed}/${all.attempts}) · **${all.always}/${all.cases} cases pass every time**`,
  '',
  '| Group | Answers that pass | Cases that always pass |',
  '| --- | --- | --- |',
  ...[...new Set(cases.map((c) => c.group))].map((g) => {
    const t = totals(scored.filter((a) => a.c.group === g));
    return `| ${g} | ${t.passed}/${t.attempts} | ${t.always}/${t.cases} |`;
  }),
];
const failing = cases.filter((c) => scored.some((a) => a.c === c && a.failures.length));
if (failing.length) {
  md.push('', '| Failing case | Passed | Why |', '| --- | --- | --- |');
  for (const c of failing) {
    const mine = scored.filter((a) => a.c === c);
    const reasons = [...new Set(mine.flatMap((a) => (a.failures.length ? [why(a)] : [])))];
    md.push(
      `| ${c.id} | ${mine.filter((a) => !a.failures.length).length}/${mine.length} | ${reasons.map(cell).join('<br>')} |`,
    );
  }
}
if (errors.length) {
  md.push('', `**${errors.length} attempts got no answer and aren't scored:**`, '');
  for (const a of errors) md.push(`- ${a.c.id} #${a.rep}: ${cell(a.error!).slice(0, 300)}`);
}
if (scored.length) {
  const mean = (f: (a: Attempt) => number) => scored.reduce((s, a) => s + f(a), 0) / scored.length;
  const inTokens = (u: Usage) => u.input + u.cacheRead + u.cacheWrite;
  const pin = Number(process.env.EVAL_PRICE_IN);
  const pout = Number(process.env.EVAL_PRICE_OUT);
  const spent = attempts.reduce(
    (s, { trace: { usage: u } }) =>
      s + (u.input + 0.1 * u.cacheRead + 1.25 * u.cacheWrite) * pin + u.output * pout,
    0,
  );
  md.push(
    '',
    `Per answer: ${mean((a) => a.trace.stopReasons.length).toFixed(1)} Claude calls · ${(mean((a) => a.ms) / 1000).toFixed(1)} s · ${Math.round(mean((a) => inTokens(a.trace.usage)))} input tokens (${pct(
      scored.reduce((s, a) => s + a.trace.usage.cacheRead, 0),
      scored.reduce((s, a) => s + inTokens(a.trace.usage), 0),
    )} from cache) · ${Math.round(mean((a) => a.trace.usage.output))} output tokens${
      pin && pout
        ? ` · this run cost about $${(spent / 1e6).toFixed(2)}`
        : ' · set EVAL_PRICE_IN and EVAL_PRICE_OUT for the cost'
    }`,
  );
}
const report = md.join('\n');
console.log(`\n${report}`);
if (!only) writeFileSync(here('report-answers.md'), `${report}\n`);
writeFileSync(
  here('report-answers.jsonl'),
  attempts
    .map((a) =>
      JSON.stringify({
        case: a.c.id,
        rep: a.rep,
        question: a.c.question,
        passed: !a.error && !a.failures.length,
        failures: a.failures,
        error: a.error,
        text: a.answer.text,
        sources: a.answer.sources,
        cards: a.answer.cards,
        toolCalls: blocks(a.trace)
          .filter((b) => b.type === 'tool_use')
          .map((b) => ({ name: b.name, input: b.input })),
        toolResults: a.answer.toolResults,
        ms: Math.round(a.ms),
        usage: a.trace.usage,
        stopReasons: a.trace.stopReasons,
        retries: a.trace.retries,
      }),
    )
    .join('\n') + '\n',
);
if (has('--verbose'))
  for (const a of attempts) console.log(`\n--- ${a.c.id} #${a.rep}\n${a.answer.text}`);
if (errors.length) process.exit(1);
