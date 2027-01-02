// Moonlight, for Artemis's moves: her moonlight's colors, glints and drifting motes of light, the
// moon itself (full or a crescent, with its glow), a shaft of moonlight falling from the sky, and a
// trail of silver behind something that flies. Not an ability itself.
//
// The colors come from letters I, Q, A, C and Z (white, pale, main, glow, deep) in the colors of
// the outfit she wears (its own skin's "colors") or her palette, so each outfit shines its own way
// (Selene's night blue, the winter huntress's ice, gold); without them it's a lavender moonlight.
// Turned evil, her moon turns to a blood moon (her "evil" colors).

import { clockNow } from '../clock.js';
import { env, clamp, rand, pick, hash } from '../core.js';
import { props } from '../stage.js';
import { changesBy } from '../changes.js';
import { blit } from '../pixels.js';
import { Recent } from '../recent.js';
import { evilLook } from '../skins.js';
import * as fx from '../particles.js';
import { letterColor } from './fire.js';

const LETTERS = ['I', 'Q', 'A', 'C', 'Z'], PLAIN = ['#FFFFFF', '#F1EEFF', '#CBC2FF', '#9C8CF2', '#5D4BC0'];
// Her moonlight: [white, pale, main, glow, deep].
export function moonOf(me) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  return LETTERS.map((k, i) => (letterColor(me, k) ? look.color('@' + k, 0, 0, 0) : PLAIN[i]));
}

// A glint of light at (x, y): a little four-pointed star that flares and fades over `life` ms,
// `arm` of its pixels long at its brightest. Drawn in front of everyone.
export function glint(me, x, y, { color = moonOf(me)[0], life = 520, arm = 2, delay = 0, aboveFloor = false } = {}) {
  const s = me.s, t0 = clockNow() + delay, longAt = now => Math.round(Math.sin(Math.PI * (now - t0) / life) * arm);
  const prop = { kind: 'glint', owner: me, aboveFloor, alpha: 1, drawFront(now) {
    if (now < t0) return;
    if (now >= t0 + life) { props.delete(prop); return; }
    const n = longAt(now), u = Math.max(1, Math.round(s * 0.6)), ctx = env.ctx;
    const cx = Math.round(x - u / 2), cy = Math.round(y - u / 2);
    ctx.fillStyle = color;
    ctx.fillRect(cx, cy, u, u);
    for (let j = 1; j <= n; j++) {
      ctx.globalAlpha = (prop.alpha ?? 1) * (j === n && n > 1 ? 0.6 : 1);
      ctx.fillRect(cx + j * u, cy, u, u); ctx.fillRect(cx - j * u, cy, u, u);
      ctx.fillRect(cx, cy + j * u, u, u); ctx.fillRect(cx, cy - j * u, u, u);
    }
    ctx.globalAlpha = 1;
  } };
  changesBy(prop, now => (now < t0 || now >= t0 + life ? -1 : longAt(now)));
  props.add(prop);
  return prop;
}

// Motes of moonlight around (x, y), `spread` of its pixels either way: specks that drift up
// slowly and fade.
export function motes(me, x, y, light, { n = 6, spread = 4, rise = 5, life = 700, aboveFloor = false } = {}) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-spread, spread) * s, y: y + rand(-spread, spread) * 0.6 * s, vx: rand(-1.5, 1.5) * s,
    vy: -rand(0.4, 1) * rise * s, life: rand(0.6, 1.1) * life, size: rand(0.35, 0.65), color: pick(light.slice(0, 3)), shrink: true, fade: 0.9,
    ...(aboveFloor && { aboveFloor, owner: me }) });
}

// A silver trail off something flying at (x, y) the way (dx, dy) (unit), a speck or two a frame.
export function trail(me, x, y, dx, dy, light, thick = 1) {
  const s = me.s;
  for (let k = 0; k < thick; k++) fx.emit({ kind: 'square', x: x - dx * rand(0, 2) * s + rand(-0.5, 0.5) * thick * s, y: y - dy * rand(0, 2) * s + rand(-0.5, 0.5) * thick * s,
    vx: -dx * rand(1, 4) * s, vy: -dy * rand(1, 4) * s + rand(-1, 1) * s, life: rand(220, 420), size: rand(0.3, 0.6) * (thick > 1 ? 1.3 : 1),
    color: pick(light.slice(0, 3)), shrink: true, fade: 0.9 });
}

// ---------- the moon ----------
// The moon's pixels around its middle (0, 0), `r` of its pixels across to its edge: a disc in the
// pale moonlight with a few soft craters and a darker rim. `phase` cuts it into a crescent: 0 is
// full, toward 1 a thinner crescent lit on its left (its dark side to the right); `tilt` turns
// the cut (radians), so the horns can point up for a moon to sit in.
const drawn = new Recent(8);             // (worked out once per size and look: a nap shows the same moon for minutes)
export function moonPx(r, light, { phase = 0, tilt = 0 } = {}) {
  const key = `${r}|${phase}|${tilt}|${light.join()}`;
  const kept = drawn.get(key);
  if (kept) return kept;
  const px = [], R = Math.ceil(r), cut = phase * 2 * r, cx = Math.cos(tilt) * cut, cy = Math.sin(tilt) * cut;
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
    const d = Math.hypot(x, y) / (r + 0.35);
    if (d > 1) continue;
    if (phase > 0 && Math.hypot(x - cx, y - cy) < r + 0.2) continue;
    const crater = hash(Math.round(x * 0.7) + 40, Math.round(y * 0.7) + 40, 7) < 0.16 && d < 0.8;
    px.push([x, y, d > 0.86 ? light[2] : crater ? light[1] : light[0]]);
  }
  drawn.set(key, px);
  return px;
}

// The moon as a prop at (x, y), its middle: `r` of its pixels across, in her light (a phase and
// tilt make it a crescent, see moonPx), with a soft glow around it; `alpha` fades it. Drawn
// behind the companions, or in front with front: true (and from then on with prop.toFront(true or false)).
export function moonProp(me, { x, y, r = 6, phase = 0, tilt = 0, glow = 1, front = false, alpha = 1 } = {}) {
  const prop = { kind: 'moon', redraw: 'still', owner: me, x, y, r, phase, tilt, glow, alpha, light: moonOf(me), s: me.s };
  const draw = now => {
    const { s, light } = prop, ctx = env.ctx, a = ctx.globalAlpha;
    if (prop.glow > 0) {                                       // its glow: two soft rings of light around it
      ctx.fillStyle = light[3];
      for (const [grow, k] of [[3.5, 0.1], [1.8, 0.16]]) {
        ctx.globalAlpha = a * k * prop.glow;
        fillDisc(ctx, prop.x, prop.y, prop.r + grow, s);
      }
      ctx.globalAlpha = a;
    }
    blit(moonPx(prop.r, light, prop), prop.x - s / 2, prop.y - s / 2, s, now, null);
  };
  prop.toFront = on => { prop.drawFront = on ? draw : null; prop.draw = on ? null : draw; };
  prop.toFront(front);
  props.add(prop);
  return prop;
}
// A disc `r` of its pixels across around (x, y), in the current color, a row at a time.
export function fillDisc(ctx, x, y, r, s) {
  for (let q = -Math.ceil(r); q <= Math.ceil(r); q++) {
    const w2 = (r + 0.3) ** 2 - q * q;
    if (w2 < 0) continue;
    const half = Math.floor(Math.sqrt(w2));
    ctx.fillRect(Math.round(x + (-half - 0.5) * s), Math.round(y + (q - 0.5) * s), (2 * half + 1) * s, s);
  }
}

// ---------- a shaft of moonlight ----------
// Moonlight falling from the top of the screen down to `bottom` at x: `w` of its pixels across,
// brightest in its middle, motes drifting down in it; `alpha` fades it and `x`, `bottom` can move.
// Drawn behind the companions, so whoever stands in it is lit.
export function shaftProp(me, { x, bottom, w = 7, alpha = 1 } = {}) {
  const prop = { kind: 'moonshaft', owner: me, x, bottom, w, alpha, light: moonOf(me), s: me.s, next: 0, draw(now) {
    const { s, light } = prop, ctx = env.ctx, a = ctx.globalAlpha, half = prop.w / 2;
    for (let c = -Math.ceil(half); c <= Math.ceil(half); c++) {
      const edge = Math.abs(c) / (half + 0.5);
      if (edge > 1) continue;
      ctx.globalAlpha = a * (0.42 - 0.34 * edge * edge);
      ctx.fillStyle = edge < 0.35 ? light[1] : light[2];
      ctx.fillRect(Math.round(prop.x + c * s - s / 2), 0, s, Math.max(0, Math.round(prop.bottom)));
    }
    // A pool of light where it lands.
    ctx.globalAlpha = a * 0.35;
    ctx.fillStyle = light[1];
    for (let c = -Math.ceil(half) - 2; c <= Math.ceil(half) + 2; c++) ctx.fillRect(Math.round(prop.x + c * s - s / 2), Math.round(prop.bottom - s * (Math.abs(c) > half ? 0.5 : 1)), s, Math.round(s * (Math.abs(c) > half ? 0.5 : 1)));
    ctx.globalAlpha = a;
    if (now > prop.next && prop.alpha > 0.3) {                 // motes drifting down through it
      prop.next = now + 70;
      fx.emit({ kind: 'square', x: prop.x + rand(-half, half) * s, y: rand(0.1, 0.95) * prop.bottom, vy: rand(4, 10) * s, vx: rand(-1, 1) * s,
        life: rand(400, 800), size: rand(0.35, 0.6), color: pick(light.slice(0, 2)), shrink: true, fade: 0.9 });
    }
  } };
  props.add(prop);
  return prop;
}

// A burst of moonlight at (x, y): a ring of specks flying out, a glint, and motes.
export function flare(me, x, y, light, { n = 14, speed = 14, arm = 3, aboveFloor = false } = {}) {
  const s = me.s;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + rand(-0.15, 0.15);
    fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * speed * s, vy: Math.sin(a) * speed * s, life: rand(300, 460), size: rand(0.5, 0.8), color: light[k % 3], shrink: true, fade: 1,
      ...(aboveFloor && { aboveFloor, owner: me }) });
  }
  glint(me, x, y, { color: light[0], arm, life: 560, aboveFloor });
  motes(me, x, y, light, { n: 6, spread: 3, aboveFloor });
}

// How far through a fade-in, steady, fade-out over a span: 0..1 at t (0..1), `edge` each end.
export const swell = (t, edge = 0.2) => clamp(Math.min(t / edge, (1 - t) / edge), 0, 1);
