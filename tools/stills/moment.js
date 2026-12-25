// What a move's small picture shows: which part of the scene, and which moment of the move. Only arithmetic on pixels, for
// film.js, which has the scene. A shot is what the companions' canvas had in it at one moment: only them and their things, the
// floor and the windows are drawn beneath later.
//
//   frameAt(shot, body, floor, scale, centered)
//                                         where the picture's top left corner is, so that all of the companion is in it, and as
//                                         much as possible of what belongs to the move; or centered, the companion in its middle
//   cutOut(shot, corner)                  the pixels in it
//   worthOf(one, standing)                how much a picture differs from the companion just standing there
//   litBy(tint)                           how strongly somebody lights up who was just struck in a fight: 0..0.7
//   inFight(worth, self, foe)             what a moment of a duel is worth: a blow of its own that lands says most
//   isEvil(worth, shut)                   ... and one of somebody who turns evil: it's the eyes that glow, so they have to be open
//   momentOf(worths, times, pick)         which moment is taken: the best one, or what somebody chose (stills-picks.json): 1.9 is the
//                                         one so many seconds after it began, "20%-45%" the best one in that part of the move
//   fadeSides(pixels)                     a picture that fades out to its left and right, for the tile that is wider than a picture
export const WIDE = 236, HIGH = 116;
export const STRIP = 3;                                        // how much of the floor is seen, in a companion's pixels
const SEEN = 170;                                              // from this alpha on a pixel counts: lights and shadows over the whole picture don't
const OTHER = 60;                                              // so different, all three colors together, are two pixels that aren't the same
const CUT = 8;                                                 // what a pixel at the picture's edge takes away: something goes on beyond it
const LEFT = 0.3;                                              // less than that left of it: it has just gone, and that picture is empty
const ALONE = 0.5;                                             // ... and what is left of its worth when whoever it is done with can't be seen
const NEARLY = 0.8;                                            // moments that are worth nearly as much as the best one

// How many pixels are seen in each column (or row) of a part of the shot.
function count({ data, width, height }, along, from, to) {
  const sums = new Float64Array((along === 'x' ? width : height) + 1);
  for (let y = along === 'x' ? from : 0; y < (along === 'x' ? to : height); y++) for (let x = along === 'x' ? 0 : from; x < (along === 'x' ? width : to); x++) {
    if (data[(y * width + x) * 4 + 3] > SEEN) sums[(along === 'x' ? x : y) + 1]++;
  }
  for (let i = 1; i < sums.length; i++) sums[i] += sums[i - 1];
  return sums;                                                 // (added up: what is seen between a and b is sums[b] - sums[a])
}
const between = (sums, a, b) => sums[Math.max(0, Math.min(sums.length - 1, b))] - sums[Math.max(0, Math.min(sums.length - 1, a))];

// The place of a window of `size` over it: `lo` and `hi` have to be inside (or its middle, when they are too far apart), then as
// much as possible of what there is, and of equal places the one nearest to `wish`.
function placed(sums, size, lo, hi, wish) {
  if (hi - lo > size) return Math.round((lo + hi - size) / 2);
  const from = Math.ceil(hi - size), to = Math.floor(lo);
  let best = null, most = 0;
  for (let at = from; at <= to; at++) most = Math.max(most, between(sums, at, at + size));
  for (let at = from; at <= to; at++) {
    if (between(sums, at, at + size) < most * 0.985) continue;
    if (best === null || Math.abs(at - wish(at)) < Math.abs(best - wish(best))) best = at;
  }
  return best ?? from;
}

// body: the companion's own box in the shot, or null while it can't be seen: then what there is to see of the move counts alone.
// floor: how far down the floor is.
export function frameAt(shot, body, floor, scale, centered = false) {
  const room = 2 * scale;
  if (!body) body = seenIn(shot) ?? { l: shot.width / 2, r: shot.width / 2, t: floor, b: floor };
  const foot = Math.min(floor, body.b) + STRIP * scale;
  // Up and down first: its feet near the bottom, higher only when more is to be seen below them. Never far below the floor.
  const most = floor + STRIP * scale - HIGH, rows = count(shot, 'y', 0, shot.width);
  const top = Math.min(most, placed(rows, HIGH, body.t - room, Math.min(body.b, floor), () => foot - HIGH));
  if (centered) return { left: Math.round((body.l + body.r - WIDE) / 2), top };
  const columns = count(shot, 'x', Math.max(0, top), Math.min(shot.height, top + HIGH));
  // Side to side: what is seen is in the middle of the picture.
  const middle = at => {
    let a = Math.max(0, at), b = Math.min(shot.width, at + WIDE);
    while (a < b && !between(columns, a, a + 1)) a++;
    while (b > a && !between(columns, b - 1, b)) b--;
    return Math.round((a + b - WIDE) / 2);
  };
  return { left: placed(columns, WIDE, body.l - room, body.r + room, middle), top };
}

// The box round all that is seen.
function seenIn(shot) {
  const ends = (sums, all = sums.at(-1)) => [sums.findIndex(n => n > 0) - 1, sums.findIndex(n => n === all)];
  const [l, r] = ends(count(shot, 'x', 0, shot.height)), [t, b] = ends(count(shot, 'y', 0, shot.width));
  return l < 0 ? null : { l, r, t, b };
}

export function cutOut({ data, width, height }, { left, top }) {
  const out = new Uint8ClampedArray(WIDE * HIGH * 4);
  for (let y = Math.max(0, -top); y < Math.min(HIGH, height - top); y++) {
    const a = Math.max(0, -left), b = Math.min(WIDE, width - left), from = ((y + top) * width + a + left) * 4;
    if (b > a) out.set(data.subarray(from, from + (b - a) * 4), (y * WIDE + a) * 4);
  }
  return out;
}

// Both are { pixels, x, y }: a picture, and where the companion's feet are in it. They are laid over each other by these, so
// that only moving along isn't a difference. others: where the other companions are in it, or the pointer, for a move that
// is done with one: it's worth less without them.
export function worthOf({ pixels, x, y, others = [] }, standing) {
  const dx = Math.round(x - standing.x), dy = Math.round(y - standing.y), was = standing.pixels;
  let more = 0, gone = 0, edge = 0, now = 0, then = 0;
  for (let r = 0; r < HIGH; r++) for (let c = 0; c < WIDE; c++) {
    const i = (r * WIDE + c) * 4, on = pixels[i + 3] > SEEN, r0 = r - dy, c0 = c - dx, inside = r0 >= 0 && r0 < HIGH && c0 >= 0 && c0 < WIDE, j = (r0 * WIDE + c0) * 4, stood = inside && was[j + 3] > SEEN;
    if (was[i + 3] > SEEN) then++;
    if (!on) { if (stood) gone++; continue; }
    now++;
    if (!r || !c || c === WIDE - 1) edge++;
    if (!stood || Math.abs(pixels[i] - was[j]) + Math.abs(pixels[i + 1] - was[j + 1]) + Math.abs(pixels[i + 2] - was[j + 2]) > OTHER) more++;
  }
  const alone = others.length && !others.some(({ l, r, t, b }) => l >= 0 && r <= WIDE && t >= 0 && b <= HIGH);
  return now > LEFT * then ? (more + gone / 2 - CUT * edge) * (alone ? ALONE : 1) : 0;
}

// A struck one shines for a moment, and fades back to its own colors: `tint` lays that over each color (litUp in engine/fights.js).
export function litBy(tint) {
  const [white, black] = ['#ffffff', '#000000'].map(color => String(tint?.(color) ?? color));
  return /^#/.test(white) && /^#/.test(black) ? 1 - (Number.parseInt(white.slice(1, 3), 16) - Number.parseInt(black.slice(1, 3), 16)) / 255 : 0;
}
// self, foe: how strongly they shine. (Best while it fades: then whose colors they are can be seen, and still that it was struck.)
export const inFight = (worth, self, foe) => worth * (self > 0 ? 0.3 : foe > 0.5 ? 2.5 : foe > 0.05 ? 4 : 1);
export const isEvil = (worth, shut) => worth * (shut ? 0.3 : 1);

export function momentOf(worths, times, pick = null) {
  if (typeof pick === 'number') return times.reduce((best, time, i) => (Math.abs(time - pick) < Math.abs(times[best] - pick) ? i : best), 0);
  if (pick === null) return bestOf(worths);
  const [from, to] = pick.split('-').map(part => Number.parseFloat(part) / 100 * times.at(-1)), first = Math.max(0, times.findIndex(time => time >= from)), last = Math.max(first, times.findLastIndex(time => time <= to));
  return first + (bestOf(worths.slice(first, last + 1)) ?? Math.floor((last - first) / 2));
}
// The middle of the longest time in which it's worth nearly as much as at its best, so that it isn't the one odd moment.
function bestOf(worths) {
  const top = Math.max(...worths);
  if (!(top > 0)) return null;
  let best = [0, 0];
  for (let i = 0; i < worths.length; i++) {
    let end = i;
    while (end < worths.length && worths[end] >= NEARLY * top) end++;
    if (end - i > best[1]) best = [i, end - i];
    i = Math.max(i, end);
  }
  return best[0] + Math.floor((best[1] - 1) / 2);
}

const FADE = 64, STEPS = 16;                                   // how wide each side is, and in how many steps
export function fadeSides(pixels) {
  for (let y = 0; y < HIGH; y++) for (let x = 0; x < FADE; x++) for (const c of [x, WIDE - 1 - x]) {
    const i = (y * WIDE + c) * 4 + 3;
    pixels[i] = Math.round(pixels[i] * ((Math.floor(x * STEPS / FADE) + 1) / (STEPS + 1)) ** 1.5);
  }
  return pixels;
}
