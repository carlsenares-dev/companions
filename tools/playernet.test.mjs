// The stretchy net of the player skins (engine/abilities/playernet.js), in the real runtime: wherever the two stand, whoever the other one
// is, on a pest, and cut short at any moment.
//   node --test tools/playernet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { env } = await import('../engine/core.js'), { spanOf } = await import('../engine/companion.js'), { baseOf } = await import('../engine/travel.js');
const { unseen } = await import('../engine/cover.js'), { duelBegins } = await import('../engine/duel.js'), { makeGround } = await import('../engine/abilities/playerground.js');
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

// What is drawn of somebody: none of it beyond the screen, and of whoever is in the net (`over`: what it stands on) none beside that. How it was wrong
// first is in `wrong`, for the end of it.
let wrong = null;
function seen(world, { A, B, S }, over = null) {
  if (wrong || S?.mode !== 'held' || S.done) return;
  for (const [who, { bbox: q, rot }] of [['the skin', A], ['who is in the net', B]]) {
    if (q && !(q.l > -1 && q.r < world.screen.width + 1 && q.t > -1)) wrong = `${who} is not all in the picture at ${Math.round(world.now)}: ${[q.l, q.r, q.t].map(Math.round)}, turned by ${rot.toFixed(2)}`;
  }
  const q = B.bbox, g = over?.();
  if (q && g && !(q.l > g.x1 - 1 && q.r < g.x2 + 1)) wrong ??= `it is beside what it stands on, ${[g.x1, g.x2].map(Math.round)}, at ${Math.round(world.now)}: ${[q.l, q.r].map(Math.round)}, turned by ${B.rot.toFixed(2)}`;
}
function clean(world, says) {
  assert.equal(wrong, null, says);
  assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), [], says);
  assert.deepEqual(left(), [], `${says}: nothing of it is left`);
  for (const me of world.runtime.inspect.cast) {
    assert.ok(me.anchor && !me.moving, `${says}: ${me.design.id} is on something`);
    assert.deepEqual([Math.abs(me.rot) < 0.01, me.jump, me.alpha, me.s], [true, 0, 1, me.s], `${says}: ${me.design.id} is left as it was`);
  }
}
// It on somebody `far` off (pixels at screen size, between the two). at: [surface, x, surface of the other, side]; each(q): in every frame.
async function once(world, a, b, { far = 20, at = ['window', 0.4, 'window', 1], each = null, ...options } = {}) {
  wrong = null;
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
      assert.equal(B.alpha, 1, 'it can be seen');
      seen(world, { A, B, S }, () => S.home && baseOf(S.home).geom());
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
  for (const [id, size] of [['clawd', 2], ['clawd', -2], ['docker', 0], ['ghost', 0], ['snail', 0], ['cerberus', 0], [keeper.id, 0]]) {
    const world = await desk([gardener.id, id], `who:${id}:${size}`);
    try {
      if (size) { world.runtime.setCompanion(id, { size }); await world.play(200); }
      const q = await once(world, gardener.id, id, { at: ['window', 700, 'window', 1], each: ({ A, B, S }) => { if (S?.mode === 'held') assert.equal(B.alpha, 1); seen(world, { A, B, S }, () => S.home && baseOf(S.home).geom()); } });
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

// Two of them with little room: on a small screen, drawn at 5, a skin and `enemy` at these places. go(q) plays on; q.each: in every frame.
const LITTLE = { width: 760, height: 480, size: 5 }, NEAR = [['window', 355], ['window', 500]];
async function little({ enemy = 'clawd', surfaces = [edge('window', 300, 550, 300)], at = NEAR, seed = 'little' }, go) {
  wrong = null;
  const world = await live([gardener.id, enemy], { ...LITTLE, surfaces: surfaces.map(q => ({ ...q })), seed, options: { gatherings: 'never', pixelScale: 1 } });
  try {
    world.place(gardener.id, ...at[0]); world.place(enemy, ...at[1]); await world.play(150);
    const q = { world, A: world.me(gardener.id), B: world.me(enemy), D: null, S: null, over: false, each: null };
    q.again = (options = {}) => world.runtime.commands.runPair(q.A, q.B, async (gA, gB) => {
      try { q.hits = await attackOnce(gA, gB, { move: 'box', after: 100, ...options, began: ({ D, S }) => { Object.assign(q, { D, S }); duelBegins(D); } }); } finally { q.over = true; }
    });
    world.runtime.on('drawn', () => { if (q.S) q.each?.(q); });
    q.again();
    await world.until(() => q.S, 5000);
    await go(q);
    assert.equal(wrong, null, seed);
    assert.deepEqual(world.errors.map(e => e.stack ?? String(e)).slice(0, 1), [], seed);
  } finally { await world.close(); }
}

test('whoever is in it stays over the window it stands on, with all that is drawn of it, also when that moves or gets narrower', async () => {
  const LEFT = [['window', 495], ['window', 350]], own = ({ world }) => () => world.screen.surfaces[0];
  for (const enemy of ['clawd', 'docker', 'snail', 'ghost', keeper.id]) for (const at of [NEAR, LEFT]) for (const [how, moves] of [['stays', null], ['moves', q => { q.x1 += 0.8; q.x2 += 0.8; }], ['is pulled back', q => { q.x1 -= 1; q.x2 -= 1; }], ['gets narrower', q => { if (q.x2 - q.x1 > 130) q.x2 -= 0.7; }]]) {
    const says = `${enemy} at ${at[1][1]}, the window ${how}`;
    await little({ enemy, at, seed: says }, async q => {
      let held = 0;
      // (A window that gets narrower under it: from the next frame on.)
      q.each = one => { seen(q.world, one, own(q)); if (one.S.mode === 'held' && !one.S.done) { held++; moves?.(q.world.screen.surfaces[0]); } };
      await q.world.until(() => q.over, 10000);
      assert.ok(held > 100, `${says}: it has hold of it, ${held} frames`);
    });
  }
});

test('a window in front beside that one never hides whoever is in the net', async () => {
  await little({ surfaces: [{ ...edge('window', 300, 550, 300), ownerId: 'back' }] }, async q => {
    const { screen } = q.world;
    screen.layered = true;
    screen.surfaces.push({ ...edge('higher', 551, 760, 80), ownerId: 'front' });
    screen.occluders.push({ id: 'back', l: 300, r: 550, t: 300, b: 440, z: 1 }, { id: 'front', l: 551, r: 760, t: 80, b: 410, z: 2 });
    let hidden = 0;
    q.each = ({ B, S }) => { if (S.mode === 'held' && !S.done && unseen(B)) hidden++; };
    await q.world.until(() => q.over, 9000);
    assert.equal(hidden, 0, `${hidden} frames behind it`);
  });
});

test('close under the top of the screen and at its sides both stay in the picture', async () => {
  for (const [name, enemy, surfaces, at] of [
    ['a wide one, high up', 'docker', [edge('window', 90, 660, 99)], [['window', 260], ['window', 475]]],
    ['Clawd, high up', 'clawd', [edge('window', 90, 660, 108)], [['window', 275], ['window', 475]]],
    ['one without legs, high up', 'snail', [edge('window', 90, 660, 82)], [['window', 260], ['window', 475]]],
    ['one that flies, high up', 'ghost', [edge('window', 90, 660, 105)], [['window', 265], ['window', 475]]],
    ['a bit lower', 'docker', [edge('window', 90, 660, 150)], [['window', 260], ['window', 475]]],
    ['at the left', 'clawd', [], [['floor', 205], ['floor', 50]]], ['at the right', 'clawd', [], [['floor', 550], ['floor', 710]]],
    ['on a short window, high up', 'clawd', [edge('window', 300, 550, 100)], NEAR],
  ]) await little({ enemy, surfaces, at, seed: name }, async q => {
    let held = 0;
    q.each = one => { seen(q.world, one); if (one.S.mode === 'held') held++; };
    await q.world.until(() => q.over, 10000);
    assert.ok(held > 100 && q.hits > 2, `${name}: ${held} frames, ${q.hits} blows`);
  });
});

test('cut short, all that is left of the net is gone in less than a third of a second, and with its window at once', async () => {
  const WIDE = [edge('window', 90, 690, 300)], APART = [['window', 250], ['window', 450]];
  const cuts = {
    'called off': q => { q.D.over = true; },
    'the skin picked up': q => { q.drop = q.world.pickUp(q.A.design.id); },
    'the other one picked up': q => { q.drop = q.world.pickUp(q.B.design.id); },
    'the skin gone': q => { q.world.runtime.commands.remove(q.A.design.id); },
    'the other one taken away': q => { q.world.runtime.setOnScreen(q.B.design.id, false); },
  };
  for (const [how, cut] of Object.entries(cuts)) for (const ms of [350, 700, 950, 1400, 2080, 2400, 2800, 3300, 3650, 3900, 4150]) await little({ surfaces: WIDE, at: APART, seed: how }, async q => {
    await q.world.play(ms);
    assert.ok(!q.over && left().includes('stretchynet') || ms > 3600 || ms < 400, `${how} at ${ms}: there is a net to cut`);
    cut(q);
    await q.world.until(() => q.S.done || q.over, 2000);
    await q.world.play(300);
    assert.deepEqual(left(), [], `${how} at ${ms}`);
    q.drop?.();
    await q.world.play(200);
  });
  for (const ms of [700, 950, 1400, 2080, 2800, 3300, 3650, 3900, 4150]) await little({ surfaces: WIDE, at: APART, seed: 'closes' }, async q => {
    await q.world.play(ms);
    q.world.screen.surfaces.length = 0;
    await q.world.frame(); await q.world.frame();
    assert.deepEqual(left(), [], `closed at ${ms}`);
  });
});

test('a new net by the same skin: the one from before is gone at once', async () => {
  for (const ms of [700, 1400, 2800, 3900]) await little({ surfaces: [edge('window', 90, 690, 300)], at: [['window', 250], ['window', 450]], seed: 'again' }, async q => {
    await q.world.play(ms);
    const old = [...props].find(p => p.kind === 'stretchynet');
    assert.ok(old);
    let most = 0, newer = false;
    q.each = () => { const nets = [...props].filter(p => p.kind === 'stretchynet'); most = Math.max(most, nets.length); newer ||= nets.some(p => p !== old); };
    q.again();
    await q.world.until(() => newer, 4000);
    await q.world.play(300);
    assert.equal(most, 1, `after ${ms} ms`);
  });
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
