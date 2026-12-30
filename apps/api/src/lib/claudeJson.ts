/** Asks Claude to read a file and answer in JSON that matches a schema (structured outputs). */
import Anthropic from '@anthropic-ai/sdk';

export interface AiConfig {
  apiKey: string;
  model: string;
  /** Stronger model to retry with when the first result fails verification (optional). */
  escalationModel?: string | null;
  /** Asked before the first call: false when today's limit is reached, and nothing is sent. */
  allow?: () => Promise<boolean>;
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

/** The stronger model costs 20 times more: files longer than this are read by the first one only. */
const MAX_ESCALATED_PAGES = 40;

async function pageCount(pdf: Buffer): Promise<number> {
  try {
    const { getDocumentProxy } = await import('unpdf');
    return (await getDocumentProxy(new Uint8Array(pdf))).numPages;
  } catch {
    return Infinity; // unknown, so it could be long
  }
}

/** The stronger model to try next, or null when there is none or these PDFs are too long for it. */
export async function strongerModel(cfg: AiConfig, pdfs: Buffer[]): Promise<string | null> {
  const model = cfg.escalationModel;
  if (!model || model === 'none' || model === cfg.model) return null;
  const pages = await Promise.all(pdfs.map(pageCount));
  return pages.reduce((a, b) => a + b, 0) <= MAX_ESCALATED_PAGES ? model : null;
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
  const started = Date.now();
  try {
    const client = new Anthropic({
      apiKey: cfg.apiKey,
      fetch: cfg.fetch,
      timeout: 90_000,
      maxRetries: 1,
    });
    const res = await client.messages.create({
      model,
      // Thinking counts too: a lower cap cut long itineraries off, which fails the whole call.
      max_tokens: 8_192,
      system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
      output_config: { format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content }],
    });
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
