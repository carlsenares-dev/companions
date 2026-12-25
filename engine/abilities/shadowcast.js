// What a shadow is made of, for the loose shadow's moves (slink, longshadow, mimic, findowner,
// sundial, hushgulp, underfoot): the outline of anyone or anything in its colors with its soft
// edge, its two pale eyes anywhere, and lying quite flat. Not an ability itself.

import { env } from '../core.js';
import { drawCompanion, pointOf } from '../companion.js';
import { keeps } from '../lost.js';

// Its colors in the skin it wears: the dark of it, its soft edge and its eyes.
export const darkOf = (me, now) => me.look.color('@S', 0, 0, now);
const edgeOf = (me, now) => me.look.color('@e', 0, 0, now);
const eyeOf = me => (me.evil && me.design.evil?.eyes?.iris) || me.look.eyes?.iris || me.design.body.eyes.iris;

// Its two eyes at `spots` ([x, y], each eye's middle), 2 x 3 of its pixels each; shut they're a line.
// `open`: 0..1.
export function eyesAt(me, spots, { open = 1, alpha = 1, dx = 0, dy = 0 } = {}) {
  if (!spots) return;
  const ctx = env.ctx, s = me.s, h = Math.max(1, Math.round(3 * open)) * s, a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  ctx.fillStyle = eyeOf(me);
  for (const [x, y] of spots) ctx.fillRect(Math.round(x - s + dx * s), Math.round(y - h / 2 + dy * s), 2 * s, h);
  ctx.globalAlpha = a;
}

// Where someone's eyes are now, each one's middle: as its design says, or, drawn without any, about
// where they'd be.
export function eyeSpots(who) {
  const body = who.design.body, side = who.view === 'side', s = who.s;
  if (body.kind === 'art') {
    const v = who.pose.variant || who.pose.form, part = side && body.side ? body.side : body;
    const own = part.variants?.[v]?.eyes, at = own?.length ? own : side && body.side ? body.side.eyes : body.eyes.at;
    const w = { pupil: 2, bead: 2 }[body.eyes.style || 'pupil'] || 1, h = body.eyes.style === 'bead' ? body.eyes.h || 3 : w;
    if (at?.length) return at.map(([c, r]) => { const q = pointOf(who, [c + (w - 1) / 2, r + (h - 1) / 2]); return [q.x, q.y]; });
    const art = part.art, q = [0.32, 0.62].map(k => pointOf(who, [art[0].length * k, art.length * 0.35]));
    return q.map(p => [p.x, p.y]);
  }
  const { bw, bh, leg } = who.shape, top = who.y - who.jump + who.bob - (leg + bh) * s, row = bh >= 6 ? 2.5 : 1.5;
  const cols = side ? [3.5, bw - 1.5] : [2.5, bw - 2.5];
  return cols.map(c => [who.x + (side ? who.face : 1) * (c - bw / 2) * s, top + row * s]);
}

// ---------- outlines ----------
const sheet = document.createElement('canvas'), sheetCtx = sheet.getContext('2d');
const edge = document.createElement('canvas'), edgeCtx = edge.getContext('2d');
keeps(() => { sheet.width = edge.width = 0; });

// Draws paint(ctx) (around (0, 0): its feet, `w` to either side, `up` above and `down` below) all
// in the dark of the shadow with a soft edge, its feet at (x, y). `sunk`: how far it's still in the
// ground (it comes up out of it, cut off at the surface).
export function castOutline(me, now, paint, { x, y, w, up, down = 4 * me.s, sunk = 0, alpha = 1 }) {
  if (alpha <= 0) return;
  const dpr = window.devicePixelRatio || 1, W = Math.ceil(2 * w * dpr), H = Math.ceil((up + down) * dpr), s = me.s;
  const fill = (ctx, canvas, color, draw) => {
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    draw(ctx);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.globalAlpha = 1;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  };
  fill(sheetCtx, sheet, darkOf(me, now).slice(0, 7), ctx => { ctx.setTransform(dpr, 0, 0, dpr, w * dpr, up * dpr); paint(ctx); });
  fill(edgeCtx, edge, edgeOf(me, now).slice(0, 7), ctx => {
    const o = s * dpr;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(sheet, Math.round(dx * o), Math.round(dy * o));
  });
  const ctx = env.ctx, a = ctx.globalAlpha, at = [Math.round(x - w), Math.round(y - up + sunk), 2 * w, up + down];
  ctx.save();
  if (sunk > 0) { ctx.beginPath(); ctx.rect(at[0], at[1], at[2], Math.round(y) - at[1]); ctx.clip(); }
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = a * alpha * 0.42;
  ctx.drawImage(edge, ...at);
  ctx.globalAlpha = a * alpha * 0.9;
  ctx.drawImage(sheet, ...at);
  ctx.restore();
}

// How someone looks right now, to draw later: enough of them for a copy of their outline.
export const lookNow = (who, now) => ({ at: now, x: who.x, y: who.y, jump: who.jump, bob: who.bob, rot: who.rot, rotAround: who.rotAround, view: who.view, face: who.face,
  shape: { ...who.shape }, pose: { ...who.pose }, s: who.s });

// How tall someone is drawn in a look (lookNow), in screen pixels.
const tallOf = was => (was.shape.bh + was.shape.leg + 2) * was.s;

// Someone's outline as in `was` (lookNow), in the shadow's colors: their hat and all. Moved by
// (dx, dy); `k`: how much of it has risen out of the ground (0..1). Returns where the eyes in it
// are, or null while they're still in the ground.
export function outlineOf(me, who, was, now, { dx = 0, dy = 0, k = 1, alpha = 1 } = {}) {
  const ghost = { ...who, ...was, pose: { ...was.pose, eyes: 'center', blink: false, glasses: false, hold: null }, x: 0, y: 0, alpha: 1, tint: null, gaze: null, think: false, chute: 0, sink: 0, evil: null };
  const s = who.s, w = (Math.max(ghost.shape.bw, 12) + 14) * s, up = Math.ceil(tallOf(was) + 24 * s + Math.max(0, was.jump)), sunk = Math.round((1 - k) * tallOf(was));
  castOutline(me, now, ctx => {
    const keep = env.ctx;
    env.ctx = ctx;
    try { drawCompanion(ghost, now); } finally { env.ctx = keep; }
  }, { x: was.x + dx, y: was.y + dy, w, up, sunk, alpha });
  const spots = eyeSpots(ghost).map(([ex, ey]) => [was.x + dx + ex, was.y + dy + ey + sunk]);
  return spots.every(([, ey]) => ey < was.y - 2 * me.s) ? spots : null;
}

// ---------- the window it lost ----------
export const WINDOW = { w: 30, h: 21 };                     // its pixels
// The outline of a window, its corners rounded, and on it, pale as its eyes, the three buttons and
// the line under its bar. `k`: how much of it has risen (0..1). Returns where its eyes go.
export function windowOutline(me, now, { x, y, k = 1, alpha = 1 }) {
  const s = me.s, { w, h } = WINDOW, sunk = Math.round((1 - k) * (h + 1)) * s;
  castOutline(me, now, ctx => {
    ctx.fillStyle = '#000';
    const L = -w / 2 * s, T = -h * s;
    ctx.fillRect(L + s, T, (w - 2) * s, h * s);
    ctx.fillRect(L, T + s, w * s, (h - 2) * s);
  }, { x, y, w: (w / 2 + 3) * s, up: (h + 3) * s, sunk, alpha });
  const ctx = env.ctx, a = ctx.globalAlpha, L = Math.round(x) - w / 2 * s, T = Math.round(y) - h * s + sunk;
  ctx.globalAlpha = a * alpha * 0.6;
  ctx.fillStyle = eyeOf(me);
  if (T + 4 * s <= y) for (let i = 0; i < 3; i++) ctx.fillRect(L + (2 + 3 * i) * s, T + 2 * s, 2 * s, 2 * s);
  if (T + 6 * s <= y) ctx.fillRect(L + 2 * s, T + 5 * s, (w - 4) * s, s);
  ctx.globalAlpha = a;
  const ey = y - 9 * s + sunk;
  return ey < y - 2 * s ? [-3, 3].map(c => [x + c * s, ey]) : null;
}

// ---------- a long band of shadow ----------
// The band of shadow between two places, { x, y, w, h } each (its middle, its bottom, its size in
// screen pixels): one smooth shape around both.
export function band(me, now, a, b, alpha = 0.5) {
  const pts = [a, b].flatMap(({ x, y, w, h }) => [[x - w / 2, y], [x + w / 2, y], [x - w / 2, y - h], [x + w / 2, y - h]]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const turn = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const half = list => { const out = []; for (const p of list) { while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p); } return out.slice(0, -1); };
  const hull = [...half(pts), ...half([...pts].reverse())];
  if (hull.length < 3) return;
  const ctx = env.ctx, keep = ctx.globalAlpha;
  ctx.save();
  ctx.beginPath();
  hull.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.lineJoin = 'round';
  // Darker at the end it's going to, paler where it's coming from.
  const fade = ctx.createLinearGradient(a.x, a.y - a.h / 2, b.x, b.y - b.h / 2), dark = darkOf(me, now).slice(0, 7);
  fade.addColorStop(0, dark + '66'); fade.addColorStop(1, dark + 'FF');
  ctx.globalAlpha = keep * alpha * 0.45;
  ctx.strokeStyle = edgeOf(me, now).slice(0, 7); ctx.lineWidth = 2 * me.s; ctx.stroke();
  ctx.globalAlpha = keep * alpha;
  ctx.fillStyle = fade; ctx.fill();
  ctx.restore();
}

// ---------- its own body ----------
// Its body in a size of its own for this frame ([columns, rows]), whole columns and rows, with
// nothing pulling it back.
export function sized(me, bw, bh) {
  me.shape = { ...me.shape, bw: Math.max(4, Math.round(bw)), bh: Math.max(2, Math.round(bh)) };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
