import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const apps = fileURLToPath(new URL('../../', import.meta.url));

/** The app's own source files that match, as paths from apps/. */
function filesWith(dir: string, pattern: RegExp): string[] {
  return readdirSync(`${apps}${dir}`, { recursive: true, encoding: 'utf8' })
    .map((file) => `${dir}/${file.replaceAll('\\', '/')}`)
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !/\.test\.|\/__tests__\/|\/node_modules\/|\/generated\/|\/__generated__\/|\/gql\//.test(
          file,
        ) &&
        pattern.test(readFileSync(`${apps}${file}`, 'utf8')),
    )
    .sort();
}

/** An AI company's address, or its package (a type alone sends nothing). */
const AI_SERVICE =
  /api\.(anthropic|voyageai|openai|mistral|cohere|groq|deepseek)\.|generativelanguage\.googleapis|(import (?!type\b)[^;]*? from |import\()['"](@anthropic-ai\/|voyageai|openai|@google\/gen|@ai-sdk\/|ai['"])/;

const RULES = 'A new file asks a paid AI: follow docs/ai-limits.md, then add it here';

it('only these files talk to a paid AI', () => {
  expect(filesWith('api/src', AI_SERVICE), RULES).toEqual([
    'api/src/assistant/agent.ts',
    'api/src/assistant/embeddings.ts',
    'api/src/lib/claudeJson.ts',
  ]);
});

it('the website and the phone app never do', () => {
  for (const dir of ['web/src', 'mobile/src', 'mobile/app'])
    expect(filesWith(dir, AI_SERVICE), 'Only the API asks an AI (docs/ai-limits.md)').toEqual([]);
});

it('only these files ask through them, and each is counted', () => {
  // the file that asks: the files that count it first
  const countedIn = {
    'api/src/assistant/ask.ts': ['api/src/assistant/route.ts'],
    'api/src/assistant/search.ts': ['api/src/assistant/route.ts'],
    'api/src/assistant/suggestBackups.ts': ['api/src/graphql/resolvers/suggestions.ts'],
    'api/src/bookings/parse/ai.ts': [
      'api/src/bookings/upload.ts',
      'api/src/graphql/resolvers/bookings.ts',
    ],
    'api/src/documents/insuranceAi.ts': ['api/src/documents/read.ts'],
  };
  const asks = filesWith('api/src', /(?<!function )\b(askForJson|runAssistant|embedder\.embed)\(/);
  expect(asks, RULES).toEqual(Object.keys(countedIn).sort());
  const counts = filesWith('api/src', /(?<!function )\btakeAi\(/);
  expect(counts).toEqual([...new Set(Object.values(countedIn).flat())].sort());
});
