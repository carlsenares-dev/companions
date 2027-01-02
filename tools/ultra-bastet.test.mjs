// Bastet's last resort (engine/abilities/greatpaw.js) on a stand-in screen: whoever it is for is struck once, wherever they stand and however
// many they are, all in one slap that sends them off the screen in one line, and is back on the ground afterwards; her small paw and the great one
// move as one; it takes as long as it should, doesn't blind, and leaves nothing behind, also when it's cut short. (In a duel: tools/fights-ultra.test.mjs.)
//   node --test tools/ultra-bastet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// Canvases that draw nothing. The screen's counts the squares it is asked to paint, the pictures placed, and what goes over all of it.
let turns = 0, squares = 0, pictures = 0, made = 0, baked = 0, area = 0, covers = [];
const level = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const context = own => new Proxy({ globalAlpha: 1, fillStyle: '#000000', imageSmoothingEnabled: true, getTransform: () => level, ...own }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => { baked++; const c = context({ fillRect: () => { made++; } }); return { width: 0, height: 0, getContext() { area += this.width * this.height; return c; } }; } };
globalThis.window = { devicePixelRatio: 1 };
const fine = at => assert.ok(at.every(v => typeof v !== 'number' || Number.isFinite(v)), `painted at ${at}`);
// How far down squares are painted: as far as the part of the screen that is open for them (clip) allows, and the particles by themselves.
let path = null, open = Infinity, opens = [], deepest = 0, sparks = false, deepestSpark = 0;
const screenContext = () => { const c = context({ save: () => opens.push(open), restore: () => { open = opens.pop() ?? Infinity; }, rect: (...at) => { path = at; }, clip: () => { open = Math.min(open, path[1] + path[3]); }, fillRect: (...at) => { fine(at); squares++; if (sparks) deepestSpark = Math.max(deepestSpark, at[1] + at[3]); else deepest = Math.max(deepest, open); if (at[0] <= 0 && at[1] <= 0 && at[2] >= env.W && at[3] >= env.H) covers.push([c.fillStyle, c.globalAlpha]); }, drawImage: (...at) => { fine(at); pictures++; }, translate: (...at) => fine(at), rotate: (...at) => { turns++; fine(at); } }); return c; };

const { useClock } = await import('../engine/clock.js'), { env, startRun, Cancelled, lerp, clamp } = await import('../engine/core.js');
const { initWorld, FLOOR, discoverLedges } = await import('../engine/world.js'), { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { cast, makeCompanion, drawCompanion, morph, snapShape, spotPoint, middleRow } = await import('../engine/companion.js'), { arrive } = await import('../engine/travel.js');
const { default: greatpaw } = await import('../engine/abilities/greatpaw.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const { layOver, inSkin } = await import('../engine/look-over.js'), fx = await import('../engine/particles.js');
const { registerDesigns, ability, loadAbilities } = await import('../engine/abilities.js');
const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['bastet', 'ares', 'terminal', 'duck', 'chrome', 'bit', 'byte'].map(id => [id, design(id)]));
registerDesigns(designs);

const SMALL = { W: 760, H: 480, S: 3 }, LARGE = { W: 1920, H: 1080, S: 4 }, HIGH = 'high', FRAME = 16;
// Bastet at `x` (of the screen's width) and whoever it is for, on a pretend clock. floor: how far down the ground is. each: asked with every picture, from the first on. cut: the ms after which she is told to do something else. watch: asked with every picture.
async function play({ W, H, S, dpr = 1, x = 0.4, on = 'floor', foes = [0.7], move = greatpaw, who = 'bastet', skin = null, outfit, evil = false, cut = Infinity, watch = null, each = null, says = () => true, slips, ledgeY = H * 0.2, floor = H - 6, ends = [0, 1], every = FRAME }) {
  let now = 1000, frames = [], timers = [];
  const errors = [], failed = e => errors.push(e), random = Math.random;
  Math.random = randomFrom(seedOf(`${W}:${x}:${foes}`));
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  process.on('unhandledRejection', failed);
  try {
    const high = { id: 'w', kind: 'edge', x1: W * 0.25, x2: W * 0.75, y: Math.round(ledgeY) };
    Object.assign(env, { ctx: screenContext(), W, H, S, dpr });
    initWorld({ snapshot: () => ({ surfaces: [high], occluders: [], floor: { y: floor, x1: ends[0] * W, x2: ends[1] * W }, viewport: { width: W, height: H } }) });
    props.clear(); fx.clear();
    const put = (at, where, id = 'bit') => {
      const c = makeCompanion(designs[id], S), ledge = where === HIGH ? discoverLedges({ byHand: true }).find(l => l.id === 'w') : FLOOR;
      arrive(c, { ledge, dx: at * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
      return c;
    };
    const me = put(x, on, who), others = foes.map((at, i) => (Array.isArray(at) ? put(...at) : put(at, 'floor', ['terminal', 'duck', 'chrome', 'bit'][i % 4])));
    cast.splice(0, cast.length, ...others, me);
    if (outfit) Object.assign(others[0].outfit, outfit);
    if (skin) layOver(me, inSkin(skin));
    if (evil) me.evil = { until: Infinity, chased: new Set() };
    const state = () => ({ pose: JSON.stringify({ ...me.pose, blink: false }), rot: me.rot, s: me.s, jump: me.jump, bob: me.bob, tint: me.tint ?? null, moving: !!me.moving, alpha: me.alpha, x: me.x, y: me.y });
    const most = { squares: 0, pictures: 0, made: 0, area: 0, canvases: 0 }, seen = [];
    const step = async (ms = every) => {
      squares = pictures = made = baked = area = 0; covers = [];
      now += ms;
      for (const cb of frames.splice(0)) cb(now);
      for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
      await setImmediate();
      for (const c of cast) { c.gen ??= 0; morph(c, now); const q = c.anchor && !c.moving && spotPoint(c, c.anchor); if (q) { c.x = q.x; c.y = q.y; } }
      // Measure preparation before drawing the companions. Their own turned limbs use canvases too.
      most.canvases = Math.max(most.canvases, baked);
      most.made = Math.max(most.made, made);
      most.area = Math.max(most.area, area);
      drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); sparks = true; fx.draw(now); sparks = false;
      most.squares = Math.max(most.squares, squares); most.pictures = Math.max(most.pictures, pictures);
      seen.push([now - t0, covers]);
      const paw = [...props].find(p => p.kind === 'greatPaw');
      // Observe the launch separately from the duel's decision at first contact.
      if (paw?.blur) for (const foe of others) {
        if (foe.nextMorph === now + 60 && !struck.some(q => q.foe === foe)) struck.push({ foe, at: now - t0, x: foe.x });
      }
      if (each && struck) each(now - t0, others, struck, paw);
      if (watch && paw) watch(paw, now - t0, others, me, struck);
    };
    let t0 = now, struck = null;
    await step();
    struck = [];
    t0 = now; seen.length = 0;
    const asked = [], claims = [];
    const before = state(), strike = foe => {
      const paw = [...props].find(p => p.kind === 'greatPaw');
      asked.push({ paw: paw && [paw.x, paw.y], foe, at: now - t0, x: foe.x, y: foe.y, anchor: foe.anchor, moving: foe.moving });
      return says(others.indexOf(foe));
    };
    strike.claim = foe => claims.push({ foe, anchor: foe.anchor, moving: foe.moving, accepted: asked.some(q => q.foe === foe) });
    let over = null, wrong = null;
    move.ultra(startRun(me), others, strike, slips && ((o, ms) => slips(me, o, ms))).then(() => { over = now - t0; }, e => { over = now - t0; if (!(e instanceof Cancelled)) wrong = e; });
    while (over === null && now - t0 < Math.min(cut, 30000)) await step();
    if (over === null) startRun(me);                         // (she is told to do something else)
    for (let i = 0; i < 4 && (cut < Infinity || over === null); i++) await step();
    const after = state(), left = [...props].some(p => p.kind === 'greatPaw');
    for (let i = 0; i < 300; i++) await step(40);              // (what was thrown up comes down, and whoever was up there)
    if (wrong) throw wrong;
    return { asked, claims, struck, others, over, most, seen, before, after, left, stays: [[...props].map(p => p.kind), fx.count()], errors,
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
const squareOf = ({ W, H }) => Math.max(2, Math.round(Math.min(H / 108, W / 100)));
for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) test(`everyone is struck once, by one slap from the side, flies off the other side in one line and comes back, in good time, on a ${size} screen`, async t => {
  for (const [what, where] of Object.entries(PLACES)) {
    const said = `${size}, ${what}`, { W } = screen, ways = new Map(), u = squareOf(screen);
    const waits = new Map(); let was = null, waited = 0, drawn = 0, slaps = 0, fast = false, furthest = null, light = 0; const went = [];
    const got = await play({ ...screen, ...where, watch(paw, at, others, me, struck) {
      if (paw.hand === 'palm' && was === paw.x && others.some(o => !o.anchor)) { assert.ok(paw.x > 0 && paw.x < W, `${said}: it waits where it's seen, ${paw.x}`); waited++; for (const o of others) waits.set(o, o.x); }
      was = paw.x;
      if (paw.blur && !fast) slaps++;
      fast = paw.blur;
      // Drawn back, with all of it to be seen, well away from them and above the ground, and nobody touched meanwhile.
      if (!struck.length && paw.hand === 'slap' && paw.size > 1.3499 && !paw.blur) {
        drawn++; furthest = paw.x;
        const near = Math.min(...others.map(o => Math.abs(o.x - paw.x)));
        for (const o of others) if (what !== 'eight') assert.ok(Math.sign(waits.get(o) - o.x) === Math.sign(o.x - paw.x), `${said}, at ${at}: pulled back the way the paw went, from ${waits.get(o)} to ${o.x}`);
        assert.ok(paw.x > 12 * u && paw.x < W - 12 * u && near > 0.17 * W && paw.y < screen.H - 6 - 0.15 * screen.H, `${said}, at ${at}: drawn back to ${paw.x}, ${paw.y}, ${near} from them`);
        for (const o of others) assert.ok(o.y - o.jump >= screen.H - 6 - 2 * screen.S && Math.abs(o.x - me.x) >= (10 + o.shapes.normal.bw / 2) * screen.S, `${said}, at ${at}: on the ground, not on her`);
      }
      for (const { foe } of struck) { const way = ways.get(foe) ?? ways.set(foe, []).get(foe); if (foe.alpha < 0.5) way.over = true; if (!way.over) way.push([foe.x, foe.y - foe.jump]); }
      // It goes through at once, and on out of the picture: it never stops up there.
      if (struck.length && paw.shown && paw.y > 0) went.push([paw.x, paw.y]);
      light = Math.max(light, paw.light);
      if (paw.light === 0.16) for (const { foe, at: when } of struck.slice(0, 1)) if (at === when) assert.ok(Math.abs(foe.x - paw.x) < 24 * u + foe.shape.bw * foe.s, `${said}: the pads are where it is, ${foe.x} and ${paw.x}`);
    } }), first = got.struck[0].at, last = got.struck.at(-1).at, d = Math.sign(got.struck[0].x - furthest);
    assert.ok(waited > 10, `${said}: it waits, ${waited} frames`);
    assert.ok(drawn > 30, `${said}: drawn back for ${drawn} frames`);
    assert.equal(slaps, 1, `${said}: one slap`);
    assert.ok(light > 0.1, `${said}: ${light}`);
    assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others), said);
    assert.equal(got.struck.length, got.others.length, said);
    assert.deepEqual(got.asked.map(q => q.foe), got.claims.map(q => q.foe));
    assert.equal(got.asked.length, got.others.length);
    const contact = got.asked[0];
    assert.ok(Math.abs(contact.x - contact.paw[0]) < 18 * u && Math.abs(contact.y - contact.paw[1]) <= 2 * u, 'first bat reaches the body');
    for (const q of got.asked.slice(1)) assert.ok(Math.abs(q.x - q.paw[0]) <= 18 * u && q.paw[1] >= q.y - q.foe.shapes.normal.bh * q.foe.s, said + ': the paw reaches each of them');
    assert.ok(got.claims.every(q => q.accepted && q.anchor && !q.moving), 'asked and claimed before moving');
    assert.ok(got.struck.every((q, i) => !i || d * (q.x - got.struck[i - 1].x) > 0), `${said}: one after the other, as the paw comes to them`);
    assert.ok(last - first < 420, `${said}: in one go, ${last - first} ms`);
    assert.ok(got.over > 5800 && got.over < 8000, `${said}: ${got.over} ms`);
    assert.ok(first / got.over > 0.55 && last / got.over < 0.76, `${said}: struck from ${first} to ${last} of ${got.over} ms`);
    for (let i = 2; i < went.length; i++) assert.ok(Math.hypot(went[i][0] - went[i - 2][0], went[i][1] - went[i - 2][1]) > 0.003 * W, `${said}: it goes on, ${i} frames after the slap`);
    for (const way of ways.values()) {
      const [x0, y0] = way[0], [x1, y1] = way.at(-1);
      assert.ok(way.over && (d > 0 ? x1 > 0.98 * W : x1 < 0.02 * W), `${said}: off the side the paw hits it to, ${x1}`);
      assert.ok(Math.abs(x1 - x0) > Math.min(0.2 * W, Math.abs((d > 0 ? W : 0) - x0) * 0.8) && y1 < y0, `${said}: from ${x0}, ${y0} to ${x1}, ${y1}`);
      for (const [i, [x, y]] of way.entries()) {
        assert.ok(Math.abs(y - lerp(y0, y1, (x - x0) / (x1 - x0))) < 1.5, `${said}: in one line, not over ${x}, ${y}`);
        assert.ok(!i || d * (x - way[i - 1][0]) > 0, `${said}: on and on`);
      }
    }
    nothingLeft(got, said);
    t.diagnostic(`${said}: ${got.over} ms, struck at ${first}; ${got.most.squares} squares and ${got.most.pictures} pictures in the fullest frame`);
  }
});

test('she does it herself: her small paw goes the way the great one goes, in the same frames, and she stays as large as she is', async () => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to her right', 'to her left', 'three']) {
    const both = [], sizes = new Set(), leans = [];
    let was = null;
    await play({ ...screen, ...PLACES[what], watch(paw, at, others, me) {
      sizes.add(me.s); leans.push(me.rot);
      const now = { great: paw.x, own: paw.small?.end.x ?? 0, shown: paw.shown && !!paw.small?.shown };
      // (Each of them quick enough to be seen moving.)
      if (was?.shown && now.shown && Math.abs(now.great - was.great) > 0.004 * screen.W && Math.abs(now.own - was.own) > 0.3 * me.s) both.push([at, Math.sign(now.great - was.great), Math.sign(now.own - was.own)]);
      was = now;
    } });
    assert.ok(both.length > 25, `${size}, ${what}: ${both.length} frames`);
    assert.deepEqual(both.filter(([, a, b]) => a !== b), [], `${size}, ${what}`);
    const turns = both.map(([, a]) => a).filter((a, i, all) => a !== all[i - 1]);
    assert.equal(turns.length, 3, `${size}, ${what}: there, back, and the slap: ${turns}`);
    assert.deepEqual([...sizes], [screen.S]);
    assert.ok(Math.max(...leans) > 0.15 && Math.min(...leans) < -0.15, 'she leans back, and into it');
  }
});

test('whoever it is stays in sight until it is slapped', async () => {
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

test('cut short at any of 60 moments nothing of it is left', async () => {
  for (let i = 0; i < 60; i++) {
    const cut = 60 + i * 120, got = await play({ ...(i % 2 ? { ...SMALL, ...PLACES.three } : { ...LARGE, ...PLACES['she stands at the edge'] }), cut });
    assert.ok(got.over <= cut + 60, `it stops at ${cut} ms`);
    nothingLeft(got, `after ${cut} ms`);
  }
});

test('one that is picked up or goes meanwhile is left alone, and the others are struck', async () => {
  for (const when of [2300, 3500, 4500]) {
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
    assert.equal(got.asked.filter(q => q.foe === got.others[2]).length, 1);
    assert.ok(spot); nothingLeft(got, `${when}`);
  }
});

test('when nobody is left the paw goes at once, and slaps nothing', async () => {
  for (const when of ['palm', 'slap']) {
    let leftAt = 0, slapped = false;
    const got = await play({ ...LARGE, each(at, [foe], struck, paw) {
      if (!leftAt && paw?.hand === when && !foe.anchor && foe.y > LARGE.H - 7 && (when === 'palm' || paw.size > 1.34)) { leftAt = at; Object.assign(foe, { held: true, gen: foe.gen + 1 }); }
      slapped ||= !!paw?.blur;
    } });
    assert.ok(leftAt, when);
    assert.deepEqual([slapped, got.struck.length, got.left], [false, 0, false], when);
    assert.ok(got.over - leftAt <= 1000, `${when}: the paw took ${got.over - leftAt} ms to withdraw`);
  }
});

test('one the duel says is not hit stays where it is, on its feet, and the others fly', async () => {
  const out = new Set(), positions = new Set();
  const got = await play({ ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8], says: i => i !== 1, each(when, others) {
    for (const o of others) if (o.alpha < 0.5) out.add(others.indexOf(o));
    positions.add(others[1].x);
  } });
  assert.deepEqual([[...out].sort(), positions.size], [[0, 2], 1]);
  assert.equal(got.asked.length, 3);
  assert.equal(got.claims.length, 2);
  assert.equal(got.others[1].x, 0.6 * LARGE.W);
  nothingLeft(got, 'one is not hit');
});

// The lowest corner of the box around it, turned as it is. (Turned by more than a quarter, the box is around the turned one already.)
const lowest = o => {
  const { l, r, t, b } = o.bbox, cos = Math.cos(o.rot), sin = Math.sin(o.rot);
  if (cos < 0) return b;
  const middle = Math.round(o.y - o.jump + o.bob) + middleRow(o.rig) * o.s;
  return Math.max(...[l, r].flatMap(x => [t, b].map(y => middle + (x - Math.round(o.x)) * sin + (y - middle) * cos)));
};
test('they are gone from sight beyond the side of the screen, never below the ground, and come back round that side', async () => {
  // (A wide and low one needs the most room as it turns.)
  const those = { 'to her right': PLACES['to her right'], 'to her left': PLACES['to her left'], eight: PLACES.eight, 'a wide one': { x: 0.3, foes: [[0.75, 'floor', 'byte']] }, 'three wide ones': { x: 0.2, foes: [0.5, 0.7, 0.9].map(at => [at, 'floor', 'byte']) } };
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const [what, where] of Object.entries(those)) {
    const floor = screen.H - 90, away = new Map(), back = new Map(), last = new Map(), stood = new Map(), hit = new Set(), turned = new Map();
    await play({ ...screen, ...where, floor, each(at, others, struck) {
      for (const o of others) {
        const said = `${size}, ${what}, at ${at}`, hidden = o.alpha < 0.5;
        assert.ok(o.y - o.jump <= floor + 0.5 && !o.sink, `${said}: above the ground, not at ${o.y - o.jump}`);
        assert.ok(!o.bbox || o.bbox.b <= floor + 1, `${said}: no corner of it is below the ground, ${o.bbox?.b}`);
        // The slap sends it off from where it was, not from higher up, and it turns over on its way.
        if (struck.some(q => q.foe === o)) {
          if (!hit.has(o)) assert.ok(Math.abs(o.y - o.jump - stood.get(o)) < 2, `${said}: struck where it is, at ${stood.get(o)}, not at ${o.y - o.jump}`);
          hit.add(o);
          if (!hidden && !away.has(o)) { assert.ok(lowest(o) <= floor + 1, `${said}: turned by ${o.rot} it reaches down to ${lowest(o)}, below ${floor}`); turned.set(o, Math.max(turned.get(o) ?? 0, Math.abs(o.rot))); }
        }
        stood.set(o, o.y - o.jump);
        if (hidden && !away.has(o)) away.set(o, last.get(o) > 0.5 * screen.W);
        // Whoever is out of sight is so in one place, inside the screen, so nothing that comes in between leaves it out there.
        if (hidden) assert.ok(o.x > 0 && o.x < screen.W && o.y === floor, `${said}: out of sight at ${o.x}, ${o.y}`);
        else if (o.x < 0 || o.x > screen.W) assert.ok(Math.abs(o.x - clamp(o.x, 0, screen.W)) <= o.shape.bw * o.s, `${said}: ${o.x}, where nothing of it shows`);
        last.set(o, o.x);
        if (!hidden && away.has(o) && !back.has(o)) { back.set(o, o.x > 0.5 * screen.W); assert.ok(o.x < 0.12 * screen.W || o.x > 0.88 * screen.W, `${said}: it comes in at the side, not at ${o.x}`); }
      }
    } });
    assert.ok(away.size && back.size === away.size, `${size}, ${what}: ${away.size} went and ${back.size} came back`);
    for (const much of turned.values()) assert.ok(much > Math.PI, `${size}, ${what}: it turns over, by ${much}`);
    for (const [o, right] of away) assert.equal(back.get(o), right, `${size}, ${what}: round the side it went`);
  }
});

test('whoever comes back stands beside the others and beside her, not in them', async () => {
  for (const [size, screen, what] of [['small', SMALL, 'three'], ['small', SMALL, 'eight'], ['large', LARGE, 'three'], ['large', LARGE, 'eight'], ['small', SMALL, 'to her left']]) {
    let her = null;
    const { others } = await play({ ...screen, ...PLACES[what], watch(paw, at, all, me) { her = me; } });
    const row = [...others, her].sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) assert.ok(row[i].x - row[i - 1].x >= (row[i].shapes.normal.bw * row[i].s + row[i - 1].shapes.normal.bw * row[i - 1].s) / 2, `${size}, ${what}: ${row.map(c => `${c.design.id} at ${Math.round(c.x)}`).join(', ')}`);
  }
});

test('the hop back from a distant edge leaves her within a leap of her opponent', async () => {
  for (const x of [0.2, 0.8]) {
    const { others: [o], over } = await play({ ...LARGE, x, foes: [1 - x] });
    assert.ok(Math.abs(o.x - x * LARGE.W) <= 230 * LARGE.S);
    assert.ok(over > 6400 && over < 6600);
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

test('only visible rows of the tilted arm are copied, with a short trail even at 240 Hz', async () => {
  const { greatPaw } = await import('../engine/abilities/pawparts.js');
  const arm = { canvas: { width: 370, height: 1400 }, w: 370, h: 1400, top: -1700, left: -185 };
  const hand = { canvas: {}, w: 370, h: 310, top: -310, left: -185 };
  const old = env.ctx, copies = [], paw = greatPaw({}, 10, { arm, hands: { back: hand } });
  env.ctx = context({ drawImage: (canvas, ...args) => { if (canvas === arm.canvas) copies.push(args); } });
  try {
    for (const angle of [-0.6, 0, 0.45]) for (const size of [1, 1.35]) {
      paw.paint({ angle, size, x: 900, y: 680 });
      assert.equal(copies.length, 1);
      const [sx, sy, sw, sh, x, y, w, h] = copies.pop();
      assert.deepEqual([sx, sy + sh, sw, sh, x, y + h, w], [0, 1400, 370, h, -185, -300, 370]);
      const top = 680 + size * (y * Math.cos(angle) + Math.abs(Math.sin(angle)) * w / 2);
      assert.ok(top <= 0 && top >= -12 * size, 'only a row of spare pixels above the screen');
    }
    Object.assign(paw, { y: 800, blur: true });
    for (let frame = 0; frame < 60; frame++) {
      copies.length = 0;
      paw.draw(frame * 1000 / 240);
      assert.ok(copies.length <= 6);
    }
    assert.ok(copies.length >= 4);
  } finally { props.delete(paw); env.ctx = old; }
});

test('it paints less in a frame than the storm of Ares, and she knows it as her last resort', async t => {
  for (const foes of [[0.75], eight]) {
    const [her, his] = [await play({ ...LARGE, foes }), await play({ ...LARGE, foes, move: wrath, who: 'ares' })];
    t.diagnostic(`${foes.length}: ${her.most.squares} squares and ${her.most.pictures} pictures, Ares ${his.most.squares} and ${his.most.pictures}; made for pictures of its own in one frame: ${her.most.made} and ${his.most.made}`);
    assert.ok(her.most.squares < his.most.squares);
    assert.equal(her.most.canvases, 1, 'one picture per frame');
    assert.ok(her.most.made < 400, 'the long arm is painted a few rows at a time');
  }
  const dense = await play({ ...LARGE, dpr: 2 });
  assert.ok(dense.most.area > 0 && dense.most.area < 600000, 'peak backing pixels at double density: ' + dense.most.area);
  await loadAbilities({ bastet: designs.bastet });
  assert.equal(ability(designs.bastet.fight.ultra), greatpaw);
  assert.equal(greatpaw.label, 'Paw of Bastet');
});

test('refused at first contact, it never moves and the paw sweeps on out', async () => {
  for (const x of [0.02, 0.98]) {
    const path = [];
    const got = await play({ ...SMALL, foes: [x], says: () => false, watch(paw, at, [o]) {
      assert.deepEqual([o.x, o.y, !!o.anchor, o.alpha, o.rot, paw.light], [x * SMALL.W, SMALL.H - 6, true, 1, 0, 0]);
      assert.ok(![...props].some(p => p.kind === 'cracks'));
      path.push([at, paw.y]);
    } });
    assert.equal(got.asked.length, 1);
    assert.equal(got.claims.length + got.struck.length, 0);
    const after = path.filter(([at]) => at >= got.asked[0].at);
    assert.ok(after.length > 10 && after.at(-1)[1] < 0);
  }
});

test('three and eight on a small screen keep their widths before the slap and all the way back in', async () => {
  for (const foes of [[0.66, 0.79, 0.93], eight]) {
    let before = 0, back = 0;
    await play({ ...SMALL, S: 5, x: 410 / 760, foes, watch(paw, at, others, me, launched) {
      if (!launched.length && paw.hand === 'slap' && paw.size >= 1.3499) before++;
      else if (!paw.shown) back++;
      else return;
      const row = [...others, me].filter(o => o.alpha && o.y > 460).sort((a, b) => a.x - b.x);
      for (let i = 1; i < row.length; i++) {
        const a = row[i - 1], b = row[i];
        assert.ok(b.x - a.x >= (a.shapes.normal.bw + b.shapes.normal.bw) * 2.5 - 0.01, at + ' ms: ' + row.map(q => q.x));
      }
    } });
    assert.ok(before > 15 && back > 15);
  }
});

test('the first bat at either edge goes with the paw', async () => {
  for (const d of [-1, 1]) {
    const x = d > 0 ? 745 : 15;
    let frames = 0;
    await play({ ...SMALL, x: 0.5, foes: [x / SMALL.W], watch(paw, at, [o]) {
      if (o.anchor || at > 2400) return;
      frames++;
      assert.ok(d * (o.x - x) >= -0.01);
    } });
    assert.ok(frames > 10);
  }
});

test('the paw misses a leap from a ledge even with both gods up there', async () => {
  const { getAway, findWay } = await import('../engine/getaway.js');
  const kit = { span: (o, ledge) => ({ g: ledge.geom(), lo: ledge.geom().x1 + o.s * 9, hi: ledge.geom().x2 - o.s * 9 }),
    crowded: () => false, face: () => {}, drop: () => assert.fail('lost the ledge') };
  for (const screen of [SMALL, LARGE]) for (const on of [HIGH, 'floor']) for (const rise of [0.12, 0.35, 0.6]) {
    let flight, swept = false, place;
    const got = await play({ ...screen, x: 0.32, on, ledgeY: screen.H * (1 - rise), foes: [[0.56, HIGH, 'ares']],
      slips(by, o, ms) {
        place = { x: o.x, y: o.y };
        const way = findWay(o, by, place, greatpaw.clear(by, o), kit);
        assert.ok(way);
        flight = getAway(startRun(o), by, place, way, ms, kit);
        return place;
      },
      watch(paw, at, [o]) {
        if (!place) return;
        if (paw.y >= place.y - 2 && Math.abs(paw.x - place.x) < paw.u) swept = true;
        const top = o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s;
        assert.ok(paw.y < top || Math.abs(o.x - paw.x) > paw.u * 18 + o.shape.bw * o.s / 2, at + ' ms on ' + on);
      } });
    await flight;
    assert.ok(swept && !got.asked.length && !got.claims.length);
  }
});

test('the trail stops on the first frame of another move', async () => {
  let flew = false, changed = false, checked = 0, before;
  await play({ ...LARGE, watch(paw, at, [o], me, launched) {
    if (!flew) {
      flew = true;
      paw.under.unshift(() => { before = turns; });
      paw.under.push(() => {
        if (changed) { checked++; assert.equal(turns, before, 'a band was painted'); }
      });
    }
    if (!changed && launched.length && o.x - launched[0].x > 80) {
      changed = true;
      o.gen++;
      o.pose.eyes = 'left';
    }
    if (changed) assert.equal(o.pose.eyes, 'left');
  } });
  assert.ok(changed && checked > 10);
});

test('no startle or late change to a bystander’s eyes when the paw hits beside it', async () => {
  let changed = false;
  await play({ ...SMALL, foes: [0.46, 0.65], each(at, [a, b], launched, paw) {
    if (!changed && paw?.hand === 'slap') {
      changed = true;
      b.gen++;
      arrive(b, { ledge: FLOOR, dx: a.x + 30, rest: 'stand' });
      b.pose.eyes = 'left';
    }
    if (changed) {
      assert.equal(b.pose.eyes, 'left');
      assert.ok(![...props].some(p => p.owner === b));
    }
  } });
  assert.ok(changed);
});

test('every particle belongs to Bastet and the cracks are clipped to the floor', async () => {
  const { hooks } = await import('../engine/hooks.js'), saved = hooks.effectBehind;
  const owners = new Set();
  let marks = 0;
  try {
    hooks.effectBehind = (x, y, owner) => { owners.add(owner?.design.id); };
    await play({ ...SMALL, floor: 390, each() {
      for (const p of props) if (p.kind === 'cracks') { assert.ok(p.aboveFloor); marks++; }
    } });
    assert.ok(marks);
    assert.deepEqual([...owners], ['bastet']);
  } finally { hooks.effectBehind = saved; }
});

test('the turn clears the floor with each hat and coat and the hat goes all the way off screen', async () => {
  const { wardrobe } = await import('../engine/outfits.js');
  const outfits = ['head', 'body'].flatMap(slot => Object.keys(wardrobe(designs.terminal, slot)).map(name => ({ [slot]: name })));
  for (const outfit of outfits) {
    const floor = 390;
    let last, away;
    await play({ ...SMALL, floor, outfit, each(at, [o], launched) {
      if (!launched.length || away) return;
      if (!o.alpha) { away = last; return; }
      assert.ok(lowest(o) <= floor + 1, JSON.stringify([at, outfit, lowest(o)]));
      last = o.x;
    } });
    assert.ok(away > SMALL.W, JSON.stringify([away, outfit]));
  }
});

test('the slap shakes the ground: two rings of dust, one after the other, and one crack, all of it hers and above the floor\'s line', async () => {
  const starts = [];
  let crack = 0, before = false;
  await play({ ...LARGE, watch(paw, at, others, me, launched) {
    const marks = [...props].filter(p => ['shockwave', 'cracks'].includes(p.kind));
    if (!launched.length) before ||= marks.length > 0;
    else if (at < launched[0].at + 60) starts.push(marks.filter(p => p.kind === 'shockwave').length);
    crack = Math.max(crack, marks.filter(p => p.kind === 'cracks').length);
    for (const p of marks) assert.ok(p.aboveFloor && p.owner === me);
  } });
  assert.equal(before, false, 'not before the slap');
  assert.deepEqual([...new Set(starts)], [2]);
  assert.equal(crack, 1);
});

test('the rays and the stars of the slap end at the floor, with a dock below it', async () => {
  const floor = LARGE.H - 90;
  let painted = 0;
  deepestSpark = 0;
  await play({ ...LARGE, floor, watch(paw, at, others, me, launched) {
    if (!launched.length || paw.looked) return;
    paw.looked = true;
    let was = 0;
    paw.behind.unshift(() => { was = squares; deepest = 0; });
    paw.behind.push(() => { if (squares > was) { painted++; assert.ok(deepest <= floor, `the rays reach down to ${deepest}`); } });
  } });
  assert.ok(painted > 10, `rays in ${painted} frames`);
  assert.ok(deepestSpark > floor - 40 && deepestSpark <= floor, `the stars reach down to ${deepestSpark}`);
});

test('where the floor ends before the screen does, whoever comes back lands on it and stays where it lands', async () => {
  for (const [x, foe, ends] of [[0.3, 0.6, [0, 0.8]], [0.7, 0.4, [0.2, 1]]]) for (const screen of [SMALL, LARGE]) {
    let last = null, most = 0, away = false;
    const { others: [o] } = await play({ ...screen, x, foes: [foe], ends, each(at, [one]) {
      away ||= one.alpha < 0.5;
      const now = away && one.alpha > 0.5 ? one.x : null;
      if (now !== null && last !== null) most = Math.max(most, Math.abs(now - last));
      last = now;
    } });
    assert.ok(most > 0 && most < 0.04 * screen.W, `${most} pixels from one frame to the next`);
    assert.ok(away && o.x > ends[0] * screen.W && o.x < ends[1] * screen.W, `on the floor, at ${o.x}`);
  }
});

test('whoever gets away on a window near the top of the screen stays on the screen', async () => {
  const { getAway, findWay } = await import('../engine/getaway.js');
  const kit = { span: (o, ledge) => ({ g: ledge.geom(), lo: ledge.geom().x1 + o.s * 9, hi: ledge.geom().x2 - o.s * 9 }),
    crowded: () => false, face: () => {}, drop: () => assert.fail('lost the ledge') };
  for (const up of [0.12, 0.2]) for (const x of [0.3, 0.8]) {
    let flight = null, highest = Infinity;
    await play({ ...LARGE, x, ledgeY: up * LARGE.H, foes: [[0.5, HIGH, 'ares']],
      slips(by, o, ms) {
        const place = { x: o.x, y: o.y }, way = findWay(o, by, place, greatpaw.clear(by, o), kit);
        assert.equal(way?.spot.ledge.id, 'w', 'along the window');
        flight = getAway(startRun(o), by, place, way, ms, kit);
        return place;
      },
      each(at, [o]) { if (flight) highest = Math.min(highest, o.bbox?.t ?? Infinity); } });
    await flight;
    assert.ok(highest >= 0 && highest < Infinity, `from ${up} of the height up to ${highest}`);
  }
});
