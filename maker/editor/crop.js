// The frame on a picture that says which part of it is used. It's there from the start, around all of it, with something to
// take hold of at each corner and edge. Dragging inside a smaller one moves it, dragging anywhere else draws a new one, and
// a click alone changes nothing. With the keyboard the arrows move it, and with Shift they change its size.
//
//   const crop = createCrop({ width, height, t, onChange(part) })     // the picture's size in pixels; part: [left, top, width, height] or null, all of it
//   crop.element.prepend(picture)                                         // what it lies on, as large as the element
//   crop.show(part); crop.focus()
import { h } from './kit.js';

const GRIPS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const NEAR = { mouse: 12, touch: 26 }, STARTS = 4, LEAST = 8;    // in the page's pixels: how near an edge takes hold of it; how far it's a drag; the smallest new one
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

let frames = 0;
export function createCrop({ width: W, height: H, t, onChange }) {
  const id = `ed-crop-${++frames}`, said = h('span', { id, class: 'ed-said', role: 'status', 'aria-atomic': 'true' });
  const grips = GRIPS.map(at => h('i', { 'data-at': at })), hole = h('b'), frame = h('div', { class: 'ed-frame-part', tabindex: '0', role: 'application', 'aria-label': t('picture.part'), 'aria-describedby': id, 'data-focus': 'picture:part' }, grips);
  const element = h('div', { class: 'ed-crop', dir: 'ltr', style: { '--ratio': W / H } }, h('span', { class: 'ed-crop-shade' }, hole), frame, said);
  let part = null, drag = null;
  const box = () => part ?? [0, 0, W, H];

  function show(next) {
    part = next && !(next[0] === 0 && next[1] === 0 && next[2] === W && next[3] === H) ? next : null;
    const [x, y, w, h] = box();
    for (const one of [frame, hole]) Object.assign(one.style, { left: `${100 * x / W}%`, top: `${100 * y / H}%`, width: `${100 * w / W}%`, height: `${100 * h / H}%` });
    said.textContent = t('at', { c: x + 1, r: y + 1, color: t('sizeOf', { w, h }) });
    element.classList.toggle('ed-has-part', !!part);
  }
  function set(next) { if (String(next) === String(box())) return; show(next); onChange(part); }
  // From two corners, in whole pixels of the picture and inside it.
  const between = (x0, y0, x1, y1) => { const [l, r] = [x0, x1].map(Math.round).sort((a, b) => a - b), [t, b] = [y0, y1].map(Math.round).sort((a, b) => a - b); return [l, t, Math.max(1, r - l), Math.max(1, b - t)]; };

  // ---------- the pointer ----------
  // Where it is in the picture, and what it would take hold of there: { x, y: which edge, or 0 }, "move" or "new".
  function at(e) { const r = element.getBoundingClientRect(), scale = r.width / W; return { x: clamp((e.clientX - r.left) / scale, 0, W), y: clamp((e.clientY - r.top) / scale, 0, H), scale, near: NEAR[e.pointerType === 'touch' ? 'touch' : 'mouse'] / scale }; }
  function gripAt({ x, y, near }) {
    const [l, t, w, k] = box(), r = l + w, b = t + k;
    if (x < l - near || x > r + near || y < t - near || y > b + near) return 'new';
    const nearer = (v, lo, hi) => { const reach = Math.min(near, (hi - lo) / 3), a = Math.abs(v - lo), z = Math.abs(v - hi); return v <= lo || a <= reach ? -1 : v >= hi || z <= reach ? 1 : 0; };   // (in a small one its middle still moves it)
    const edge = { x: nearer(x, l, r), y: nearer(y, t, b) };
    return edge.x || edge.y ? edge : part ? 'move' : 'new';
  }
  const cursorOf = grip => (grip === 'new' ? 'crosshair' : grip === 'move' ? 'move' : `${{ '-1': 'n', 1: 's', 0: '' }[grip.y]}${{ '-1': 'w', 1: 'e', 0: '' }[grip.x]}-resize`);
  element.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    e.preventDefault();                                        // (no text gets selected; the keyboard comes along by itself)
    frame.focus({ preventScroll: true });
    const from = at(e);
    drag = { id: e.pointerId, from, grip: gripAt(from), was: part, box: box(), moves: false };
    try { element.setPointerCapture(e.pointerId); } catch { /* (it's gone already) */ }
  });
  element.addEventListener('pointermove', e => {
    const to = at(e);
    if (!drag) { element.style.cursor = cursorOf(gripAt(to)); return; }
    if (e.pointerId !== drag.id) return;
    const { from, grip, box: [l, t, w, k] } = drag, dx = to.x - from.x, dy = to.y - from.y;
    if (!drag.moves && Math.hypot(dx, dy) * to.scale < STARTS) return;
    drag.moves = true;
    if (grip === 'new') set(between(from.x, from.y, to.x, to.y));
    else if (grip === 'move') set([Math.round(clamp(l + dx, 0, W - w)), Math.round(clamp(t + dy, 0, H - k)), w, k]);
    else {
      const least = Math.max(1, STARTS / to.scale);            // (an edge stops before the one across from it)
      const x0 = grip.x < 0 ? clamp(l + dx, 0, l + w - least) : l, x1 = grip.x > 0 ? clamp(l + w + dx, l + least, W) : l + w;
      const y0 = grip.y < 0 ? clamp(t + dy, 0, t + k - least) : t, y1 = grip.y > 0 ? clamp(t + k + dy, t + least, H) : t + k;
      set(between(x0, y0, x1, y1));
    }
  });
  function end(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const { grip, moves, was } = drag, { scale } = at(e), [, , w, k] = box();
    drag = null;
    if (moves && grip === 'new' && Math.min(w, k) * scale < LEAST) set(was ?? [0, 0, W, H]);   // (that was no frame but a slip)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, end);

  // ---------- the keyboard ----------
  const longest = Math.max(W, H), step = longest <= 256 ? 1 : Math.round(longest / 50);
  frame.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drag) { e.preventDefault(); e.stopPropagation(); const { was } = drag; drag = null; set(was ?? [0, 0, W, H]); return; }
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!by || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    const [l, t, w, k] = box(), [dx, dy] = by.map(n => n * step);
    if (!e.shiftKey) { set([clamp(l + dx, 0, W - w), clamp(t + dy, 0, H - k), w, k]); return; }
    // Its right and lower edge move; at the end of the picture it grows the other way.
    const grown = (from, size, d, most) => { const next = clamp(size + d, 1, most); return [Math.min(from, most - next), next]; };
    const [l2, w2] = grown(l, w, dx, W), [t2, k2] = grown(t, k, dy, H);
    set([l2, t2, w2, k2]);
  });

  show(null);
  return { element, show, focus: () => frame.focus({ preventScroll: true }) };
}
