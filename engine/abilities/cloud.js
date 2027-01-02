// Clouds for any move: a storm cloud raining, now and then lit up from inside, or a soft white one to sit on. Not an ability itself.

import { env, lerp, rand } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';

// A cloud `w` of its pixels wide and about `h` high, as cells around its middle bottom: round puffs
// along its length (bigger in the middle, from `seed`), slowly churning, lit from above.
// colors: [light top, main, shade, dark underside].
export function cloudPx(w, h, seed, colors, now, churn = 1, shape = null) {
  const puffs = shape ? shape(w, h) : [], n = shape ? 0 : Math.max(2, Math.round(w / 4.5));
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1), u = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453, rnd = u - Math.floor(u);
    const big = (0.55 + 0.45 * Math.sin(Math.PI * t)) * h * (0.75 + 0.35 * rnd);
    const wob = Math.sin(now / 900 * churn + i * 1.9 + seed) * 0.5;
    puffs.push({ x: lerp(-w / 2 + h * 0.45, w / 2 - h * 0.45, t) + wob, y: -big * 0.55, r: big * 0.62 });
  }
  const px = [], W = Math.ceil(w / 2) + 1, H = Math.ceil(h * 1.2) + 1;
  for (let r = -H; r <= 0; r++) for (let c = -W; c <= W; c++) {
    const x = c + 0.5, y = r + 0.5;
    let inside = false, top = Infinity, depth = -Infinity;
    for (const p of puffs) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d > p.r) continue;
      inside = true;
      const light = (y - (p.y - p.r)) / (2 * p.r);
      if (!shape) top = Math.min(top, light);
      else if (p.r - d > depth) {
        depth = p.r - d;
        top = light + 0.18 * Math.abs(x - p.x) / p.r;
      }
    }
    if (!inside || y > -0.2 && Math.abs(x) > w / 2 - 1) continue;
    const k = r === 0 ? 3 : top < 0.22 ? 0 : top < 0.55 ? 1 : top < 0.8 ? 2 : 3;
    px.push([c, r, colors[k]]);
  }
  return px;
}

// The colors of a white cloud and of a storm cloud.
export const WHITE_CLOUD = ['#FFFFFF', '#F1F3F8', '#D8DDE8', '#B9C1D2'];
export const STORM_CLOUD = ['#9EA3B4', '#6F7488', '#545869', '#3C3F4D'];
const LIT = ['#FFFFFF', '#E9EDF7', '#C9D0E2', '#A6AEC4'];   // a storm cloud lit up from inside
const RAIN = '#8FB4F0';

// A cloud as a prop, its middle bottom at (x, y), `w` by `h` of its pixels at full size: `grow`
// (0..1) how big it is now, `alpha`, `rain` (0..1) how hard it rains down to ground() (read every
// frame), and `flicker` (a chance each frame) how often lightning lights it up from inside. Its
// fields can be changed as it goes. Drawn in front of everyone, or behind with front: false (a
// cloud to sit on, under its rider).
export function cloud(me, { x = 0, y = 0, w = 24, h = 7, colors = STORM_CLOUD, rain = 0, flicker = 0, grow = 1, front = true, ground = null, at = null, churn = 1, drizzle = null, shape = null } = {}) {
  const seed = rand(0, 100), drops = Array.from({ length: 14 }, () => ({ at: rand(-0.42, 0.42), ph: rand(0, 1), speed: rand(0.9, 1.15) }));
  let litUntil = 0;
  const prop = { kind: 'cloud', owner: me, x, y, w, h, colors, rain, flicker, grow, alpha: 1, s: me.s };
  const draw = now => {
    if (prop.grow <= 0.02) return;
    if (at) Object.assign(prop, at());
    const s = prop.s, cw = Math.max(3, prop.w * prop.grow), ch = Math.max(2, prop.h * prop.grow);
    if (prop.flicker && now > litUntil && Math.random() < prop.flicker) litUntil = now + rand(50, 110);
    const lit = now < litUntil;
    // The rain under it first: streaks falling from its underside to the ground.
    if (drizzle) {
      const ctx = env.ctx, alpha = ctx.globalAlpha;
      ctx.fillStyle = RAIN;
      for (const { at, k } of drizzle()) {
        if (k <= 0 || k >= 1) continue;
        ctx.globalAlpha = alpha * Math.min(1, 3 * k, 3 * (1 - k));
        ctx.fillRect(Math.round(prop.x + at * cw * s - s / 2), prop.y + (0.5 + 3.5 * k) * s, s, s);
      }
      ctx.globalAlpha = alpha;
    } else if (prop.rain > 0) {
      const ctx = env.ctx, a = ctx.globalAlpha, bottom = prop.y, end = ground ? ground() : bottom + 40 * s, fall = Math.max(s, end - bottom);
      ctx.fillStyle = RAIN;
      drops.forEach((d, i) => {
        if (i / drops.length > prop.rain) return;
        const k = ((now / 1000) * d.speed * 140 * s / fall + d.ph) % 1, dy = k * fall;
        ctx.globalAlpha = a * 0.7 * Math.min(1, (1 - k) * 4);
        ctx.fillRect(Math.round(prop.x + d.at * cw * s - s / 4), Math.round(bottom + dy), Math.max(1, Math.round(s / 2)), Math.round(2 * s));
      });
      ctx.globalAlpha = a;
    }
    blit(cloudPx(cw, ch, seed, lit ? LIT : prop.colors, now, churn, shape), prop.x - s / 2, prop.y - s / 2, s, now, null);
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}
