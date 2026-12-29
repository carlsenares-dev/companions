// Things companions put into the world: furniture, wormholes, a grappling hook, a thrown file.
// They are only drawn, never part of the apps underneath. Each has an `owner`.

import { clockNow } from './clock.js';
import { env, density } from './core.js';
import { blit, bounds, linePx } from './pixels.js';
import { chairPixels, castlePixels, bedBackPixels, blanketPixels, FILE,
  HOOK_GUN, HOOK, ROPE, wormholePixels, discPixels } from './props.js';
import { home, castleLeft, castleScale, floorY } from './world.js';
import { placesHeld } from './edges.js';
import { handPoint } from './companion.js';
import { cut, thingBehind } from './cover.js';

export const props = new Set();
placesHeld.push(() => props);
// The one being drawn just now, null outside of it: when a drawing throws, the runtime takes away
// that one and its owner.
export let drawing = null;
const CHAIR = chairPixels(), CASTLE = !import.meta.companionsEmbed && castlePixels(), BED = bedBackPixels();

// A companion's things go when its action is interrupted.
export function clearProps(owner) { for (const p of props) if (p.owner === owner) props.delete(p); }

// In the order they came, but those with a lower `layer` first (0 without one): sky windows hang behind
// everything else, even a chair that was there before them (skywindows.js).
const byLayer = (a, b) => (a.layer ?? 0) - (b.layer ?? 0);

function drawProp(prop, draw) {
  cut(thingBehind(prop), () => {
    if (!prop.aboveFloor) return draw();
    const { ctx, W } = env;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, floorY()); ctx.clip();
    try { draw(); } finally { ctx.restore(); }
  });
}

// `between(now)`, if there is one, draws once: over the castle and the things with a negative layer, under all others.
export function drawStage(now, between = null) {
  let waits = between !== null;
  const drawBetween = () => { waits = false; drawing = null; between(now); };
  if (CASTLE && home()) blit(CASTLE, castleLeft(), floorY(), castleScale(), now, null);
  for (const p of [...props].sort(byLayer)) {
    if (waits && (p.layer ?? 0) >= 0) drawBetween();
    drawing = p;
    if (p.ledge) {                       // stays on its surface when the window moves
      const g = p.ledge.geom();
      if (g) { p.x = g.x1 + p.dx; p.y = g.y; }
    }
    drawProp(p, () => drawBack(p, now));
  }
  drawing = null;
  if (waits) drawBetween();
}
function drawBack(p, now) {
  const ctx = env.ctx;
  ctx.globalAlpha = p.alpha ?? 1;
  if (p.kind === 'chair' || p.kind === 'bed') {
    // It unfolds from the floor up: rows above `reveal` aren't drawn yet.
    blit((p.kind === 'bed' ? BED : CHAIR).filter(([, r]) => r >= -p.reveal), p.x, p.y, p.s, now, null);
  } else if (p.kind === 'file') {                      // a thrown file, spinning
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y)); ctx.rotate(p.rot || 0);
    blit(FILE, -1.5 * p.s, -0.5 * p.s, p.s, now, null);
    ctx.restore();
  } else if (p.kind === 'wormhole') {
    drawWormhole(p, now);
  } else if (p.draw) {                  // something that draws itself (a pest, an ability's things)
    p.draw(now);
  }
  ctx.globalAlpha = 1;
}

// Drawn after the companions: a bed's blanket (so it lies under it) and a grappling hook's gun (in
// its owner's hand).
export function drawStageFront(now) {
  for (const p of props) { drawing = p; drawProp(p, () => drawInFront(p, now)); }
  drawing = null;
}
function drawInFront(p, now) {
  if (p.kind === 'hook') drawHook(p, now);
  else if (p.kind === 'bed' && p.reveal >= 14) blit(blanketPixels(p.breathIn), p.x, p.y, p.s, now, null);
  else if (p.drawFront) {               // something an ability draws in front of everyone (a speech bubble)
    env.ctx.globalAlpha = p.alpha ?? 1;
    p.drawFront(now);
    env.ctx.globalAlpha = 1;
  }
}

// ---------- wormhole ----------
// A swirling oval standing on (x, y) (see wormholePixels), p.open how far it's open; p.disc is
// where the disc that opens it is on its way ({ x, y }).
function drawWormhole(p, now) {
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

function drawHook(p, now) {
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
const spare = document.createElement('canvas'), spareCtx = spare.getContext('2d');
function blitTurned(px, x, y, s, angle, now) {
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
