// The flakes in the air. The far ones fall behind the windows and down to the floor; the near ones, in front of everything, come down on the first edge
// that they reach from above. Each tells the field where it ended its way, and what comes down next lies there (field.js). One that is blown into a window from the
// side is gone. So a window that stands under another one gets only what comes in at its sides.
//
// Each falls all the way down the page and starts again above it, also while it can't be seen: so as many come in at the top at any moment, whatever the
// windows do, and the sky gets no denser by them. How many of them can be seen does change, from place to place and from one moment to the next
// (thickAt). No objects are made while they fall, and their numbers are made from the snowfall's own. They move by single pixels of the page, not by whole units: at 15 frames
// a second that is even, while by units they would stop for a frame now and then and jump aside.
import { env, hash } from '../core.js';
import { bring, comesDownAt, fineAt, lotsOf, tallAt, tell, thickAt } from './field.js';
import { box } from './heaps.js';

const OUT = 0, SEEN = 1, BEHIND = 2, DOWN = 3;             // not falling at all; in the air; behind a window; come down (or not to be seen this time), and falling on unseen

// How wide each look is, in units, and how it lies once it has come down: rows of so many half units, the lowest first.
const LOOKS = { dust: { wide: 0.35 }, grain: { wide: 0.5, lies: [1] }, dot: { wide: 1, lies: [3] }, cross: { wide: 1.5, lies: [3, 1] }, tuft: { wide: 2, lies: [5, 3] } };

// They are kept in the order of the kind's `sizes`, from the back to the front: `ends` says where each of those ends, `near` where the near ones begin.
// `lots`: how many of the field's lots in a second these are to tell of. `band`: so many (`n`) fall in one place only, from x `from` on and so `wide`; of those each brings snow
// itself, `units` of it, on top of what the clock says (above.js).
export function createFlakes(kind, S, W, H, lots = lotsOf(kind, S, W), band = null) {
  const { per, most, sizes, pace: [least, much], tells } = kind.flakes, n = band ? band.n : Math.min(most, Math.round(W * H / (S * S) / per)), ends = [];
  let sum = 0, near = 0, brings = 0;
  for (const { share, far, speed, leaves } of sizes) {
    const before = ends.at(-1) ?? 0;
    sum += share; ends.push(Math.min(n, Math.round(n * sum)));
    if (far) near = ends.at(-1); else brings += (ends.at(-1) - before) * leaves * speed * (least + much) / 2 * S / (H + 2 * S);
  }
  return { kind, S, W, H, n, ends, near, band, gives: brings ? Math.min(tells, lots / brings) : 0,             // (gives: of how many lots an ordinary one tells)
    x: new Float32Array(n), at: new Float32Array(n), y: new Float32Array(n), speed: new Float32Array(n), swing: new Float32Array(n), beat: new Float32Array(n), state: new Uint8Array(n), size: new Uint8Array(n),
    seed: 0, turn: new Uint16Array(n), told: new Uint8Array(n),                                          // (turn: the how manyth time each falls; told: whether it told of its end already)
    on: false, wind: 0, share: 1, alpha: 0, fadeAt: Infinity, fades: 1, falling: 0, seen: 0,        // (share: how strongly all of them are drawn, a part of 1; falling: how many are in the air; seen: how many of them can be seen now; at: in which column of the page's pixels each is drawn)
    lain: new Array(n).fill(null), spot: new Int32Array(n), until: new Float64Array(n) };            // (lain: the heap that one has just come down on and still lies on, `spot`: on which column of its pattern, `until` when)
}
// A number of a flake's own for this time it falls, from 0 to 1.
const number = ({ seed, turn }, i, which) => hash(seed + 7919 * i, turn[i], which);

// It begins to snow. `whole`: all over the page at once (they appear softly), otherwise they come in from the top. Those still in the air fall on. (`field`: what lies on
// the page, for those that come down only where snow can lie. `seed`: the snowfall's.)
export function startFlakes(flakes, wind, whole, field = null, seed = 0) {
  const { n, H, state, ends, size, turn, kind: { flakes: { blown } } } = flakes;
  flakes.wind = wind * blown; flakes.seed = seed;
  for (let i = 0, k = 0; i < n; i++) {
    while (i >= ends[k]) k++;
    size[i] = k;
    if (state[i] === OUT) { turn[i] = 0; begin(flakes, i, field, whole ? 0 : H); }
  }
  Object.assign(flakes, { on: n > 0, fadeAt: Infinity });
}
// From the top again, or somewhere on a page's height that begins `up` page pixels above the top. Whether it can be seen this time: where it was thinner when it was at the top,
// fewer can (by the time of day, the field's: the lots go by that, too), and those that come down where no snow can lie only as far as they are wanted there.
function begin(flakes, i, field, up = null) {
  const { kind, S, W, H, y, speed: speeds, swing, beat, state, near, lain, turn, told, band } = flakes, { sizes, pace: [least, most], onto } = kind.flakes;
  turn[i]++; told[i] = 0; lain[i] = null;
  put(flakes, i, band ? band.from + number(flakes, i, 1) * band.wide : number(flakes, i, 1) * W); swing[i] = number(flakes, i, 2) * 2 * Math.PI; beat[i] = 0.75 + number(flakes, i, 3) * 0.6;
  speeds[i] = sizes[flakes.size[i]].speed * S * (least + number(flakes, i, 4) * (most - least));
  const misses = onto > 0 && i >= near && field !== null && number(flakes, i, 5) < onto && !lands(flakes, field, flakes.x[i]);
  if (up !== null) y[i] = number(flakes, i, 7) * H - up;
  state[i] = number(flakes, i, 6) < thickAt(kind, flakes.x[i] / S, (field?.at ?? 0) - (up === null ? 0 : y[i] / speeds[i] * 1000)) && !misses ? SEEN : DOWN;
}
// Whether one that begins at x comes down where snow can lie, as the wind blows.
function lands({ wind, S, W }, { landY, landOwner }, x) {
  const column = at => Math.min(landY.length - 1, Math.floor((((at % W) + W) % W) / S));
  return landOwner[column(x + wind * landY[column(x)])] !== null;
}
// It is at `to` now, across the page: past one edge it comes in at the other. What is kept is always in [0, W): the array rounds, so that a
// hair left of the page would be W itself.
function put({ x, W }, i, to) {
  x[i] = to < 0 ? to + W : to >= W ? to - W : to;
  if (!(x[i] >= 0 && x[i] < W)) x[i] = 0;
}

// No more come. What is in the air falls on for `after` ms and then fades within `fades`. Called again, the sooner end counts.
export function stopFlakes(flakes, now, after, fades) {
  flakes.on = false;
  if (now + after < flakes.fadeAt) { flakes.fadeAt = now + after; flakes.fades = fades; }
}
// All gone at once.
export function endFlakes(flakes) { flakes.on = false; flakes.alpha = flakes.falling = flakes.seen = 0; flakes.state.fill(OUT); flakes.lain.fill(null); }

// `dt` ms further. `windows` is the world's windowList(), `sky` where its screen begins (ceiling()): what is above that isn't seen. `blows`: what a gust adds to the wind just now.
export function stepFlakes(flakes, field, windows, dt, now, sky = 0, blows = 0) {
  if (!flakes.on && !flakes.falling) return;
  const { kind: { flakes: { sizes, swing: rhythm, veil, comes, still } }, S, H, n, near, x, at, y, speed, swing, beat, state, size, lain, on } = flakes, wind = flakes.wind + blows, seconds = dt / 1000;
  if (now < flakes.fadeAt) flakes.alpha = Math.min(1, flakes.alpha + dt / comes);
  else if ((flakes.alpha -= Math.min(dt, now - flakes.fadeAt) / flakes.fades) <= 0) { endFlakes(flakes); return; }
  const floor = field.heaps.get('floor'), bottom = floor && field.edges.includes(floor) ? floor : null, ground = floor ? floor.y : H;      // (a window that begins below the floor is a taskbar)
  // They sway by a soft wave: how far since the last step is the difference of two points of it, however far apart those are.
  const turn = 2 * Math.PI / rhythm, before = (now - dt) * turn, here = now * turn;
  let falling = 0, seen = 0;
  for (let i = 0; i < n; i++) {
    if (state[i] === OUT) continue;
    if (lain[i] !== null && (now >= flakes.until[i] || !holds(field, lain[i], flakes.spot[i]))) lain[i] = null;
    if (state[i] === DOWN && !on) { if (lain[i] === null) state[i] = OUT; else falling++; continue; }
    const { sway, look } = sizes[size[i]], foot = LOOKS[look].wide * S, fromX = x[i], fromY = y[i];
    y[i] += speed[i] * seconds;
    const wide = still ? 0 : sway * S / 1000 / (turn * beat[i]);
    put(flakes, i, x[i] + wind * speed[i] * seconds + (wide ? wide * (Math.cos(before * beat[i] + swing[i]) - Math.cos(here * beat[i] + swing[i])) : 0));
    // (Its column follows when it is clearly beside it: where the wave turns, a flake would jitter between two.)
    if (Math.abs(x[i] - at[i]) > 0.75) at[i] = Math.round(x[i]);
    if (y[i] >= H) {                                       // at the bottom: from the top again, as long as it snows
      const over = y[i] - H;
      if (i >= near) ends(flakes, field, i, null, 0);
      if (!on) { state[i] = OUT; continue; }
      begin(flakes, i, field); y[i] = over - 2 * S;        // (2 units: the largest doesn't show yet)
      if (state[i] === DOWN) continue;
    }
    if (state[i] === DOWN) continue;
    if (y[i] < 0) { if (on) falling++; else state[i] = OUT; continue; }
    const middle = x[i] + foot / 2, low = y[i] + foot;
    if (i < near) {
      if (bottom && low >= bottom.y - tallAt(bottom, Math.floor((middle - bottom.x0) / S)) * S) { comesDown(flakes, field, bottom, i, middle, now); continue; }
      state[i] = covered(windows, x[i], y[i]) ? BEHIND : SEEN;
    } else {
      const across = Math.abs(x[i] - fromX) > flakes.W / 2 ? x[i] : fromX;                                  // (it came in again at the other side)
      const { heap, x: there } = comesDownAt(field, across + foot / 2, fromY + foot, middle, low);
      if (heap) { comesDown(flakes, field, heap, i, there, now); continue; }
      // Blown into a window from the side. In front of one without room for snow on top a few fall on, no large ones.
      const front = inFront(windows, middle, low);
      if (front && field.edges.includes(field.heaps.get(front.id))) { state[i] = DOWN; continue; }
      if (front && (look === 'tuft' || hash(i, 5, 0) >= veil || front.t >= ground)) { state[i] = DOWN; below(flakes, field, i, middle, low); continue; }
    }
    falling++;
    if (state[i] === SEEN && y[i] >= sky) seen++;
  }
  flakes.falling = falling; flakes.seen = flakes.alpha > 0 ? seen : 0;
  if (!on && !falling) endFlakes(flakes);
}

// It has come down on that heap, and lies on it for a moment, as a far one doesn't.
function comesDown(flakes, field, heap, i, x, now) {
  flakes.state[i] = DOWN;
  if (i < flakes.near) return;
  ends(flakes, field, i, heap, x);
  const { rests } = flakes.kind.flakes, c = Math.floor((x - heap.x0) / field.S), [least, most] = tallAt(heap, c) ? rests.snow : rests.bare;
  if (heap.show[c]) { flakes.lain[i] = heap; flakes.spot[i] = c + heap.first; flakes.until[i] = now + least + number(flakes, i, 8) * (most - least); }
}
// It has ended its way at x on that heap, or nowhere (null): it tells of as many lots as it is large, side by side. Once each time it falls.
function ends(flakes, field, i, heap, x) {
  if (flakes.told[i]) return;
  flakes.told[i] = 1;
  if (flakes.band) { if (heap) bring(field, heap, x, flakes.band.units); return; }
  const { leaves } = flakes.kind.flakes.sizes[flakes.size[i]], n = Math.floor(leaves * flakes.gives * flakes.share + number(flakes, i, 9));
  for (let k = 0; k < n; k++) tell(field, heap, x + (k - (n - 1) / 2) * field.S);
}
// In front of a window without room for snow it isn't seen any further. What it would bring lies where it would have come down.
function below(flakes, field, i, x, y) {
  const k = Math.min(field.landY.length - 1, Math.floor(x / field.S)), owner = field.landY[k] >= y ? field.landOwner[k] : null;
  ends(flakes, field, i, owner === null ? null : field.heaps.get(owner), x);
}
// Whether one that lies there still does: its window may be shaken, or gone.
const holds = ({ heaps }, heap, spot) => heap.goneAt == null && !heap.shaken && heaps.get(heap.owner) === heap && heap.show[spot - heap.first] === 1;

function covered(windows, x, y) {
  for (let i = 0; i < windows.length; i++) { const w = windows[i]; if (x >= w.l && x < w.r && y >= w.t && y < w.b) return true; }
  return false;
}
// The window that shows at a point, or null.
function inFront(windows, x, y) {
  let front = null;
  for (let i = 0; i < windows.length; i++) { const w = windows[i]; if (x >= w.l && x < w.r && y >= w.t && y < w.b && (front === null || w.z > front.z)) front = w; }
  return front;
}

// The far ones, small and bluish, so that they show on a light wallpaper, too: behind whoever is there, and behind what lies on the windows.
export function drawFar(flakes) {
  const { S, kind: { colors, flakes: { sizes, faint } } } = flakes, { ctx } = env, half = Math.max(1, Math.round(S / 2));
  ctx.save();
  ctx.fillStyle = colors.far; ctx.globalAlpha = faint * flakes.alpha * flakes.share;
  for (let k = 0; k < sizes.length; k++) if (sizes[k].far) each(flakes, k, 0, SHAPES[sizes[k].look], half);
  ctx.restore();
}
// The near ones, white, each with a bluish shadow to the right and below: on a light wallpaper that is what shows it. Behind whoever is there, too: nothing crosses a face.
export function drawNear(flakes) {
  const { S, kind: { colors, flakes: { sizes } } } = flakes, { ctx } = env, half = Math.max(1, Math.round(S / 2)), off = Math.max(1, Math.round(S / 4));
  ctx.save();
  ctx.globalAlpha = flakes.alpha * flakes.share;
  ctx.fillStyle = colors.under;
  for (let k = 0; k < sizes.length; k++) if (!sizes[k].far) each(flakes, k, off, SHAPES[sizes[k].look], half);
  ctx.fillStyle = colors.top;
  for (let k = 0; k < sizes.length; k++) if (!sizes[k].far) each(flakes, k, 0, SHAPES[sizes[k].look], half);
  ctx.fillStyle = colors.cross;
  for (let k = 0; k < sizes.length; k++) if (sizes[k].look === 'cross') each(flakes, k, 0, grain, half);
  ctx.restore();
}
// Those of one size that can be seen, `by` further to the right and down.
function each({ S, ends, at, y, state }, k, by, shape, half) {
  const { ctx } = env;
  for (let i = k ? ends[k - 1] : 0; i < ends[k]; i++) if (state[i] === SEEN) shape(ctx, at[i] + by, Math.round(y[i]) + by, half, S, i);
}
// Those that have just come down, behind whoever stands there, on top of what lies there: flat, on a slope down to the snow on its lower side.
export function drawLying({ S, n, near, lain, spot, size, share, alpha, kind: { colors, flakes: { sizes } } }) {
  const { ctx } = env, half = S / 2;
  ctx.save();
  ctx.fillStyle = colors.top; ctx.globalAlpha = alpha * share;
  for (let i = near; i < n; i++) {
    const heap = lain[i];
    if (heap === null) continue;
    const { lies } = LOOKS[sizes[size[i]].look], middle = 2 * (spot[i] - heap.first) + i % 2, x = Math.round(heap.x0), y = Math.round(heap.y);
    if (lies[0] === 1 && Math.min(fineAt(heap, middle - 1), fineAt(heap, middle + 1)) < fineAt(heap, middle)) continue;      // (no grain on top of a speck: that would be a tooth)
    for (let row = 0; row < lies.length; row++) for (let k = 0, at = middle - (lies[row] >> 1); k < lies[row]; k++, at++) {
      if (at < 0 || at >= 2 * heap.n || !heap.show[at >> 1]) continue;
      const top = y - (fineAt(heap, at) + row + 1) * half;
      box(ctx, x + at * half, top, x + (at + 1) * half, top + half);
    }
  }
  ctx.restore();
}
const dust = (ctx, x, y, half, S) => { const wide = Math.max(1, Math.round(S / 3)); ctx.fillRect(x, y, wide, wide); };
const grain = (ctx, x, y, half) => ctx.fillRect(x, y, half, half);
const dot = (ctx, x, y, half, S) => ctx.fillRect(x, y, S, S);
function cross(ctx, x, y, half) { ctx.fillRect(x - half, y, 3 * half, half); ctx.fillRect(x, y - half, half, 3 * half); }
function tuft(ctx, x, y, half, S, i) {
  if (i % 2) { ctx.fillRect(x, y - half, 2 * half, half); ctx.fillRect(x - half, y, 4 * half, half); ctx.fillRect(x - half, y + half, 3 * half, half); ctx.fillRect(x, y + 2 * half, half, half); }
  else { ctx.fillRect(x, y - half, half, half); ctx.fillRect(x - half, y, 3 * half, half); ctx.fillRect(x - half, y + half, 4 * half, half); ctx.fillRect(x, y + 2 * half, 2 * half, half); }
}
const SHAPES = { dust, grain, dot, cross, tuft };
