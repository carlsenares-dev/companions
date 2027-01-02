// The flakes in the air. The far ones fall behind the windows and down to the floor; the near ones, in front of everything, come down on the first edge
// that they reach from above. Each tells the field where it ended its way, and what comes down next lies there (field.js). One that is blown into a window from the
// side is gone. So a window that stands under another one gets only what comes in at its sides.
//
// Each falls all the way down the page and starts again above it, also while it can't be seen: so as many come in at the top at any moment, whatever the
// windows do, and the sky gets no denser by them. How many of them can be seen does change, from place to place and from one moment to the next
// (thickAt). No objects are made while they fall, and their numbers are made from the snowfall's own. They move by single pixels of the page, not by whole units: at 15 frames
// a second that is even, while by units they would stop for a frame now and then and jump aside.
import { clamp, env, density, hash } from '../core.js';
import { comesDownAt, fineAt, lotsOf, tallAt, tell, thickAt } from './field.js';
import { box } from './heaps.js';

const OUT = 0, SEEN = 1, BEHIND = 2, DOWN = 3;             // not falling at all; in the air; behind a window; come down (or not to be seen this time), and falling on unseen

// How wide each look is, in units, and over how many halves of a unit it lies once it has come down, flat. All are dots, the largest a round one; only a few have a form, a small star.
// `plain`: too small for a shadow to be seen beside it, it is bluish itself. (What a frame of snow costs goes by how many boxes are drawn.)
const LOOKS = { dust: { wide: 0.33 }, grain: { wide: 0.6, lies: 1, plain: true }, dot: { wide: 1, lies: 2 }, round: { wide: 1.6, lies: 3 }, star: { wide: 1.5, lies: 3 } };

// The wave they sway by, once round in steps: looked up, as it is asked for each of them in every frame.
const WAVE = Float32Array.from({ length: 4096 }, (_, i) => Math.sin(i / 2048 * Math.PI));

// They are kept in the order of the kind's `sizes`, from the back to the front: `ends` says where each of those ends, `near` where the near ones begin.
// `lots`: how many of the field's lots in a second these are to tell of. `band`: so many (`n`) fall in one place only, from x `from` on and so `wide`, and a little beside it; of those each that comes
// down on a heap says so itself, down(heap, x), on top of what the clock says (above.js).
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
    on: false, wind: 0, share: 1, alpha: 0, comes: kind.flakes.comes, fadeAt: Infinity, fades: 1, falling: 0, seen: 0,        // (comes: within how long they appear; share: how strongly all of them are drawn, a part of 1; falling: how many are in the air; seen: how many of them can be seen now; at: in which column of the page's pixels each is drawn)
    lain: new Array(n).fill(null), spot: new Int32Array(n), until: new Float64Array(n) };            // (lain: the heap that one has just come down on and still lies on, `spot`: on which column of its pattern, `until` when)
}
// A number of a flake's own for this time it falls, from 0 to 1.
const number = ({ seed, turn }, i, which) => hash(seed + 7919 * i, turn[i], which);

// It begins to snow. `whole`: all over the page at once (they appear softly, within `comes` ms), otherwise they come in from the top. Those still in the air fall on. (`field`: what lies on
// the page, for those that come down only where snow can lie. `seed`: the snowfall's.)
export function startFlakes(flakes, wind, whole, field = null, seed = 0, comes = flakes.kind.flakes.comes) {
  const { n, H, state, ends, size, turn, kind: { flakes: { blown } } } = flakes;
  flakes.wind = wind * blown; flakes.seed = seed; flakes.comes = comes;
  for (let i = 0, k = 0; i < n; i++) {
    while (i >= ends[k]) k++;
    size[i] = k;
    if (state[i] === OUT) { turn[i] = 0; begin(flakes, i, field, whole ? 0 : H); }
  }
  Object.assign(flakes, { on: n > 0, fadeAt: Infinity });
}
// All over the page now, also where they are only just coming in from the top: `part` of those that haven't been on it yet are somewhere on it, one after the other.
export function spreadFlakes(flakes, field, part) {
  const { n, S, y, state } = flakes;
  for (let i = 0; i < n; i++) if (state[i] !== OUT && y[i] < -2 * S && i * EVEN % 1 < part) begin(flakes, i, field, 0);
}
// Next to each other in the list they are far apart on the page, each at an even distance from those before it, and only a little `loose`: by chance alone they would come in bunches.
const EVEN = 0.7548776662, EVENER = 0.5698402910;
// From the top again, or somewhere on a page's height that begins `up` page pixels above the top. Whether it can be seen this time: where it was thinner when it was at the top,
// fewer can (by the time of day, the field's: the lots go by that, too), and those that come down where no snow can lie only as far as they are wanted there.
function begin(flakes, i, field, up = null) {
  const { kind, S, W, H, y, speed: speeds, swing, beat, state, near, lain, turn, told, band } = flakes, { sizes, pace: [least, most], onto, loose } = kind.flakes;
  turn[i]++; told[i] = 0; lain[i] = null;
  put(flakes, i, band ? clamp(band.from + (number(flakes, i, 1) + 0.3 * number(flakes, i, 10) - 0.15) * band.wide, 0, W - S) : (i * EVEN + turn[i] * EVENER + number(flakes, i, 1) * loose) % 1 * W); swing[i] = number(flakes, i, 2) * WAVE.length; beat[i] = 0.75 + number(flakes, i, 3) * 0.6;
  speeds[i] = sizes[flakes.size[i]].speed * S * (least + number(flakes, i, 4) * (most - least));
  const misses = onto > 0 && i >= near && field !== null && number(flakes, i, 5) < onto && !lands(flakes, field, flakes.x[i]);
  if (up !== null) y[i] = (i * EVENER + number(flakes, i, 7) * loose) % 1 * H - up;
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

// `dt` ms further. `windows` are those that the flakes meet (`fronts` in field.js), `sky` where its screen begins (ceiling()): what is above that isn't seen. `blows`: what a gust adds to the wind just now.
export function stepFlakes(flakes, field, windows, dt, now, sky = 0, blows = 0) {
  if (!flakes.on && !flakes.falling) return;
  const { kind: { flakes: { sizes, swing: rhythm, veil, still } }, S, H, near, x, at, y, speed, swing, beat, state, lain, on, comes } = flakes, wind = flakes.wind + blows, seconds = dt / 1000, dots = density(), lag = 0.75 / dots;
  if (now < flakes.fadeAt) flakes.alpha = Math.min(1, flakes.alpha + dt / comes);
  else if ((flakes.alpha -= Math.min(dt, now - flakes.fadeAt) / flakes.fades) <= 0) { endFlakes(flakes); return; }
  const floor = field.heaps.get('floor'), bottom = floor && field.edges.includes(floor) ? floor : null, ground = floor ? floor.y : H;      // (a window that begins below the floor is a taskbar)
  // They sway by a soft wave: how fast each does in the middle of this step.
  const beats = (now - dt / 2) / rhythm * WAVE.length;
  let falling = 0, seen = 0, i = 0;
  for (let k = 0; k < sizes.length; k++) {
    const { sway, look } = sizes[k], foot = LOOKS[look].wide * S, aside = still ? 0 : sway * S * seconds, large = look === 'round' || look === 'star';
    const gone = bottom?.y === H ? H + foot : H;           // (where the floor is the very edge it comes down on that first)
    for (const end = flakes.ends[k]; i < end; i++) {
      if (state[i] === OUT) continue;
      const fromX = x[i], fromY = y[i], down = speed[i] * seconds;
      if (state[i] === DOWN) {                             // (of these only how far down they are by now counts)
        if (lain[i] !== null && (now >= flakes.until[i] || !holds(field, lain[i], flakes.spot[i]))) lain[i] = null;
        if (!on) { if (lain[i] === null) state[i] = OUT; else falling++; continue; }
        if ((y[i] = fromY + down) < gone) continue;
      } else {
        y[i] = fromY + down;
        put(flakes, i, fromX + wind * down + aside * WAVE[(beats * beat[i] + swing[i]) & WAVE.length - 1]);
        // (Its column follows when it is clearly beside it: where the wave turns, a flake would jitter between two.)
        if (Math.abs(x[i] - at[i]) > lag) at[i] = Math.round(x[i] * dots) / dots;
      }
      if (y[i] >= gone) {                                  // at the bottom: from the top again, as long as it snows
        const over = y[i] - gone;
        if (i >= near) ends(flakes, field, i, null, 0);
        if (!on) { state[i] = OUT; continue; }
        begin(flakes, i, field); y[i] = over - 2 * S;      // (2 units: the largest doesn't show yet)
        if (state[i] === DOWN) continue;
      }
      if (y[i] < 0) { if (on) falling++; else state[i] = OUT; continue; }
      const middle = x[i] + foot / 2, low = y[i] + foot;
      if (i < near) {
        if (bottom && low >= bottom.y - tallAt(bottom, Math.floor((middle - bottom.x0) / S)) * S) { comesDown(flakes, field, bottom, i, middle, now); continue; }
        state[i] = covered(windows, x[i], y[i]) ? BEHIND : SEEN;
      } else {
        const across = Math.abs(x[i] - fromX) > flakes.W / 2 ? x[i] : fromX;                                // (it came in again at the other side)
        const { heap, x: there } = comesDownAt(field, across + foot / 2, fromY + foot, middle, low);
        if (heap) { comesDown(flakes, field, heap, i, there, now); continue; }
        // Blown into a window from the side. In front of one without room for snow on top a few fall on, no large ones.
        const front = inFront(windows, middle, low);
        if (front && field.edges.includes(field.heaps.get(front.id))) { state[i] = DOWN; continue; }
        if (front && (large || hash(i, 5, 0) >= veil || front.t >= ground)) { state[i] = DOWN; below(flakes, field, i, middle, low); continue; }
      }
      falling++;
      if (state[i] === SEEN && y[i] >= sky) seen++;
    }
  }
  flakes.falling = falling; flakes.seen = flakes.alpha > 0 ? seen : 0;
  if (!on && !falling) endFlakes(flakes);
}

// It has come down on that heap. Where as good as nothing lies yet it can be seen there for a moment, as a far one can't.
function comesDown(flakes, field, heap, i, x, now) {
  flakes.state[i] = DOWN;
  if (i < flakes.near) return;
  ends(flakes, field, i, heap, x);
  const { rests: [least, most] } = flakes.kind.flakes, c = Math.floor((x - heap.x0) / field.S);
  if (heap.show[c] && tallAt(heap, c) < 0.25) { flakes.lain[i] = heap; flakes.spot[i] = c + heap.first; flakes.until[i] = now + least + number(flakes, i, 8) * (most - least); }
}
// It has ended its way at x on that heap, or nowhere (null): it tells of as many lots as it is large, side by side. Once each time it falls.
function ends(flakes, field, i, heap, x) {
  if (flakes.told[i]) return;
  flakes.told[i] = 1;
  if (flakes.band) { if (heap) flakes.band.down(heap, x); return; }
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
  const { kind: { colors, flakes: { sizes, faint } } } = flakes, { ctx } = env;
  ctx.save();
  ctx.fillStyle = colors.far; ctx.globalAlpha = faint * flakes.alpha * flakes.share;
  for (let k = 0; k < sizes.length; k++) if (sizes[k].far) each(flakes, k, 0);
  ctx.restore();
}
// The near ones, white, each with a bluish shadow to the right and below: on a light wallpaper that is what shows it. Behind whoever is there, too: nothing crosses a face.
export function drawNear(flakes) {
  const { S, kind: { colors, flakes: { sizes } } } = flakes, { ctx } = env;
  ctx.save();
  ctx.globalAlpha = flakes.alpha * flakes.share;
  ctx.fillStyle = colors.under;
  for (let k = 0; k < sizes.length; k++) if (!sizes[k].far && !LOOKS[sizes[k].look].plain) each(flakes, k, dots(S / 4));
  ctx.fillStyle = colors.far;
  for (let k = 0; k < sizes.length; k++) if (!sizes[k].far && LOOKS[sizes[k].look].plain) each(flakes, k, 0);
  ctx.fillStyle = colors.top;
  for (let k = 0; k < sizes.length; k++) if (!sizes[k].far && !LOOKS[sizes[k].look].plain) each(flakes, k, 0);
  ctx.restore();
}
// So long on the screen's own pixels, at least one of them.
function dots(px) { const dpr = density(); return Math.max(1, Math.round(px * dpr)) / dpr; }
// Those of one size that can be seen, `by` further to the right and down. (They move by the screen's own pixels: a slow one would hop.)
function each({ S, ends, at, y, state, kind: { flakes: { sizes } } }, k, by) {
  const { ctx } = env, { look } = sizes[k], star = look === 'star', wide = star ? 3 * dots(LOOKS.star.wide * S / 3) : dots(LOOKS[look].wide * S), cut = star ? wide / 3 : look === 'round' ? dots(wide / 4) : 0, dpr = density();
  for (let i = k ? ends[k - 1] : 0; i < ends[k]; i++) {
    if (state[i] !== SEEN) continue;
    const x = Math.round(at[i] * dpr) / dpr + by, top = Math.round(y[i] * dpr) / dpr + by;     // (`at` too: the canvas can have other pixels since it was set)
    if (cut) { ctx.fillRect(x + cut, top, wide - 2 * cut, wide); ctx.fillRect(x, top + cut, wide, wide - 2 * cut); } else ctx.fillRect(x, top, wide, wide);
  }
}
// Those that have just come down on a bare edge, behind whoever stands there: flat, and gone as soon as snow lies there.
export function drawLying({ S, n, near, lain, spot, size, share, alpha, kind: { colors, mounds: { fine: m }, flakes: { sizes } } }) {
  const { ctx } = env, one = S / m;
  ctx.save();
  ctx.fillStyle = colors.top; ctx.globalAlpha = alpha * share;
  for (let i = near; i < n; i++) {
    const heap = lain[i];
    if (heap === null) continue;
    const { lies } = LOOKS[sizes[size[i]].look], from = m * (spot[i] - heap.first) + i % 2 - (lies >> 1), x = Math.round(heap.x0), y = Math.round(heap.y);
    for (let k = Math.max(0, from); k < Math.min(m * heap.n, from + lies); k++) if (heap.show[Math.floor(k / m)]) { const top = y - (fineAt(heap, k) + 1) * one; box(ctx, x + k * one, top, x + (k + 1) * one, top + one); }
  }
  ctx.restore();
}
