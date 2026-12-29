// The hook and wormhole bring their drawings with them.
import { clockNow } from './clock.js';
import { env, density, hash } from './core.js';
import { blit, bounds, linePx, sprite } from './pixels.js';
import { handPoint } from './companion.js';
import { ROPE, itemAt } from './props.js';

// The disc in flight, spinning: face on, then edge on.
const discPixels = now => (Math.floor(now / 70) % 2 ? [[0, -1, '#5FD8F5'], [0, 0, '#FFFFFF'], [0, 1, '#2E86E8']]
  : itemAt('disc', [-1, 0], 1));

// ---------- the grappling hook ----------
// A little black gun pointing right, its grip in the hand at (0, 0). The rope comes out of the
// muzzle, where the tip of the loaded hook shows. The hook points right with its tip at (0, 0),
// and the rope is tied on at its ring, two shades of hemp along its length.
export const HOOK_GUN = {
  art: sprite(`
.hhhh.
KKKKKM
.Kg...
.K....
`, { h: '#4A4A56', K: '#1E1E24', M: '#6B6B78', g: '#E9B115' }, -1, -2),
  muzzle: [5, -1], loaded: '#D7DCE3',
};
export const HOOK = {
  art: sprite(`
...h.
....h
osssH
....h
...h.
`, { h: '#A7B0BA', s: '#6B737C', H: '#E3E8EE', o: '#4A5058' }, -4, -2),
  ring: [-4, 0],
};

// ---------- the wormhole ----------
// A swirling oval w x h pixels, standing on the surface with its middle at x = 0: two spiral
// arms turning around a bright core, a twinkling rim, a soft glow around it and specks drifting
// in. open (0..1, a bit more while it springs open) grows it up out of a flat disc.
export const WORMHOLE_COLORS = ['#8BE9FA', '#FFFFFF', '#3C95EE', '#B6F7FF'];   // its sparkles
const WORM = { core: '#F2FDFF', inner: ['#9BEAFB', '#3460DA'], outer: ['#4FB3F2', '#232C96'], rim: '#8BE9FA', glow: '#8BE9FA4D' };   // [arm, between arms]
export function wormholePixels(w, h, open, now, seed) {
  const k = Math.min(1, open), W = Math.max(1, Math.round((3 + (w - 3) * k) * Math.max(1, open))), H = Math.max(1, Math.round(h * open));
  const left = -Math.floor(W / 2), top = -H, px = [];
  const turn = now / 1400 + seed, twinkle = Math.floor(now / 110);
  for (let r = -1; r < H; r++) for (let c = -1; c <= W; c++) {      // (no glow under the surface)
    const nx = ((c + 0.5) / W) * 2 - 1, ny = ((r + 0.5) / H) * 2 - 1, d = Math.hypot(nx, ny);
    let color;
    if (d > 1) {                                       // the glow, a pixel around it
      if (Math.hypot((nx * W) / (W + 2), (ny * H) / (H + 2)) > 1) continue;
      color = WORM.glow;
    } else {
      const a = Math.atan2(ny * H, nx * W) / (2 * Math.PI);
      const arm = (((2 * a + 2.4 * (1 - d) - turn) % 1) + 1) % 1 < 0.5 ? 0 : 1;   // two arms, curling in
      color = d > 0.8 ? (hash(c, r, twinkle + seed * 31) < 0.14 ? '#FFFFFF' : WORM.rim)
        : d > 0.48 ? WORM.outer[arm] : d > 0.2 ? WORM.inner[arm] : WORM.core;
    }
    px.push([left + c, top + r, color]);
  }
  if (open >= 0.95) for (let i = 0; i < 6; i++) {      // specks drifting in, lost in the swirl at its rim
    const f = (now / 1100 + i / 6 + seed) % 1, ang = i * 2.4 + f * 2.4, rf = 1.5 - 1.3 * f;
    if (rf < 0.9) continue;
    px.push([Math.round(left + W / 2 - 0.5 + (Math.cos(ang) * rf * W) / 2), Math.round(top + H / 2 - 0.5 + (Math.sin(ang) * rf * H) / 2), i % 2 ? '#FFFFFF' : '#B6F7FF']);
  }
  return px;
}

// ---------- wormhole ----------
// A swirling oval standing on (x, y) (see wormholePixels), p.open how far it's open; p.disc is
// where the disc that opens it is on its way ({ x, y }).
export function drawWormhole(p, now) {
  if (p.disc) blit(discPixels(now), p.disc.x, p.disc.y, p.s, now, null);
  if (p.open > 0.02) blit(wormholePixels(p.w, p.h, p.open, now, p.seed), p.x, p.y, p.s, now, null);
}

// ---------- grappling hook ----------
// The gun in its owner's hand (p.of, p.arm), the rope and the hook. p.hook is where the hook's
// tip is and which way it points ({ x, y, angle }), or null while it's in the gun (p.loaded shows
// its tip at the muzzle). The gun points along p.aim (radians, 0 = right) if set, else at the
// hook, else at p.target(). It kicks up when it fires (p.kick: when), and the rope hangs p.sag
// pixels down in the middle.
function gunAngle(p, now) {
  const h = handPoint(p.of, p.arm), at = p.hook || p.target?.();
  const a = p.aim ?? (at ? Math.atan2(at.y - h.y, at.x - h.x) : 0);
  const kick = p.kick ? Math.max(0, 1 - (now - p.kick) / 160) : 0;
  return a - (Math.cos(a) < 0 ? -1 : 1) * 0.4 * kick;
}
// A pixel of the gun's drawing ([col, row], pointing right) on screen: turned with the gun, and
// flipped so it stays upright when it points left.
function onGun(p, [c, r], now) {
  const h = handPoint(p.of, p.arm), a = gunAngle(p, now), f = Math.cos(a) < 0 ? -1 : 1, s = p.of.s;
  return { x: h.x + (c * Math.cos(a) - r * f * Math.sin(a)) * s, y: h.y + (c * Math.sin(a) + r * f * Math.cos(a)) * s };
}
export const gunMuzzle = (p, now = clockNow()) => onGun(p, HOOK_GUN.muzzle, now);

export function drawHook(p, now) {
  const me = p.of, s = me.s;
  if (me.alpha <= 0) return;
  if (p.hook) {
    const { x, y, angle } = p.hook, ring = { x: x + Math.cos(angle) * HOOK.ring[0] * s, y: y + Math.sin(angle) * HOOK.ring[0] * s };
    drawRope(gunMuzzle(p, now), ring, p.sag || 0, s);
    blitTurned(HOOK.art, x, y, s, angle, now);
  }
  const a = gunAngle(p, now), h = handPoint(me, p.arm);
  const art = p.loaded ? [...HOOK_GUN.art, [...HOOK_GUN.muzzle, HOOK_GUN.loaded]] : HOOK_GUN.art;
  blitTurned(Math.cos(a) < 0 ? art.map(([c, r, t]) => [c, -r, t]) : art, h.x, h.y, s, a, now);
}

// A rope from screen point m to r, hanging `sag` pixels lower in the middle, in pixels as big
// as the companion's that alternate between two shades.
function drawRope(m, r, sag, s) {
  const n = Math.max(1, Math.ceil(Math.hypot(r.x - m.x, r.y - m.y) / s));
  const cx = (m.x + r.x) / 2, cy = (m.y + r.y) / 2 + 2 * sag;   // the curve's control point
  const px = [];
  let last = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    const x = u * u * m.x + 2 * u * t * cx + t * t * r.x, y = u * u * m.y + 2 * u * t * cy + t * t * r.y;
    const cell = [Math.round((x - m.x) / s), Math.round((y - m.y) / s)];
    if (last && cell[0] === last[0] && cell[1] === last[1]) continue;
    for (const [c, k] of last ? linePx(last[0], last[1], cell[0], cell[1], '').slice(1) : [cell]) px.push([c, k, ROPE[(px.length >> 1) % 2]]);
    last = cell;
  }
  blit(px, m.x - s / 2, m.y - s / 2, s, 0, null);
}

// Pixels turned by angle (radians, clockwise) around their (0, 0) pixel, whose middle goes at
// screen point (x, y). They're drawn upright into a spare canvas first and placed turned, so the
// edges stay straight lines (like a block limb's).
let spare;
function blitTurned(px, x, y, s, angle, now) {
  spare ??= document.createElement('canvas');
  const spareCtx = spare.getContext('2d');
  const b = bounds(px), w = (b.c1 - b.c0 + 1) * s, h = (b.r1 - b.r0 + 1) * s, dpr = density();
  spare.width = Math.ceil(w * dpr); spare.height = Math.ceil(h * dpr);
  spareCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  spareCtx.clearRect(0, 0, w, h);
  blit(px, -b.c0 * s, -b.r0 * s, s, now, null, null, spareCtx);
  const ctx = env.ctx, half = Math.floor(s / 2);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(angle);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(spare, b.c0 * s - half, b.r0 * s - half, w, h);
  ctx.restore();
}
