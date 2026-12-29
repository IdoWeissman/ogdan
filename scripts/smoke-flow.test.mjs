import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../apps/mobile/.maestro/', import.meta.url);

// Every pull request waits for the longest part of the smoke test. It once tripled in a month, one
// feature's details at a time.
const MAX_STEPS = 130;

test('no part of the phone smoke test grows past its limit', () => {
  const parts = readdirSync(dir).filter((f) => /^smoke.*\.yaml$/.test(f));
  assert.ok(parts.length > 0);
  for (const part of parts) {
    const steps = readFileSync(new URL(part, dir), 'utf8').match(/^\s*- /gm)?.length ?? 0;
    assert.ok(
      steps <= MAX_STEPS,
      `${part} has ${steps} steps, over the limit of ${MAX_STEPS}. Cover the details with a screen ` +
        'test in apps/mobile/src/__tests__ instead: see "Where a new test goes" in apps/mobile/README.md.',
    );
  }
});
