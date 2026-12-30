/**
 * Insurance-reading evals: how many fields of the form are filled right from a policy.
 *
 *   pnpm --filter @ogdan/api eval:insurance                  # invented policies, rules only
 *   pnpm --filter @ogdan/api eval:insurance --private        # your real files, rules only
 *   pnpm --filter @ogdan/api eval:insurance --private --ai   # and what the AI adds (sends the files)
 *   … --verbose                                              # show the values, not only the verdicts
 *
 * Without --verbose no value from a file is printed, so the output is safe to share.
 */
import '../../src/env.js';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { aiConfig, sniff } from '../../src/bookings/parse/index.js';
import { loadEnv } from '../../src/config.js';
import {
  INSURANCE_FIELDS,
  readInsurance,
  type InsuranceDetails,
  type InsuranceField,
} from '../../src/documents/insurance.js';
import { readPolicy } from '../../src/documents/read.js';
import { CASES, type InsuranceCase } from './cases.js';

const has = (flag: string) => process.argv.includes(flag);
const fail = (message: string): never => {
  console.error(message);
  process.exit(2);
};
const useAi = has('--ai');
if (useAi && !has('--private')) fail('--ai reads files: use it with --private.');
const ai = useAi
  ? (aiConfig(loadEnv(), async () => true) ?? fail('--ai needs ANTHROPIC_API_KEY.'))
  : null;

type Case = Omit<InsuranceCase, 'rows'> & { read: () => Promise<InsuranceDetails | null> };

/** Real policies: evals/insurance/private/ (gitignored), the files and a cases.json. */
function privateCases(): Case[] {
  const dir = fileURLToPath(new URL('private/', import.meta.url));
  if (!existsSync(`${dir}cases.json`))
    fail(`No private cases: create ${dir}cases.json (see evals/insurance/README.md).`);
  const list = JSON.parse(readFileSync(`${dir}cases.json`, 'utf8')) as (Omit<
    InsuranceCase,
    'rows'
  > & { file: string })[];
  return list.map(({ file, ...c }) => ({
    ...c,
    read: async () => {
      const buf = readFileSync(`${dir}${file}`);
      const kind = sniff(buf)?.kind ?? fail(`${file}: not a PDF, email, PNG or JPG.`);
      const result = await readPolicy(buf, kind, { ai, ask: useAi, trip: c.trip ?? null });
      // no daily limit here
      return result === 'limit' ? null : result;
    },
  }));
}

const cases: Case[] = has('--private')
  ? privateCases()
  : CASES.map((c) => ({ ...c, read: async () => readInsurance(c.rows, c.trip) }));

/** Spacing and punctuation don't count: "+1 202-555" is "+1 (202) 555". */
const same = (a: string | null, b: string | null) =>
  (a ?? '').toLowerCase().replace(/[^\p{L}\d*]/gu, '') ===
  (b ?? '').toLowerCase().replace(/[^\p{L}\d*]/gu, '');

const total = { right: 0, missed: 0, marked: 0, wrong: 0 };
const rows: Record<string, string>[] = [];
for (const c of cases) {
  const got = await c.read();
  const row: Record<string, string> = { case: c.id };
  const verdict = (f: InsuranceField): keyof typeof total => {
    if (same(got?.[f] ?? null, c.expect[f] ?? null)) return 'right';
    if (!got?.[f]) return 'missed';
    return got.toCheck.includes(f) ? 'marked' : 'wrong';
  };
  for (const f of INSURANCE_FIELDS) {
    const v = verdict(f);
    total[v]++;
    row[f] = v === 'right' ? '✔' : v;
    if (v !== 'right' && has('--verbose'))
      row[f] += ` (expected ${c.expect[f] ?? '–'}, got ${got?.[f] ?? '–'})`;
  }
  rows.push(row);
}
console.table(rows);
console.log(
  `Right ${total.right} · missed ${total.missed} · wrong but marked "Check this" ${total.marked} · wrong and not marked ${total.wrong}`,
);
// The invented ones must all pass; real ones are a measurement.
if (!has('--private') && total.right < cases.length * INSURANCE_FIELDS.length) process.exitCode = 1;
