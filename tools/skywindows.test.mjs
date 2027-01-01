// The sky windows without a browser: never more than four at once, something of the companion always
// shows, it arrives where it was going, and nothing stays behind, also when it's cut short.
// Run: node --test tools/skywindows.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { loadAbilities } from './lib/idle-recording.mjs';   // (it also stands in for the browser's canvas)
import { randomFrom } from '../preview/gallery/random.js';

const { env, startRun, Cancelled } = await import('../engine/core.js');
const { useClock, clockNow } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, spotPoint, cast } = await import('../engine/companion.js');
const { initWorld, refreshWorld, discoverLedges, FLOOR } = await import('../engine/world.js');
const { arrive, travelTo } = await import('../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../engine/stage.js');
const { openingOf, skyWindowsFit } = await import('../engine/skywindows.js');
const fx = await import('../engine/particles.js');

// Flat and wide, tall and narrow, big, tiny, floating without legs, see-through.
const BODIES = ['clawd', 'skeleton', 'koro', 'usb', 'ghost', 'slime'];
const read = async id => JSON.parse(await readFile(new URL(`../companions/${id}/design.json`, import.meta.url)));
const designs = Object.fromEntries(await Promise.all(BODIES.map(async id => [id, await read(id)])));
await loadAbilities(designs);

const SCREENS = {
  usual: { W: 1440, H: 900, ledge: { x1: 900, x2: 1300, y: 420 }, from: 200, to: 1000 },
  long: { W: 2560, H: 1440, ledge: { x1: 2100, x2: 2500, y: 600 }, from: 60, to: 2440 },
};

// Trips [{ id, from, to, how, at, stopAt }] from the floor to a surface (or the floor: to: ['floor', x]) on a
// pretend clock. onFrame(ms, companions, open) after every frame drawn, open(me) being its windows on screen.
async function play(trips, { W, H, ledge }, { s = 5, seed = 1, onFrame = () => {}, move = () => {} } = {}) {
  const random = Math.random, frames = [];
  let now = 100000;
  const t0 = now, surfaces = ledge ? [{ id: 'up', kind: 'edge', ownerId: 'app', weight: 1, ...ledge }] : [];
  Math.random = randomFrom(seed);
  useClock({ now: () => now, frame: cb => { frames.push(cb); }, later: () => {} });
  Object.assign(env, { S: s, W, H, MIN_S: 1, MAX_S: 10, unit: 1 });
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces, floor: { y: H - 6 }, occluders: [] }) });
  props.clear(); fx.clear();
  const floor = x => ({ ledge: FLOOR, dx: x, rest: 'stand' });
  const goal = to => { if (Array.isArray(to)) return floor(to[1]); const l = discoverLedges().find(q => q.id === 'up'); return { ledge: l, dx: to - l.geom().x1, rest: 'stand' }; };
  const all = trips.map(q => { const me = makeCompanion(designs[q.id], s); me.does = q.does; arrive(me, floor(q.from)); snapShape(me); return me; });
  cast.splice(0, cast.length, ...all);
  const draw = () => { env.ctx = new BoundsCanvas().getContext('2d'); drawStage(now); for (const me of all) drawCompanion(me, now); drawStageFront(now); fx.draw(now); };
  const open = me => [...props].filter(q => q.kind === 'skywindows' && q.owner === me && q.barAt != null && now >= q.barAt);
  const ended = trips.map(() => null), going = trips.map(() => false);
  let failed = null;
  try {
    draw();
    while (ended.includes(null) && now - t0 < 20000) {
      const t = now - t0;
      trips.forEach((q, i) => {
        if (!going[i] && t >= (q.at ?? 0)) {
          going[i] = true;
          travelTo(goal(q.to), startRun(all[i]), q.how).then(() => { ended[i] = now - t0 - (q.at ?? 0); }, e => { if (e instanceof Cancelled) ended[i] = 'cut'; else failed = e; });
        }
        if (q.stopAt != null && going[i] && ended[i] === null && t >= q.stopAt) all[i].gen++;
      });
      move(surfaces, t);
      now += 16; refreshWorld();
      for (const cb of frames.splice(0)) cb(now);
      await setImmediate();
      if (failed) throw failed;
      for (const me of all) { morph(me, now); const pt = me.anchor && !me.moving && spotPoint(me, me.anchor); if (pt) Object.assign(me, pt); }
      draw();
      onFrame(t, all, open);
    }
    assert.ok(!ended.includes(null), 'still running after 20 s');
    return { all, ended, left: [...props] };
  } finally {
    for (const me of all) me.gen++;
    for (const cb of frames.splice(0)) cb(now);
    await setImmediate();
    Math.random = random; useClock(null); props.clear(); fx.clear();
  }
}

// Where fn draws: [left, top, right, bottom], or null when it draws nothing. (At Infinity: a trail is gone by then.)
function boundsOf(fn) {
  const ctx = env.ctx, recorder = env.ctx = new BoundsCanvas().getContext('2d');
  fn(Infinity);
  env.ctx = ctx;
  return recorder.bounds[0] < recorder.bounds[2] ? recorder.bounds : null;
}
const shadowOf = me => [...props].find(q => q.kind === 'skyshadow' && q.owner === me);

// How much of a companion behind the desktop can be seen, 0..1: as the shadow that shows through the desktop, or
// else in one of its windows.
function showing(me, windows) {
  const shadow = shadowOf(me);
  if (!shadow?.behind) return 0;
  const whole = boundsOf(now => shadow.sail({ x: me.x, y: me.y, w: 1e4, h: 1e4, s: me.s }, now));
  const part = ([l, t, r, b]) => {
    const w = Math.min(r, whole[2]) - Math.max(l, whole[0]), h = Math.min(b, whole[3]) - Math.max(t, whole[1]);
    return w > 0 && h > 0 ? (w * h) / ((whole[2] - whole[0]) * (whole[3] - whole[1])) : 0;
  };
  if (boundsOf(shadow.draw)) return part([0, 0, env.W, env.H]);
  // (Through a window only if that really draws it.)
  const { sail } = shadow;
  let drawn = false;
  shadow.sail = (...args) => { drawn = true; sail(...args); };
  const through = windows.map(win => {
    drawn = false; boundsOf(() => win.draw(clockNow()));
    const { x, y, w, h } = openingOf(win, clockNow());
    return drawn ? part([x, y, x + w, y + h]) : 0;
  });
  shadow.sail = sail;
  return Math.max(0, ...through);
}
const clean = (me, left) => {
  assert.deepEqual(left.map(q => q.kind), []);
  const { alpha, rot, rotAround, jump, tint } = me;
  assert.deepEqual({ alpha, rot, rotAround, jump, tint }, { alpha: 1, rot: 0, rotAround: 'feet', jump: 0, tint: null });
};

for (const [name, screen] of Object.entries(SCREENS)) for (const s of [1, 5, 10]) test(`${name} way at size ${s}: at most four windows, something of it always shows, and it arrives`, async () => {
  for (const id of BODIES) {
    const seen = new Set();
    let most = 0, least = 1;
    const { all: [me], ended: [ms], left } = await play([{ id, from: screen.from, to: screen.to, how: 'skywindows' }], screen, { s, onFrame(t, [one], open) {
      for (const win of open(one)) seen.add(win);
      most = Math.max(most, open(one).length);
      if (one.alpha === 0) least = Math.min(least, showing(one, open(one)));
    } });
    assert.ok(seen.size >= 2 && most <= 4, `${id}: ${most} windows at once, ${seen.size} in all`);
    assert.ok(least > 0.25, `${id}: only ${least.toFixed(2)} of it on the screen`);
    assert.ok(ms > 2500 && ms <= 6000, `${id}: ${ms} ms`);
    assert.deepEqual([me.x, me.y, me.moving], [screen.to, screen.ledge.y, false], id);
    clean(me, left);
  }
});

test('a usual trip takes about four seconds', async () => {
  for (const id of BODIES) {
    const { ended: [ms] } = await play([{ id, from: 200, to: 1000, how: 'skywindows' }], SCREENS.usual);
    assert.ok(ms > 3300 && ms < 4700, `${id}: ${ms} ms`);
  }
});

test('behind the first and the last sill nothing of it shows below', async () => {
  for (const id of BODIES) {
    const { from, to, ledge } = SCREENS.usual, hidden = { first: 0, last: 0 };
    await play([{ id, from, to, how: 'skywindows' }], SCREENS.usual, { onFrame(t, [me]) {
      const at = me.alpha !== 0 ? null : me.x === from ? 'first' : me.x === to && me.y > ledge.y ? 'last' : null;
      if (!at) return;
      hidden[at]++;
      assert.equal(boundsOf(shadowOf(me).draw), null, `${id}: its legs show below the ${at} one, ${t} ms`);
    } });
    assert.ok(hidden.first > 3 && hidden.last > 3, `${id}: ${JSON.stringify(hidden)}`);
  }
});

test('cut short at any moment it leaves nothing behind', async () => {
  for (const id of ['clawd', 'koro']) for (let stopAt = 40; stopAt < 4600; stopAt += 190) {
    const { all: [me], ended: [end], left } = await play([{ id, from: 200, to: 1000, how: 'skywindows', stopAt }], SCREENS.usual);
    if (end !== 'cut') { assert.ok(stopAt > 3500); break; }
    clean(me, left);
  }
});

test('it arrives on a surface that moves meanwhile, and gets through one that goes away', async () => {
  const drift = (surfaces, t) => { if (t > 1000 && t < 3000) for (const l of surfaces) { l.x1 += 1; l.x2 += 1; l.y -= 1; } };
  const moved = await play([{ id: 'skeleton', from: 200, to: 1000, how: 'skywindows' }], SCREENS.usual, { move: drift });
  const pt = spotPoint(moved.all[0], moved.all[0].anchor);
  assert.ok(pt.x > 1100 && pt.y < 320);
  assert.deepEqual([moved.all[0].x, moved.all[0].y], [pt.x, pt.y]);
  clean(moved.all[0], moved.left);
  const lost = await play([{ id: 'skeleton', from: 200, to: 1000, how: 'skywindows' }], SCREENS.usual, { move: (surfaces, t) => { if (t > 1500) surfaces.length = 0; } });
  clean(lost.all[0], lost.left);
});

test('a line of text with one seat takes one of two, also while the first is behind the windows', async () => {
  const seat = { W: 1440, H: 900, ledge: { x1: 500, x2: 1000, y: 420, kind: 'text', at: 'x2' } };
  let behind = false;
  const { all: [one, other] } = await play([{ id: 'clawd', from: 200, to: 900, how: 'skywindows' }, { id: 'slime', from: 1200, to: 900, at: 1700, how: 'hop' }], seat,
    { s: 2, onFrame: (t, [me]) => { behind ||= t > 1650 && t < 1750 && me.alpha === 0; } });
  assert.ok(behind, 'the second one set off while the first was behind the windows');
  assert.equal(one.anchor?.ledge.id, 'up');
  assert.notEqual(other.anchor?.ledge.id, 'up');
});

test('one set down elsewhere since it was drawn last is as wide as before', async () => {
  const { all: [me] } = await play([{ id: 'clawd', from: 200, to: ['floor', 300], how: 'hop' }], SCREENS.usual);
  const near = { ledge: FLOOR, dx: 1000, rest: 'stand' };
  assert.ok(skyWindowsFit(me, near));
  arrive(me, { ledge: FLOOR, dx: 1240, rest: 'stand' });
  assert.ok(skyWindowsFit(me, near), 'there is room for the windows between 1240 and 1000');
});

test('too close for two windows it hops', async () => {
  let windows = 0;
  const { all: [me], left } = await play([{ id: 'koro', from: 600, to: ['floor', 690], how: 'skywindows' }], SCREENS.usual, { onFrame: (t, [one], open) => { windows += open(one).length; } });
  assert.equal(windows, 0);
  assert.equal(me.x, 690);
  clean(me, left);
});

test('while someone is at it, another picks another way, unless it has none', async () => {
  // (One that a person made: those have the general ways beside their own.)
  const id = 'my-robin0000001', only = { todosteps: false, skywindows: true }, both = { ...only, jetpack: true };
  designs[id] = { ...designs.clawd, id };
  const picks = async (does, seed) => {
    let used = false;
    await play([{ id: 'clawd', from: 150, to: 1200, how: 'skywindows' }, { id, does, from: 700, to: 950, at: 900, stopAt: 1700 }], SCREENS.usual,
      { seed, onFrame: (t, [, other], open) => { used ||= open(other).length > 0; } });
    return used;
  };
  for (let seed = 1; seed <= 8; seed++) assert.equal(await picks(both, seed), false, `seed ${seed}`);
  assert.equal(await picks(only, 1), true);
});

test('Foldi has them as a way of its own: it goes by them, and by its other way while somebody else\'s are open', async () => {
  designs.explorer = await read('explorer');
  await loadAbilities(designs);
  const goes = async (seed, others) => {
    let used = false;
    const trip = { id: 'explorer', from: 200, to: 1000, at: others ? 900 : 0 };
    const { all, left } = await play(others ? [trip, { id: 'clawd', from: 700, to: ['floor', 60], how: 'skywindows' }] : [trip], SCREENS.usual,
      { seed, onFrame: (t, [me], open) => { used ||= open(me).length > 0; } });
    assert.equal(all[0].x, 1000);
    clean(all[0], left);
    return used;
  };
  const alone = [], beside = [];
  for (let seed = 1; seed <= 12; seed++) { alone.push(await goes(seed, false)); beside.push(await goes(seed, true)); }
  assert.ok(alone.includes(true) && alone.includes(false), 'now and then by either');
  assert.ok(!beside.includes(true), 'never two rows of windows');
});
