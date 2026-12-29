import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHours } from './recording/hours.mjs';

// The extra draw is the very last thing before the sample. No pose,
// position or prop has had time to change because of it.
test('random screens exercise the four cases and catch one more draw', { skip: !process.env.EARLIER }, async () => {
  await assert.rejects(compareHours(process.env.EARLIER, 'desk', 35, true), /random draws at 35000\b/);
});
