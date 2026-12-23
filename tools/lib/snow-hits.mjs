// The real runtime in Node (tools/live-runtime.mjs) with a weather that is only what hits companions: the real rules and reactions of
// engine/weather/hits.js and bury.js, through the runtime's own `strike`, and a ball and snow of the test's own.
//   const w = await snowy({ ids: ['bit'], surfaces: [SHELF] });
//   w.throwAt('bit', 2);                       a small one from the left ({ dir: -1 }: from the right); 'stop' or 'through'
//   w.drop('bit', [4, 4, 4]);                  lumps of so many units that come down on it
//   await w.live.step(30); ... await w.live.stop();
import { startLive, design } from '../live-runtime.mjs';

const { env } = await import('../../engine/core.js');
const { SNOW_WEATHER } = await import('../../engine/weather/snow.js');
const { createHits } = await import('../../engine/weather/hits.js');
const { createBury } = await import('../../engine/weather/bury.js');
const { createClumps, drop, stepClumps } = await import('../../engine/weather/clumps.js');
const { arrive } = await import('../../engine/travel.js');
const { snapShape } = await import('../../engine/companion.js');
const { discoverLedges } = await import('../../engine/world.js');

export const SHELF = { id: 'shelf', kind: 'edge', x1: 100, x2: 900, y: 400 };
export const MIDDLE = SNOW_WEATHER.hits.middle;

// `log`: what became of each reaction, in order ('begins', 'over' or 'stops' when it was ended, 'put back'). host: what the runtime hands the weather.
export async function snowy({ ids = ['bit'], on = ids, surfaces = [], alive = false, options = {}, ...world } = {}) {
  const w = { log: [], landed: [], falls: null, reactions: 0 }, kind = SNOW_WEATHER;
  const weather = { createWeather(given) {
    w.host = given;
    const strike = (me, it) => given.strike(me, { ...it,
      async start(g, contact) {
        w.log.push('begins'); w.reactions++;
        let done = false;
        try { await it.start(g, contact); done = true; } finally { w.log.push(done ? 'over' : 'stops'); }
      },
      restore(who) { w.log.push('put back'); it.restore?.(who); } });
    w.hits = createHits({ kind, host: { ...given, strike } });
    w.clumps = createClumps(kind);
    const bury = createBury({ kind, cast: given.cast, hits: w.hits });
    let last = null;
    return { set() {}, drawBehind() {}, drawFeet() {}, drawFront() {}, destroy() {}, over: () => true, level: () => 'active',
      step(now) {
        w.before?.(); w.before = null;                      // (the ball comes first)
        w.landed.push(...bury.step(w.clumps, stepClumps(w.clumps, env.S, env.H, last === null ? 0 : now - last)));
        last = now;
      } };
  } };
  const live = w.live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), weather: async () => weather, surfaces, ...world,
    options: { companions: on, alive, gatherings: 'never', ...options } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(20);
  w.me = id => live.all[id];
  // At rest on a surface ('floor' or its id), x pixels from the left.
  w.place = (id, on, x, rest = 'stand') => {
    const me = w.me(id), ledge = discoverLedges().find(l => l.id === on);
    arrive(me, { ledge, dx: x - ledge.geom().x1, rest }); snapShape(me);
    return me;
  };
  // A ball `size` of its pixels thick flies against its side, half way up. dir: to which side it flies.
  w.throwAt = (id, size, { dir = 1, vx = 400 * dir, vy = 60 } = {}) => {
    const me = w.me(id), b = me.bbox;
    return w.hits.hit(me, { x: dir > 0 ? b.l : b.r, y: (b.t + b.b) / 2, r: size * me.s / env.S, vx, vy });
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
