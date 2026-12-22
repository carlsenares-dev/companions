// What a crowd costs (tools/soak/crowd.mjs): which companions it takes, how it reads its numbers, and (in Chrome) that it
// does play and measure them. Its numbers themselves are nobody's to check: they are the machine's.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mix, spreadOf, functionsOf } from './soak/crowd.mjs';

test('a mix goes over the whole list in even steps, and never has anybody twice', () => {
  const list = Array.from({ length: 135 }, (_, i) => i);
  assert.deepEqual(mix(list, 1), [0]);
  assert.deepEqual(mix(list, 5), [0, 27, 54, 81, 108]);
  assert.equal(new Set(mix(list, 50)).size, 50);
  assert.deepEqual(mix(list, 135), list);
  assert.deepEqual(mix(list, 500), list, 'more than there are: all of them');
});

test('the middle, the slow end and the worst of a list of times', () => {
  const { mean, median, high, worst } = spreadOf([...Array.from({ length: 98 }, () => 2), 50, 100]);
  assert.deepEqual([mean, median, high, worst], [3.46, 2, 2, 100]);
  assert.deepEqual(spreadOf([]), { mean: 0, median: 0, high: 0, worst: 0 });
});

test('a profile tells what each function took by itself and with all it calls, a function in itself only once', () => {
  const frame = (functionName, lineNumber = 0) => ({ functionName, url: functionName === '(root)' ? '' : 'http://here/engine/a.js', lineNumber });
  const nodes = [{ id: 1, callFrame: frame('(root)'), children: [2] }, { id: 2, callFrame: frame('loop', 9), children: [3] },
    { id: 3, callFrame: frame('walk', 19), children: [4] }, { id: 4, callFrame: frame('walk', 19) }];
  const list = functionsOf({ nodes, samples: [2, 3, 4, 4], timeDeltas: [1000, 2000, 3000, 4000] }, 10, 'http://here');
  const of = name => list.find(f => f.name.startsWith(name));
  assert.deepEqual(of('loop'), { name: 'loop  engine/a.js:10', self: 0.1, all: 1 });
  assert.equal(of('walk').self.toFixed(3), '0.900');
  assert.equal(of('walk').all.toFixed(3), '0.900', 'not counted once more for calling itself');
});

test('it plays a small crowd and says what a frame took', { timeout: 120000 }, () => {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, 'soak/crowd.mjs'), 'bit,duck', '--parts', 'frames,functions', '--for', '1'], { encoding: 'utf8' });
  assert.equal(status, 0, stderr + stdout);
  assert.match(stdout, /2 on screen: bit, duck/);
  assert.match(stdout, /frames +median .* drawing +0\.(?!00)\d\d/, 'somebody was drawn');
  assert.match(stdout, /painted +[1-9]\d+ rectangles/);
  assert.match(stdout, /drawCompanion {2}engine\/companion\.js:\d+/, 'and the profile saw it');
  assert.doesNotMatch(stdout, /TAKEN OFF|ERROR/);
});

test('it refuses what it does not know', () => {
  for (const args of [['nobody-here'], ['--steps', 'many'], ['--parts', 'framse'], ['--against', 'main']]) {
    const { status, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, 'soak/crowd.mjs'), ...args], { encoding: 'utf8' });
    assert.equal(status, 2, args.join(' '));
    assert.match(stderr, /node tools\/soak\/crowd\.mjs/);
  }
});
