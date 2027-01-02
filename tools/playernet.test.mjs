// The stretchy net of the player skins (engine/abilities/playernet.js), in the real runtime: wherever the two stand, whoever the other one
// is, on a pest, and cut short at any moment.
//   node --test tools/playernet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { baseOf } = await import('../engine/travel.js');
const { duelBegins } = await import('../engine/duel.js'), { makeGround } = await import('../engine/abilities/playerground.js');
const { attackOnce } = await import('../engine/fights.js'), { pestFight } = await import('../engine/acts.js'), { default: net } = await import('../engine/abilities/playernet.js');
const [gardener, keeper] = ['gardener', 'keeper'].map(testDesign);
for (const design of [gardener, keeper]) designs[design.id] = design;
await loadAbilities(designs);

const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const edge = (id, x1, x2, y) => ({ id, kind: 'edge', x1, x2, y });
const BIG = { width: 1920, height: 1080, size: 6, surfaces: [edge('window', 300, 1700, 620)] };
const TOP = { width: 1920, height: 1080, size: 5, surfaces: [edge('window', 300, 1700, 130)] };      // (close under the top of the screen)
const NARROW = { width: 1920, height: 1080, size: 5, surfaces: [edge('window', 800, 1120, 620)] };
const TWO = { width: 1920, height: 1080, size: 5, surfaces: [edge('window', 300, 900, 620), edge('other', 1000, 1700, 420)] };
const SMALL = { width: 760, height: 480, size: 3, surfaces: [edge('window', 90, 660, 300)] };
const desk = (ids, seed, screen = BIG) => live(ids, { ...screen, seed, options: { gatherings: 'never' } });
const left = () => [...props].map(p => p.kind).filter(kind => ['stretchynet', 'weapon', 'sweep', 'smack', 'gust'].includes(kind));

function clean(world, says) {
  assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], says);
  assert.deepEqual(left(), [], `${says}: nothing of it is left`);
  for (const me of world.runtime.inspect.cast) {
    assert.ok(me.anchor && !me.moving, `${says}: ${me.design.id} is on something`);
    assert.deepEqual([Math.abs(me.rot) < 0.01, me.jump, me.alpha, me.s], [true, 0, 1, me.s], `${says}: ${me.design.id} is left as it was`);
  }
}
// It on somebody `far` off (pixels at screen size, between the two). at: [surface, x, surface of the other, side]; each(q): in every frame.
async function once(world, a, b, { far = 20, at = ['window', 0.4, 'window', 1], each = null, ...options } = {}) {
  const [A, B] = [a, b].map(world.me), [on, x, over, side] = at, q = { A, B, hits: null, over: false, hp: null };
  world.place(a, on, x); world.place(b, over, x + side * (wide(A) + wide(B) + far * env.S));
  await world.play(150);
  const stop = world.runtime.on('drawn', () => { if (q.over || !q.D) return; q.hp = q.D.f.get(B).hp; each?.(q); });
  world.runtime.commands.runPair(A, B, async (gA, gB) => { try { q.hits = await attackOnce(gA, gB, { move: 'box', after: 400, ...options, began: ({ D, S }) => { Object.assign(q, { D, S }); options.began?.({ D, S }); } }); } finally { q.over = true; } });
  await world.until(() => q.over, 15000);
  stop?.();
  await world.play(1800);
  return q;
}

const PLACES = [['on a window', BIG, ['window', 700, 'window', 1]], ['to the left', BIG, ['window', 1200, 'window', -1]], ['close by', BIG, ['window', 900, 'window', 1], 3], ['as far as it goes', BIG, ['window', 700, 'window', 1], 44],
  ['on the floor', BIG, ['floor', 900, 'floor', 1]], ['at the end of the window', BIG, ['window', 1440, 'window', 1]], ['in the corner of the screen', BIG, ['floor', 1660, 'floor', 1]], ['in the other corner', BIG, ['floor', 260, 'floor', -1]],
  ['close under the top', TOP, ['window', 800, 'window', 1]], ['on a narrow window', NARROW, ['window', 850, 'window', 1], 10], ['on a small screen', SMALL, ['window', 300, 'window', 1]], ['on its floor', SMALL, ['floor', 420, 'floor', -1]]];
for (const [name, screen, at, far = 20] of PLACES) test(`it has the other one, in full view all the time, and it costs that one a hit: ${name}`, async () => {
  const world = await desk([gardener.id, 'clawd'], `net:${name}`, screen);
  try {
    let most = 0, longest = 0, held = 0;
    const q = await once(world, gardener.id, 'clawd', { at, far, each: ({ A, B, S }) => {
      if (S?.mode !== 'held') return;
      held++;
      const sh = B.shapes.normal, half = (sh.bw / 2) * B.s, high = (sh.bh + sh.leg) * B.s;
      assert.equal(B.alpha, 1, 'it can be seen');
      assert.ok(B.x - half > -B.s && B.x + half < world.screen.width + B.s && B.y - high > -B.s, `all of it is on the screen: ${[B.x, B.y].map(Math.round)}`);
      assert.ok(A.y - A.jump > 0 && A.x > 0 && A.x < world.screen.width, 'and so is the skin');
      if (S.home) { most = Math.max(most, (q0(S).y - B.y) / env.S); longest = Math.max(longest, Math.abs(B.x - q0(S).x) / env.S); }
    } });
    assert.ok(held > 100, `it has hold of it: ${held} frames`);
    assert.ok(q.hits > 2 && q.hp === 8, `${q.hits} blows, and one hit of it: ${q.hp}`);
    assert.ok(Math.max(most, longest) > 8, `the cords get long: ${most}, ${longest}`);
    clean(world, name);
  } finally { await world.close(); }
});
// Where it stood.
function q0(S) { const g = baseOf(S.home).geom(); return { x: g.x1 + S.home.dx, y: g.y }; }

test('past it: the net lies there flat, nobody is in it, and it costs nothing', async () => {
  for (const [name, screen, at] of [...PLACES.slice(0, 2), ['up to another window', TWO, ['window', 840, 'other', 1]], ['down to another window', TWO, ['other', 1060, 'window', -1]]]) {
    const world = await desk([gardener.id, 'clawd'], `past:${name}`, screen);
    try {
      const q = await once(world, gardener.id, 'clawd', { at, fate: 'out' });
      assert.deepEqual([q.hits, q.hp], [0, 9]);
      clean(world, name);
    } finally { await world.close(); }
  }
});

test('on somebody much bigger or smaller, one that flies, one that is flat and another player skin', async () => {
  for (const [id, size] of [['clawd', 2], ['clawd', -2], ['docker', 0], ['ghost', 0], ['snail', 0], [keeper.id, 0]]) {
    const world = await desk([gardener.id, id], `who:${id}:${size}`);
    try {
      if (size) { world.runtime.setCompanion(id, { size }); await world.play(200); }
      const q = await once(world, gardener.id, id, { at: ['window', 700, 'window', 1], each: ({ B, S }) => { if (S?.mode === 'held') assert.equal(B.alpha, 1); } });
      assert.equal(q.hp, 8, id);
      clean(world, `${id} ${size}`);
    } finally { await world.close(); }
  }
});

// With covers of blocks beside them, as in the duel with two beds: [the middles of the two covers, where the skin stands, the side the other one is on].
test('between two covers it goes round and hits as far as there is room, and neither of them gets into one', async () => {
  for (const [l, r, x, side] of [[520, 1080, 700, 1], [520, 1080, 900, -1], [420, 1240, 780, 1], [560, 1000, 700, 1]]) for (const surface of ['window', 'floor']) {
    const world = await desk([gardener.id, 'clawd'], `covers:${l}:${side}:${surface}`), says = `${[l, r, side]} ${surface}`;
    try {
      let ground = null, worst = 0;
      const covers = [], began = ({ D }) => {
        const base = baseOf(D.fighters[0].anchor), x1 = base.geom().x1;
        duelBegins(D);
        ground = D.ground = makeGround(D, base);
        for (const [me, at, dir] of [[D.fighters[0], l, 1], [D.fighters[1], r, -1]]) {
          const cover = ground.raises(me, { at: at - x1, dir, kind: 'wool', room: 2 });
          for (const b of cover.blocks) cover.put(b, world.now);
          covers.push(cover);
        }
      };
      const q = await once(world, gardener.id, 'clawd', { at: [surface, x, surface, side], far: 12, each: ({ A, B }) => {
        for (const me of ground ? [A, B] : []) {
          const half = me.shapes.normal.bw / 2 * me.s, high = (me.shapes.normal.bh + me.shapes.normal.leg) * me.s, up = ground.feet(me);
          if (me.alpha === 1) worst = Math.max(worst, ...ground.boxes().map(b => Math.min(me.x + half - b.l, b.r - me.x + half, up + high - b.b, b.t - up)));
        }
      }, began });
      ground.ends();
      for (const cover of covers) cover.leaves();
      assert.equal(q.hp, 8, says);
      assert.ok(worst < 2 * env.S, `${says}: ${worst.toFixed(1)} screen pixels into a cover`);
      await world.play(600);
      clean(world, says);
    } finally { await world.close(); }
  }
});

test('the blow that decides the duel is the last one, when it comes down', async () => {
  const world = await desk([gardener.id, 'clawd'], 'decides');
  try {
    let at = null, down = null;
    const q = await once(world, gardener.id, 'clawd', { at: ['window', 700, 'window', 1], final: true, each: one => { if (one.S?.mode === 'held' && at === null) at = world.now; if (one.hp === 0) down ??= world.now; } });
    assert.equal(q.hp, 0);
    assert.ok(down - at > 1000, `it was in there for a while before that: ${down - at} ms`);
    clean(world, 'at the end');
  } finally { await world.close(); }
});

test('a bug and a glitch are caught, hit and gone', async () => {
  for (const type of ['bug', 'glitch']) for (const [name, screen, x] of [['on a window', BIG, 900], ['at its end', BIG, 1640], ['on a narrow one', NARROW, 860], ['on a small screen', SMALL, 300]]) {
    const world = await desk([gardener.id], `${type}:${name}`, screen), me = world.me(gardener.id), says = `${type} ${name}`;
    try {
      world.place(gardener.id, 'window', x); await world.play(100);
      let over = false, pest = null, caught = false;
      world.runtime.commands.run(me, async g => { try { await pestFight(g, me.anchor, type, (g, mite) => { pest = mite; return net.attack(g, mite); }); } finally { over = true; } });
      await world.until(() => { caught ||= !!pest && !pest.ledge; return over; }, 20000);
      assert.ok(caught && !pest.alive, `${says}: caught, and gone`);
      await world.play(1800);
      clean(world, says);
    } finally { await world.close(); }
  }
});

test('either of them picked up at any moment: both end up on their feet, and nothing is left of the net', async () => {
  const world = await desk([gardener.id, 'clawd'], 'cut');
  try {
    for (let k = 0; k < 34; k++) {
      const who = k % 2 ? gardener.id : 'clawd', ms = 120 + k * 125, says = `${who} picked up at ${ms}`;
      world.place(gardener.id, 'window', 700); world.place('clawd', 'window', 900); await world.play(150);
      world.runtime.commands.runPair(world.me(gardener.id), world.me('clawd'), async (gA, gB) => { await attackOnce(gA, gB, { move: 'box', after: 200 }); });
      await world.play(ms);
      const drop = world.pickUp(who);
      await world.until(() => world.me(who).held, 1000);
      drop();
      await world.play(5000);
      clean(world, says);
    }
  } finally { await world.close(); }
});

test('its window closes in the middle of it: no error, and nothing is left', async () => {
  for (const ms of [500, 1100, 1900, 2700, 3300]) {
    const world = await desk([gardener.id, 'clawd'], `closes:${ms}`);
    try {
      world.place(gardener.id, 'window', 700); world.place('clawd', 'window', 900); await world.play(150);
      world.runtime.commands.runPair(world.me(gardener.id), world.me('clawd'), async (gA, gB) => { await attackOnce(gA, gB, { move: 'box' }); });
      await world.play(ms);
      world.screen.surfaces.length = 0;
      await world.play(8000);
      clean(world, `closed at ${ms}`);
    } finally { await world.close(); }
  }
});
