// The picture of the lying snow. Each heap of the field (field.js) has a small canvas of its own, of finer pixels than whoever stands in it: so its long slopes are calm. It is
// drawn again only when the field says that something about it changed (`dirty`); when that may wait (`waits`: it was trodden on, or grew), not before the last time
// is a moment ago, or a little longer when snow only lands, settles or melts there (`calm`). Into the frame it goes as it is. It is kept in the heap's `strip`: { canvas, ctx, m, lips, rows, tall, white, front, low, print, fine, bare, at, wall, since }. m is how many fine
// pixels a unit has (`fine` in snow.js), lips how many columns of them it goes on beside the edge at either end, rows how many it can be high, with those over the corner. For each fine column: `tall`, `white`,
// `front`, `low` and `print` as measure() works them out; `fine` is `tall` on the edge itself. bare: there is none; at and wall: when it was drawn (by the runtime's clock and by the wall's), since: after how many losses.
import { env, hash } from '../core.js';
import { keeps } from '../lost.js';
import { cut } from '../cover.js';

// A half of a unit isn't always a whole pixel of the page: a box from (x1, y1) to (x2, y2) on the screen's own pixels.
export function box(ctx, x1, y1, x2, y2) {
  const dpr = globalThis.devicePixelRatio || 1, on = v => Math.round(v * dpr) / dpr, left = on(x1), top = on(y1);
  ctx.fillRect(left, top, on(x2) - left, on(y2) - top);
}

let lost = 0;                                              // how often the browser has lost the pictures: those from before that are made again
keeps(() => { lost++; });

// A heap's picture, twice, one above the other: all of it, and only the drift in front of whoever stands in it. Each has a row for each fine pixel that it can be high, the highest first, then those
// that go down over the window's round corner. White on top, where the light falls, its uppermost row a hint of blue, or on a white page a hill would seem to end lower; a soft blue inside, and in front a little more of that: all three follow the same calm line. (No line around it: that looks like something drawn.)
function draw(heap, kind, S, now, wall) {
  const { n, max, sides } = heap, { colors, mounds: { fine: m, over } } = kind, lips = sides.map(px => m * Math.floor(px / S)), wide = m * n + lips[0] + lips[1], high = m * max, rows = high + m * Math.ceil(over);      // (whole units: its picture lies on whole pixels of the page)
  if (!heap.strip) { const canvas = document.createElement('canvas'); heap.strip = { since: lost, canvas, ctx: canvas.getContext('2d'), m, fine: new Uint8Array(0), bare: true, at: 0, wall: 0 }; }
  const { strip } = heap, { canvas, ctx } = strip;
  Object.assign(strip, { at: now, wall, lips, rows, m });
  if (canvas.width !== wide || canvas.height !== 2 * rows || strip.since !== lost) { canvas.width = wide; canvas.height = 2 * rows; strip.since = lost; }   // (which also wipes it)
  else ctx.clearRect(0, 0, wide, 2 * rows);
  measure(heap, kind, S, wide);
  if (!strip.bare) {
    const { tall, white, front, low, print } = strip;
    // (level: 1 right on the edge, 0 and less over it.)
    const color = (k, level) => {
      if (level > tall[k] || level <= -low[k] || !tall[k]) return null;
      if (print[k] && level === front[k] + 1) return colors.print;
      if (tall[k] === 1) return colors.body;
      return level > tall[k] - white[k] ? (level === tall[k] && tall[k] > 2 ? colors.edge : colors.top) : level > front[k] ? colors.body : colors.front;
    };
    let top = 0, near = m;                                  // (nothing is any higher than that, in the whole picture and in front)
    for (let k = 0; k < wide; k++) { top = Math.max(top, tall[k]); near = Math.max(near, front[k]); }
    bands(ctx, wide, high - top, rows, 0, (k, row) => color(k, high - row));
    bands(ctx, wide, high - near, rows, rows, (k, row) => (high - row > Math.max(m, front[k]) ? null : color(k, high - row)));
  }
  heap.dirty = false;
}
// Fills the rows [first, rows) of a picture, as long boxes of one color each.
function bands(ctx, wide, first, rows, y, color) {
  for (let row = first; row < rows; row++) for (let from = 0, k = 0, was = null; k <= wide; k++) {
    const next = k < wide ? color(k, row) : null;
    if (next === was) continue;
    if (was) { ctx.fillStyle = was; ctx.fillRect(from, y + row, k - from, 1); }
    from = k; was = next;
  }
}

// How high it is drawn on each fine column (`tall`), how much of that is `white`, how high the drift in front is, and how far it goes down over the corner (`low`): all from one line, that of the snow
// evened out a little. `fine` is the same without what is beside the edge, for whoever asks how high it is there (field.js).
let line = new Float32Array(0), even = new Float32Array(0), down = new Float32Array(0);
function measure(heap, { mounds: { evens, least, light, front: before, corner, over, toe, tips, shows } }, S, wide) {
  const { strip, n, h, show, limit, veiled, trod } = heap, { m, lips: [left, right] } = strip;
  if (strip.tall?.length !== wide) for (const key of ['tall', 'white', 'front', 'low', 'print']) strip[key] = new Uint8Array(wide);
  if (strip.fine.length !== m * n) strip.fine = new Uint8Array(m * n);
  if (line.length < n) { line = new Float32Array(n + 64); even = new Float32Array(n + 64); down = new Float32Array(n + 64); }
  const { tall, white, front, low, print, fine } = strip, there = c => c >= 0 && c < n && show[c] && limit[c] > 0 && !veiled[c];
  strip.bare = true;
  // (Prints: their hollow has soft slopes, and a row of them is one furrow.)
  let pressed = false;
  for (let c = 0; c < n; c++) { line[c] = there(c) ? h[c] + trod[c] : 0; if (trod[c]) pressed = true; }
  for (let turn = 0; turn < evens; turn++) line = evened(line);
  if (pressed) { for (let c = 0; c < n; c++) down[c] = there(c) ? trod[c] : 0; for (let turn = 0; turn < 2 * evens; turn++) down = evened(down); }
  function evened(row) {
    for (let c = 0; c < n; c++) { const a = there(c - 1) ? row[c - 1] : row[c], b = there(c + 1) ? row[c + 1] : row[c]; even[c] = (a + 2 * row[c] + b) / 4; }
    const is = even; even = row; return is;
  }
  // (At either end of the edge what is thin isn't drawn: it runs out there and doesn't end like something cut off.)
  const [first, last] = [heap.runs[0], heap.runs.at(-1)], starts = first?.over[0] ? first.from : -Infinity, ends = last?.over[1] ? last.to : Infinity, tip = c => tips.thin * Math.max(0, 1 - Math.max(0, Math.min(c - starts, ends - c)) / tips.long);
  const at = c => { const to = Math.max(0, Math.min(n - 1, c)), a = Math.floor(to), b = Math.min(n - 1, a + 1); return !there(a) ? line[b] : !there(b) ? line[a] : line[a] + (line[b] - line[a]) * (to - a); };
  const round = px => (px >= corner ? 0 : corner - Math.sqrt(corner * corner - (corner - px) ** 2));
  for (let k = 0; k < wide; k++) {
    const c = (k - left + 0.5) / m - 0.5, own = Math.floor((k - left) / m), beside = own < 0 || own >= n, near = Math.max(0, Math.min(n - 1, own));
    tall[k] = white[k] = front[k] = low[k] = print[k] = 0;
    if (!there(near)) continue;
    let units = Math.max(0, at(c) - (pressed ? down[near] : 0) - (heap.owner === 'floor' ? toe : tip(c + 0.5)));
    print[k] = !beside && trod[own] > shows ? 1 : 0;
    // Beside the edge it goes down to the window's side, round.
    if (beside) units *= Math.sqrt(Math.max(0, 1 - ((own < 0 ? left - k - 0.5 : k + 0.5 - wide + right) / ((own < 0 ? left : right) + 0.5)) ** 2));
    tall[k] = Math.round(m * Math.min(units, limit[near]));      // (evened out it could be a little more than there is room for beside something)
  }
  flatten(tall, wide, least * m);
  // (white holds, until all three lines are even, what is under it.)
  for (let k = 0; k < wide; k++) {
    if (!tall[k]) continue;
    const c = (k - left + 0.5) / m - 0.5, units = at(c), slope = (at(c + light.wide) - at(c - light.wide)) / (2 * light.wide);
    white[k] = tall[k] < 2 ? 0 : Math.max(1, tall[k] - Math.max(1, Math.round(m * (light.least + light.part * units + light.slope * slope))));
    front[k] = Math.min(white[k], Math.max(1, Math.round(m * before.part * at(c - before.aside))));
  }
  flatten(white, wide, least * m); flatten(front, wide, least * m);
  for (let k = 0; k < wide; k++) {
    if (!tall[k]) continue;
    const own = Math.floor((k - left) / m), beside = own < 0 || own >= n;
    // (How far down the window's corner is there, at the side of this fine column that is nearer to the window's.)
    const aside = Math.min(k < wide / 2 && heap.sides[0] ? heap.sides[0] + (k - left) * S / m : Infinity, k >= wide / 2 && heap.sides[1] ? heap.sides[1] + (wide - right - k - 1) * S / m : Infinity);
    low[k] = Math.min(Math.ceil(m * over), Math.ceil(round(Math.max(0, aside)) * m / S - 0.1));
    front[k] = beside ? 0 : Math.min(front[k], tall[k] - 1); white[k] = beside ? Math.max(1, tall[k] + low[k] - 1) : Math.max(1, tall[k] - white[k]);
    strip.bare = false;
  }
  for (let k = 0; k < fine.length; k++) fine[k] = tall[k + left];
}

// No bump and no dent in it that is less than so many fine columns wide.
function flatten(tall, wide, least) {
  for (let turn = 0; turn < 2; turn++) for (let from = 0; from < wide;) {
    let to = from + 1;
    while (to < wide && tall[to] === tall[from]) to++;
    if (to - from < least) {
      const l = from ? tall[from - 1] : 0, r = to < wide ? tall[to] : 0, is = tall[from];
      if ((is > l && is > r) || (is < l && is < r)) tall.fill(is > l ? Math.max(l, r) : Math.min(l, r), from, to);
    }
    from = to;
  }
}

// All of them, where their edges are now. `wall`: the time of day by which the snow grows and melts (a test or a picture lets hours of it go by in a few frames).
// `each`: they change quickly, and are drawn again so often.
export function drawHeaps(field, now, wall, each = null) {
  const { S, kind } = field, { mounds: { pause, calm }, settling } = kind, { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) {
    if (!heap.n) continue;
    const { strip } = heap, waits = each ?? (heap.slides ? settling.each : heap.calm ? calm : pause);
    if (!strip || strip.since !== lost || (heap.dirty && !(heap.waits && now - strip.at < waits && wall - strip.wall < waits))) { draw(heap, kind, S, now, wall); field.drawn++; }
    if (heap.strip.bare) continue;
    put(ctx, heap, S, 0, heap.n, 0);
  }
  glint(ctx, field, now);
  ctx.restore();
}

// Its columns [from, to), with what is beside the edge at either end: from row `row` down, of the whole picture or (`front`) of the drift in front.
function put(ctx, { strip: { canvas, lips, m, rows }, x0, y, max, n }, S, from, to, row, front = false) {
  const l = from ? m * from + lips[0] : 0, r = to < n ? m * to + lips[0] : canvas.width, high = rows - m * row;
  ctx.drawImage(canvas, l, m * row + (front ? rows : 0), r - l, high, Math.round(x0) + (l - lips[0]) * S / m, Math.round(y) - (max - row) * S, (r - l) * S / m, high * S / m);
}

// The snow again between two places on the page, over what stands in it there.
export function drawOver({ S }, heap, x1, x2) {
  if (!heap.strip || heap.strip.bare) return;
  const from = Math.max(0, Math.floor((x1 - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((x2 - heap.x0) / S)), { ctx } = env;
  if (to <= from) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  put(ctx, heap, S, from, to, 0);
  ctx.restore();
}

// Once in a while a grain of all that lies there catches the light. Which one, and how far it is with that, the time says: nothing is drawn for its sake.
function glint(ctx, { heaps, S, kind: { glints: { every, chance }, colors } }, now) {
  const turn = Math.floor(now / every);
  if (hash(turn, 1, 3) >= chance) return;
  let nth = Math.floor(hash(turn, 2, 3) * heaps.size), heap = null;
  for (const one of heaps.values()) if (nth-- === 0) heap = one;
  if (!heap?.strip || heap.strip.bare) return;
  const { m, fine } = heap.strip, k = Math.floor(hash(turn, 3, 3) * fine.length), tall = fine[k];
  if (tall < 2 * m) return;
  const half = S / m, x = Math.round(heap.x0) + k * half, y = Math.round(heap.y) - tall * half, part = now % every / every * every / 1000;       // (seconds)
  if (part > 0.7) return;
  const big = Math.abs(part - 0.35) < 0.18;
  ctx.fillStyle = colors.glint;
  if (big) { box(ctx, x - half, y, x + S, y + half); box(ctx, x, y - half, x + half, y + S); }
  ctx.fillStyle = big ? colors.top : colors.glint;
  box(ctx, x, y, x + half, y + half);
}

// Whoever stands in the snow is seen down to the edge that lies on, and nothing of it below (companion.js): not the feet of one that rocks, bobs or crouches, and not those of one that sits there with its legs over the edge, where the drift
// in front is so high that it is over them. How far down that is, or null: it isn't in any snow, or it hangs there on purpose, by its feet or lowered over the edge. (`l`, `r`: from where to where it is drawn.)
export function seenDownTo(field, { y, s, jump, pose, anchor }, l, r) {
  const { S, kind: { mounds: { hangs } } } = field;
  if (anchor?.rest === 'hang' || jump < -hangs * s) return null;
  for (const { strip, x0, n, y: edge } of field.heaps.values()) {
    if (!strip || strip.bare || Math.abs(y - edge) >= 1) continue;
    const { front, m, lips } = strip, from = m * Math.max(0, Math.floor((l - x0) / S)) + lips[0], to = m * Math.min(n, Math.ceil((r - x0) / S)) + lips[0];
    let high = 0;
    for (let k = from; k < to; k++) high += front[k];
    if (high > (pose.sit ? m * (to - from) : 0)) return Math.round(edge);
  }
  return null;
}

// Whoever stands in the snow has the drift in front of its feet, up to its belly in a high hill: never more than a part of it (`hides`), and there the snow goes down a little around it.
// One that is in it deeper has as many rows in front as deep(me) says, as far as so many are drawn there.
// (Only there: somebody flying past isn't crossed by a white line.)
export function drawFeetRow(field, cast, deep = () => 1) {
  const { ctx } = env;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for (const heap of field.heaps.values()) if (heap.strip && !heap.strip.bare) for (const me of cast) {
    if (me.behind?.length) cutFeet(ctx, field, heap, me, deep); else allFeet(ctx, field, heap, me, deep);
  }
  ctx.restore();
}
function allFeet(ctx, field, heap, me, deep) {
  feet(ctx, field, heap, me, deep(me));
  for (const baby of me.babies ?? []) feet(ctx, field, heap, baby.c, 1);
}
// The windows it is behind are in front of that row, too. (Apart from the rest: where nothing is cut, nothing is made for it in a frame.)
const cutFeet = (ctx, field, heap, me, deep) => cut(me.behind, () => allFeet(ctx, field, heap, me, deep));
// How far one that is turned is seen beside its box, which is that of its drawing before it is turned. Head first in the snow (`dives`) it is as wide as it is high; rocking on its feet it leans out, the more the higher up the drift is.
function leansOut(rot, wide, tall, drift, dives) {
  const aside = Math.abs(Math.sin(rot));
  if (dives) return Math.max(0, tall - wide) / 2 * aside;
  return Math.cos(rot) > 0.8 ? (drift + wide / 2 * aside) * aside : 0;
}
function feet(ctx, field, heap, { y, rot, bbox }, rows) {
  const { S } = field;
  if (!bbox || Math.abs(y - heap.y) >= 1) return;
  const { hides, bowl } = field.kind.mounds, tall = bbox.b - bbox.t, most = Math.max(1, Math.round(hides * tall / S)), more = rot ? leansOut(rot, bbox.r - bbox.l, tall, most * S, rows > 1) : 0;
  const from = Math.max(0, Math.floor((bbox.l - more - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((bbox.r + more - heap.x0) / S));
  if (to <= from) return;
  const { max, strip: { front, m, lips } } = heap;
  let high = 0;
  for (let k = m * from + lips[0]; k < m * to + lips[0]; k++) high = Math.max(high, front[k]);
  put(ctx, heap, S, from, to, Math.max(0, max - most), true);
  if (high > most * m && to - from > 2 * bowl) for (let i = 1; i <= bowl; i++) for (const c of [from + bowl - i, to - 1 - bowl + i]) put(ctx, heap, S, c, c + 1, Math.max(0, max - most - i), true);
  if (rows > 1) put(ctx, heap, S, from, to, heap.max - Math.min(heap.max, rows));
}
