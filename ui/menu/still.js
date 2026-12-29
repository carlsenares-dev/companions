// The big picture where it doesn't live: a host has no frame for it (picture.js), or its frame isn't there yet, or not any more.
// Then the same companions stand in the same places, drawn once, in what they wear or what is tried on.
//
//   const still = createStill(canvas)
//   still.draw(wants, { width, height, floorHigh, shade })   wants as scene.show takes them (maker/scene-link.js). shade: the
//                                                            color of those one is only compared with
//   still.at(x, y)      who is there: { id, box: { x, y, width, height } }, or null
//
// A scene with room to move, for the moves, is one companion as large as the picture allows here.
import { clamp, env } from '../../engine/core.js';
import { clockNow } from '../../engine/clock.js';
import { drawCompanion, makeCompanion, snapShape } from '../../engine/companion.js';
import { applySettings } from '../../engine/settings.js';
import { hangStill } from '../draw-portrait.js';
import { bodyOf, finest, hangsAt, lineUp, sizeAlone } from './line-up.js';

const PALE = 0.28;               // how much is left to see of those who are hidden on the screen (maker/scene-show.js has them as pale)
const SHELF = 5;                 // how thick a shelf is, in the page's pixels

export function createStill(canvas) {
  let boxes = [];
  function draw({ scene, cast, front = null, size = 5, hidden = false }, { width, height, floorHigh = 0, shade = '#A9B4C2', shelf = shade }) {
    // (Pixels of the screen where it has a broken number of them to one of the page's, as in maker/scene.js.)
    const dpr = globalThis.devicePixelRatio || 1, unit = Number.isInteger(dpr) ? 1 : dpr, view = { width: width * unit, floor: (height - floorHigh) * unit, unit, dpr: dpr / unit };
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    boxes = [];
    const them = cast.map(({ id, design, settings, trial }) => dressed(id, design, settings, trial)).filter(Boolean);
    if (!them.length || width < 1 || height < 1) return;
    const pen = canvas.getContext('2d'), before = env.ctx;
    pen.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    pen.imageSmoothingEnabled = false;
    const line = scene === 'line' ? lineUp(them.map(({ id, body, one }) => ({ id, ...body, more: one.size })), { ...view, size: size * unit, by: finest(view) }) : null;
    pen.fillStyle = shelf;
    for (const y of line?.rows ?? []) pen.fillRect(0, y, view.width, SHELF * unit);
    env.ctx = pen;
    try {
      for (const { id, one, body, bare } of line ? them : them.slice(0, 1)) {
        const chute = scene === 'chute', slot = line?.slots.get(id);
        one.s = line ? Math.max(Math.min(line.size, 2), line.size + Math.round(one.size * unit)) : sizeAlone({ up: body.up, side: Math.max(body.left, body.right), bare }, view, chute);
        one.x = Math.round(view.width * (slot?.at ?? 0.5));
        one.y = slot?.row ? line.rows[slot.row - 1] : view.floor;
        if (chute) { Object.assign(one, { chute: 1, y: Math.round(hangsAt(body.up, view.floor, one.s)) }); Object.assign(one.pose, { armL: 'up', armR: 'up' }); }
        one.alpha = hidden ? PALE : 1;
        if (front && id !== front) one.tint = () => shade;
        try { drawCompanion(one, clockNow()); } catch (e) { console.error(e); continue; }
        const { l, t, r, b } = one.bbox;
        boxes.push({ id, box: { x: l / unit, y: t / unit, width: (r - l) / unit, height: (b - t) / unit } });
      }
    } finally { env.ctx = before; }
  }
  return { draw, at: (x, y) => boxes.findLast(({ box }) => x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) ?? null };
}
// One of them in what it wears, and how much room that takes, or null when it can't be drawn.
function dressed(id, design, settings, trial) {
  try {
    const one = makeCompanion(design, 1);
    applySettings(one, settings ?? {});
    if (trial) one.look = trial(design, settings.paint);
    one.size = clamp(one.size || 0, -env.MAX_S, env.MAX_S);
    hangStill(one); snapShape(one);
    return { id, one, body: bodyOf(design, one.look, one.outfit), bare: bodyOf(design, one.look, { ...one.outfit, head: 'none' }).up };
  } catch (e) { console.error(e); return null; }
}
