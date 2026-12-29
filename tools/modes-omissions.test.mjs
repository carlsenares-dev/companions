import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { omissions } from './lib/mode-omission.mjs';

for (const [i, [name, suite, pattern]] of omissions.entries()) test('catches ' + name, () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = () => {
    const result = spawnSync(process.execPath, ['--import', './tools/lib/mode-omission.mjs', '--test', '--test-reporter=tap',
      '--test-name-pattern=' + pattern, 'tools/' + suite + '.test.mjs'], { cwd: new URL('../', import.meta.url), env, encoding: 'utf8', timeout: 15000 });
    assert.ifError(result.error);
    return { code: result.status, log: result.stdout + result.stderr };
  };
  const clean = run();
  assert.equal(clean.code, 0, clean.log);
  assert.ok(clean.log.includes(' - ' + pattern), clean.log);
  env.OMIT_MOVE = String(i);
  const changed = run();
  assert.ok(changed.log.includes('Changed ' + name), changed.log);
  assert.equal(changed.code, 1, changed.log);
  assert.ok(changed.log.split('\n').some(line => line.startsWith('not ok ') && line.includes(' - ' + pattern)), changed.log);
  // TAP can report a failed snapshot as ERR_TEST_FAILURE. Look for
  // the specific assertion when the order of two steps matters.
  const expected = {
    'unasked flinch': 'ask before startling the neighbor',
    'late crossing': 'a stopped crossing moved toward left',
    'cut first': 'refusal must precede the cut',
    'stand too soon': 'the trip must be judged before standing up',
  }[name] ?? 'ERR_ASSERTION';
  assert.ok(changed.log.includes(expected), changed.log);
});
