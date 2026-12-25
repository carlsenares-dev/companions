// What the player skins do while they rest (engine/abilities/player*.js), cut short at many moments
// and in little room: node --test tools/playeridles.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { makeStage, crooked, props, cast, ability, loadAbilities } from './lib/pretend-stage.mjs';
import { places } from '../engine/abilities/playerpockets.js';
import { blockWork } from '../engine/abilities/playerblocks.js';
import { giftOf } from '../engine/abilities/playergift.js';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const MOVES = ['playerbows', 'playerlikeness', 'playerpockets', 'playerswap'], WITH_FRIEND = ['playerbows', 'playerswap'];
const skins = Object.fromEntries(Object.keys(TEST_SKINS).map(key => [key, testDesign(key)]));
await loadAbilities(skins);
const [one, two] = Object.values(skins);

// Plays a move of `one`'s, asked for, until everyone is at rest again; cut(stage, me, friend) is called once, `at` ms in.
async function play(move, { at = Infinity, cut, friend = true, ground = { x1: 20, x2: 160, rise: 40 }, seed = at, x = 60 } = {}) {
  const stage = makeStage({ seed, s: 3, fps: 30, windows: [{ id: 'w', ...ground }] }), t0 = stage.now();
  try {
    const me = stage.add(one, 'w', x), other = friend ? stage.add(two, 'w', x + 30) : null;
    let calm = 0, reach = [Infinity, -Infinity];
    stage.run(me, g => ability(move).idle(g));
    const over = await stage.play(40000, () => {
      const el = stage.now() - t0;
      if (cut && el > at) { cut(stage, me, other); cut = null; }
      reach = [Math.min(reach[0], me.x / 3), Math.max(reach[1], me.x / 3)];
      calm = cast.some(o => o.busy || o.held) ? 0 : calm || el;
      return calm && el > calm + 2500;                       // (time for fluff and falling blocks to go)
    });
    assert.ok(over, `${move} cut at ${at}: ends`);
    if (stage.errors.length) throw stage.errors[0];
    assert.deepEqual([...props].map(p => p.kind), [], `${move} cut at ${at}: nothing left behind`);
    for (const o of cast) assert.deepEqual(o.anchor?.rest === 'stand' ? crooked(o) : [], [], `${move} cut at ${at}: ${o.design.id} stands straight`);
    return { ms: calm, reach };
  } finally { stage.done(); }
}
const MOMENTS = [150, 700, 1500, 2600, 3900, 5400, 6600, 7800, 9300];

for (const move of MOVES) {
  test(`${move}: ends by itself, alone and with a friend`, async () => {
    for (const friend of [true, false]) assert.ok((await play(move, { friend, seed: friend })).ms < 14000);
  });
  test(`${move}: picked up, the friend picked up, the friend gone, the window gone`, async () => {
    const drop = who => (stage, me, other) => { const o = who === 'me' ? me : other; stage.pickUp(o); setImmediate(() => stage.letGo(o)); };
    for (const at of MOMENTS) for (const cut of [drop('me'), drop('friend'), (stage, me, other) => stage.leave(other), stage => { stage.wins.length = 0; }]) await play(move, { at, cut });
  });
  if (WITH_FRIEND.includes(move)) test(`${move}: is over as soon as the friend has gone`, async () => {
    for (const at of MOMENTS) { const { ms } = await play(move, { at, cut: (stage, me, other) => stage.leave(other) }); assert.ok(ms < at + 400, `gone at ${at}, over at ${ms}`); }
  });
  test(`${move}: stays on a narrow window`, async () => {
    const { reach } = await play(move, { friend: false, ground: { x1: 60, x2: 82, rise: 40 }, x: 71 });
    assert.ok(reach[0] >= 64 && reach[1] <= 78, `its middle went from ${reach}`);
  });
}

test('playerpockets: lays things out only where there is ground, and never on text', () => {
  for (const [ground, x, most] of [[{ x1: 20, x2: 160 }, 90, 6], [{ x1: 20, x2: 160 }, 30, 4], [{ x1: 60, x2: 82 }, 71, 0], [{ x1: 66, x2: 104 }, 85, 2], [{ x1: 20, x2: 160, kind: 'text' }, 90, 0]]) {
    const stage = makeStage({ seed: x, s: 3, windows: [{ id: 'w', rise: 40, ...ground }] });
    try {
      const spots = places(stage.add(one, 'w', x));
      assert.equal(spots.length, most, `at ${x} on ${ground.x1} to ${ground.x2}`);
      for (const d of spots) assert.ok(x + d - 4 >= ground.x1 && x + d + 4 <= ground.x2, `a pile at ${x + d}`);
      assert.deepEqual(spots, [...spots].sort((a, b) => a - b));
    } finally { stage.done(); }
  }
});

test('playerswap: the block it was given turns up in what it builds, once at a time, until its friend goes', async () => {
  const stage = makeStage({ seed: 'gift', s: 3, fps: 30, windows: [{ id: 'w', x1: 20, x2: 160, rise: 40 }] });
  try {
    const me = stage.add(one, 'w', 60), friend = stage.add(two, 'w', 90);
    const build = () => { const work = blockWork(me, () => ({ x: me.x, y: me.y })); return { work, given: Array.from({ length: 6 }, (_, k) => work.put(k * 10, 0)).filter(b => b.of) }; };
    assert.equal(giftOf(me), null);
    assert.equal(build().given.length, 0, 'nothing given yet');
    stage.run(me, g => ability('playerswap').idle(g));
    assert.ok(await stage.play(20000, () => !me.busy && !friend.busy));
    assert.equal(giftOf(me), friend); assert.equal(giftOf(friend), me);
    const first = build();
    assert.deepEqual(first.given.map(b => b.of), [friend]);
    assert.equal(build().given.length, 0, 'there is only one of it');
    first.work.letGo();
    await stage.play(4000);
    assert.equal(build().given.length, 1, 'and it is back in the pocket for the next time');
    stage.leave(friend);
    assert.equal(giftOf(me), null);
    assert.equal(build().given.length, 0, 'forgotten with its friend');
  } finally { stage.done(); }
});
