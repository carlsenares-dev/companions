// Where a companion's eyes are, shown and corrected on its enlarged face of 8 x 8 cells. What is chosen is the box of
// its left eye, { c, r, w, h } (column, row, width, height), at most 3 wide and 4 high, in the left half. The other eye is
// its mirror image, or, once a person chose that one as well, a box of its own in the right half, `other`.
// A tap on an eye takes the whole of it, dragging takes exactly the cells it went across, in either half; with the
// keyboard the arrow keys move the frame, with Shift they change its size, and the space bar goes to the other eye.
import { t } from './strings.js';
import { h } from './dom.js';

const SIDE = 8, HALF = 4, WIDE = 3, HIGH = 4;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mirrored = box => ({ ...box, c: SIDE - box.c - box.w }), isSame = (a, b) => ['c', 'r', 'w', 'h'].every(key => a[key] === b[key]);
// Both of them, the left one first, each where it is on the face.
export const bothEyes = ({ other, ...left }) => [left, other ?? mirrored(left)];
// What is chosen once this is one of its eyes, in the half where it is. The other one goes along, as its mirror image, until a person chose
// that one too. by: the half (0 or 1) they chose the eyes that are there now in, null when they didn't.
export function withEye(eyes, box, by) {
  const half = Number(box.c >= HALF), hasOther = !!eyes && (!!eyes.other || (by !== null && by !== half)), other = hasOther ? bothEyes(eyes)[1 - half] : mirrored(box);
  const [left, right] = half ? [other, box] : [box, other];
  return isSame(mirrored(right), left) ? left : { ...left, other: right };
}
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
  return box.w <= WIDE && box.h <= HIGH ? box : { c, r, w: 1, h: 1 };
}
// The cells from one to another, as far as an eye goes, cut to the half where it began.
export function eyeAcross([c0, r0], [c1, r1]) {
  const from = c0 < HALF ? 0 : HALF;
  return around([[c0, r0], [clamp(c1, Math.max(from, c0 - WIDE + 1), Math.min(from + HALF - 1, c0 + WIDE - 1)), clamp(r1, r0 - HIGH + 1, r0 + HIGH - 1)]]);
}
// The box after an arrow key: moved a cell, or with `resize` a cell wider, narrower, higher or lower. It stays in its half.
const FIRST = { c: 1, r: 4, w: 2, h: 1 };                      // where most eyes are, when there is no box yet
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
export function eyeMoved(box, key, resize) {
  if (!box) return FIRST;
  const [dc, dr] = ARROWS[key], { c, r, w, h } = box, from = c < HALF ? 0 : HALF, to = from + HALF;
  return resize ? { c, r, w: clamp(w + dc, 1, Math.min(WIDE, to - c)), h: clamp(h + dr, 1, Math.min(HIGH, SIDE - r)) }
    : { c: clamp(c + dc, from, to - w), r: clamp(r + dr, 0, SIDE - h), w, h };
}

// The face of a companion made from a player skin, as rows of colors: the first eight rows of its front.
export const faceOf = ({ body: { art, palette } }) => art.slice(0, SIDE).map(row => [...row].map(ch => palette[ch] ?? null));

// The face with its frames. eyes: where they are, or null; by: as for withEye. at: the half whose eye the arrow keys move.
// pick(eyes, { by, typed }): another place for the one in that half, typed when it came from the keyboard, where the next key may
// follow. hold(on): the pointer is at it, so it mustn't be drawn anew meanwhile.
const CELL = 26;   // pixels (menu/css/looks.js: .eyes-face)
export function eyesPicker({ face, eyes, by, at = by ?? 0, keys, pick, hold }) {
  const canvas = h('canvas', { width: SIDE * CELL, height: SIDE * CELL, 'aria-hidden': 'true' }), paint = canvas.getContext('2d');
  face.forEach((row, r) => row.forEach((color, c) => {
    if (!color) return;
    paint.fillStyle = color;
    paint.fillRect(c * CELL, r * CELL, CELL, CELL);
  }));
  const frames = [h('span', { class: 'eye-frame' }), h('span', { class: 'eye-frame' })];
  const node = h('div', { class: 'eyes-face', role: 'application', tabindex: '0', 'data-focus': 'made:face', 'aria-describedby': keys }, canvas, ...frames);
  function show(its) {
    const both = its ? bothEyes(its) : [];
    node.setAttribute('aria-label', its ? t('made.eyesFace') : t('made.eyesNone'));
    frames.forEach((frame, i) => {
      frame.hidden = !its;
      frame.className = i === at ? 'eye-frame at' : 'eye-frame';
      if (!its) return;
      const share = v => `${(v / SIDE) * 100}%`, { c, r, w, h } = both[i];
      Object.assign(frame.style, { left: share(c), top: share(r), width: share(w), height: share(h) });
    });
  }
  show(eyes);
  function take(box, typed) {
    eyes = withEye(eyes, box, by);
    by = at = Number(box.c >= HALF);
    show(eyes);
    pick(eyes, { by, typed });
  }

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
    show(withEye(eyes, taken(), by));
  });
  node.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return;
    drag.to = cell(e);
    drag.moved ||= String(drag.to) !== String(drag.from);
    show(withEye(eyes, taken(), by));
  });
  function end(e) {
    if (e.pointerId !== drag?.id) return;
    const box = e.type === 'pointerup' ? taken() : null;
    drag = null;
    if (box) take(box, false); else show(eyes);
    hold(false);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(type, end);
  node.addEventListener('keydown', e => {
    if (!(e.key === ' ' || Object.hasOwn(ARROWS, e.key)) || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (e.key !== ' ') take(eyeMoved(eyes && bothEyes(eyes)[at], e.key, e.shiftKey), true);
    else if (eyes) { at = 1 - at; show(eyes); }
  });
  return node;
}
