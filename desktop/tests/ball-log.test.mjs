// What the debug log says about the snowball (app/ball-log.js), with the real snow on a pretend desktop and a pretend mouse
// (tools/lib/snowball-desk.mjs).   node --test desktop/tests/ball-log.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { env } from '../../engine/core.js';
import { snowballDesk } from '../../tools/lib/snowball-desk.mjs';
import { createBallReporter } from '../app/ball-log.js';

// A desktop whose frames are reported: `said` has the lines so far, `states` the states of the ball's lines, each once in a row.
async function logged(who, options) {
  const desk = await snowballDesk(who, options), said = [], reporter = createBallReporter({ ball: desk.ball, unit: () => env.S, send: line => said.push(line) });
  desk.runtime.on('frame', () => reporter.frame(desk.world.now));
  const states = () => said.filter(l => l.kind === 'ball').map(l => l.state).filter((s, i, all) => s !== all[i - 1]);
  return { desk, said, states, last: (kind, ok = () => true) => said.findLast(l => l.kind === kind && ok(l)) };
}

test('taken, thrown and gone: each once at the moment it happens, with how it was let go, and a line now and then on its way', async t => {
  const { desk, said, states, last } = await logged(['bit']);
  t.after(() => desk.close());
  const { x, y, r } = await desk.aBall();
  assert.deepEqual([last('ball').state, Math.abs(last('ball').x - x) < 1.1, Math.abs(last('ball').y - y) < 1.1, last('ball').r], ['lying', true, true, Math.round(r * env.S * 10) / 10]);
  const n = said.length;
  await desk.play(3000);
  assert.equal(said.length, n, 'nothing while it lies there');
  await desk.grab();
  await desk.mouse.moves([{ x: x + 40, y: y - 100, ms: 300 }, { x: x + 200, y: y - 160, ms: 120 }]);
  const held = said.filter(l => l.state === 'inHand');
  assert.ok(held.length >= 4 && held.length <= 11, `in the hand: ${held.length} lines in 420 ms`);
  assert.ok(held.every(l => !('let' in l) && !('vx' in l)));
  desk.mouse.up();
  await desk.until(() => !desk.ball());
  await desk.play(50);
  assert.deepEqual(states().slice(-4), ['lying', 'inHand', 'flying', 'gone']);
  const flies = said.find(l => l.state === 'flying' && l.let === 'thrown');
  assert.ok(flies.vx > 900 && flies.vy < -200, JSON.stringify(flies));
  assert.deepEqual([last('ball').was, last('ball').met], ['flying', []]);
});

test('whom it touched, and how that one took it', async t => {
  const { desk, said, last } = await logged(['bit']);
  t.after(() => desk.close());
  desk.world.place('bit', 'w0:top', 1000);
  await desk.aBall();
  await desk.grab();
  await desk.throwsAt('bit');
  await desk.until(() => said.some(l => l.state === 'gone'));
  assert.deepEqual([last('ball').was, last('ball').met], ['flying', ['bit']]);
  await desk.until(() => said.some(l => l.kind === 'met'));
  const { id, tilt } = last('met');
  assert.equal(id, 'bit');
  assert.ok(tilt > 0.15, `it was turned by ${tilt}`);
  await desk.play(3000);
  assert.equal(said.filter(l => l.kind === 'met').length, 1);
});

// (A snowman stands in the ball's list among the companions, as snowmen.js has it, and is none.)
test('it bursts on a snowman: the log says so, and goes on with the next one', () => {
  const said = [], met = new Set(), flies = { state: 'flying', let: 'dropped', x: 320, y: 990, r: 5, vx: 0, vy: 440, met };
  let ball = flies, now = 0;
  const reporter = createBallReporter({ ball: () => ball, unit: () => 3, send: line => said.push(line) }), frame = ms => reporter.frame(now += ms);
  frame(0);
  met.add({ x: 307, y: 1032, balls: [] });
  frame(16);
  ball = null;
  frame(16); frame(2000);
  assert.deepEqual(said.at(-1), { kind: 'ball', state: 'gone', was: 'flying', x: 320, y: 990, met: ['snowman'] });
  ball = { state: 'lying', x: 500, y: 1018, r: 4, met: null };
  frame(16);
  assert.deepEqual([said.at(-1).state, said.length], ['lying', 3]);
});

test('let go standing still it drops and is put down where snow lies, and switched off in the hand it is gone', async t => {
  const { desk, states, last } = await logged(['bit']);
  t.after(() => desk.close());
  const { x, y } = await desk.aBall();
  await desk.grab();
  await desk.mouse.moves([{ x, y: y - 40, ms: 300 }]);
  await desk.play(300);
  desk.mouse.up();
  await desk.play(100);
  assert.deepEqual([last('ball').state, last('ball').let], ['flying', 'dropped']);
  await desk.until(() => !desk.ball()); await desk.play(50);
  assert.deepEqual([last('ball').state, last('ball').was, Math.abs(last('ball').x - x) < 2], ['put', 'flying', true]);
  // (Taken up again it is the snowball once more.)
  await desk.grab();
  await desk.mouse.moves([{ x, y: y - 40, ms: 200 }]);
  await desk.play(100);
  assert.equal(states().at(-1), 'inHand');
  desk.choose({ kind: 'off' });
  await desk.play(100);
  assert.deepEqual(states().at(-1), 'gone');
});
