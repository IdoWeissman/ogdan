import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../apps/mobile/.maestro/', import.meta.url);

// Every pull request waits for the longest part of the smoke test. It once tripled in a month, one
// feature's details at a time.
// Lower a limit when its part shrinks; raise one only for a step that needs a real phone.
const MAX_STEPS = { 'smoke.yaml': 120, 'smoke-money.yaml': 85, default: 60 };

test('no part of the phone smoke test grows past its limit', () => {
  const parts = readdirSync(dir).filter((f) => /\.yaml$/.test(f));
  assert.ok(parts.length > 0);
  for (const part of parts) {
    const max = MAX_STEPS[part] ?? MAX_STEPS.default;
    const steps = readFileSync(new URL(part, dir), 'utf8').match(/^\s*- /gm)?.length ?? 0;
    assert.ok(
      steps <= max,
      `${part} has ${steps} steps, over the limit of ${max}. Cover the details with a screen ` +
        'test in apps/mobile/src/__tests__ instead: see "Where a new test goes" in apps/mobile/README.md.',
    );
  }
});
