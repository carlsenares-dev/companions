// Where a companion's eyes are, shown and corrected on its enlarged face of 8 x 8 cells. What is chosen is one
// box in the left half, { c, r, w, h } (column, row, width, height), at most 3 wide and 4 high; the other
// eye is its mirror image. A tap on an eye takes the whole of it, dragging takes exactly the cells it went
// across, in either half; with the keyboard the arrow keys move the frame, with Shift they change its size.
import { t } from './strings.js';
import { h } from './dom.js';

const SIDE = 8, HALF = 4, WIDE = 3, HIGH = 4;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const inLeft = box => (box.c >= HALF ? { ...box, c: SIDE - box.c - box.w } : box);
const around = cells => {
  const cs = cells.map(([c]) => c), rs = cells.map(([, r]) => r), c = Math.min(...cs), r = Math.min(...rs);
  return { c, r, w: Math.max(...cs) - c + 1, h: Math.max(...rs) - r + 1 };
};

// The whole eye a cell belongs to: the cells of its color joined to it, in its half of the face. More than an
// eye can have (skin, a visor): only the cell itself. face: rows of colors.
export function eyeAt(face, c, r) {
  const from = c < HALF ? 0 : HALF, eye = [[c, r]], isIn = (x, y) => eye.some(([a, b]) => a === x && b === y);
  for (let i = 0; i < eye.length; i++) {
    const [x, y] = eye[i];
    for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (a >= from && a < from + HALF && face[b]?.[a] === face[r][c] && !isIn(a, b)) eye.push([a, b]);
    }
  }
  const box = around(eye);
  return inLeft(box.w <= WIDE && box.h <= HIGH ? box : { c, r, w: 1, h: 1 });
}
// The cells from one to another, as far as an eye goes, cut to the half where it began.
export function eyeAcross([c0, r0], [c1, r1]) {
  const from = c0 < HALF ? 0 : HALF;
  return inLeft(around([[c0, r0], [clamp(c1, Math.max(from, c0 - WIDE + 1), Math.min(from + HALF - 1, c0 + WIDE - 1)), clamp(r1, r0 - HIGH + 1, r0 + HIGH - 1)]]));
}
// The box after an arrow key: moved a cell, or with `resize` a cell wider, narrower, higher or lower.
const FIRST = { c: 1, r: 4, w: 2, h: 1 };                      // where most eyes are, when there is no box yet
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export function eyeMoved(box, key, resize) {
  if (!box) return FIRST;
  const [dc, dr] = ARROWS[key], { c, r, w, h } = box;
  return resize ? { c, r, w: clamp(w + dc, 1, Math.min(WIDE, HALF - c)), h: clamp(h + dr, 1, Math.min(HIGH, SIDE - r)) }
    : { c: clamp(c + dc, 0, HALF - w), r: clamp(r + dr, 0, SIDE - h), w, h };
}

// The face of a companion made from a player skin, as rows of colors: the first eight rows of its front.
export const faceOf = ({ body: { art, palette } }) => art.slice(0, SIDE).map(row => [...row].map(ch => palette[ch] ?? null));

// The face with its frames. box: where the eyes are, or null. pick(box, { typed }): another place, typed when it
// came from the keyboard, where the next key may follow. hold(on): the pointer is at it, so it mustn't be
// drawn anew meanwhile.
const CELL = 26;   // pixels (menu/css/looks.js: .eyes-face)
export function eyesPicker({ face, box, keys, pick, hold }) {
  const canvas = h('canvas', { width: SIDE * CELL, height: SIDE * CELL, 'aria-hidden': 'true' }), paint = canvas.getContext('2d');
  face.forEach((row, r) => row.forEach((color, c) => {
    if (!color) return;
    paint.fillStyle = color;
    paint.fillRect(c * CELL, r * CELL, CELL, CELL);
  }));
  const frames = [h('span', { class: 'eye-frame' }), h('span', { class: 'eye-frame' })];
  const node = h('div', { class: 'eyes-face', role: 'application', tabindex: '0', 'data-focus': 'made:face', 'aria-describedby': keys }, canvas, ...frames);
  function show(at) {
    node.setAttribute('aria-label', at ? t('made.eyesFace') : t('made.eyesNone'));
    frames.forEach((frame, i) => {
      frame.hidden = !at;
      if (!at) return;
      const share = v => `${(v / SIDE) * 100}%`;
      Object.assign(frame.style, { left: share(i ? SIDE - at.c - at.w : at.c), top: share(at.r), width: share(at.w), height: share(at.h) });
    });
  }
  show(box);

  let drag = null;   // { id, from, to }: the cells it began at and is over
  const cell = e => {
    const r = node.getBoundingClientRect(), at = (v, size) => clamp(Math.floor((v / size) * SIDE), 0, SIDE - 1);
    return [at(e.clientX - r.left - node.clientLeft, node.clientWidth), at(e.clientY - r.top - node.clientTop, node.clientHeight)];
  };
  const taken = () => (drag.moved ? eyeAcross(drag.from, drag.to) : eyeAt(face, ...drag.from));
  node.addEventListener('pointerdown', e => {
    if (drag || e.button > 0) return;
    drag = { id: e.pointerId, from: cell(e), to: cell(e), moved: false };
    hold(true);
    try { node.setPointerCapture(e.pointerId); } catch { /* (already let go) */ }
    show(taken());
  });
  node.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    drag.to = cell(e);
    drag.moved ||= String(drag.to) !== String(drag.from);
    show(taken());
  });
  function end(e) {
    if (e.pointerId !== drag?.id) return;
    if (e.type === 'pointerup') box = taken();
    drag = null;
    show(box);
    if (e.type === 'pointerup') pick(box, { typed: false });
    hold(false);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, end);
  node.addEventListener('keydown', e => {
    if (!Object.hasOwn(ARROWS, e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    box = eyeMoved(box, e.key, e.shiftKey);
    show(box);
    pick(box, { typed: true });
  });
  return node;
}
