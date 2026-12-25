// A small snowfall above one companion that was asked to play in the snow (Show me), where too little of it lies yet: flakes of its own, about two bodies wide, on top of
// what falls everywhere. Each brings some of the snow that soon lies there. It goes on as long as that run does (`g`). The numbers are `above` in snow.js.
import { clamp, isCurrent } from '../core.js';
import { createFlakes, startFlakes, stopFlakes, endFlakes, stepFlakes, drawLying, drawNear } from './flakes.js';

export function createAbove(kind) {
  const { above: { bodies, least, brings, many, fades, ...more } } = kind;
  let run = null, set = null;
  return {
    falling: () => set !== null && set.falling > 0,
    count: () => set?.falling ?? 0,
    // `flaky`: how flakes are at the moment, here or with less motion.
    begin(g, flaky, field, now) {
      if (run === g || !isCurrent(g)) return;
      const { me } = g, { S, W, H } = field, wide = Math.max(least * S, bodies * me.shape.bw * me.s), from = clamp(me.x - wide / 2, 0, W - 1), to = clamp(me.x + wide / 2, from + 1, W), n = many[flaky === kind ? 0 : 1];
      const its = { ...flaky, flakes: { ...flaky.flakes, ...more } }, { sizes, pace: [slow, fast] } = its.flakes, speed = sizes.reduce((sum, one) => sum + one.share * one.speed, 0) * (slow + fast) / 2;
      run = g;
      // (So much for each column in a second, by all that come down in it.)
      set = createFlakes(its, S, W, H, 0, { n, from, wide: to - from, units: brings * (to - from) / S * (H / S + 2) / speed / n });
      startFlakes(set, 0, true, field, Math.floor(now));
    },
    step(field, windows, dt, now, sky, on) {
      if (!set) return;
      if (set.on && !(on && isCurrent(run))) stopFlakes(set, now, 0, fades);
      stepFlakes(set, field, windows, dt, now, sky);
      if (!set.on && !set.falling) this.end();
    },
    end() { if (set) endFlakes(set); run = set = null; },
    drawLying() { if (set !== null && set.falling > 0) drawLying(set); },
    drawNear() { if (set !== null && set.falling > 0) drawNear(set); },
  };
}
