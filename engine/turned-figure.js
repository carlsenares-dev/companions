// Draws a companion turned, larger or smaller, as an animation with things in it has it (scenes.js): upright and mirrored in whole squares on a canvas of its
// own first, and that put down once, sized and turned. So everything lies where pointAt (scene-times.js) says, also where its width and height differ.
//
//   drawTurned(me, time, { turn, size, painted, middle })
//
//   turn, size   as placeAt gives them: how far it is turned (clockwise) and [wide, high]
//   painted      the size it is painted at (paintedSize)
//   middle       how high above its feet the point is that it turns about, in its squares
//
// me.hit and me.bbox stay where it is seen until the next drawing. For comparison with that drawing, keep the upright hit alongside it.
import { drawCompanion, rigOf } from './companion.js';
import { density, env } from './core.js';

const spare = document.createElement('canvas'), spareCtx = spare.getContext('2d');
const MORE = 2;                                                // (squares of room on each side: where a turned limb is, is only known to about one)

export function drawTurned(me, time, { turn, size: [wide, high], painted: [w, h], middle }) {
  const { ctx } = env, { s } = me, dpr = density(), on = v => Math.round(v * dpr) / dpr, X = on(me.x), Y = on(me.y - me.jump);
  let left = 0, right = 0, up = 0, down = 0;
  for (const [c, r] of rigOf(me, time).px) { left = Math.max(left, -c); right = Math.max(right, c + 1); up = Math.max(up, -r); down = Math.max(down, r + 1); }
  left += MORE; right += MORE; up += MORE; down += MORE;
  // Where drawCompanion puts its (0, 0) on the screen: the canvas is moved there, and not the companion, so all that asks where it is finds it.
  const x = Math.round(me.x), y = me.anchor && !me.jump ? Y : Math.round(me.y - me.jump), across = w * s, along = h * s;
  let scale = s;
  try {
    // (Its own scale can lie between two whole ones, and the one next to it stands for that: so it is read again.)
    me.s = Math.max(across, along); scale = me.s;
    spare.width = Math.ceil((left + right) * across * dpr); spare.height = Math.ceil((up + down) * along * dpr);
    spareCtx.setTransform(dpr * across / scale, 0, 0, dpr * along / scale, dpr * across * (left - x / scale), dpr * along * (up - y / scale));
    env.ctx = spareCtx;
    drawCompanion(me, time, scale > s);
  } finally { env.ctx = ctx; me.s = s; }
  const { hit, bbox } = me;
  if (!hit) return;
  const pivot = Y - middle * high * s;
  ctx.save();
  ctx.translate(X, pivot); ctx.rotate(turn);
  ctx.imageSmoothingEnabled = !!turn || wide !== w || high !== h;
  ctx.drawImage(spare, -left * wide * s, (middle - up) * high * s, spare.width / dpr * wide / w, spare.height / dpr * high / h);
  ctx.restore();
  const larger = [wide * s / scale, high * s / scale], cos = Math.cos(turn), sin = Math.sin(turn);
  me.hit = { ...hit, upright: hit, x: X, y: Y, rot: turn, pivot, parts: hit.parts.map(part => part.map((v, i) => v * larger[i % 2])) };
  const corners = [bbox.l, bbox.r].flatMap(a => [bbox.t, bbox.b].map(b => { const c = (a - x) * larger[0], r = (b - y) * larger[1] + Y - pivot; return [X + c * cos - r * sin, pivot + c * sin + r * cos]; }));
  const xs = corners.map(([a]) => a), ys = corners.map(([, b]) => b);
  me.bbox = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
}
