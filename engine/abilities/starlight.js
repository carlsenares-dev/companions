// Starlight, for Athena's moves: the colors of her divine light, a falling star, sparkles and a
// shining trail. Not an ability itself.
//
// In Homer she darts down from Olympus "like a star that the son of Cronus sends as a sign, bright,
// and many sparks fly from it" (Iliad 4.75). The colors come from letters I, Q, A and C (white-hot,
// pale, main, deep) in the colors of the outfit she wears (its own skin's "colors") or her palette,
// so each outfit shines its own way (the Parthenos gold); without them it's silver-blue starlight.

import { env, rand, pick } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';

const LETTERS = ['I', 'Q', 'A', 'C'], PLAIN = ['#FFFFFF', '#E3EEFF', '#9CC6FF', '#4E7FE0'];
// Her light: [white-hot, pale, main, deep].
export const starlightOf = me => LETTERS.map((k, i) => letterColor(me, k) || PLAIN[i]);

// A few sparkles around (x, y), up to `r` of her pixels away: little squares and stars.
export function sparkle(me, x, y, n = 6, r = 4, colors = starlightOf(me)) {
  const s = me.s;
  for (let k = 0; k < n; k++) {
    const px = x + rand(-r, r) * s, py = y + rand(-r, r) * s;
    if (k % 3 === 0) fx.star(px, py, rand(300, 520));
    else fx.emit({ kind: 'square', x: px, y: py, vx: rand(-3, 3) * s, vy: rand(-5, 1) * s, life: rand(280, 520), size: rand(0.4, 0.8), color: pick(colors), shrink: true, fade: 0.95 });
  }
}

// One mote of a shining trail at (x, y), drifting a little and fading.
export function mote(me, x, y, colors = starlightOf(me)) {
  const s = me.s;
  fx.emit({ kind: 'square', x: x + rand(-1, 1) * s, y: y + rand(-1, 1) * s, vx: rand(-2, 2) * s, vy: rand(-2, 2) * s, life: rand(300, 600), size: rand(0.4, 0.9), color: pick(colors), shrink: true, fade: 0.9 });
}

// A star of light, drawn in front of everyone: a bright middle with four long rays, `size` of her
// pixels from the middle to a ray's tip, and four short ones between them, twinkling. Move it
// with x and y, grow it with size, fade it with alpha.
export function starProp(me, { x = 0, y = 0, size = 3, shimmer = 0.15 } = {}) {
  const colors = starlightOf(me);
  const prop = { kind: 'star', owner: me, x, y, size, alpha: 1 };
  prop.drawFront = now => {
    const ctx = env.ctx, s = me.s, X = Math.round(prop.x), Y = Math.round(prop.y);
    const n = Math.max(1, Math.round(prop.size * (1 + shimmer * Math.sin(now / 60))));
    const dot = (c, r, col) => { ctx.fillStyle = col; ctx.fillRect(X + Math.round((c - 0.5) * s), Y + Math.round((r - 0.5) * s), s, s); };
    // Its long rays, fading out toward their tips, then the short ones.
    for (let k = n; k >= 1; k--) {
      const col = colors[Math.min(3, Math.ceil((k / n) * 3))];
      dot(k, 0, col); dot(-k, 0, col); dot(0, k, col); dot(0, -k, col);
    }
    for (let k = Math.floor(n / 2); k >= 1; k--) for (const [c, r] of [[k, k], [k, -k], [-k, k], [-k, -k]]) dot(c, r, colors[k === 1 ? 1 : 2]);
    dot(0, 0, colors[0]);
  };
  props.add(prop);
  return prop;
}
