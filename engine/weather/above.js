// A small snowfall above a companion that was asked to play in the snow (Show me), where too little of it lies yet: flakes of its own, about two bodies wide, on top of
// what falls everywhere. Each brings some of the snow that soon lies there. It goes on as long as that run does (`g`), or until it is asked for again where that one is then. Two that wait for the same thing have one each. The numbers are `above` in snow.js.
import { clamp, isCurrent } from '../core.js';
import { createFlakes, startFlakes, stopFlakes, endFlakes, stepFlakes, drawLying, drawNear } from './flakes.js';

export function createAbove(kind) {
  const { above: { bodies, least, brings, many, fades, ...more } } = kind;
  let all = [];                                            // { run: for whom, set: its flakes, x, near: around where, and how far from there that one still stands in it }
  const falls = ({ set }) => set.falling > 0;
  return {
    falling: () => all.some(falls),
    count: () => all.reduce((sum, { set }) => sum + set.falling, 0),
    // `flaky`: how flakes are at the moment, here or with less motion.
    begin(g, flaky, field, now) {
      if (!isCurrent(g)) return;
      const { me } = g, { S, W, H } = field, was = all.find(({ run, set }) => run === g && set.on);
      if (was && Math.abs(me.x - was.x) < was.near) return;
      if (was) stopFlakes(was.set, now, 0, fades);         // (it has gone somewhere else)
      const wide = Math.max(least * S, bodies * me.shape.bw * me.s), from = clamp(me.x - wide / 2, 0, W - 1), to = clamp(me.x + wide / 2, from + 1, W), n = many[flaky === kind ? 0 : 1];
      const its = { ...flaky, flakes: { ...flaky.flakes, ...more } }, { sizes, pace: [slow, fast] } = its.flakes, speed = sizes.reduce((sum, one) => sum + one.share * one.speed, 0) * (slow + fast) / 2;
      // (So much for each column in a second, by all that come down in it.)
      const set = createFlakes(its, S, W, H, 0, { n, from, wide: to - from, units: brings * (to - from) / S * (H / S + 2) / speed / n });
      startFlakes(set, 0, true, field, Math.floor(now));
      all.push({ run: g, set, x: me.x, near: wide / 4 });
    },
    step(field, windows, dt, now, sky, on) {
      for (const { run, set } of all) {
        if (set.on && !(on && isCurrent(run))) stopFlakes(set, now, 0, fades);
        stepFlakes(set, field, windows, dt, now, sky);
      }
      if (all.some(({ set }) => !set.on && !set.falling)) all = all.filter(({ set }) => set.on || set.falling);      // (no new list in every frame)
    },
    end() { if (!all.length) return; for (const { set } of all) endFlakes(set); all = []; },
    drawLying() { for (const one of all) if (falls(one)) drawLying(one.set); },
    drawNear() { for (const one of all) if (falls(one)) drawNear(one.set); },
  };
}
