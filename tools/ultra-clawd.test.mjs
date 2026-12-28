// Clawd's last resort in a fight (engine/abilities/ultracode.js), alone on a stand-in screen: whoever it is for is struck once,
// wherever they stand and however many they are, it is over in good time, and nothing of it stays behind, also when it is cut short.
//   node --test tools/ultra-clawd.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

// Canvases that draw nothing. The screen's counts what it is asked to paint, and those a move makes for its own drawings what goes into them.
let painted = 0, made = 0;
const context = () => new Proxy({ globalAlpha: 1, imageSmoothingEnabled: true }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => Object.assign(context(), { fillRect: () => { made++; } }) }) };
globalThis.window = { devicePixelRatio: 1 };
const count = (...at) => { painted++; assert.ok(at.every(v => typeof v !== 'number' || Number.isFinite(v)), `painted at ${at}`); }, level = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
const screenContext = () => Object.assign(context(), { fillRect: count, drawImage: count, getTransform: () => level });   // (squares of a color in a row count as one, as they are painted)

const { useClock, clockNow } = await import('../engine/clock.js'), { env, startRun, Cancelled } = await import('../engine/core.js');
const { initWorld, FLOOR, discoverLedges } = await import('../engine/world.js'), { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { cast, makeCompanion, drawCompanion, morph, snapShape, spotPoint } = await import('../engine/companion.js'), { arrive } = await import('../engine/travel.js');
const { default: ultracode } = await import('../engine/abilities/ultracode.js'), { default: wrath } = await import('../engine/abilities/wrath.js');
const { layOver, inSkin } = await import('../engine/look-over.js'), fx = await import('../engine/particles.js'), { hooks } = await import('../engine/hooks.js');
const design = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const designs = Object.fromEntries(['clawd', 'ares', 'terminal', 'duck', 'chrome', 'bit'].map(id => [id, design(id)]));

const SMALL = { W: 760, H: 480, S: 3 }, LARGE = { W: 1920, H: 1080, S: 4 };
const HIGH = 'high';                                         // a window near the top, in the middle
// Whoever does it at `x` (of the screen's width) and its targets, on a pretend clock. cut: the ms after which it is told to do something else.
// watch(prop, now, others): asked with every picture.
async function play({ W, H, S, x = 0.4, on = 'floor', foes = [0.7], move = ultracode, who = 'clawd', skin = null, evil = false, cut = Infinity, watch = null }) {
  let now = 1000, frames = [], timers = [];
  const errors = [], failed = e => errors.push(e), random = Math.random;
  Math.random = randomFrom(seedOf(`${W}:${x}:${foes}`));
  useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms) => timers.push({ cb, at: now + ms }) });
  process.on('unhandledRejection', failed);
  try {
    const high = { id: 'w', kind: 'edge', x1: W * 0.25, x2: W * 0.75, y: Math.round(H * 0.2) };
    Object.assign(env, { ctx: screenContext(), W, H, S, dpr: 1 });
    initWorld({ snapshot: () => ({ surfaces: [high], occluders: [], floor: { y: H - 6, x1: 0, x2: W }, viewport: { width: W, height: H } }) });
    props.clear(); fx.clear();
    const put = (id, at, where) => {
      const c = makeCompanion(designs[id], S), ledge = where === HIGH ? discoverLedges({ byHand: true }).find(l => l.id === 'w') : FLOOR;
      assert.ok(ledge, 'the window is there');
      arrive(c, { ledge, dx: at * W - ledge.geom().x1, rest: 'stand' }); snapShape(c);
      return c;
    };
    const me = put(who, x, on), others = foes.map((at, i) => (Array.isArray(at) ? put('bit', ...at) : put(['terminal', 'duck', 'chrome', 'bit'][i % 4], at, 'floor')));
    cast.splice(0, cast.length, ...others, me);
    if (skin) layOver(me, inSkin(skin));
    if (evil) me.evil = { until: Infinity, chased: new Set() };
    const state = () => ({ look: me.look, pose: JSON.stringify({ ...me.pose, blink: false }), rot: me.rot, s: me.s, jump: me.jump, bob: me.bob, tint: me.tint ?? null, moving: !!me.moving, alpha: me.alpha, x: Math.round(me.x * 100), y: me.y, at: Math.round(me.anchor.dx * 100) });
    let worst = 0, most = 0;
    const step = async (ms = 16) => {
      now += ms;
      for (const cb of frames.splice(0)) cb(now);
      for (const t of timers.filter(t => t.at <= now)) { timers.splice(timers.indexOf(t), 1); t.cb(); }
      await setImmediate();
      for (const c of cast) { c.gen ??= 0; morph(c, now); const q = c.anchor && !c.moving && spotPoint(c, c.anchor); if (q) { c.x = q.x; c.y = q.y; } }
      painted = made = 0;
      drawStage(now); for (const c of cast) drawCompanion(c, now); drawStageFront(now); fx.draw(now);
      if (watch) for (const p of props) if (p.kind === 'ultracode') watch(p, now, others);
      worst = Math.max(worst, painted); most = Math.max(most, painted + made);
    };
    await step();
    const before = state(), t0 = now, struck = [], strike = foe => {
      struck.push({ foe, at: now - t0, down: !!foe.anchor && !foe.moving && !foe.jump });
      return true;
    };
    let over = null, wrong = null;
    move.ultra(startRun(me), others, strike).then(() => { over = now - t0; }, e => { over = now - t0; if (!(e instanceof Cancelled)) wrong = e; });
    while (over === null && now - t0 < Math.min(cut, 30000)) {
      // (Until it is struck a target backs away, as in a fight.)
      others.forEach((o, i) => { if (!struck.some(q => q.foe === o) && now - t0 < 2000 && o.x > 20 * S && o.x < W - 20 * S) o.anchor = { ...o.anchor, dx: o.anchor.dx + (i % 2 ? -0.2 : 0.2) }; });
      await step();
    }
    if (over === null) startRun(me);                         // (it is told to do something else)
    const places = () => others.map(o => ({ x: o.x, y: o.y - o.jump }));
    let was = places(), leap = 0;
    for (let i = 0; i < 4 && (cut < Infinity || over === null); i++) { await step(); const is = places(); leap = Math.max(leap, ...is.map((q, k) => Math.hypot(q.x - was[k].x, q.y - was[k].y))); was = is; }
    const after = state(), left = [...props].some(p => p.kind === 'ultracode');
    for (let i = 0; i < 220; i++) await step(40);              // (what was thrown up comes down, and whoever was up there)
    if (wrong) throw wrong;
    return { struck, others, leap, stands: others.map(o => [!!o.anchor && !o.moving, o.jump, o.tint ?? null, o.pose.armL, Math.round(o.y)]), over, worst, most, before, after, left, stays: [[...props].map(p => p.kind), fx.count()], errors };
  } finally { useClock(null); Math.random = random; process.off('unhandledRejection', failed); cast.length = 0; }
}

const nothingLeft = (got, said) => {
  assert.deepEqual(got.after, got.before, said);
  assert.equal(got.left, false, `${said}: its things are gone at once`);
  assert.deepEqual(got.stays, [[], 0], `${said}: and soon all it threw up`);
  assert.deepEqual(got.errors.map(String), [], said);
  for (const [stands, jump, tint, arm] of got.stands) assert.deepEqual([stands, jump, tint, arm], [true, 0, null, 'side'], `${said}: they stand somewhere again`);
};
const eight = [0.05, 0.16, 0.28, 0.5, 0.62, 0.74, 0.86, 0.95];
const PLACES = {
  'to its right': { x: 0.3, foes: [0.75] }, 'to its left': { x: 0.7, foes: [0.25] }, 'right beside it': { x: 0.4, foes: [0.46] },
  'one high above': { x: 0.3, foes: [[0.5, HIGH]] }, 'it is high up itself': { x: 0.4, on: HIGH, foes: [0.8] }, 'both high up': { x: 0.35, on: HIGH, foes: [[0.6, HIGH]] },
  'one at the edge': { x: 0.5, foes: [0.985] }, 'it stands at the edge': { x: 0.02, foes: [0.5] },
  'three': { x: 0.4, foes: [0.1, 0.6, [0.6, HIGH]] }, 'eight': { x: 0.4, foes: eight },
};
for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) test(`everyone is struck once and it is over in good time, on a ${size} screen`, async () => {
  for (const [what, where] of Object.entries(PLACES)) {
    const got = await play({ ...screen, ...where }), said = `${size}, ${what}`, first = got.struck[0].at, last = got.struck.at(-1).at;
    assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others), said);
    assert.equal(got.struck.length, got.others.length, said);
    assert.ok(got.over > 7000 && got.over < 11000, `${said}: ${got.over} ms`);
    assert.ok(first / got.over > 0.55 && last / got.over < 0.75 && last - first < 350, `${said}: struck from ${first} to ${last} of ${got.over} ms`);
    nothingLeft(got, said);
  }
});

test('cut short at any of 40 moments nothing of it is left', async () => {
  for (let i = 0; i < 40; i++) {
    const cut = 60 + i * 262, got = await play({ ...(i % 2 ? { ...SMALL, ...PLACES.three } : { ...LARGE, ...PLACES['it stands at the edge'] }), cut });
    assert.ok(got.over <= cut + 60, `it stops at ${cut} ms`);
    assert.ok(got.leap < 14 * SMALL.S, `after ${cut} ms: nobody is somewhere else from one picture to the next (${got.leap} pixels)`);
    nothingLeft(got, `after ${cut} ms`);
  }
});

test('while they are juggled each of them stays on the screen and is seen, every hit is on it, and it is struck when the giant has brought it down', async t => {
  for (const [size, screen] of Object.entries({ small: SMALL, large: LARGE })) for (const what of ['to its right', 'right beside it', 'one high above', 'it stands at the edge', 'one at the edge', 'three', 'eight']) {
    const said = `${size}, ${what}`, seen = new Set(), kinds = new Set();
    let most = 0, highest = Infinity, tall = 0, down = 0;
    const got = await play({ ...screen, ...PLACES[what], watch(S, now, others) {
      const { u, hold, crew, giant } = S;
      for (const one of hold) {
        const { foe, wide, high } = one;
        if (one.landed && !one.told) { one.told = true; down++; assert.ok(S.front && now >= S.swingAt && !!foe.anchor && !foe.jump, `${said}: it lands under the giant's blow`); }
        if (!one.from || one.landed) continue;
        assert.ok(others.includes(foe) && foe.x - wide >= 0 && foe.x + wide <= screen.W && foe.y - high >= 0 && foe.y <= screen.H, `${said}: on the screen, at ${foe.x},${foe.y}`);
        highest = Math.min(highest, foe.y);
        const near = (k, more) => Math.abs(k.seen.x - foe.x) < wide + (4 + more) * u && k.seen.y > foe.y - high - more * u && k.seen.y - 4 * u < foe.y + more * u;
        const mine = crew.filter(k => k.one === one && k.seen);
        most = Math.max(most, mine.filter(k => near(k, 0)).length);
        for (const k of mine) if (k.hit && now >= k.at && !seen.has(k)) { seen.add(k); kinds.add(k.kind); assert.ok(near(k, k.kind === 'throw' ? 26 : 5), `${said}: ${k.kind} hits it`); }
      }
      if (now > S.standsAt && now < S.fallAt) tall = giant.h;
    } });
    assert.equal(down, got.others.length, said);
    assert.ok(got.struck.every(q => q.down), `${said}: struck on the ground, not on the way there`);
    assert.equal(kinds.size, 5, `${said}: ${[...kinds]}`);
    assert.ok(most >= 1 && most <= 5, `${said}: ${most} at once`);
    assert.ok(tall > 0.72 * screen.H, `${said}: the giant is ${tall} high`);
    t.diagnostic(`${said}: ${seen.size} hits, at most ${most} touch one at once, up to ${Math.round(highest)} of ${screen.H}, the giant ${tall} high`);
  }
});

test('on a screen so small that there are too few little ones for everyone, everyone is struck all the same', async () => {
  const got = await play({ W: 1500, H: 240, S: 8, foes: eight });
  assert.deepEqual(new Set(got.struck.map(q => q.foe)), new Set(got.others));
  nothingLeft(got, 'tiny');
});

test('in any skin, and evil', async () => {
  for (const skin of ['black', 'white', 'rainbow', 'lava', 'galaxy']) nothingLeft(await play({ ...SMALL, skin }), skin);
  nothingLeft(await play({ ...SMALL, evil: true }), 'evil');
});

test('it paints no more in a frame than the storm of Ares', async t => {
  const worst = async (what, move, who) => { const { worst: n, most } = await play({ ...LARGE, foes: what === 'one' ? [0.75] : eight, move, who }); t.diagnostic(`${who}, ${what}: ${n} squares in the fullest frame, ${most} with the drawings it makes`); return n; };
  for (const what of ['one', 'eight']) assert.ok(await worst(what, ultracode, 'clawd') < await worst(what, wrath, 'ares'), what);
});

const plain = '#123456', colored = c => (typeof c.tint === 'function' ? c.tint(plain) : plain);
test('one who watches and is picked up in the light of a hit has its own colors again', async () => {
  for (const which of [1, 2]) {
    let taken = null, spots = 0;
    const got = await play({ ...LARGE, ...PLACES.three, foes: [0.1, 0.6, 0.8], watch(S, now, others) {
      const one = others[which];
      if (taken) {
        assert.deepEqual([one.x, one.y], taken, 'it stays in the hand');
        if (++spots > 8) assert.equal(colored(one), plain, 'and the light has gone out');
        return;
      }
      if (colored(one) === plain) return;
      Object.assign(one, { held: true, gen: one.gen + 1 }); taken = [one.x, one.y];
    } });
    assert.ok(taken && spots > 60, 'it was picked up, and it goes on without it');
    assert.deepEqual(got.errors.map(String), []);
  }
});

test('one who is picked up in the middle of it is out of it: none of the hits still to come shows any more', async () => {
  let taken = 0, before = 0, after = 0, pen = null;
  const got = await play({ ...LARGE, foes: [0.7], watch(S, now, [foe]) {
    // (The light yellow is only in the flash of a hit, and in the sparks of it for a moment.)
    if (!pen) {
      pen = env.ctx;
      env.ctx = new Proxy(pen, { set: (to, key, value) => { if (key === 'fillStyle' && value === '#FFF3A0') { if (!taken) before++; else if (clockNow() - taken > 300) after++; } to[key] = value; return true; } });
    }
    const { hits } = S.hold[0];
    if (!taken && hits.length > 6 && now > hits[2].at + 60) { taken = now; Object.assign(foe, { held: true, gen: foe.gen + 1 }); }
  } });
  assert.deepEqual(got.errors.map(String), []);
  assert.ok(taken && before > 0 && after === 0, `picked up at ${taken}, ${before} before that, ${after} after it`);
});

test('one who is taken away once it has landed gets no tick any more', async () => {
  const ticks = async takes => {
    let seen = 0, pen = null, taken = false;
    const got = await play({ ...LARGE, foes: [0.7], watch(S, now, [foe]) {
      if (!pen) {
        pen = env.ctx;
        env.ctx = new Proxy(pen, { set: (to, key, value) => { if (key === 'fillStyle' && value === '#2FA45B') seen++; to[key] = value; return true; } });
      }
      if (takes && !taken && S.hold[0].struck) { taken = true; Object.assign(foe, { held: true, anchor: null, gen: foe.gen + 1, x: foe.x - 900 }); }
    } });
    assert.deepEqual([got.errors.map(String), taken], [[], takes]);
    return seen;
  };
  const [stays, taken] = [await ticks(false), await ticks(true)];
  assert.ok(stays > 0 && taken === 0, `${stays} for one who stays, ${taken} for one in a hand`);
});

test('one who watches and leaves before they come: nothing flies up and nothing lands where it would be', async () => {
  const flies = async leaves => {
    let its = null, left = false, near = 0;
    const was = hooks.effectBehind;
    hooks.effectBehind = (x, y) => { if (its?.at && Math.hypot(x - its.at.x, y - its.at.y) < 40 * LARGE.S) near++; };     // (asked for each of them: particles.js)
    try {
      const got = await play({ ...LARGE, x: 0.5, foes: [0.62, 0.12], watch(S, now, others) {
        its = S.hold.find(({ foe }) => foe === others[1]);
        if (leaves && !left) { left = true; cast.splice(cast.indexOf(others[1]), 1); Object.assign(others[1], { alpha: 0, gen: others[1].gen + 1 }); }
      } });
      assert.deepEqual(got.errors.map(String), []);
      return near;
    } finally { hooks.effectBehind = was; }
  };
  const [stays, leaves] = [await flies(false), await flies(true)];
  assert.ok(stays > 40 && leaves === 0, `${stays} where one is, ${leaves} where one was`);
});
