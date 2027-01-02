// RGB's attack (engine/abilities/mixbeam.js): the three split up, throw their light from three sides, and where all three meet it's
// white, which is the blow. That it strikes once and where the other one is, from wherever that stands; that it goes past one that got
// away, over the head of one that ducks; that the one that is switched on is the one it does, however little room there is; that none of
// the three is ever missing, and nothing of it is left once it's cut short; and how the light mixes (mixedlight.js).
// Run: node --test tools/rgb-beams.test.mjs
import { PaintedCanvas } from './live-runtime.mjs';             // (first: it brings the canvas)
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';

const { attackOnce } = await import('../engine/fights.js');
const { TIMES } = await import('../engine/fight-times.js');
const { ability, loadAbilities } = await import('../engine/abilities.js');
const { spanOf } = await import('../engine/companion.js');
const { baseOf } = await import('../engine/travel.js');
const { attackOf, pestFight } = await import('../engine/acts.js');
const { props } = await import('../engine/stage.js');
const { count } = await import('../engine/particles.js');
const { env } = await import('../engine/core.js');
const { lookOf, lightColor } = await import('../engine/abilities/rgbbars.js');
const { beam, spot, drawLight } = await import('../engine/abilities/mixedlight.js');
await loadAbilities(designs);
const { MOVES, posts } = await import('../engine/abilities/mixbeam.js');

const WAYS = MOVES.map(m => m.id), { palette } = designs.rgb.body, OWN = [palette.R, palette.G, palette.B ?? palette.U];
const LARGE = { width: 1920, height: 1080, size: 5 }, SMALL = { width: 760, height: 480, size: 3 };
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s, mine = () => [...props].filter(p => p.owner?.design?.id === 'rgb').map(p => p.kind);
const barsOf = () => [...props].find(p => p.kind === 'rgbBars')?.bars;
const over = (q, { l, r, t, b }) => q.x < r && q.x + q.w > l && q.y < b && q.y + q.h > t;
// Every rectangle its light is painted with at the moment: { x, y, w, h, color }.
function lightNow(now) {
  const { ctx } = env, got = [];
  env.ctx = { globalAlpha: 1, fillStyle: null, fillRect(x, y, w, h) { if (this.globalAlpha > 0) got.push({ x, y, w, h, color: this.fillStyle }); } };
  try { for (const p of props) if (p.kind === 'mixBeam') p.drawFront(now); } finally { env.ctx = ctx; }
  return got;
}

// Where the two stand, as parts of the screen: [x of RGB, x of the other one, how high up the other one is, how high RGB is].
const PLACES = {
  'on its right': [0.3, 0.55], 'on its left': [0.7, 0.45], 'close by': [0.5, null], 'at the right edge': [0.6, 0.985], 'at the left edge': [0.4, 0.015],
  'high above it': [0.3, 0.7, 0.62], 'near the top of the screen': [0.5, 0.6, 0.84], 'far below it': [0.35, 0.6, 0, 0.6],
};
// That way of it once, on a desk of its own. each({ world, A, B, S, ms, stood ... }) after every frame; how: what the other one does to get away
// (fights.js). Gives how many blows landed, and when.
async function once(way, place, { screen = LARGE, foe = 'clawd', fate = 'hit', how = null, each = () => {}, after = 0, move = way, head = 'none' } = {}) {
  const [x, x2, up = 0, high = 0] = PLACES[place], shelf = (id, at, h) => h && { id, kind: 'edge', x1: Math.max(0, at - 0.16) * screen.width, x2: Math.min(1, at + 0.16) * screen.width, y: (1 - h) * screen.height };
  const canvas = new PaintedCanvas(), world = await live(['rgb', foe], { ...screen, canvas, surfaces: [shelf('mine', x, high), shelf('its', x2, up)].filter(Boolean), seed: `rgb:${way}:${place}`, options: { gatherings: 'never' } });
  try {
    const [A, B] = ['rgb', foe].map(world.me);
    world.place('rgb', high ? 'mine' : 'floor', x * screen.width);
    world.place(foe, up ? 'its' : 'floor', x2 === null ? A.x + wide(A) + wide(B) + 3 * A.s : Math.min(screen.width - wide(B), Math.max(wide(B), x2 * screen.width)));
    world.runtime.setCompanion('rgb', { outfit: { head } });
    await world.play(200);
    const stood = { x: A.x, y: A.y, on: baseOf(A.anchor).id, s: A.s }, before = new Set(props);
    let S = null, over = false, hits = null, landed = null, began = null;
    world.runtime.commands.runPair(A, B, async (gA, gB) => { try { hits = await attackOnce(gA, gB, { move, fate, way: how, after: 400, began: q => { S = q.S; began = q.at; } }); } finally { over = true; } });
    for (const from = world.now; !over; ) {
      await world.frame();
      if (S?.connected) landed ??= world.now - began;
      await each({ world, canvas, A, B, S, ms: world.now - from, stood });
      assert.ok(world.now - from < 9000, `${way}, ${place}: over at last`);
    }
    await world.play(after || 400);
    assert.deepEqual(world.errors.map(String), [], `${way}, ${place}`);
    assert.deepEqual([...props].filter(p => !before.has(p) && p.owner === A).map(p => p.kind), [], `${way}, ${place}: nothing of it is left`);
    assert.deepEqual([A.alpha, A.rot, A.jump, A.s], [1, 0, 0, stood.s], `${way}, ${place}: it's one again`);
    return { hits, landed, S, A, B, stood };
  } finally { await world.close(); }
}

test('each way of it strikes once, wherever the other one is, and it stands where it stood', async () => {
  for (const way of WAYS) for (const place of Object.keys(PLACES)) for (const screen of [LARGE, SMALL]) {
    const said = `${way}, ${place}, ${screen.width}`, { hits, landed, A, stood } = await once(way, place, { screen });
    assert.equal(hits, 1, said);
    assert.ok(Math.abs(landed - TIMES[`mixbeam.${way}`][0]) < 60, `${said}: struck after ${landed} ms, and it says ${TIMES[`mixbeam.${way}`][0]}`);
    assert.deepEqual([Math.round(A.x), Math.round(A.y), baseOf(A.anchor).id], [Math.round(stood.x), Math.round(stood.y), stood.on], said);
  }
});

test('one that is much bigger, and one that is much smaller', async () => {
  const size = id => { const { art } = designs[id].body; return art.length * art[0].length; }, ids = Object.keys(designs).filter(id => designs[id].body.art && designs[id].moves?.attack).sort((a, b) => size(a) - size(b));
  for (const foe of [ids[0], ids.at(-1)]) for (const way of WAYS) assert.equal((await once(way, 'on its right', { foe })).hits, 1, `${way} at ${foe}`);
});

test('one that got away isn’t struck, and where it was nothing opens up', async () => {
  for (const way of WAYS) for (const place of ['on its right', 'on its left', 'high above it']) {
    const seen = new Set();
    const { hits, S } = await once(way, place, { fate: 'out', each: () => { for (const kind of mine()) seen.add(kind); } });
    assert.deepEqual([hits, !!S.connected, S.missed], [0, false, true], `${way}, ${place}`);
    assert.deepEqual([seen.has('mixBeam'), seen.has('apart')], [true, false], `${way}, ${place}`);
  }
});

test('whoever gets out of the way is out of it: the three meet beside it, or over its head while it ducks', async () => {
  for (const way of WAYS) for (const screen of [LARGE, SMALL]) for (const place of ['on its right', 'on its left', 'close by', 'high above it']) for (const how of ['under', 'back']) {
    const said = `${way}, ${place}, ${screen.width}, ${how}`;
    let met = null;
    const { hits, S } = await once(way, place, { screen, fate: 'out', how, each: ({ world, A, B, S }) => {
      if (met || S?.firstAt === undefined) return;
      const look = lookOf(A), white = [false, true].map(pale => lightColor(look, 7, world.now, pale));
      met = { it: { ...B.bbox }, white: lightNow(world.now).filter(q => white.includes(q.color)) };
    } });
    assert.deepEqual([hits, S.way, S.missed], [0, how, true], said);
    assert.ok(met.white.length, `${said}: they meet`);
    assert.deepEqual(met.white.filter(q => over(q, met.it)), [], `${said}: not on it`);
    if (how === 'under' && place !== 'high above it') assert.ok(Math.max(...met.white.map(q => q.y + q.h)) <= met.it.t, `${said}: over its head`);
  }
});

test('a bug and a glitch are gone after one blow, near and far', async () => {
  for (const way of WAYS) for (const type of ['bug', 'glitch']) for (const far of [14, 60]) {
    const world = await live(['rgb'], { ...LARGE, surfaces: [], seed: `rgb:${way}:${type}:${far}`, options: { gatherings: 'never' } });
    try {
      const me = world.me('rgb'), { move } = MOVES.find(m => m.id === way);
      world.place('rgb', 'floor', 900);
      await world.play(100);
      let blows = 0, over = false, pest = null;
      world.runtime.commands.run(me, async g => {
        try {
          await pestFight(g, me.anchor, type, async (g, mite) => {
            pest = mite;
            mite.dx += (far * (Math.sign(mite.x - me.x) || 1)) * me.s - (mite.x - me.x); mite.x = me.x + far * (Math.sign(mite.x - me.x) || 1) * me.s;
            const die = mite.die; mite.die = (...all) => { blows++; return die.call(mite, ...all); };
            await move.attack(g, mite);
          });
        } finally { over = true; }
      });
      await world.until(() => over, 20000);
      assert.deepEqual([blows, pest.alive, me.alpha, props.has(pest)], [1, false, 1, false], `${way} at a ${type}, ${far} away`);
      assert.deepEqual(world.errors.map(String), []);
    } finally { await world.close(); }
  }
});

test('none of the three is ever missing while they’re apart', async () => {
  for (const way of WAYS) for (const place of ['on its right', 'high above it', 'at the right edge']) {
    let frames = 0, struck = null;
    await once(way, place, { each: ({ world, canvas, A, S, ms }) => {
      if (A.alpha > 0 || !mine().includes('rgbBars')) return;
      frames++;
      // (Back together they're white for a moment, all three.)
      if (S?.connected) struck ??= world.now;
      const since = struck === null ? 0 : world.now - struck;
      if (since > 600 && since < 900 && canvas.ctx.colors.has(palette.W)) return;
      assert.deepEqual(OWN.filter(color => !canvas.ctx.colors.has(color)), [], `${way}, ${place}, after ${ms} ms`);
    } });
    assert.ok(frames > 100, `${way}, ${place}: apart for ${frames} frames`);
  }
});

test('with a hat on, one of them has it, and in the tower that one is on top', async () => {
  for (const way of WAYS) {
    let least = Infinity, frames = 0;
    const { hits } = await once(way, 'on its right', { head: 'tophat', each: ({ A, S }) => {
      const bars = [...props].find(p => p.kind === 'rgbBars')?.bars;
      if (A.alpha > 0 || S?.connected || way !== 'tower' || !bars?.every(b => b.free && !b.rot && Math.abs(b.x - bars[0].x) < A.s)) return;
      frames++;
      least = Math.min(least, ...bars.filter(b => b.i !== 1).map(b => b.y - bars[1].y));
    } });
    assert.equal(hits, 1, way);
    if (way === 'tower') assert.ok(frames > 5 && least > 0, `${frames} frames as a tower, ${least} over the others`);
  }
});

// On a window so near the top of a small screen, with only these of its attacks on, and a hat on. Gives what it did with a bug, and for every
// frame it was apart where the three were.
async function underTheTop(y, on, { rows = 0 } = {}) {
  const world = await live(['rgb'], { ...SMALL, surfaces: [{ id: 'upper', kind: 'edge', x1: 20, x2: 740, y }], seed: `rgb:top:${y}`, options: { gatherings: 'never' } }), head = 'my-000000000001';
  try {
    const me = world.me('rgb'), frames = [];
    if (rows) world.runtime.setHats([{ id: head, name: 'Tall hat', for: 'everyone', colors: { a: '#1B1B1F' }, rows: Array(rows).fill('aaaa') }]);
    world.runtime.setCompanion('rgb', { outfit: { head: rows ? head : 'none' }, does: Object.fromEntries(WAYS.map(id => [`attack.mixbeam.${id}`, on.includes(id)])) });
    world.place('rgb', 'upper', 365);
    await world.play(240);
    let blows = 0, over = false;
    world.runtime.commands.run(me, async g => {
      try {
        await pestFight(g, me.anchor, 'bug', (g, mite) => {
          const die = mite.die; mite.die = (...all) => { blows++; return die.call(mite, ...all); };
          return attackOf(me)(g, mite);
        });
      } finally { over = true; }
    });
    for (const from = world.now; !over && world.now - from < 20000;) { await world.frame(); if (me.alpha === 0 && barsOf()?.every(b => b.free)) frames.push(barsOf().map(b => ({ ...b, off: b.x - me.x }))); }
    assert.deepEqual([world.errors.map(String), blows, me.lastMove], [[], 1, on[0]], `at ${y}`);
    return { frames, s: me.s };
  } finally { await world.close(); }
}

test('with only the tower switched on it does nothing else, however little room there is above', async () => {
  for (const [y, high] of [[200, 3], [100, 2], [60, 1]]) {
    const { frames, s } = await underTheTop(y, ['tower']);
    assert.ok(frames.length > 60, `at ${y}: ${frames.length} frames`);
    assert.ok(Math.max(...frames.flat().map(b => Math.abs(b.off))) < 9 * s, `at ${y}: none of them goes away from where it stands`);
    assert.ok(Math.min(...frames.flat().map(b => b.y - 10 * s)) >= 0, `at ${y}: none of them goes out of the screen`);
    assert.equal(Math.max(...frames.filter(bars => bars.every(b => !b.rot && !b.k)).map(bars => Math.round((Math.max(...bars.map(b => b.y)) - Math.min(...bars.map(b => b.y))) / s / 10) + 1)), high, `at ${y}: so many on top of each other`);
  }
});

test('a tall hat stays on the screen, too', async () => {
  const gone = [];
  for (const way of WAYS) for (const y of [117, 160, 190]) {
    const { frames, s } = await underTheTop(y, [way], { rows: 12 }), upright = frames.map(bars => bars[1]).filter(b => Math.abs(Math.sin(b.rot)) < 0.05 && Math.cos(b.rot) > 0), top = Math.min(...upright.map(b => b.y - (10 - b.k + 12) * s));
    assert.ok(upright.length > 30, `${way} at ${y}`);
    if (top < 0) gone.push(`${way} at ${y}: ${Math.round(-top)} over the top of the screen`);
  }
  assert.deepEqual(gone, []);
});

test('cut short at 40 moments while it’s apart: a frame later it’s one again where it stood, and nothing of it is left', async () => {
  const cuts = { run: 0, 'pick-up': 0 }, kinds = Object.keys(cuts);
  for (let k = 0; k < 40; k++) {
    const way = WAYS[k % WAYS.length], place = ['on its left', 'high above it', 'at the right edge', 'close by'][k % 4], kind = kinds[Math.floor(k / 3) % 2], moment = 20 + k * 40;
    let apart = null, cut = false;
    const said = () => `${way}, ${place}, ${kind}, apart for ${moment} ms`;
    await once(way, place, { after: 2500, each: async ({ world, A, B, stood }) => {
      if (cut || A.alpha > 0 || !barsOf()) return;
      apart ??= world.now;
      if (world.now - apart < moment) return;
      cut = true; cuts[kind]++;
      const sparks = count();
      // (The person can't get hold of the three while they're apart, only of the other one, and that ends it for both.)
      const drop = kind === 'pick-up' ? world.pickUp(B.design.id) : world.runtime.commands.run(A, async () => {});
      await world.frame();
      assert.deepEqual(mine(), [], `${said()}: props`);
      assert.ok(count() <= sparks, `${said()}: ${count()} sparks, and there were ${sparks}`);
      assert.deepEqual([A.alpha, A.rot, A.jump, A.s, A.x, A.y], [1, 0, 0, stood.s, stood.x, stood.y], `${said()}: whole, where it stood`);
      if (kind === 'pick-up') drop();
    } }).catch(e => { throw new Error(`${said()}: ${e.stack}`); });
    assert.ok(cut, `${said()}: it was apart then`);
  }
  assert.deepEqual(Object.values(cuts).reduce((a, b) => a + b), 40);
  assert.ok(Object.values(cuts).every(n => n >= 18), JSON.stringify(cuts));
});

test('the two that leave go to places on the screen, far enough from each other and from the one that stays', () => {
  const ground = { id: 'floor', geom: () => ({ x1: 0, x2: env.W, y: env.H - 6 }) };
  for (const [W, H, S] of [[1920, 1080, 5], [1920, 1080, 3], [760, 480, 3]]) {
    Object.assign(env, { W, H, S });
    for (let i = 0; i < 400; i++) {
      const at = k => ((i * k) % 401) / 401, me = { x: (0.03 + 0.94 * at(7)) * W, y: H - 6, s: S }, foe = { x: (0.03 + 0.94 * at(31)) * W, y: i % 2 ? H - 6 : (0.12 + 0.8 * at(53)) * H };
      if (Math.abs(me.x - foe.x) < 16 * S) continue;
      const mite = { x: foe.x, y: foe.y - 5 * S, s: S, ledge: i % 2 ? ground : null, foe: { anchor: null, bbox: { l: foe.x - 7 * S, r: foe.x + 7 * S, t: foe.y - 11 * S, b: foe.y } } };
      const { past, over } = posts(me, mite, Math.sign(foe.x - me.x) || 1), said = `${W}: RGB at ${Math.round(me.x)}, the other one at ${Math.round(foe.x)}, ${Math.round(foe.y)}`;
      for (const { x, y } of [past, over]) assert.ok(x >= 3 * S && x <= W - 3 * S && y >= 11 * S && y <= H, `${said}: ${Math.round(x)}, ${Math.round(y)}`);
      const middle = { x: foe.x, y: foe.y - 5.5 * S }, angle = p => Math.atan2(p.y - 5 * S - middle.y, p.x - middle.x), [a, b, c] = [me, past, over].map(angle), turned = (p, q) => Math.abs(Math.atan2(Math.sin(p - q), Math.cos(p - q))) * 180 / Math.PI;
      assert.ok(Math.min(turned(a, b), turned(a, c), turned(b, c)) > 20, `${said}: ${[turned(a, b), turned(a, c), turned(b, c)].map(Math.round)}`);
    }
  }
});

test('light mixes: two make yellow, cyan and magenta, all three white, in the colors of the skin it wears', async () => {
  const world = await live(['rgb'], { ...SMALL, surfaces: [], seed: 'rgb:mixes' });
  try {
    const me = world.me('rgb'), ctx = env.ctx, painted = [], fake = { globalAlpha: 1, fillStyle: '', fillRect(x, y, w, h) { painted.push({ x, y, w, h, color: this.fillStyle, a: this.globalAlpha }); } };
    const at = (x, y) => painted.filter(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h).map(q => q.color), K = palette;
    try {
      env.ctx = fake;
      // Three spots, each over the other two at one side.
      drawLight([spot(0, { x: 150, y: 150 }, 10), spot(1, { x: 180, y: 150 }, 10), spot(2, { x: 165, y: 176 }, 10)], 3, lookOf(me), 0);
      for (const [x, y, color, what] of [[126, 150, K.R, 'red'], [204, 150, K.G, 'green'], [165, 202, K.U, 'blue'], [165, 135, K.Y, 'yellow'], [144, 172, K.A, 'magenta'], [186, 172, K.C, 'cyan'], [165, 158, K.W, 'white']]) assert.ok(at(x, y).includes(color), `${what}: ${at(x, y)}`);
      assert.ok(painted.every(q => q.x % 3 === 0 && q.y % 3 === 0 && q.w % 3 === 0 && q.h === 3), 'whole pixels');
      painted.length = 0;
      // A ring has nothing in its middle, and a beam that leaves the screen ends there.
      drawLight([spot(0, { x: 150, y: 150 }, 12, 8), beam(1, { x: 700, y: 300 }, { x: 1400, y: 320 }, 2, 5)], 3, lookOf(me), 0);
      assert.deepEqual([at(150, 150), at(150 + 30, 150).includes(K.R), Math.max(...painted.map(q => q.x + q.w)) <= SMALL.width + 3], [[], true, true]);
      assert.equal(fake.globalAlpha, 1);
    } finally { env.ctx = ctx; }
  } finally { await world.close(); }
});

test('the ability picks among the three ways by how far off the pest is, never the same twice running', async () => {
  const its = ability('mixbeam'), real = MOVES.map(m => m.move.attack), did = [];
  try {
    MOVES.forEach(m => { m.move.attack = async () => { did.push(m.id); }; });
    const me = { x: 0, s: 1 };
    for (const far of [10, 80]) {
      did.length = 0;
      for (let i = 0; i < 300; i++) await its.attack({ me }, { x: far });
      assert.deepEqual(new Set(did), new Set(WAYS));
      assert.equal(did.findIndex((id, i) => i && id === did[i - 1]), -1);
    }
  } finally { MOVES.forEach((m, k) => { m.move.attack = real[k]; }); }
});
