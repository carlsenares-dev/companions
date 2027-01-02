// Sunlight, for Bastet's moves: her gold (the colors of the outfit she wears), the sun disk of Ra
// with its glow, a warm shaft of sunlight with dust drifting in it, and golden motes. Not an
// ability itself.
//
// The colors come from letters Y, G, g and R (shine, gold, deep gold and the red of the sun) in the
// colors of the outfit she wears (its own skin's "colors") or her palette, so each outfit shines its
// own way (the golden statue's pale gold, Sekhmet's red sun); without them it's plain gold.

import { env, rand, pick, hash } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';
import { motes as drift } from './moonlight.js';

const LETTERS = ['Y', 'G', 'g', 'R'], PLAIN = ['#FFF2B0', '#FFD23F', '#C8901A', '#E0582E'];
// Her sunlight: [white, shine, gold, deep gold, sun red].
export const sunOf = me => ['#FFFFFF', ...LETTERS.map((k, i) => letterColor(me, k) || PLAIN[i])];

// Golden motes around (x, y), drifting up and fading (moonlight.js's motes, in her gold).
export const motes = (me, x, y, opts) => drift(me, x, y, sunOf(me), opts);

// The sun disk, r of her pixels across the middle, around (0, 0): white-hot in the middle, gold,
// and a rim of the sun's red, as pixels [col, row, color].
export function diskPx(r, sun) {
  const px = [], R = Math.ceil(r);
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y) / (r + 0.01);
    if (d <= 1.05) px.push([x, y, d < 0.35 ? sun[0] : d < 0.65 ? sun[1] : d < 0.85 ? sun[2] : sun[4]]);
  }
  return px;
}

// The sun's glow: a ring of short rays round a disk of radius r at (x, y) on screen, turning
// slowly, `k` (0..1) as long as they get, twinkling. Drawn by whoever calls it, in its own frame.
export function rays(me, x, y, r, k, sun, now) {
  const ctx = env.ctx, s = me.s, X = Math.round(x), Y = Math.round(y);
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2 + now / 2400, n = Math.round(k * (a % 2 ? 2 : 4));
    for (let d = 1; d <= n; d++) {
      if (hash(a, d, Math.floor(now / 90)) < 0.15) continue;
      ctx.fillStyle = sun[Math.min(4, 1 + d)];
      ctx.fillRect(X + Math.round(Math.cos(ang) * (r + d + 0.5) * s - s / 2), Y + Math.round(Math.sin(ang) * (r + d + 0.5) * s - s / 2), s, s);
    }
  }
}

// A warm shaft of sunlight slanting down onto her (where `at()` says, read every frame), w of her
// pixels wide where it lands, fading out above her as if from a high window; dust drifts in it.
// Drawn behind everyone; `alpha` (0..1) fades it in and out. Take it away with props.delete.
const BEAM = 46;                 // how far up it reaches, her pixels
export function sunbeam(me, at, { w = 18, patch = 0 } = {}) {
  const sun = sunOf(me);
  const prop = { kind: 'sunbeam', owner: me, alpha: 0, w, dust: [] };
  prop.draw = now => {
    const ctx = env.ctx, s = me.s, q = at(), a = prop.alpha;
    if (a <= 0) return;
    if (patch) {
      ctx.save();
      for (let r = 0; r < patch; r++) {
        const k = 1 - r / patch, half = Math.floor(prop.w / 2 * (0.65 + 0.35 * k));
        ctx.globalAlpha = a * 0.75 * k;
        ctx.fillStyle = r === 0 ? sun[3] : sun[1];
        ctx.fillRect(Math.round(q.x) - half * s, Math.round(q.y) - (r + 1) * s, 2 * half * s, s);
      }
      ctx.restore();
      return;
    }
    const half = (prop.w / 2) * s, top = q.y - BEAM * s, lean = BEAM * s * 0.45;   // it comes in from the upper left
    ctx.save();
    const fade = ctx.createLinearGradient(0, top, 0, q.y);
    fade.addColorStop(0, /^#[0-9A-Fa-f]{6}$/.test(sun[1]) ? sun[1] + '00' : 'rgba(255, 240, 180, 0)');
    fade.addColorStop(0.6, sun[1]);
    for (const [k, alpha] of [[1, 0.13], [0.7, 0.15], [0.4, 0.17]]) {          // softer at its edges
      ctx.globalAlpha = a * alpha;
      ctx.fillStyle = fade;
      ctx.beginPath();
      ctx.moveTo(q.x - lean - half * k * 0.8, top); ctx.lineTo(q.x - lean + half * k * 0.8, top);
      ctx.lineTo(q.x + half * k, q.y); ctx.lineTo(q.x - half * k, q.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = sun[1];
    // A warm pool of light where it lands.
    ctx.globalAlpha = a * 0.22;
    ctx.fillRect(Math.round(q.x - half), Math.round(q.y - s), Math.round(2 * half), s);
    // Dust in the light, drifting slowly down and across, glinting.
    if (prop.dust.length < 7 && Math.random() < 0.06) prop.dust.push({ u: rand(0, 1), v: rand(-0.4, 0.4), born: now, life: rand(2600, 4200) });
    prop.dust = prop.dust.filter(m => now - m.born < m.life);
    const u = Math.max(1, Math.round(s * 0.5));
    for (const m of prop.dust) {
      const t = (now - m.born) / m.life, k = 0.35 + 0.6 * t;                    // how far down the beam it has drifted
      const x = q.x - lean * (1 - k) + m.v * half * k + Math.sin(now / 700 + m.u * 9) * s;
      ctx.globalAlpha = a * Math.sin(Math.PI * t) * 0.9;
      ctx.fillStyle = hash(Math.round(m.u * 99), 2, Math.floor(now / 200)) < 0.3 ? sun[0] : sun[1];
      ctx.fillRect(Math.round(x), Math.round(top + BEAM * s * k), u, u);
    }
    ctx.restore();
  };
  props.add(prop);
  return prop;
}

// A spray of golden sparks out of (x, y).
export function sparkle(me, x, y, n = 10, speed = 10) {
  const sun = sunOf(me);
  fx.burst(x, y, me.s, sun.slice(0, 4), n, speed, 0, 520);
  if (n > 6) fx.star(x + rand(-2, 2) * me.s, y + rand(-2, 2) * me.s, 480);
}

// A puff of golden dust at her feet (a landing).
export function goldDust(me, x, y, n = 6) {
  const sun = sunOf(me);
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * me.s, y: y - rand(0, 1) * me.s, vx: rand(-6, 6) * me.s, vy: -rand(2, 6) * me.s,
    g: 10 * me.s, life: rand(300, 520), size: rand(0.4, 0.7), color: pick([sun[1], sun[2], '#E9E2D8']), shrink: true, fade: 0.9 });
}
