// A seat (the end of a line of text) holds one companion. One that has to leave where it stands chose a seat that
// another was on its way to unseen, was refused, and chose it again without letting a single frame pass: the page
// stood still for good.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { live } from './lib/live.mjs';
import { aliveLoop, findSpots } from '../engine/acts.js';
import { arrive } from '../engine/travel.js';
import { discoverLedges } from '../engine/world.js';

const SEAT = { id: 'line', kind: 'edge', x1: 600, x2: 900, y: 500, at: 'x2' };
// Clawd on a floor it may not stay on, the seat the only place there is, and Duck in `state`.
async function between(state, play) {
  const world = await live(['clawd', 'duck'], { surfaces: [SEAT], floor: { rest: [] } });
  try {
    const seat = { ledge: discoverLedges().find(l => l.id === 'line'), dx: 280, rest: 'sit' }, duck = world.me('duck');
    world.place('clawd', 'floor', 300);
    world.runtime.commands.run(duck, async g => { Object.assign(duck, state(seat)); while (g.n === duck.gen) await new Promise(() => {}); }, { snap: false });
    await world.play(32);
    await play(world, world.me('clawd'));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
}
// Its own life for two seconds. The times it went round, which stops where the page would have stood still.
async function turns(world, me, idle = 0) {
  let rounds = 0;
  const state = { alive: () => ++rounds < 5000, chatOpen: () => false, idleFor: () => idle, wakeUp: () => false };
  world.runtime.commands.run(me, g => aliveLoop(g, state));
  await world.play(2000);
  return rounds;
}
const UNSEEN = seat => ({ alpha: 0, moving: true, anchor: null, dest: seat, x: 100, y: 100 });

test('a seat somebody is on the way to unseen is not offered to another', () => between(UNSEEN, (world, me) => {
  assert.deepEqual(findSpots(me).map(c => c.spot.ledge.id).filter(id => id === 'line'), []);
}));
test('with that seat as the only place, its life goes on', () => between(UNSEEN, async (world, me) => {
  const rounds = await turns(world, me);
  assert.ok(rounds < 200, `it went round ${rounds} times in 125 frames`);
}));
// (On the seat, but drawn elsewhere, in the middle of a leap: the choice goes by where it is drawn.)
test('a trip that is refused for any other reason lets a frame pass as well', () => between(seat => ({ alpha: 1, moving: true, anchor: seat, dest: null, x: 100, y: 100 }), async (world, me) => {
  const rounds = await turns(world, me);
  assert.ok(rounds > 20 && rounds < 200, `it went round ${rounds} times in 125 frames`);
}));
// (Leaning at the edge of an empty screen: nowhere to walk or go, and everything else is switched off.)
test('one that takes no naps rests as ever when nobody is at the computer', async () => {
  const world = await live(['clawd'], { surfaces: [], floor: { x1: 80 } });
  try {
    const me = world.me('clawd');
    world.place('clawd', 'floor', 300);
    world.runtime.setCompanion('clawd', { does: Object.fromEntries(['nap', 'think', 'sunglasses', 'chair', 'pests', 'babies', 'wander'].map(id => [id, false])) });
    arrive(me, findSpots(me, { only: 'lean' })[0].spot);
    const rounds = await turns(world, me, 60000);
    assert.equal(rounds, 1, `it went round ${rounds} times in two seconds`);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});
