// Bastet's last resort (engine/abilities/greatpaw.js) on a stand-in screen: whoever it is for is struck once, wherever they stand and however
// many they are, goes over the edge, and is back on the ground afterwards; it takes as long as it should, doesn't blind, and leaves nothing behind,
// also when it's cut short. (In a duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-bastet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// Canvases that draw nothing. The screen's counts the squares it is asked to paint, the pictures placed, and what goes over all of it.
let squares = 0, pictures = 0, made = 0, covers = [];
const level = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const context = own => new Proxy({ globalAlpha: 1, fillStyle: '#000000', imageSmoothingEnabled: true, getTransform: () => level, ...own }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => { const c = context({ fillRect: () => { made++; } }); return { width: 0, height: 0, getContext: () => c }; } };
globalThis.window = { devicePixelRatio: 1 };
const fine = at => assert.ok(at.every(v => typeof v !== 'number' || Number.isFinite(v)), `painted at ${at}`);
const screenContext = () => { const c = context({ fillRect: (...at) => { fine(at); squares++; if (at[0] <= 0 && at[1] <= 0 && at[2] >= env.W && at[3] >= env.H) covers.push([c.fillStyle, c.globalAlpha]); }, drawImage: (...at) => { fine(at); pictures++; }, translate: (...at) => fine(at), rotate: (...at) => fine(at) }); return c; };

const { useClock } = await import('../engine/clock.js'), { env, startRun, Cancelled } = await import('../engine/core.js');
const { initWorld, FLOOR, discoverLedges } = await import('../engine/world.js'), { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { cast, makeCompanion, drawCompanion, morph, snapShape, spotPoint } = await import('../engine/companion.js'), { arrive } = await import('../engine/travel.js');
const { default: greatpaw } = await import('../engine/abilities/greatpaw.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const { layOver, inSkin } = await import('../engine/look-over.js'), fx = await import('../engine/particles.js');
const { registerDesigns, ability, loadAbilities } = await import('../engine/abilities.js');
const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['bastet', 'ares', 'terminal', 'duck', 'chrome', 'bit'].map(id => [id, design(id)]));
registerDesigns(designs);

const SMALL = { W: 760, H: 480, S: 3 }, LARGE = { W: 1920, H: 1080, S: 4 }, HIGH = 'high', FRAME = 16;
// Bastet at `x` (of the screen's width) and whoever it is for, on a pretend clock. floor: how far down the ground is. each: asked with every picture, from the first on. cut: the ms after which she is told to do something else. watch: asked with every picture.
async function play({ W, H, S, x = 0.4, on = 'floor', foes = [0.7], move = greatpaw, who = 'bastet', skin = null, evil = false, cut = Infinity, watch = null, each = null, floor = H - 6, every = FRAME }) {
  let now = 1000, frames = [], timers = [];
  const errors = [], failed = e => errors.push(e), random = Math.random;
  Math.random = randomFrom(seedOf(`${W}:${x}:${foes}`));
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  process.on('unhandledRejection', failed);
  try {
    const high = { id: 'w', kind: 'edge', x1: W * 0.25, x2: W * 0.75, y: Math.round(H * 0.2) };
    Object.assign(env, { ctx: screenContext(), W, H, S, dpr: 1 });
    initWorld({ snapshot: () => ({ surfaces: [high], occluders: [], floor: { y: floor, x1: 0, x2: W }, viewport: { width: W, height: H } }) });
    props.clear(); fx.clear();
    const put = (id, at, where) => {
      const c = makeCompanion(designs[id], S), ledge = where === HIGH ? discoverLedges({ byHand: true }).find(l => l.id === 'w') : FLOOR;
      arrive(c, { ledge, dx: at * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
      return c;
    };
    const me = put(who, x, on), others = foes.map((at, i) => (Array.isArray(at) ? put('bit', ...at) : put(['terminal', 'duck', 'chrome', 'bit'][i % 4], at, 'floor')));
    cast.splice(0, cast.length, ...others, me);
    if (skin) layOver(me, inSkin(skin));
    if (evil) me.evil = { until: Infinity, chased: new Set() };
    const state = () => ({ pose: JSON.stringify({ ...me.pose, blink: false }), rot: me.rot, s: me.s, jump: me.jump, bob: me.bob, tint: me.tint ?? null, moving: !!me.moving, alpha: me.alpha, x: me.x, y: me.y });
    const most = { squares: 0, pictures: 0, made: 0 }, seen = [];
    const step = async (ms = every) => {
      now += ms;
      for (const cb of frames.splice(0)) cb(now);
      for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
      await setImmediate();
      for (const c of cast) { c.gen ??= 0; morph(c, now); const q = c.anchor && !c.moving && spotPoint(c, c.anchor); if (q) { c.x = q.x; c.y = q.y; } }
      squares = pictures = made = 0; covers = [];
      drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); fx.draw(now);
      most.squares = Math.max(most.squares, squares); most.pictures = Math.max(most.pictures, pictures); most.made = Math.max(most.made, made);
      seen.push([now - t0, covers]);
      const paw = [...props].find(p => p.kind === 'greatPaw');
      if (each && struck) each(now - t0, others, struck, paw);
      if (watch && paw) watch(paw, now - t0, others, me, struck);
    };
    let t0 = now, struck = null;
    await step();
    struck = [];
    t0 = now; seen.length = 0;
    const before = state(), strike = foe => struck.push({ foe, at: now - t0, x: foe.x });
    let over = null, wrong = null;
    move.ultra(startRun(me), others, strike).then(() => { over = now - t0; }, e => { over = now - t0; if (!(e instanceof Cancelled)) wrong = e; });
    while (over === null && now - t0 < Math.min(cut, 30000)) await step();
    if (over === null) startRun(me);                         // (she is told to do something else)
    for (let i = 0; i < 4 && (cut < Infinity || over === null); i++) await step();
    const after = state(), left = [...props].some(p => p.kind === 'greatPaw');
    for (let i = 0; i < 300; i++) await step(40);              // (what was thrown up comes down, and whoever was up there)
    if (wrong) throw wrong;
    return { struck, others, over, most, seen, before, after, left, stays: [[...props].map(p => p.kind), fx.count()], errors,
      stands: others.map(o => [!!o.anchor && !o.moving, o.alpha, o.jump, o.rot, o.tint ?? null, o.pose.armL, o.pose.eyes, o.x > 0 && o.x < W && o.y <= H]) };
  } finally { useClock(null); Math.random = random; process.off('unhandledRejection', failed); cast.length = 0; }
}
const nothingLeft = (got, said) => {
  assert.deepEqual(got.after, got.before, said);
  assert.equal(got.left, false, `${said}: the paw is gone at once`);
  assert.deepEqual(got.stays, [[], 0], `${said}: and soon all it threw up`);
  assert.deepEqual(got.errors.map(String), [], said);
  for (const one of got.stands) assert.deepEqual(one, [true, 1, 0, 0, null, 'side', 'center', true], `${said}: they stand somewhere again`);
};
const eight = [0.05, 0.16, 0.28, 0.5, 0.62, 0.74, 0.86, 0.95];
const PLACES = {
  'to her right': { x: 0.3, foes: [0.75] }, 'to her left': { x: 0.7, foes: [0.25] }, 'right beside her': { x: 0.4, foes: [0.46] }, 'in the same place': { x: 0.5, foes: [0.5] },
  'one high above': { x: 0.3, foes: [[0.5, HIGH]] }, 'she is high up herself': { x: 0.4, on: HIGH, foes: [0.8] }, 'both high up': { x: 0.35, on: HIGH, foes: [[0.6, HIGH]] },
  'one at the right edge': { x: 0.5, foes: [0.985] }, 'one at the left edge': { x: 0.5, foes: [0.015] }, 'she stands at the edge': { x: 0.02, foes: [0.5] }, 'both at the edge': { x: 0.93, foes: [0.98] },
  'three': { x: 0.4, foes: [0.1, 0.6, [0.6, HIGH]] }, 'eight': { x: 0.4, foes: eight },
};
for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) test(`everyone is struck once, goes over the edge and comes back, in good time, on a ${size} screen`, async t => {
  for (const [what, where] of Object.entries(PLACES)) {
    const said = `${size}, ${what}`, { W, H } = screen;
    let tallest = 0, slowest = 0, held = 0, shoved = 0, was = null, waited = 0;
    const got = await play({ ...screen, ...where, watch(paw, at, others, me, struck) {
      if (paw.shown && paw.hand === 'flat') tallest = Math.max(tallest, paw.y);
      if (paw.hand === 'claws' && paw.front) held++;
      if (paw.hand === 'palm' && was === paw.x && others.some(o => !o.anchor)) assert.ok(paw.x > 0 && paw.x < W, `${said}: it waits where it's seen, ${paw.x}`), waited++;
      // (While it is pushed: how fast the paw goes, and that she is looking.)
      if (struck.length && paw.hand === 'back' && was !== null) { slowest = Math.max(slowest, Math.abs(paw.x - was) / W); shoved += Math.abs(paw.x - was); }
      was = paw.x;
    } }), first = got.struck[0].at, last = got.struck.at(-1).at;
    assert.ok(waited > 10, `${said}: it waits, ${waited} frames`);
    assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others), said);
    assert.equal(got.struck.length, got.others.length, said);
    assert.ok(got.over > 7000 && got.over < 11000, `${said}: ${got.over} ms`);
    assert.ok(first / got.over > 0.5 && last / got.over < 0.72, `${said}: struck from ${first} to ${last} of ${got.over} ms`);
    assert.ok(tallest > H - 12, `${said}: the flat paw reaches from the top of the screen to the ground, ${tallest}`);
    assert.ok(held > 20, `${said}: it is lifted by one claw`);
    assert.ok(shoved > 0.1 * W, `${said}: pushed ${shoved} pixels`);
    nothingLeft(got, said);
    t.diagnostic(`${said}: ${got.over} ms, struck at ${first}; ${got.most.squares} squares and ${got.most.pictures} pictures in the fullest frame`);
  }
});

test('whoever it is stays in sight until it goes over the edge, and never stands on her', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to her right', 'right beside her', 'one at the right edge', 'both at the edge', 'she stands at the edge', 'eight']) {
    await play({ ...screen, ...PLACES[what], watch(paw, at, others, me, struck) {
      if (struck.length) return;
      for (const o of others) assert.ok(o.x > 0 && o.x < screen.W && o.y - o.jump <= screen.H, `${size}, ${what}, at ${at}: at ${o.x}, ${o.y}`);
    } });
  }
});

test('it never blinds: a third darker at most, and one flash of light', async () => {
  const { seen } = await play({ ...LARGE, ...PLACES.eight });
  let flashes = 0, was = 0;
  for (const [at, all] of seen) {
    const dark = Math.max(0, ...all.filter(([c]) => c === '#1A1030').map(([, a]) => a)), light = Math.max(0, ...all.filter(([c]) => c !== '#1A1030').map(([, a]) => a));
    assert.ok(dark < 0.34 && light < 0.2, `at ${at}: ${dark} dark, ${light} light`);
    if (light > was && !was) flashes++;
    was = light;
  }
  assert.equal(flashes, 1);
});

test('cut short at any of 40 moments nothing of it is left', async () => {
  for (let i = 0; i < 40; i++) {
    const cut = 60 + i * 255, got = await play({ ...(i % 2 ? { ...SMALL, ...PLACES.three } : { ...LARGE, ...PLACES['she stands at the edge'] }), cut });
    assert.ok(got.over <= cut + 60, `it stops at ${cut} ms`);
    nothingLeft(got, `after ${cut} ms`);
  }
});

test('one that is picked up or goes meanwhile is left alone, and the others are struck', async () => {
  for (const when of [2300, 4300, 5000]) {
    let taken = null;
    const got = await play({ ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8], watch(paw, at, others) {
      const one = others[1];
      if (taken) { if (!one.free) assert.deepEqual([one.x, one.y, one.alpha], taken, `${at}: it stays in the hand`); return; }
      if (at >= when) { Object.assign(one, { held: true, gen: one.gen + 1, rot: 0 }); taken = [one.x, one.y, one.alpha]; }
    } });
    assert.ok(taken); assert.deepEqual(got.errors.map(String), []);
    assert.deepEqual(got.struck.map(({ foe }) => foe), [got.others[0], got.others[2]]);
    for (const i of [0, 2]) assert.deepEqual(got.stands[i], [true, 1, 0, 0, null, 'side', 'center', true], `${when}`);
  }
});

test('one that has begun something else is out of it from then on, also before the paw has touched it', async () => {
  for (const when of [500, 1300, 1700]) {
    let spot = null;
    const got = await play({ ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8], each(at, others) {
      const one = others[2];
      if (!spot && at >= when) { one.gen++; spot = one.anchor; assert.ok(spot && !one.moving, `${when}: it still stands there`); }
      if (spot) assert.deepEqual([one.anchor === spot, !!one.moving, one.dest ?? null, one.rot, one.x], [true, false, null, 0, 0.8 * LARGE.W], `begun at ${when}, at ${at}: it stays where it stands`);
    } });
    assert.ok(spot); nothingLeft(got, `${when}`);
  }
});

test('one that has gone is never the one that is pinned and lifted', async () => {
  // (Which of the three it would be, and then without that one.)
  let first = null, shape = null, up = new Set();
  const lifted = (paw, others) => paw?.hand === 'claws' && paw.front && paw.y < 0.6 * LARGE.H ? others.filter(o => !o.held && o.moving && o.y < 0.7 * LARGE.H) : [];
  const three = { ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8] };
  await play({ ...three, each(at, others, struck, paw) { first ??= lifted(paw, others).map(o => others.indexOf(o))[0] ?? null; } });
  assert.ok(first !== null);
  const got = await play({ ...three, each(at, others, struck, paw) {
    const one = others[first];
    if (!shape && at >= 3000) { Object.assign(one, { held: true, gen: one.gen + 1, rot: 0 }); shape = { ...one.target, view: undefined, face: undefined }; }
    if (shape && at > 3600 && at < 5400) assert.deepEqual([one.shape.bw, one.shape.bh, one.shape.leg], [shape.bw, shape.bh, shape.leg], `at ${at}: nothing squashes it`);
    for (const o of lifted(paw, others)) up.add(others.indexOf(o));
  } });
  assert.deepEqual([up.size, up.has(first), got.errors], [1, false, []], 'another one is lifted');
});

test('the paw withdraws promptly if its last target leaves during the claw descent', async () => {
  let leftAt = 0, clawsFor = 0;
  const got = await play({ ...LARGE, each(at, [foe], struck, paw) {
    if (paw?.hand !== 'claws' || !paw.front) return;
    if (!leftAt) {
      leftAt = at;
      Object.assign(foe, { held: true, gen: foe.gen + 1 });
    }
    clawsFor = at - leftAt;
  } });
  assert.ok(leftAt);
  assert.ok(clawsFor <= 160, `the paw inspected an empty claw for ${clawsFor} ms`);
  assert.ok(got.over - leftAt <= 800, `the paw took ${got.over - leftAt} ms to withdraw`);
});

test('nothing of anybody shows below the ground, on the way over the edge and on the way back', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to her right', 'to her left', 'eight']) {
    const floor = screen.H - 90, down = new Map(), back = new Set();
    await play({ ...screen, ...PLACES[what], floor, each(at, others) {
      for (const o of others) {
        const said = `${size}, ${what}, at ${at}`;
        assert.ok(o.y - o.jump <= floor + 0.5, `${said}: its feet are cut off at the ground, not drawn at ${o.y}`);
        // (What is drawn of it above the ground: none of it when it comes up again, a hat neither.)
        const shows = Math.max(0, floor - (o.bbox?.t ?? floor));
        if (!shows) down.set(o, at);
        if (down.has(o) && !back.has(o) && ['left', 'right'].includes(o.pose.eyes) && o.sink > 0) { back.add(o); assert.equal(shows, 0, `${said}: it comes up from below`); }
      }
    } });
    assert.ok(down.size && back.size === down.size, `${size}, ${what}: ${down.size} went under and ${back.size} came back`);
  }
});

test('it brings nothing along that has pictures of its own to make as it loads', () => {
  const seen = new Set(), next = [fileURLToPath(new URL('../engine/abilities/greatpaw.js', import.meta.url))];
  for (const file of next) for (const [, from] of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '(\.[^']+)'/gms)) { const path = resolve(dirname(file), from); if (!seen.has(path)) { seen.add(path); next.push(path); } }
  assert.ok(seen.size > 20);
  assert.deepEqual([...seen].filter(path => /(shadowcast|quickfix|badge)\.js$/.test(path)), []);
});

test('in every outfit of hers, in any skin, evil, and with frames that come late', async () => {
  for (const skin of [...Object.keys(designs.bastet.skins), 'black', 'rainbow', 'lava']) nothingLeft(await play({ ...SMALL, skin, every: 48 }), skin);
  nothingLeft(await play({ ...SMALL, evil: true }), 'evil');
  nothingLeft(await play({ ...SMALL, every: 90 }), 'late frames');
});

test('it paints less in a frame than the storm of Ares, and she knows it as her last resort', async t => {
  for (const foes of [[0.75], eight]) {
    const [her, his] = [await play({ ...LARGE, foes }), await play({ ...LARGE, foes, move: wrath, who: 'ares' })];
    t.diagnostic(`${foes.length}: ${her.most.squares} squares and ${her.most.pictures} pictures, Ares ${his.most.squares} and ${his.most.pictures}; made for pictures of its own in one frame: ${her.most.made} and ${his.most.made}`);
    assert.ok(her.most.squares < his.most.squares);
  }
  await loadAbilities({ bastet: designs.bastet });
  assert.equal(ability(designs.bastet.fight.ultra), greatpaw);
  assert.equal(greatpaw.label, 'Paw of Bastet');
});
