// The real runtime in Node (tools/live-runtime.mjs) with a weather that is only what hits companions: the real rules and reactions of
// engine/weather/hits.js, bury.js and throwback.js, through the runtime's own `strike`, and a ball and snow of the test's own.
//   const w = await snowy({ ids: ['bit'], surfaces: [SHELF] });
//   w.throwAt('bit', 2);                       a small one from the left ({ dir: -1 }: from the right); 'stop' or 'through'. ({ thrown: true }: by the person; { from }: by that companion, with what it does at last, `back`)
//   w.rollAt('bit', 13);                       the real ball, thrown by a person, rolls at it from the left along what it's on
//   w.drop('bit', [4, 4, 4]);                  lumps of so many units that come down on it
//   w.holdsOut('bit', 500, 380, 5);            the real ball, held out at x, y, so many units large, until the next one
//   await w.live.step(30); ... await w.live.stop();
import { startLive, design } from '../live-runtime.mjs';

const { env, wait } = await import('../../engine/core.js');
const { SNOW_WEATHER } = await import('../../engine/weather/snow.js');
const { createHits } = await import('../../engine/weather/hits.js');
const { createBury } = await import('../../engine/weather/bury.js');
const { createField } = await import('../../engine/weather/field.js');
const { createBall } = await import('../../engine/weather/ball.js');
const { createOffers } = await import('../../engine/weather/offers.js');
const { createThrowBack } = await import('../../engine/weather/throwback.js');
const { createClumps, drop, stepClumps } = await import('../../engine/weather/clumps.js');
const { arrive } = await import('../../engine/travel.js');
const { snapShape } = await import('../../engine/companion.js');
const { discoverLedges, discoverUndersides } = await import('../../engine/world.js');

export const { leftOn } = await import('./left-on.mjs');
export const SHELF = { id: 'shelf', kind: 'edge', x1: 100, x2: 900, y: 400 };
export const MIDDLE = SNOW_WEATHER.hits.middle;

// `log`: what became of each reaction, in order ('begins', 'over' or 'stops' when it was ended, 'put back'). `backs`: how often somebody may have thrown one back. `met`: what the real ball said of itself to whoever it met. busy = true: everybody has something to do with others. host: what the runtime hands the weather.
export async function snowy({ ids = ['bit'], on = ids, surfaces = [], alive = false, options = {}, ...world } = {}) {
  const w = { log: [], landed: [], met: [], falls: null, reactions: 0, backs: 0, busy: false }, kind = SNOW_WEATHER;
  const weather = { createWeather(given) {
    w.host = given;
    const strike = (me, it) => given.strike(me, { ...it,
      async start(g, contact) {
        w.log.push('begins'); w.reactions++;
        let done = false;
        try { await it.start(g, contact); done = true; } finally { w.log.push(done ? 'over' : 'stops'); }
      },
      restore(who) { w.log.push('put back'); it.restore?.(who); } });
    // (The ball is there for whoever throws one back.)
    let last = null;
    const { cast } = given, upToNow = () => {}, field = createField(kind, env.S, env.W, env.H, 0);
    w.hits = createHits({ kind, host: { ...given, strike, hittable: (me, at) => (w.busy ? 'busy' : given.hittable(me, at)) }, back: g => { w.backs++; return back.throwsBack(g); } });
    const ball = createBall({ kind, things: given.things, cast, hit: (me, it) => { w.met.push(it); return w.hits.hit(me, it); }, upToNow });
    const back = createThrowBack({ kind, ball, offers: createOffers({ kind, ball, cast, idle: given.idle, hint: () => false }), resting: given.resting });
    w.ball = () => ball.now();
    w.puts = (x, y, r, way) => { ball.clear(); ball.step(last, field); ball.offer({ at: () => ({ x, y }), r }); Object.assign(ball.now(), { offer: null, state: 'rolling', let: 'thrown', met: new Set(), ...way }); };
    w.holdsOut = (id, x, y, r) => { ball.clear(); ball.step(last, field); const me = w.me(id); ball.offer({ g: { me, n: me.gen }, at: () => ({ x, y }), r, ready: true }); };
    w.clumps = createClumps(kind);
    const bury = createBury({ kind, cast: given.cast, hits: w.hits });
    return { set() {}, drawBehind() {}, drawFeet() {}, drawFront: ball.draw, destroy() {}, over: () => true, level: () => 'active',
      step(now) {
        ball.step(now, field);
        w.before?.(); w.before = null;                      // (the test's ball comes first)
        w.landed.push(...bury.step(w.clumps, stepClumps(w.clumps, env.S, env.H, last === null ? 0 : now - last)));
        last = now;
      } };
  } };
  const live = w.live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), weather: async () => weather, surfaces, ...world,
    options: { companions: on, alive, gatherings: 'never', ...options } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(20);
  await live.until(() => live.cast.every(me => me.idle));      // (some still come down from where they were put)
  w.me = id => live.all[id];
  // At rest on a surface ('floor' or its id), x pixels from the left.
  w.place = (id, on, x, rest = 'stand') => {
    const me = w.me(id), ledge = discoverLedges().find(l => l.id === on);
    arrive(me, { ledge, dx: x - ledge.geom().x1, rest }); snapShape(me);
    return me;
  };
  // Hanging by its feet under the world's first underside, in the middle of it (a run of its own that goes on).
  w.hang = (id, sleeps = false) => {
    const me = w.me(id), [ledge] = discoverUndersides(), q = ledge.geom();
    live.runtime.commands.run(me, async g => { Object.assign(me, { anchor: { ledge, dx: (q.x2 - q.x1) / 2, rest: 'hang' }, x: (q.x1 + q.x2) / 2, y: q.y, sleeping: sleeps, rot: Math.PI }); for (;;) await wait(1000, g); });
    return me;
  };
  // Asleep where it is, the same way.
  w.sleep = id => { const me = w.me(id); live.runtime.commands.run(me, async g => { me.sleeping = true; me.pose.eyes = 'sleep'; for (;;) await wait(1000, g); }); return me; };
  // Let go of at x, y, until it has fallen `far` pixels.
  w.letGo = async (id, x, y, far = 60) => {
    const me = w.me(id);
    live.runtime.commands.hold(id, { x, y, pointerId: 1 });
    await live.step(3);
    live.input({ type: 'up', x, y, pointerId: 1 });
    if (!await live.until(() => !me.held && me.moving && me.y >= y + far, 60)) throw new Error(`${id} doesn't fall`);
    return me;
  };
  // A ball `size` of its pixels thick flies against its side, half way up. dir: to which side it flies.
  w.throwAt = (id, size, { dir = 1, vx = 400 * dir, vy = 60, from = null, thrown = !!from, back = null } = {}) => {
    const me = w.me(id), b = me.bbox;
    return w.hits.hit(me, { x: dir > 0 ? b.l : b.r, y: (b.t + b.b) / 2, r: size * me.s / env.S, vx, vy, thrown, ...(from && { from, back }) });
  };
  // The ball itself, `size` of its pixels large, rolls towards it from so far beside it (pixels) and so fast (units a second).
  w.rollAt = (id, size, { dir = 1, from = 60, speed = 260 } = {}) => {
    const me = w.me(id), r = size * me.s / env.S, R = r * env.S, { l, r: right } = me.bbox;
    w.puts((dir > 0 ? l - from - R : right + from + R), me.y - R, r, { vx: dir * speed * env.S });
  };
  // Lumps from `up` units above its head, `apart` units from one to the next, around its middle.
  w.drop = (id, units, { up = 12, apart = 2 } = {}) => {
    const me = w.me(id), { b, t } = me.bbox;
    const lumps = units.map((n, i) => ({ x: me.x + (i - (units.length - 1) / 2) * apart * env.S, y: t - up * env.S, units: n, got: 0, to: null, toY: Math.max(b, me.y) }));
    drop(w.clumps, lumps, env.S);
    return lumps;
  };
  return w;
}
