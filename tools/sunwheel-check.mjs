import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const file = 'engine/abilities/sunwheel.js', code = readFileSync(file, 'utf8');
for (const [pattern, changed] of [
  ['window moves', code.replace('const { jump, moving, rot', 'const { x, y, jump, moving, rot').replace('{ jump, moving }, home);', '{ jump, moving }, home || { x, y });')],
  ['sunglasses turn', code.replace('c.rotate(who.rot)', 'c.rotate(0)')],
  ['sunglasses turn', code.replace('c.globalAlpha = fade;', 'c.globalAlpha = 1;')],
  ['backing towards', code.replace('return HIT - ROLLS + UP;', 'return HIT - ROLLS;')],
  ['on a window the leap', code.replace('return ledge ? [up] :', 'return')],
  ['when Aphrodite is saved', code.replace('c.drawImage(art.disc(),', 'if (!heat) c.drawImage(art.disc(),')],
  ['sunglasses turn', code.replace('if (!seen.here) return;', 'if (foe.held) return;')],
]) {
  assert.notEqual(changed, code);
  let result;
  try {
    writeFileSync(file, changed);
    result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=60000', '--test-name-pattern=' + pattern, 'tools/ultra-apollo.test.mjs'], { encoding: 'utf8' });
  } finally { writeFileSync(file, code); }
  console.log(result.stdout, result.stderr);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /AssertionError/);
}
console.log('All seven changes have a failing test without them.');
