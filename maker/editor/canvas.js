// The grid somebody draws on. It shows a drawing and tells where the pointer or the keyboard is on it, in squares; it
// doesn't know what a tool does or what a drawing belongs to, so the same grid can show any of a companion's drawings.
//
//   const grid = createGrid(parent, { describe, keys, on })
//   grid.show({ key, art, colors, fixed, tools, label, ready, before })   the drawing. key: another one is another drawing, fixed:
//                                   its size can't change, tools: false when nothing can be drawn on it, label: its name,
//                                   ready: [[column, row, color]] that lie on it, whatever is colored under them,
//                                   before: the rows of another one as large, whose outline is seen over this one
//   grid.hold(squares, color)       these are shown over it until show() is called: a stroke that isn't kept yet
//   grid.pen({ color, tip, mirror })  what a press would do, shown under the pointer (color null: it empties; tip 0: nothing)
//   grid.select(box)                a frame around a box, or none (null)
//   grid.marks(list, chosen)        what can be taken hold of on it, chosen: the id of the one that is: marks.js has what is in the
//                                   list, here each has a `label` for screen readers, the first of a kind its `name`, and one
//                                   that can be taken away what its × is called (`away`). title: what the pointer over it shows,
//                                   if anything. grabs: false, the pointer doesn't take
//                                   hold of it. They can be reached with the Tab key
//   grid.tapping(on)                a press only tells which square it was on, and draws nothing
//   grid.busy()                     whether a pointer is held on it
//   grid.release()                  that pointer does nothing more until it's pressed again; nothing is told but free().
//                                   True when there was one, also a finger that hadn't colored anything yet
//   grid.over                       an element as large as the drawing and over it, for what else belongs there
//   grid.reveal()                   scrolls to it when it's out of sight
//   grid.focus({ stays })           the keyboard is on it, in sight. stays: nothing scrolls for that before the next key does it
//   grid.say(text), grid.destroy()
//
// on: down(place, grip), move(places), up()   one press, from its beginning to its end. grip: { id, way } when it began on a mark
//                                   that can be taken hold of; way: the sides it's held by, [-1 | 0 | 1, -1 | 0 | 1], null: all of it
//     cancel()                      ... taken back: the system broke it off
//     leave()                       ... ended by something else: another finger, also one on the grid, its capture was
//                                   lost, or the grid has another size or place than when it was last told about
//     free()                        no pointer is held any more, whatever came of it
//     pick(square)                  a right click or a long press: the color there, and nothing is drawn
//     canPick()                     false while a long press is for something else
//     press(square)                 Space or Enter on the square the keyboard is on
//     settle()                      Space or Enter while a pointer is held: done, as if it had been let go
//     over(square)                  a mouse or a pen is over another square than before, also while it's held; null: it isn't on
//                                   the grid any more (once)
//     arrow([dx, dy], event)        true when it did something with the arrow key; else the keyboard's square moves
//     cursor(square)                the keyboard went on to that one
//     confirm(square)               Space or Enter: true when it was about something else than coloring (square null: the
//                                   keyboard's cursor doesn't show yet)
//     locked()                      somebody wants to draw on a drawing that has no tools
//     tap(square, last)             a press while tapping: the square it began on, and the one it was let go on
//     hold(id), away(id)            a mark the keyboard went to, and the × of one
// describe(square): what a screen reader says about it. keys: what the keys do here, which it says once it's in the grid.
// place: [x, y] in squares with fractions, also outside.
//
// The canvas has the drawing and its thin lines, one screen pixel to one of its own, and nothing where nothing is drawn: there
// the paper shows, a dot in each square (styles.js). What moves about on it (the square under the pointer, frames, the middle)
// are elements over it, so moving them draws nothing again.
import { GRID_LINE } from '../../ui/menu/css/look.js';
import { h } from '../../ui/dom.js';
import { whenLost } from '../../ui/lost.js';
import { svgFrom } from '../../ui/svg.js';
import { icon } from './icons.js';
import { mirrorColumn, tipAt } from './tools.js';

const LEAST = 6, MOST = 64;                                    // CSS pixels a square is wide
const LINES = 8;                                               // ... from which on there are lines between them
const LONG_PRESS = 450, STILL = 8;                             // ms a finger rests on a square, and how far it may move
const REACH = { mouse: 6, touch: 14 }, HAT = { mouse: 5, touch: 12 }, DOT = 8;   // CSS pixels around an edge, the hat's line and a dot that belong to them
const BESIDE = 0.3, POINT = 0.5;                               // ... but never more of a square than that, around the ends of a line and the corners of a frame a little more
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

// What a pointer at a place would take hold of, { id, way }, or null: the dots first, then the hat's line, then the frame that
// is taken, then whatever it's on. sq: how many CSS pixels a square is wide, kind: "mouse" or "touch".
// Beside a line or a frame there are squares to color. Their middle stays free for that, however small they are.
export function gripOn(marks, chosen, [x, y], sq, kind) {
  const near = (REACH[kind] ?? REACH.mouse) / sq, beside = Math.min(near, BESIDE), point = Math.min(near, POINT), far = (a, b) => Math.hypot(x - a, y - b);
  const isIn = ([c0, r0, c1, r1], out = 0) => x >= c0 - out && x <= c1 + 1 + out && y >= r0 - out && y <= r1 + 1 + out, inFrame = marks.some(({ box, how }) => box && how !== 'head' && isIn(box));
  // (Inside, an edge is never more than a quarter of it, so that something is left to move it by.)
  const side = (v, lo, hi) => { const inside = Math.min(near, (hi - lo) / 4); return v < lo + inside ? -1 : v > hi - inside ? 1 : 0; };
  const held = marks.filter(one => one.grabs !== false), sorted = [...held].sort((a, b) => (b.id === chosen) - (a.id === chosen));
  for (const { id, at } of sorted) if (at && far(at[0] / 2, at[1] / 2) <= (inFrame ? Math.max(DOT / sq, near) : beside)) return { id, way: null };
  for (const { id, how, box } of held) if (how === 'head') {
    const [a, b, line] = [box[0], box[2] + 1, box[1]], isOn = x >= a && x <= b && Math.abs(y - line) <= Math.min((HAT[kind] ?? HAT.mouse) / sq, BESIDE);
    if (isOn || Math.min(far(a, line), far(b, line)) <= point) { const way = side(x, a, b); return { id, way: way ? [way, 0] : null }; }
  }
  for (const { id, box, how, sizes } of sorted) {
    if (!box || how === 'head') continue;
    const [c0, r0, c1, r1] = [box[0], box[1], box[2] + 1, box[3] + 1];
    if (id !== chosen) { if (isIn(box)) return { id, way: null }; continue; }
    if (!isIn(box, beside) && Math.min(far(c0, r0), far(c1, r0), far(c0, r1), far(c1, r1)) > point) continue;
    const way = [sizes[0] ? side(x, c0, c1) : 0, sizes[1] ? side(y, r0, r1) : 0];
    return { id, way: way[0] || way[1] ? way : null };
  }
  return null;
}

// The way round what is drawn in these rows, for an SVG path in squares: every edge between something and nothing, as long as it
// goes on in one line.
export function wayRound(rows) {
  const [w, tall] = [rows[0]?.length ?? 0, rows.length], is = (c, r) => (rows[r]?.[c] ?? '.') !== '.';
  const lines = [];
  const along = (most, isEdge, line) => { for (let from = 0, i = 0; i <= most; i++) if (i === most || !isEdge(i)) { if (i > from) lines.push(line(from, i - from)); from = i + 1; } };
  for (let r = 0; r <= tall; r++) along(w, c => is(c, r - 1) !== is(c, r), (c, n) => `M${c} ${r}h${n}`);
  for (let c = 0; c <= w; c++) along(tall, r => is(c - 1, r) !== is(c, r), (r, n) => `M${c} ${r}v${n}`);
  return lines.join('');
}

let grids = 0;                                                 // (each names the element with its keys)
export function createGrid(parent, { describe = () => '', keys = '', on = {} } = {}) {
  const tell = (name, ...args) => on[name]?.(...args);
  const canvas = h('canvas', { class: 'ed-squares', 'aria-hidden': 'true' }), pen = canvas.getContext('2d');
  const outline = svgFrom('<svg class="ed-outline" aria-hidden="true" preserveAspectRatio="none"><path/><path/></svg>'), rounds = [...outline.children];
  const middle = h('div', { class: 'ed-middle', hidden: true }), hovers = [0, 1].map(() => h('div', { class: 'ed-hover', hidden: true }));
  const frame = h('div', { class: 'ed-frame', hidden: true }), cursor = h('div', { class: 'ed-cursor', hidden: true });
  // (The grid takes keys of its own, and says itself what is under them.)
  const paper = h('div', { class: 'ed-paper', dir: 'ltr', tabindex: '0', role: 'application', 'data-focus': 'grid' }, canvas, outline, middle, frame, ...hovers, cursor);
  const said = h('div', { class: 'ed-said', role: 'status' }), over = h('div', { class: 'ed-over' }), heldMarks = h('div', { class: 'ed-marks' }), how = h('span', { id: `ed-grid-${++grids}`, hidden: true }, keys), place = h('div', { class: 'ed-place' }, paper, over, said, how);
  over.append(heldMarks);
  parent.append(place);

  let drawing = null, width = 0, height = 0, shown = [];       // what the canvas shows: the color of each square, or null
  let held = new Map(), ready = new Map();                     // the squares over it and what lies on them, by their place in `shown`
  let k = 0, sq = 0;                                           // a square in the screen's pixels, and in CSS pixels
  let brush = { color: null, tip: 1, mirror: false }, under = null, at = [0, 0], taps = false;
  let isOver = null;                                           // the square `over` was told last

  // ---------- how big ----------
  function fit() {
    if (!drawing || !place.clientWidth || !place.clientHeight) return;
    const dpr = devicePixelRatio || 1, room = Math.min(place.clientWidth / width, place.clientHeight / height);
    const next = Math.max(Math.ceil(LEAST * dpr), Math.min(Math.floor(room * dpr), Math.floor(MOST * dpr)));
    const [w, tall] = [next * width, next * height], same = canvas.width === w && canvas.height === tall && next === k;
    k = next; sq = k / dpr;
    // Whole pixels of the screen, also where it begins.
    for (const [side, free, long] of [['left', place.clientWidth, w / dpr], ['top', place.clientHeight, tall / dpr]]) for (const one of [paper, over]) one.style[side] = `${Math.max(0, Math.round((free - long) / 2 * dpr) / dpr)}px`;
    for (const one of [paper, over]) { one.style.width = `${w / dpr}px`; one.style.height = `${tall / dpr}px`; }
    paper.style.setProperty('--sq', `${sq}px`);
    if (same) return;
    canvas.width = w; canvas.height = tall;                    // (this empties it)
    shown = shown.map(() => undefined);
    draw();
    placeAll();
  }
  const unheard = whenLost(() => { canvas.width = 0; fit(); });
  const sizing = new ResizeObserver(fit);
  sizing.observe(place);
  // Moved to a screen with other pixels, or zoomed: a new question each time, because it asks for one value.
  let density = null;
  function watchDensity() {
    density?.removeEventListener('change', watchDensity);
    density = matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`);
    density.addEventListener('change', watchDensity);
    fit();
  }

  // ---------- the squares ----------
  function square(c, r, color) {
    const i = r * width + c, lies = ready.get(i), key = lies ? `${color} ${lies}` : color, x = c * k, y = r * k, thin = sq >= LINES ? Math.max(1, Math.round((devicePixelRatio || 1) / 2)) : 0;
    if (shown[i] === key) return;
    shown[i] = key;
    pen.clearRect(x, y, k, k);
    if (color) { pen.fillStyle = color; pen.fillRect(x, y, k, k); }
    if (thin) {
      pen.fillStyle = GRID_LINE;
      if (c) pen.fillRect(x, y, thin, k);
      if (r) pen.fillRect(x + (c ? thin : 0), y, k - (c ? thin : 0), thin);   // (to its own edge: over the next square's it would get darker each time)
    }
    // (A little smaller than a square, so that it's seen to lie there.)
    if (lies) { const inset = Math.max(1, Math.round(k / 12)); pen.fillStyle = lies; pen.fillRect(x + inset, y + inset, k - 2 * inset + thin, k - 2 * inset + thin); }
  }
  // Only what is different from what is there already.
  function draw() {
    if (!k) return;
    const { art, colors } = drawing;
    for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
      const ch = art[r][c], over = held.get(r * width + c);
      square(c, r, over !== undefined ? over : ch === '.' ? null : colors[ch] ?? null);
    }
  }
  function show(next) {
    const other = !drawing || next.key !== drawing.key, [w, tall] = [next.art[0].length, next.art.length];
    drawing = next;
    held = new Map();
    ready = new Map((next.ready ?? []).filter(([c, r]) => c >= 0 && r >= 0 && c < w && r < tall).map(([c, r, color]) => [r * w + c, color]));
    if (next.label !== undefined && paper.getAttribute('aria-label') !== next.label) paper.setAttribute('aria-label', next.label);
    if (other || w !== width || tall !== height) {
      width = w; height = tall; shown = Array(width * height).fill(undefined);
      place.parentElement.style.setProperty('--cols', w); place.parentElement.style.setProperty('--rows', tall);   // (for how much room it takes)
      at = [Math.min(at[0], width - 1), Math.min(at[1], height - 1)];
      canvas.width = 0;                                        // (fit draws all of it, whatever size it had)
      fit();
    } else draw();
    const round = next.before ? wayRound(next.before) : '';
    outline.toggleAttribute('hidden', !round);
    if (round) { outline.setAttribute('viewBox', `0 0 ${w} ${tall}`); for (const path of rounds) path.setAttribute('d', round); }
    paper.classList.toggle('ed-locked', next.tools === false);
    explain();
    placeAll();
  }
  // (Where a press doesn't color anything it isn't said.)
  function explain() {
    const isSaid = !!keys && drawing?.tools !== false && !taps;
    if (isSaid === paper.hasAttribute('aria-describedby')) return;
    if (isSaid) paper.setAttribute('aria-describedby', how.id); else paper.removeAttribute('aria-describedby');
  }
  const hold = (squares, color) => { for (const [c, r] of squares) { held.set(r * width + c, color); square(c, r, color); } };

  // ---------- what lies over them ----------
  function put(el, [c0, r0, c1, r1]) {
    for (const [side, n] of [['left', c0], ['top', r0], ['width', c1 - c0 + 1], ['height', r1 - r0 + 1]]) el.style[side] = `${n * sq}px`;
    el.hidden = false;
  }
  let selected = null, marks = [], chosen = null;
  // Each mark is one element for as long as it's there, so that the keyboard stays on it while it's moved.
  const markEls = new Map();                                   // id -> its element
  const cross = h('button', { type: 'button', class: 'ed-mark-x', tabindex: '-1', hidden: true, onclick: () => tell('away', chosen) }, icon('close'));
  heldMarks.append(cross);
  function markEl(id) {
    const el = h('div', { class: 'ed-mark', tabindex: '0', role: 'button', 'data-focus': `mark:${id}`, 'data-id': id }, h('b', { 'aria-hidden': 'true' }), ...[0, 1, 2, 3].map(() => h('i', { 'aria-hidden': 'true' })));
    const hold = () => { if (chosen !== id) tell('hold', id); };
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) hold(); });
    el.addEventListener('keydown', e => {
      const way = ARROWS[e.key];
      if (e.metaKey || e.ctrlKey || e.altKey || press) return;
      if (way) { e.preventDefault(); hold(); tell('arrow', way, e); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tell('confirm', null); }
      else if (e.key === 'Delete' || e.key === 'Backspace') hold();   // (the editor takes it away)
    });
    markEls.set(id, el);
    return el;
  }
  function placeMarks() {
    const on = heldMarks.getRootNode().activeElement, had = heldMarks.contains(on) && on;
    for (const [id, el] of markEls) if (!marks.some(one => one.id === id)) { markEls.delete(id); el.remove(); }
    for (const one of marks) {
      const el = markEls.get(one.id) ?? markEl(one.id), [x, y, w, tall] = one.at ? [one.at[0] / 2, one.at[1] / 2, 0, 0] : [one.box[0], one.box[1], one.box[2] - one.box[0] + 1, one.how === 'head' ? 0 : one.box[3] - one.box[1] + 1];
      el.className = `ed-mark ${one.how}${one.id === chosen ? ' on' : ''}${one.sizes[0] || one.sizes[1] ? ' sizes' : ''}`;
      for (const [side, n] of [['left', x], ['top', y], ['width', w], ['height', tall]]) el.style[side] = `${n * sq}px`;
      el.setAttribute('aria-label', one.label ?? ''); el.firstChild.textContent = one.name ?? '';
      el.classList.toggle('low', y * sq < 18);                 // (no room for its name above it)
      if (!el.isConnected) heldMarks.insertBefore(el, cross);
    }
    const taken = marks.find(one => one.id === chosen);
    cross.hidden = !taken?.goes || !!press;
    if (!cross.hidden) {
      const [x, y] = taken.at ? taken.at.map(v => v / 2) : [taken.box[2] + 1, taken.box[1]];
      cross.style.left = `${Math.min(x * sq + 13, width * sq)}px`; cross.style.top = `${Math.max(0, y * sq - 13)}px`;
      cross.title = taken.away ?? ''; cross.setAttribute('aria-label', taken.away ?? '');
    }
    if (had && !heldMarks.contains(heldMarks.getRootNode().activeElement)) paper.focus({ preventScroll: true });
  }
  const gripAt = (at, kind) => gripOn(marks, chosen, at, sq, kind);
  const CURSORS = { '0,0': 'move', '1,0': 'ew-resize', '0,1': 'ns-resize', '1,1': 'nwse-resize', '1,-1': 'nesw-resize' };
  const cursorFor = grip => (!grip ? '' : CURSORS[grip.way ? (grip.way[0] ? [1, Math.abs(grip.way[1]) && grip.way[0] * grip.way[1]] : [0, 1]) : '0,0'] ?? 'move');
  function placeAll() {
    middle.hidden = !brush.mirror || drawing?.tools === false;
    middle.style.left = `${width * sq / 2}px`;
    if (selected) put(frame, selected); else frame.hidden = true;
    placeMarks();
    if (!cursor.hidden) put(cursor, [...at, ...at]);
    hover();
  }
  // The squares a press would color, in that color.
  function hover() {
    const grip = press ? press.grip : under && gripAt(under, 'mouse'), tip = brush.tip, over = under && tip && drawing?.tools !== false && !taps && !grip ? tipAt(under, tip) : null;
    paper.style.cursor = cursorFor(grip) || (taps ? 'pointer' : '');
    // (Marks take no pointer themselves, so the grid says what is under it.)
    const says = (grip && marks.find(one => one.id === grip.id)?.title) ?? '';
    if (paper.title !== says) paper.title = says;
    hovers.forEach((el, i) => {
      const c = over && (i ? mirrorColumn(over[0], width) - tip + 1 : over[0]);
      el.hidden = !over || (i === 1 && (!brush.mirror || c === over[0])) || over[0] + tip <= 0 || over[0] >= width || over[1] + tip <= 0 || over[1] >= height;
      if (el.hidden) return;
      put(el, [c, over[1], c + tip - 1, over[1] + tip - 1]);
      el.style.backgroundColor = brush.color ?? 'transparent';
      el.classList.toggle('ed-empties', !brush.color);
    });
    const now = under && isOn(under) ? squareOf(under) : null;
    if (String(now) !== String(isOver)) { isOver = now; tell('over', now); }
  }

  // ---------- the pointer ----------
  // One pointer draws at a time, and is held until it's let go. A finger's first square waits until it moves or is
  // lifted, because a finger that rests there wants the color: until then nothing is drawn, and whatever else happens
  // nothing comes of it. `spent`: these pointers are still down, but their press has ended.
  // `box`: where the grid was when the pointer was last told about, `last`: where on the page the pointer was. A stroke
  // belongs to that: once the window has another size, or something was scrolled, the same spot is another square, and
  // nobody meant to color that one.
  let press = null, spent = new Set();
  const placeOf = (e, box = paper.getBoundingClientRect()) => [(e.clientX - box.left) / sq, (e.clientY - box.top) / sq];
  const isOn = ([x, y]) => x >= 0 && y >= 0 && x < width && y < height;
  const squareOf = p => tipAt(p);

  // (What a press changes in the line over the grid can move the grid a little: that is part of the press.)
  function told(name, ...what) {
    tell(name, ...what);
    if (press) { fit(); press.box = paper.getBoundingClientRect(); }
  }
  const isElsewhere = box => ['left', 'top', 'width', 'height'].some(side => Math.abs(box[side] - press.box[side]) > 0.5);
  function begin(p) {
    press.began = true; clearTimeout(press.timer);
    told('down', p, press.grip, press.alt);
  }
  // how: 'up' (let go), 'cancel', 'leave' or 'rested'; null: whoever ends it knows already.
  function end(how) {
    if (!press) return;
    const { id, began, first, timer, grip, alt, only, over } = press;
    clearTimeout(timer);
    press = null; spent.add(id);
    try { paper.releasePointerCapture(id); } catch { /* it's gone already */ }
    if (only) { if (how === 'up' && isOn(first)) tell('tap', squareOf(first), over); }
    else if (began) { if (how) tell(how); }
    else if (how === 'up') { tell('down', first, grip, alt); tell('up'); }
    else if (how === 'rested' && isOn(first)) tell('pick', squareOf(first));
    tell('free');
    placeMarks();
  }

  function onDown(e) {
    if (e.isPrimary) spent = new Set();
    if (press) { if (e.pointerId !== press.id) { spent.add(e.pointerId); end('leave'); } return; }   // (a second finger)
    if (spent.size) { spent.add(e.pointerId); return; }
    const p = placeOf(e), finger = e.pointerType === 'touch';
    cursor.hidden = true;
    at = squareOf(p).map((v, i) => Math.min([width, height][i] - 1, Math.max(0, v)));
    paper.focus({ preventScroll: true });
    e.preventDefault();                                        // (no text gets selected, and the focus stays)
    if (drawing?.tools === false && !taps) { tell('locked'); return; }
    if (e.button === 2 || (e.button === 0 && e.ctrlKey)) { if (!taps && isOn(p)) tell('pick', squareOf(p)); return; }
    if (e.button !== 0) return;
    press = { id: e.pointerId, first: p, from: [e.clientX, e.clientY], last: [e.clientX, e.clientY], box: paper.getBoundingClientRect(), began: false, timer: null, grip: gripAt(p, e.pointerType), alt: e.altKey, only: false, over: squareOf(p) };
    press.only = taps && !press.grip;                          // (a click that is only asked where it was)
    try { paper.setPointerCapture(e.pointerId); } catch { /* one that a test made up can't be held */ }
    under = finger ? null : p;
    hover();
    if (press.only) return;
    if (finger && !press.grip) {
      if (tell('canPick') !== false) press.timer = setTimeout(() => end(isElsewhere(paper.getBoundingClientRect()) ? 'leave' : 'rested'), LONG_PRESS);
    } else begin(p);
  }
  function onMove(e) {
    if (!press || e.pointerId !== press.id) {
      if (e.pointerType === 'touch' || press) return;
      under = placeOf(e);
      hover();
      return;
    }
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { end('up'); return; }   // (it was let go where nobody told us)
    const box = paper.getBoundingClientRect(), elsewhere = isElsewhere(box), all = e.getCoalescedEvents?.() ?? [], places = (all.length ? all : [e]).map(one => placeOf(one, box));
    press.last = [e.clientX, e.clientY];
    if (e.pointerType !== 'touch') { under = places.at(-1); hover(); }
    if (press.only) { press.over = squareOf(places.at(-1)); return; }
    if (!press.began) {
      const [c, r] = squareOf(press.first), [x, y] = squareOf(places.at(-1)), far = Math.hypot(e.clientX - press.from[0], e.clientY - press.from[1]) > STILL;
      if (!far && (elsewhere || (c === x && r === y))) return;
      if (!elsewhere) begin(press.first);
    }
    if (elsewhere) end('leave'); else told('move', places);
  }
  const onUp = e => {
    if (press?.id === e.pointerId) {
      press.over = squareOf(placeOf(e));
      const went = e.clientX !== press.last[0] || e.clientY !== press.last[1];
      if (press.began && went && !isElsewhere(paper.getBoundingClientRect())) tell('move', [placeOf(e)]);
      end('up');
    }
    spent.delete(e.pointerId);
  };
  const onCancel = e => { if (press?.id === e.pointerId) end('cancel'); };
  const onLost = e => { if (press?.id === e.pointerId) end('leave'); };
  const onLeave = () => { if (press) return; under = null; hover(); };
  // Anywhere on the page: another finger, and one that is lifted after its press had ended here.
  const onOther = e => { if (press && e.pointerId !== press.id && !e.composedPath().includes(paper)) end('leave'); };
  const onGone = e => spent.delete(e.pointerId);
  const ANYWHERE = [['pointerdown', onOther], ['pointerup', onGone], ['pointercancel', onGone]];
  for (const [type, does] of [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onCancel], ['lostpointercapture', onLost], ['pointerleave', onLeave],
    ['contextmenu', e => e.preventDefault()], ['keydown', onKey], ['blur', () => { cursor.hidden = true; }], ['focus', onFocus]]) paper.addEventListener(type, does);
  for (const [type, does] of ANYWHERE) addEventListener(type, does, true);

  // ---------- the keyboard ----------
  const say = () => { said.textContent = describe(at); };
  function showCursor() {
    cursor.hidden = false;
    put(cursor, [...at, ...at]);
    say();
  }
  function onFocus() { if (!drawing) return; if (paper.matches(':focus-visible')) showCursor(); else say(); }
  const reveal = () => place.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  function onKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !drawing) return;
    const way = ARROWS[e.key];
    if (way || e.key === ' ' || e.key === 'Enter') reveal();
    if (way) {
      e.preventDefault();
      if (press || tell('arrow', way, e)) return;
      if (!cursor.hidden) at = at.map((v, i) => Math.min([width, height][i] - 1, Math.max(0, v + way[i])));   // (the first press only shows where it is)
      tell('cursor', at);
      showCursor();
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (press) { tell('settle'); return; }
      if (tell('confirm', cursor.hidden ? null : at)) return;
      if (cursor.hidden) { showCursor(); return; }
      if (taps) tell('tap', at); else if (drawing.tools === false) tell('locked'); else tell('press', at);
      say();
    }
  }

  watchDensity();
  return {
    show, hold,
    say(text) { said.textContent = text; },
    pen(next) { brush = { ...brush, ...next }; placeAll(); },
    select(box) { selected = box; placeAll(); },
    marks(list, one = null) { marks = list; chosen = one; placeMarks(); hover(); },
    tapping(isOn) { taps = isOn; explain(); placeAll(); },
    busy: () => !!press,
    release() { const was = !!press; end(null); return was; },
    focus({ stays = false } = {}) { paper.focus({ preventScroll: true }); if (!stays) reveal(); },
    reveal,
    over,
    destroy() {
      unheard();
      if (press) { clearTimeout(press.timer); press = null; }
      sizing.disconnect();
      density.removeEventListener('change', watchDensity);
      for (const [type, does] of ANYWHERE) removeEventListener(type, does, true);
      place.remove();
    },
  };
}
