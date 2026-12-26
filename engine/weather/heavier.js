// What a big snowfall (showers.js) has more of than any other: a second set of flakes on top of the ordinary ones, large and fast ones, and gusts of wind
// that go through all of them. How much of it there is, its `share`, is how strongly those are drawn: the ordinary flakes stay as they are, and nothing is made anew
// when it swells or drops. (One takes a quarter of a minute to come down, so that a number of them that changed would show much too late.)
// For a moment any snowfall can have them, without the gusts: when somebody asks for more snow (`thicker` in helpings.js).
import { clamp } from '../core.js';
import { createFlakes, startFlakes, stopFlakes, endFlakes, stepFlakes, drawFar, drawLying, drawNear } from './flakes.js';
import { lotsOf } from './field.js';
import { gustAt } from './showers.js';

// `kind`: the weather; `calmer`: that with less motion.
export function createHeavier(kind, calmer) {
  const { showers: { builds }, landing, heavier: { gives, ...more } } = kind;
  const plain = { ...kind, flakes: { ...kind.flakes, ...more } }, calm = { ...calmer, flakes: { ...plain.flakes, ...kind.calmer, ...kind.heavierCalm } };
  let first = null, set = null, share = 0, shown = 0, light = null;   // first: the ordinary flakes these belong to; share: how much of a big snowfall there is, and `shown`: how strongly these are drawn; light: the snowfall that goes on without these
  return {
    count: () => set?.falling ?? 0,
    falling: () => set !== null && set.falling > 0,
    // The frames take too long: whether it can do without these for the rest of that snowfall. They are gone within `gives` then.
    spares(began) { if (!set?.on || light === began) return false; light = began; return true; },
    leaves: began => light === began && shown > 0,
    stop(now, after, fades) { if (set) stopFlakes(set, now, after, fades); },
    end() { share = shown = 0; if (set) endFlakes(set); },
    // `dt` ms further, with the ordinary flakes. `strength`: what there should be of it now, which it follows slowly, but where they begin all over the page at once
    // (`whole`). `thick`: so strongly they are there at least, from this moment on. What the gusts add to the wind for both sets.
    step(flakes, strength, thick, whole, began, field, windows, dt, now, wall, sky) {
      if (first !== flakes) { first = flakes; set = null; share = shown = 0; }
      const goes = light === began, goal = goes ? 0 : strength, by = dt / (goes ? gives : builds);
      // (Nearly always there is none of it: then nothing is written down, since a number that is made in every frame has to be cleaned up.)
      if (goal > 0 || share > 0) share = whole ? goal : share + clamp(goal - share, -by, by);
      if (share > 0 || shown > 0 || thick > 0) shown = goes ? Math.max(share, shown - by) : Math.max(share, thick);
      if (shown <= 0) { if (set && (set.on || set.falling)) endFlakes(set); return 0; }
      if (flakes.on && !set?.on) {
        set ??= createFlakes(flakes.kind === kind ? plain : calm, flakes.S, flakes.W, flakes.H, landing.more * lotsOf(kind, flakes.S, flakes.W));
        startFlakes(set, 0, whole || thick > 0, field, flakes.seed + 1, thick > 0 ? 1 : flakes.comes);
        set.wind = flakes.wind;
      }
      if (!set) return 0;
      set.share = shown;
      const blows = share * gustAt(wall, flakes.wind) * flakes.kind.flakes.blown;
      stepFlakes(set, field, windows, dt, now, sky, blows);
      return blows;
    },
    drawFar() { if (set !== null && set.falling > 0) drawFar(set); },
    drawLying() { if (set !== null && set.falling > 0) drawLying(set); },
    drawNear() { if (set !== null && set.falling > 0) drawNear(set); },
  };
}
