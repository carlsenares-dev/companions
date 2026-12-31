import { drawCompanion } from '../engine/companion.js';
import { clamp, density, env } from '../engine/core.js';
import { pictureOn, poseOf } from '../engine/fit-scene.js';
import { heightUnder } from '../engine/play-pictures.js';
import { edgesIn, figureMiddle } from '../engine/plays.js';
import { atScale, pictureOf, placeAt, pointAt } from '../engine/scene-times.js';
import { drawTurned } from '../engine/turned-figure.js';
import { groundAt } from './film-moves.js';

const PLANE = { behind: -1, front: 1 };

// The first picture, on the same ground and at the same scale as the other tiles where it fits.
export function drawSceneStill(me, play, { canvas, w, h, scale }, ground) {
  const { rows } = atScale(play.scene, me.s, density());
  const first = rows.map(row => ({ ...row, steps: row.steps.slice(0, 1) }));
  const edges = edgesIn(me, { ...play, scene: { ...play.scene, rows: first } });
  if (!edges) return;
  const { left, right, up, legs } = edges;
  const k = Math.min(1, (w - 2) / ((left + right) * me.s), (h - 2) / ((up + legs) * me.s));
  const s = k * me.s, x = clamp(Math.round(w / 2), 1 + left * s, w - 1 - right * s);
  const y = clamp(h - (scale ? groundAt(s) : 3 * s), 1 + up * s, h - 1 - legs * s);
  const ctx = canvas.getContext('2d'), before = env.ctx;
  ctx.fillStyle = ground;
  ctx.fillRect(0, y, w, h);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  env.ctx = ctx;
  try {
    first.sort((a, b) => (PLANE[a.steps[0].plane] ?? 0) - (PLANE[b.steps[0].plane] ?? 0));
    for (const row of first) {
      const step = row.steps[0], place = placeAt(row, 0), picture = pictureOf(row, step);
      if (row.is === 'self') drawSelf(me, play.drawn, step, place, picture);
      else if (picture) drawThing(ctx, me.s, row.colors, picture, step, place);
    }
  } finally { env.ctx = before; ctx.restore(); }
}

function drawSelf(me, drawn, step, { at: [x, up], turn, size, joints }, picture) {
  const view = step.side ? 'side' : 'front', design = me.look.design || me.design;
  const middle = step.by === 'feet' ? 0 : picture ? heightUnder(design, view) + picture.art.length / 2 : figureMiddle(me, step);
  Object.assign(me, { x: x * me.s, y: -up * me.s, view, face: step.left ? -1 : 1 });
  if (picture) {
    const { variant, ...its } = pictureOn(me, drawn, view, step.pic);
    Object.assign(me, its);
    me.pose.variant = variant;
  } else {
    me.shape = { ...me.shapes[step.side ? 'side' : 'normal'] };
    Object.assign(me.pose, { sit: !!step.sit }, poseOf(design, view, joints));
  }
  if (turn || size[0] !== 1 || size[1] !== 1) drawTurned(me, 0, { turn, size, painted: size, middle });
  else drawCompanion(me, 0);
}

function drawThing(ctx, s, colors, { art }, { by }, place) {
  const w = art[0].length, h = art.length, [left, top] = pointAt(0, h, { ...place, w, h, by });
  ctx.save();
  ctx.translate(left * s, -top * s);
  ctx.rotate(place.turn);
  ctx.scale(place.size[0] * s, place.size[1] * s);
  art.forEach((line, r) => [...line].forEach((ch, c) => {
    if (ch === '.') return;
    ctx.fillStyle = colors[ch];
    ctx.fillRect(c, r, 1, 1);
  }));
  ctx.restore();
}
