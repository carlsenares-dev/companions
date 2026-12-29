// The picture of the lying snow. Each heap of the field (field.js) has a small canvas of its own, with as many rows of pixels as the page's canvas has there, and from side to side one for each pixel of the page, which is as good for lines as flat as these: so its outline is one soft calm line at any size (snowpaint.js paints it). It is
// drawn again only when the field says that something about it changed (`dirty`); when that may wait (`waits`: it was trodden on, or grew), not before the last time
// is a moment ago, or a little longer when snow only lands, settles or melts there (`calm`). It is kept in the heap's `strip`: { canvas, ctx, m, q, lips, up, down, top, fine, light, front, bare, at, wall, since }. m is how many places a unit
// has (`fine` in snow.js), q how many pixels up and down and `across` from side to side, lips how many units it goes on beside the edge at either end, up and down how many rows of pixels it has over the edge and below it, top the first one with anything in it. For each place, in as many parts of a unit as that has of them, and no whole numbers:
// `fine` how high the snow is drawn there, `light` and `front` as measure() works them out. bare: there is none; at and wall: when it was drawn (by the runtime's clock and by the wall's), since: after how many losses.
import { clamp, env, density, hash } from '../core.js';
import { keeps } from '../lost.js';
import { cut } from '../cover.js';
import { paint } from './snowpaint.js';

// On the canvas's own pixels.
const onCanvas = (v, d) => Math.round(v * d) / d;
// A half of a unit isn't always a whole pixel of the page: a box from (x1, y1) to (x2, y2) on the screen's own pixels.
export function box(ctx, x1, y1, x2, y2) {
  const d = density(), left = onCanvas(x1, d), top = onCanvas(y1, d);
  ctx.fillRect(left, top, onCanvas(x2, d) - left, onCanvas(y2, d) - top);
}

let lost = 0;                                              // how often the browser has lost the pictures: those from before that are made again
keeps(() => { lost++; });

// A heap's picture: white on top, where the light falls, its very edge a hint of blue, or on a white page a hill would seem to end lower; a soft blue inside, and lower down a little more of that: all of it follows the same calm line. (No line around it: that looks like something drawn.)
function draw(heap, kind, S, now, wall) {
  const { n, max, sides } = heap, { colors, mounds } = kind, { fine: m, over, corner } = mounds, q = S * density(), across = Math.min(S, q), lips = sides.map(px => Math.floor(px / S)), wide = Math.ceil((n + lips[0] + lips[1]) * across), up = Math.ceil(max * q), down = Math.ceil(over * q);
  if (!heap.strip) { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1; heap.strip = { since: lost, canvas, ctx: canvas.getContext('2d'), m, fine: NONE, light: NONE, front: NONE, bare: true, at: 0, wall: 0 }; }
  const { strip } = heap, { canvas, ctx } = strip;
  Object.assign(strip, { at: now, wall, lips, up, down, m, q, across });
  const high = measure(heap, mounds);
  strip.bare = !(high > 0); strip.top = Math.max(0, up - Math.ceil(high * q) - 1);
  // (Where nothing lies the picture takes no room, before the first snow and again after the last.)
  const [width, height] = strip.bare ? [1, 1] : [wide, up + down];
  if (canvas.width !== width || canvas.height !== height || strip.since !== lost) { canvas.width = width; canvas.height = height; strip.since = lost; }
  if (!strip.bare) paint(ctx, strip, there, n, sides.map(px => px / S), { ...mounds, corner: corner / S }, colors);
  heap.dirty = false;
}

// How high it is drawn at each place (`fine`), how far down into it the light goes (`light`) and how high the drift in front of whoever stands there is (`front`): all from one line, that of the snow evened out. Gives how high it is at most, in units.
const NONE = new Float32Array(0);
let line = new Float32Array(0), even = new Float32Array(0), dents = new Float32Array(0), lid = new Float32Array(0), there = new Uint8Array(0);      // (one of each for all the heaps: what they are for the one that is drawn just then)
function measure(heap, { evens, presses, light: falls, front: before, toe, tips, thin }) {
  const { strip, n, h, show, limit, veiled, trod } = heap, { m } = strip;
  if (strip.fine.length !== m * n) for (const key of ['fine', 'light', 'front']) strip[key] = new Float32Array(m * n);
  if (line.length < n) { [line, even, dents, lid] = Array.from({ length: 4 }, () => new Float32Array(n + 64)); there = new Uint8Array(n + 64); }
  const { fine, light, front } = strip;
  let pressed = false, least = Infinity, most = 0, high = 0;
  for (let c = 0; c < n; c++) {
    there[c] = show[c] && limit[c] > 0 && !veiled[c] ? 1 : 0;
    line[c] = there[c] ? h[c] + trod[c] : 0; dents[c] = there[c] ? trod[c] : 0;
    if (trod[c]) pressed = true;
    if (show[c]) { least = Math.min(least, limit[c]); most = Math.max(most, limit[c]); }
  }
  // (Beside a place with less room over it, or none, it goes down to that softly.)
  if (least < most) { lower(heap); for (let c = 0; c < n; c++) line[c] = Math.min(line[c], lid[c]); }
  line = evened(line, n, evens);
  // (Prints: soft dents, and a row of them is one furrow.)
  if (pressed) dents = evened(dents, n, presses);
  // (At either end of the edge what is thin isn't drawn: it runs out there and doesn't end like something cut off.)
  const first = heap.runs[0], last = heap.runs.at(-1), starts = first?.over[0] ? first.from : -Infinity, ends = last?.over[1] ? last.to : Infinity, floor = heap.owner === 'floor';
  let from = 0, to = 0;                                      // the columns side by side that can be seen, from the first to the last: behind a window and past the screen there is no slope that the light could fall on
  for (let k = 0; k < fine.length; k++) {
    const own = Math.floor(k / m), c = (k + 0.5) / m - 0.5;
    fine[k] = light[k] = front[k] = 0;
    if (!there[own]) continue;
    if (own > to || !k) for (from = to = own; to < n - 1 && there[to + 1];) to++;
    const less = floor ? toe : tips.thin * Math.max(0, 1 - Math.max(0, Math.min(c + 0.5 - starts, ends - c - 0.5)) / tips.long), press = pressed ? between(dents, c, n) : 0, whole = between(line, c, n), units = whole - press - less;
    // (Out of nothing it comes softly, and from `thin` on it is as high as it is. Less than a trace is nowhere to be seen.)
    const tall = Math.min(limit[own], units >= thin ? units : units > 0 ? units * units * (2 * thin - units) / (thin * thin) : 0);
    if (tall < 0.02) continue;
    // The light falls on more of it the higher it is, and on slopes to the left. A print is a dent in that alone: what is under it goes on, just as calm.
    const right = Math.min(to, c + falls.wide), left = Math.max(from, c - falls.wide), slope = right > left ? (between(line, right, n) - between(line, left, n)) / (right - left) : 0, lit = Math.min(0.55 * tall, larger(falls.least + falls.part * whole + falls.slope * slope - press, 0.5));
    fine[k] = m * tall; light[k] = m * lit; front[k] = m * Math.max(0, -larger(lit - tall, -larger(0.5, before.part * between(line, Math.max(from, c - before.aside), n))));
    high = Math.max(high, tall);
  }
  return high;
}
// Evened out so many times, each time a little of it over the columns beside; not over what isn't there.
function evened(row, n, times) {
  for (let turn = 0; turn < times; turn++) {
    for (let c = 0; c < n; c++) { const a = c > 0 && there[c - 1] ? row[c - 1] : row[c], b = c < n - 1 && there[c + 1] ? row[c + 1] : row[c]; even[c] = (a + 2 * row[c] + b) / 4; }
    const is = even; even = row; row = is;
  }
  return row;
}
// Between the middles of two columns.
function between(row, c, n) {
  const to = clamp(c, 0, n - 1), a = Math.floor(to), b = Math.min(n - 1, a + 1);
  return !there[a] ? row[b] : !there[b] ? row[a] : row[a] + (row[b] - row[a]) * (to - a);
}
// The larger of two, and where they are about the same a little more: no corner where one line goes over into another.
const larger = (a, b) => (a + b + Math.sqrt((a - b) ** 2 + 0.09)) / 2;
// How high it can be drawn, softly: as high as there is room for, beside a lower place as low as that for some columns, and from there on up like a slope.
function lower({ n, show, limit }) {
  const at = c => (c < 0 || c >= n || !show[c] ? Infinity : limit[c]);
  for (let c = 0; c < n; c++) { lid[c] = Infinity; for (let d = -3; d <= 3; d++) lid[c] = Math.min(lid[c], at(c + d)); }
  for (let c = 1; c < n; c++) lid[c] = Math.min(lid[c], lid[c - 1] + 0.8);
  for (let c = n - 2; c >= 0; c--) lid[c] = Math.min(lid[c], lid[c + 1] + 0.8);
}

// All of them, where their edges are now. `wall`: the time of day by which the snow grows and melts (a test or a picture lets hours of it go by in a few frames).
// `each`: they change quickly, and are drawn again so often. (On a screen with more or fewer pixels to a point, where the window was moved, at once: the picture has as many as there were.)
export function drawHeaps(field, now, wall, each = null) {
  const { S, kind } = field, { mounds: { pause, calm }, settling } = kind, { ctx } = env, q = S * density();
  ctx.save();
  for (const heap of field.heaps.values()) {
    if (!heap.n) continue;
    const { strip } = heap, waits = each ?? (heap.slides ? settling.each : heap.calm ? calm : pause);
    if (!strip || strip.since !== lost || strip.q !== q || (heap.dirty && !(heap.waits && now - strip.at < waits && wall - strip.wall < waits))) { draw(heap, kind, S, now, wall); field.drawn++; }
    if (heap.strip.bare) continue;
    put(ctx, heap, S);
  }
  glint(ctx, field, now);
  ctx.restore();
}

// Its picture on the page. (From side to side it is drawn as large as it has to be, softly; up and down it has the canvas's own pixels.)
function put(ctx, { strip: { canvas, lips, up, top, across }, x0, y }, S) {
  const d = density(), rows = canvas.height - top;
  ctx.imageSmoothingEnabled = across < S * d;
  ctx.drawImage(canvas, 0, top, canvas.width, rows, onCanvas(Math.round(x0) - lips[0] * S, d), onCanvas(Math.round(y), d) - (up - top) / d, canvas.width * S / across, rows / d);
}

// The snow once more over what stands in it, from column `from` to `to`, up to a soft line: that of the drift in front, but no higher than `most` units, and a little higher toward both sides (`bowl`: it goes round whatever stands there); or, where that is more, all of it, up to `rows` units.
// It is the same picture at the same place, so nothing beside what stands there looks any different. (Not quite up to its edge: twice over each other a soft edge isn't soft any more.)
function cover(ctx, heap, S, from, to, most, bowl, rows) {
  const { strip: { fine, front, m, q, down }, x0, y } = heap, left = Math.round(x0), foot = Math.round(y), low = foot + down / density(), half = m * (to - from) / 2;
  let high = 0;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(left + from * S - (from ? 0 : 3 * S), low);
  for (let k = m * from; k < m * to; k++) {
    const aside = (k + 0.5 - m * from) / half - 1, is = Math.max(0, Math.min(fine[k] / m - 1 / q, Math.max(Math.min(front[k] / m, most + bowl * aside ** 4), rows))), up = foot - is * S;
    if (k === m * from) ctx.lineTo(left + from * S - (from ? 0 : 3 * S), up);
    ctx.lineTo(left + (k + 0.5) * S / m, up);
    if (k === m * to - 1) ctx.lineTo(left + to * S + (to < heap.n ? 0 : 3 * S), up);
    high = Math.max(high, is);
  }
  ctx.lineTo(left + to * S + (to < heap.n ? 0 : 3 * S), low);
  ctx.closePath();
  if (high > 0) { ctx.clip(); put(ctx, heap, S); }
  ctx.restore();
}

// The snow again between two places on the page, over what stands in it there.
export function drawOver({ S }, heap, x1, x2) {
  if (!heap.strip || heap.strip.bare) return;
  const from = Math.max(0, Math.floor((x1 - heap.x0) / S)), to = Math.min(heap.n, Math.ceil((x2 - heap.x0) / S)), { ctx } = env;
  if (to <= from) return;
  ctx.save();
  cover(ctx, heap, S, from, to, 0, 0, heap.max);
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
    const { front, m } = strip, from = m * Math.max(0, Math.floor((l - x0) / S)), to = m * Math.min(n, Math.ceil((r - x0) / S));
    let all = 0, high = 0;
    for (let k = from; k < to; k++) { all += front[k]; high = Math.max(high, front[k]); }
    if (pose.sit ? all > to - from : high > m / 4) return Math.round(edge);
  }
  return null;
}

// Whoever stands in the snow has the drift in front of its feet, up to its belly in a high hill: never more than a part of it (`hides`), and there the snow goes down a little around it.
// One that is in it deeper has as many rows in front as deep(me) says, as far as so many are drawn there.
// (Only there: somebody flying past isn't crossed by a white line.)
export function drawFeetRow(field, cast, deep = () => 1) {
  const { ctx } = env;
  ctx.save();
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
  cover(ctx, heap, S, from, to, most, bowl, rows);
}
