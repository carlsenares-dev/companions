// Drawing a constellation (Spark): it rises a little, looks up, and touches stars into the air above
// it one by one, each twinkling on with a glint off its own top point, while a faint dotted line
// draws itself from the last star to the new one. The picture they make is one of a few (a heart,
// a cat, a crown, a fish, the Big Dipper, and Bit, the app's little pixel, eyes and all); when it's
// done it shimmers, the little star beams at it, and the stars go out one by one.

import { env, wait, animate, clamp, chance, hash } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { starlightOf } from './starlight.js';
import { pointsOf } from './twinkle.js';
import { painted } from './anybody.js';

// The pictures: stars at [col, row] (its pixels) and the lines between them (indexes).
const loop = n => Array.from({ length: n }, (_, i) => [i, (i + 1) % n]);
const PICTURES = {
  heart: { stars: [[7, 3], [4, 0], [0, 2], [1, 6], [7, 11], [13, 6], [14, 2], [10, 0]], lines: loop(8) },
  cat: { stars: [[1, 0], [4, 4], [10, 4], [13, 0], [14, 7], [7, 11], [0, 7]], lines: loop(7) },
  crown: { stars: [[0, 10], [0, 2], [4, 6], [7, 0], [10, 6], [14, 2], [14, 10]], lines: loop(7) },
  fish: { stars: [[0, 2], [4, 6], [9, 2], [15, 6], [9, 10], [0, 10]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1], [1, 5], [5, 0]] },
  dipper: { stars: [[0, 1], [4, 0], [8, 2], [11, 5], [11, 10], [17, 10], [17, 4]], lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]] },
  bit: { stars: [[1, 1], [13, 1], [13, 11], [1, 11], [5, 5], [9, 5]], lines: loop(4) },
};
const EACH = 420;                // ms between one star and the next
const LINE = 260;                // ms a line takes to draw itself to the new star

// The picture in the air, drawn behind everyone: `shown` stars so far (the newest one's line `grow`
// of the way there), each a little twinkling cross, all at `alpha`; `out` stars gone out (from the first).
export function skyProp(me, pic, at, light, steady = false) {
  const prop = { kind: 'constellation', owner: me, shown: 0, grow: 0, out: 0, alpha: 1, shimmer: 0 };
  prop.draw = now => {
    const ctx = env.ctx, s = me.s, base = ctx.globalAlpha, o = at();
    const px = (c, r, color, a) => { ctx.globalAlpha = base * (steady ? 1 : prop.alpha) * a; ctx.fillStyle = color; ctx.fillRect(Math.round(o.x + c * s), Math.round(o.y + r * s), s, s); };
    const lit = i => i < prop.shown && i >= prop.out;
    // The lines between lit stars, dotted, every other pixel; one to the newest star draws itself there.
    const fresh = prop.shown - 1;
    for (const [a, b] of pic.lines) {
      if (!lit(a) || !lit(b)) continue;
      const [i, j] = a === fresh ? [b, a] : [a, b], grow = j === fresh ? prop.grow : 1;
      const [c0, r0] = pic.stars[i], [c1, r1] = pic.stars[j], n = Math.max(Math.abs(c1 - c0), Math.abs(r1 - r0));
      for (let k = 1; k < n * (steady ? 1 : grow); k++) {
        if (!steady && k % 2) continue;
        px(Math.round(c0 + (c1 - c0) * k / n), Math.round(r0 + (r1 - r0) * k / n), light[3], steady ? 0.8 * clamp(2 * grow - k / n, 0, 1) : 0.5 + 0.3 * prop.shimmer);
      }
    }
    // The stars: a white-hot middle with four short rays that twinkle, in its deeper light so they
    // show over a light window too.
    pic.stars.forEach(([c, r], i) => {
      if (!lit(i)) return;
      const alpha = steady && i === fresh ? prop.grow : 1;
      const tw = steady || Math.sin(now / 180 + hash(i, 7, 3) * 9) > -0.2 || prop.shimmer > 0.5;
      px(c, r, light[0], alpha);
      if (tw) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) px(c + dc, r + dr, light[2], 0.9 * alpha);
    });
    ctx.globalAlpha = base;
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Draws stars',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    // (Somebody painted draws no Bit: it's the one picture that isn't known without its name.)
    const names = Object.keys(PICTURES).filter(n => n !== me.lastPicture && !(n === 'bit' && painted(me))), name = names[Math.floor(Math.random() * names.length)];
    me.lastPicture = name;
    const pic = PICTURES[name], W = Math.max(...pic.stars.map(q => q[0])) + 1, H = Math.max(...pic.stars.map(q => q[1])) + 1;
    // Above it, on screen.
    const top = me.bbox ? me.bbox.t : me.y - 20 * s;
    const x0 = clamp(me.x - (W / 2) * s, 2 * s, env.W - (W + 2) * s), y0 = clamp(top - (H + 6) * s, 2 * s, env.H);
    const light = starlightOf(me), sky = skyProp(me, pic, () => ({ x: x0, y: y0 }), light);
    try {
      // Up a little, looking up.
      p.eyes = 'up';
      await animate(400, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t / 2); });
      for (let i = 0; i < pic.stars.length; i++) {
        // A glint off its top point, and the next star twinkles on.
        pulse(me, 'stretch');
        const [tip] = pointsOf(me);
        fx.star(tip.x, tip.y - s, 300);
        sky.shown = i + 1; sky.grow = 0;
        const [c, r] = pic.stars[i];
        fx.star(x0 + (c + 0.5) * s, y0 + (r + 0.5) * s, 420);
        await animate(LINE, g, t => { sky.grow = t; });
        await wait(EACH - LINE, g);
      }
      // Done: it shimmers, and the little star beams at it.
      p.eyes = 'closed';
      await animate(900, g, t => { sky.shimmer = Math.sin(Math.PI * t); });
      p.eyes = 'up';
      await wait(500, g);
      // The stars go out one by one, and it floats back down.
      for (let i = 0; i < pic.stars.length; i++) {
        sky.out = i + 1;
        if (chance(0.5)) { const [c, r] = pic.stars[i]; fx.star(x0 + (c + 0.5) * s, y0 + (r + 0.5) * s, 260); }
        await wait(140, g);
      }
      await animate(350, g, t => { me.jump = 2 * s * (1 - t); });
    } finally {
      props.delete(sky);
      me.jump = 0;
      p.eyes = 'center';
    }
  },
};
