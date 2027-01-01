/** Asks Claude to read a file and answer in JSON that matches a schema (structured outputs). */
import Anthropic from '@anthropic-ai/sdk';

/** Made for each request, as what `allow` said counts for all calls made with it. */
export interface AiConfig {
  apiKey: string;
  model: string;
  /** Stronger model to retry with when the first result fails verification (optional). */
  escalationModel?: string | null;
  /**
   * Counts the request, with `takeAi`: false when today's limit is reached, and nothing is sent.
   * `mayAsk` asks it, and nothing can be sent before (docs/ai-limits.md).
   */
  allow: () => Promise<boolean>;
  /** Override for tests. */
  fetch?: typeof fetch;
  /** Called after each API call with token usage and latency (used by the evals). */
  onUsage?: (usage: AiUsage) => void;
}

export interface AiUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
}

export interface AiFile {
  mediaType: 'application/pdf' | 'image/png' | 'image/jpeg';
  data: Buffer;
}

/** What a file may cost: the stronger model costs 20 times more, so it reads less. */
const LIMITS = {
  first: { pages: 100, tokens: 250_000 },
  stronger: { pages: 40, tokens: 100_000 },
};

/** Pages of all the PDFs. One we can't open counts as too long. */
async function pagesOf(pdfs: Buffer[]): Promise<number> {
  try {
    const { getDocumentProxy } = await import('unpdf');
    const docs = await Promise.all(pdfs.map((pdf) => getDocumentProxy(new Uint8Array(pdf))));
    return docs.reduce((sum, doc) => sum + doc.numPages, 0);
  } catch {
    return Infinity;
  }
}

/** False for PDFs too long for the AI, whatever their size in bytes. */
export const fitsAi = async (pdfs: Buffer[]) => (await pagesOf(pdfs)) <= LIMITS.first.pages;

/** The stronger model to try next, or null when there is none or these PDFs are too long for it. */
export async function strongerModel(cfg: AiConfig, pdfs: Buffer[]): Promise<string | null> {
  const model = cfg.escalationModel;
  if (!model || model === 'none' || model === cfg.model) return null;
  return (await pagesOf(pdfs)) <= LIMITS.stronger.pages ? model : null;
}

const allowed = new WeakSet<AiConfig>();

/** Whether today's limit lets this be asked. When that can't be told, no. */
export async function mayAsk(cfg: AiConfig): Promise<boolean> {
  try {
    if (!(await cfg.allow())) return false;
    allowed.add(cfg);
    return true;
  } catch (err) {
    console.error('Could not check the AI limit', err);
    return false;
  }
}

/** A file as the model sees it: a PDF's pages, or a picture. */
export function fileBlock({ mediaType, data }: AiFile): Anthropic.ContentBlockParam {
  const base64 = data.toString('base64');
  return mediaType === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: mediaType, data: base64 } }
    : { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } };
}

interface Question {
  /** Never changes between calls, so it is cached. */
  system: string;
  schema: Record<string, unknown>;
  content: Anthropic.ContentBlockParam[];
}

/** The model's answer, or null when the call failed, was refused or was cut off. */
export async function askForJson(
  cfg: AiConfig,
  model: string,
  { system, schema, content }: Question,
): Promise<unknown> {
  if (!allowed.has(cfg)) throw new Error('Ask mayAsk() first: AI requests are counted');
  const started = Date.now();
  try {
    const client = new Anthropic({
      apiKey: cfg.apiKey,
      fetch: cfg.fetch,
      timeout: 90_000,
      maxRetries: 1,
    });
    const question = {
      model,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      output_config: { format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content }],
    } satisfies Anthropic.MessageCountTokensParams;
    // One page of a PDF can hold a book's worth of text, so ask what it comes to (this is free).
    if (content.some((block) => block.type === 'document')) {
      const { input_tokens: tokens } = await client.messages.countTokens(question);
      const { tokens: max } = model === cfg.escalationModel ? LIMITS.stronger : LIMITS.first;
      if (!(tokens <= max)) {
        console.warn(`Not sent to ${model}: ${tokens} tokens`);
        return null;
      }
    }
    // Thinking counts too: a lower cap cut long itineraries off, which fails the whole call.
    const res = await client.messages.create({ ...question, max_tokens: 8_192 });
    cfg.onUsage?.({
      model,
      inputTokens:
        (res.usage?.input_tokens ?? 0) +
        (res.usage?.cache_read_input_tokens ?? 0) +
        (res.usage?.cache_creation_input_tokens ?? 0),
      outputTokens: res.usage?.output_tokens ?? 0,
      ms: Date.now() - started,
    });
    // A refusal or a cut-off answer may not match the schema: treat it as a failed call.
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return null;
    const text = res.content.flatMap((c) => (c.type === 'text' ? [c.text] : [])).join('');
    return text ? JSON.parse(text) : null;
  } catch (err) {
    const why =
      err instanceof Anthropic.APIError
        ? `HTTP ${err.status ?? '?'} ${err.message.slice(0, 200)}`
        : // A parse error quotes the answer, which can hold what a private file says.
          err instanceof SyntaxError
          ? 'the answer was not JSON'
          : err instanceof Error
            ? err.message
            : String(err);
    console.warn(`AI extraction failed (${model}): ${why}`);
    return null;
  }
}
