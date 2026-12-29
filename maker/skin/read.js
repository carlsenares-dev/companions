// Reads a player skin, the 64 x 64 picture block games use: is it one (looksLikeSkin), and the
// parts of its figure, as rows of colors in the size the companion is drawn in (readSkin). What
// they become is in maker/plans/player.js. Pure: pictures in ({ width, height, data }, data four
// bytes a pixel, as in a canvas's ImageData), plain objects out.
//
// In a skin file every part is a box, its six sides unfolded around a corner (u, v). With w, h, d
// its width, height and depth: right side at (u, v + d), front at (u + d, v + d), left side at
// (u + d + w, v + d), back after that; top at (u + d, v), bottom at (u + d + w, v). "Right" is the
// character's own right, so its right arm is on the left when it looks at you. Each part has a
// second box a little bigger around it: the second layer (hat, hair, jacket, sleeves).

import { rgbToHex } from '../../engine/color.js';
import { PLANS } from '../../engine/plans.js';
import { apart, common, mean, typical } from '../shades.js';
import { isSkinSize } from './file.js';

const BOXES = {
  head: { at: [0, 0], over: [32, 0], size: [8, 8, 8] },
  body: { at: [16, 16], over: [16, 32], size: [8, 12, 4] },
  armR: { at: [40, 16], over: [40, 32], size: [4, 12, 4] },
  armL: { at: [32, 48], over: [48, 48], size: [4, 12, 4] },
  legR: { at: [0, 16], over: [0, 32], size: [4, 12, 4] },
  legL: { at: [16, 48], over: [0, 48], size: [4, 12, 4] },
};
const OTHER = { armL: 'armR', legL: 'legR', right: 'left', left: 'right', front: 'front', back: 'back' };

// The figure the parts are for: 12 rows of body, arm and leg become 5, 5 and 3 (big head, short
// body, like the other block companions); the head stays as it is. See shorten().
const { size: [, ROWS], arms: ARMS, legs: LEGS } = PLANS.player.body, BODY_ROWS = ROWS - 8;

// ---------- the picture ----------

// The picture at 64 wide, in whole numbers: a bigger one gets each block averaged (see-through pixels
// count less). This is what's read, kept and saved, so a saved skin gives the same companion again.
// A picture that is 64 wide comes back as it is. Throws a RangeError if it isn't a skin's size.
export function normalize({ width, height, data }) {
  if (!isSkinSize(width, height)) throw new RangeError(`Not a skin's size: ${width} x ${height}`);
  if (data.length < width * height * 4) throw new RangeError('The picture has fewer pixels than its size says');
  const k = width / 64, out = { width: 64, height: height / k, data: new Uint8ClampedArray(64 * (height / k) * 4) };
  if (k === 1) { out.data.set(data.subarray(0, out.data.length)); return out; }
  for (let y = 0; y < out.height; y++) for (let x = 0; x < 64; x++) {
    const sum = [0, 0, 0, 0], first = (y * k * width + x * k) * 4;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const o = first + (j * width + i) * 4, a = data[o + 3];
      for (let c = 0; c < 3; c++) sum[c] += data[o + c] * a;
      sum[3] += a;
    }
    const a = sum[3];
    out.data.set(a ? [sum[0] / a, sum[1] / a, sum[2] / a, a / (k * k)] : [...data.subarray(first, first + 3), 0], (y * 64 + x) * 4);
  }
  return out;
}

const pixelsOf = ({ width, height, data }) => {
  if (width !== 64 || (height !== 64 && height !== 32)) throw new RangeError('Bring the picture to 64 wide first (normalize)');
  return { H: height, at: (x, y) => { const o = (y * 64 + x) * 4; return [data[o], data[o + 1], data[o + 2], data[o + 3]]; } };
};
const everyIn = (pic, [x, y, w, h], test) => {
  for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (!test(pic.at(c, r))) return false;
  return true;
};
const clear = p => p[3] === 0;
const same = q => p => p[0] === q[0] && p[1] === q[1] && p[2] === q[2] && p[3] === q[3];

// ---------- is it a skin? ----------
// A picture of the right size can still be an icon or a photo. A skin shows in two places:
//
//   FILLED  the head's and the body's right side, front and left side in the first layer: every skin has
//           something there. All of the arms, legs, tops and bottoms are left out (some files have holes).
//   UNUSED  what no part covers, in no layer, with neither wide nor slim arms: next to and between the tops
//           of the boxes, and right of the arms. The strips only slim arms leave free aren't counted, as
//           wide arms use them. In the old layout (64 x 32) the same places of its upper half.
//
// UNUSED counts as empty where it's see-through, or where it has the one color it has most of (files without
// transparency have a plain color there), whichever is more. Its upper and lower half are looked at each by
// itself: an old skin put on a 64 x 64 canvas has a plain ground above and nothing below. FILLED counts as
// filled where it's neither see-through nor, in a half whose unused places are plain, that plain color. The
// same places of the second layer are looked at too: some skins have everything there.
//
//   "yes"     UNUSED is empty (90 of 100 pixels: some skins have a few painted dots there) and the first layer
//             of FILLED is filled (70 of 100: some have erased pixels), the front of the face as well.
//   "no"      a good part of UNUSED is painted (more than 35 of 100), as in a photo or an icon that fills its
//             square; or FILLED is less than half filled and the front of the face is nearly bare (less than
//             35 of 100), in the first layer and in the second: a drawing on an empty ground. Nobody can overrule a "no".
//   "unsure"  anything between: a skin with a signature beside it, one with no head painted, one with nothing
//             in the first layer, a black one on black, a drawing that happens to lie right. Then a person
//             has to say.
//
// (App icons, small and large, come out as "no", a few as "unsure", none as "yes".)
const FILLED = [[0, 8, 24, 8], [16, 20, 16, 12]], FACE = [[8, 8, 8, 8]];
const UNUSED = [[0, 0, 8, 8], [24, 0, 16, 8], [56, 0, 8, 8], [0, 16, 4, 4], [12, 16, 8, 4], [36, 16, 8, 4], [52, 16, 12, 4], [56, 20, 8, 12]];
const UNUSED_BELOW = [[0, 32, 4, 4], [12, 32, 8, 4], [36, 32, 8, 4], [52, 32, 12, 4], [56, 36, 8, 12], [0, 48, 4, 4], [12, 48, 8, 4], [28, 48, 8, 4], [44, 48, 8, 4], [60, 48, 4, 4]];
export function looksLikeSkin(normal) {
  const pic = pixelsOf(normal), upper = y => y < 32;
  const all = list => list.flatMap(([x, y, w, h]) => Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)]));
  // One half's unused places: how many there are, how many of them are empty, and its plain ground, if it has one.
  const half = list => {
    const counts = new Map(), places = all(list).map(at => pic.at(...at)), holes = places.filter(clear).length;
    for (const p of places) if (!clear(p)) counts.set(p.join(), (counts.get(p.join()) || 0) + 1);
    const [plain, n] = [...counts].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    return { size: places.length, empty: Math.max(holes, n), ground: n > holes ? plain : null };
  };
  const above = half(UNUSED), below = pic.H === 64 ? half(UNUSED_BELOW) : { size: 0, empty: 0 };
  const painted = ([x, y]) => { const p = pic.at(x, y); return !clear(p) && p.join() !== (upper(y) ? above : below).ground; };
  // (The second layer of the head is 32 to its right, of the body 16 below it; old files have none for the body.)
  const over = ([x, y]) => (y < 16 ? painted([x + 32, y]) : pic.H === 64 && painted([x, y + 16]));
  const share = (list, test) => { const places = all(list); return places.filter(test).length / places.length; };
  const empty = (above.empty + below.empty) / (above.size + below.size), bare = layer => share(FILLED, layer) < 0.5 && share(FACE, layer) < 0.35;
  if (empty < 0.65 || (bare(painted) && bare(over))) return 'no';
  return empty >= 0.9 && share(FILLED, painted) >= 0.7 && share(FACE, painted) >= 0.7 ? 'yes' : 'unsure';
}

// ---------- its parts ----------

// The ground of a file that isn't see-through where nothing is: one plain color, taken from the corner no part
// uses. A test for that color, or null.
function groundOf(pic) {
  const corner = pic.at(0, 0);
  return corner[3] === 255 && everyIn(pic, [0, 0, 8, 8], same(corner)) ? same(corner) : null;
}

// Which pixels of a part's second layer are empty. Normally the see-through ones. Where all of its area is
// solid, the corners no part uses too, the file has no transparency there: then the ground counts as empty,
// and without a plain ground, in a file that is solid all over, the whole second layer does.
function emptyOver(pic, { over: [x, y], size: [w, h, d] }) {
  const solid = p => p[3] === 255;
  if (y >= pic.H || !everyIn(pic, [x, y, 2 * (w + d), h + d], solid)) return clear;
  return groundOf(pic) || (pic.H === 32 || everyIn(pic, [0, 0, 64, 64], solid) ? () => true : clear);
}

// Arms 3 pixels wide leave strips of the arms' area unused. They're usually see-through (the first
// layer never is, where it's used), sometimes plain black or white. Old files only have wide arms.
function isSlim(pic) {
  if (pic.H === 32) return false;
  const strips = [[50, 16, 2, 4], [54, 20, 2, 12], [42, 48, 2, 4], [46, 52, 2, 12]];
  let empty = 0;
  for (const [x, y, w, h] of strips) for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) if (clear(pic.at(c, r))) empty++;
  return empty > 32 || [0, 255].some(v => strips.every(s => everyIn(pic, s, same([v, v, v, 255]))));   // 64 pixels in all
}

// One side of a part as rows of colors, the second layer laid over the first: { color, over }, where
// over says the color comes from the second layer. The first layer has no holes, as in the game: an
// erased pixel is drawn in the color it has (often black).
function sideReader(pic, slim) {
  const empty = Object.fromEntries(Object.entries(BOXES).map(([part, box]) => [part, emptyOver(pic, box)])), ground = groundOf(pic);
  // Files in the old layout, and new ones with nothing painted there, have no left arm and leg:
  // they're the right ones mirrored.
  const missing = part => pic.H === 32 || everyIn(pic, [...BOXES[part].at, 16, 16], p => clear(p) || !!ground?.(p));
  const mirrored = { armL: missing('armL'), legL: missing('legL') };
  return (part, side) => {
    const flip = !!mirrored[part], own = flip ? OTHER[part] : part, box = BOXES[own], from = flip ? OTHER[side] : side;
    const [w0, h, d] = box.size, w = slim && part.startsWith('arm') ? 3 : w0;
    const u = { right: 0, front: d, left: d + w, back: d + w + d }[from], wide = from === 'front' || from === 'back' ? w : d;
    const rows = [];
    for (let r = 0; r < h; r++) {
      const row = [];
      for (let c = 0; c < wide; c++) {
        const j = flip ? wide - 1 - c : c, p = pic.at(box.at[0] + u + j, box.at[1] + d + r);
        const second = box.over[1] + d + r < pic.H && pic.at(box.over[0] + u + j, box.over[1] + d + r);
        const a = second && !empty[own](second) ? second[3] / 255 : 0;
        row.push({ color: rgbToHex([0, 1, 2].map(i => p[i] + ((a ? second[i] : 0) - p[i]) * a)), over: a > 0.5 });
      }
      rows.push(row);
    }
    return rows;
  };
}

// ---------- 12 rows become a few ----------
// Cuts the rows into n neighboring groups so that each group's rows look alike, and takes each
// group's most typical row, as it is. A belt, a hem, a shoe or a stripe is a group of its own, so it
// stays, sharp, where picking every third row would miss it and averaging would blur it. EVEN keeps
// plain stretches in proportion: a sleeve a third of the arm long stays about a third.
const EVEN = 0.02;
function shorten(rows, n) {
  const H = rows.length, unlike = (a, b) => mean(a.map((x, i) => apart(x.color, b[i].color)));
  const group = (a, b) => {
    const list = rows.slice(a, b).map((_, i) => a + i), at = typical(list, (p, q) => unlike(rows[p], rows[q]));
    return { at, cost: list.reduce((s, r) => s + unlike(rows[r], rows[at]), 0) + EVEN * (b - a - H / n) ** 2 };
  };
  // best[b]: the cheapest way to cut the first b rows into k groups.
  let best = [{ cost: 0, picks: [] }, ...Array(H).fill(null)];
  for (let k = 1; k <= n; k++) {
    best = Array.from({ length: H + 1 }, (_, b) => {
      let win = null;
      for (let a = k - 1; a < b; a++) {
        if (!best[a]) continue;
        const g = group(a, b), cost = best[a].cost + g.cost;
        if (!win || cost < win.cost - 1e-9) win = { cost, picks: [...best[a].picks, g.at] };
      }
      return win;
    });
  }
  return best[H].picks;
}
const turned = rows => rows[0].map((_, c) => rows.map(row => row[c]));
const flipped = rows => rows.map(row => [...row].reverse());
const pickRows = (rows, at) => at.map(r => rows[r]);
const besides = (a, b) => a.map((row, r) => [...row, ...b[r]]);

// ---------- the eyes ----------
// Eyes are painted into the face, somewhere else in every skin. A pair is two patches, 1 or 2 wide
// and 1 to 3 high, at the same distance from the middle, that stand out from the plain skin beside
// and below them and look like each other. The best pair wins if it stands out enough; else there are
// no eyes to find (a visor, a creature). A patch is the left one, { c, r, w, h } (column, row, width,
// height on the 8 x 8 face); the right one is its mirror image, unless a person chose another place for it (`other`: eyesOf).
//
// How sure it is, `sure`, by the best pair's score: "found" from SURE on; "none" up to CLOSE (nothing on the
// face stands out as a pair); "unsure" between, when a person should look: a pair that stands out only a
// little, or, under PLAIN, none found though something came close. On 4,000 drawn faces, 3,000 of them
// with eyes: right 82 of 100, too big or too small 16, elsewhere or missed 2. "Unsure" were 41 of the 59
// elsewhere or missed, 35 of the 39 pairs found on faces without eyes, and 5 of 100 of the right ones.
const SHADING = 0.05, PLAIN = 0.06, SURE = 0.18, CLOSE = 0;   // (a pair that scores less than PLAIN is no eyes)
export function findEyes(face) {
  const at = (c, r) => face[r][c].color, pairs = [];
  for (let h = 1; h <= 3; h++) for (let w = 1; w <= 2; w++) for (let r = 2; r + h <= 6; r++) for (let c = 1; c + w <= 3; c++) {
    const L = [], R = [], near = [], edge = [];
    for (let y = r; y <= r + h; y++) for (let x = 0; x < 4; x++) {
      const row = y < r + h, col = x >= c && x < c + w;
      if (row && col) { L.push(at(x, y)); R.push(at(7 - x, y)); continue; }
      if (x > 0) near.push(at(x, y), at(7 - x, y));                                       // (the outermost columns are often hair or a hood)
      if (x > 0 && ((row && (x === c - 1 || x === c + w)) || (!row && col))) edge.push([at(x, y), at(7 - x, y)]);
    }
    const skin = typical(near, apart), off = e => apart(e, skin);
    // What each of its pixels adds: how far it is from skin, less what shading alone does. So the
    // white of an eye counts too, next to pale skin.
    const adds = mirror => L.reduce((s, e, i) => s + Math.min(off(e), off(R[mirror(i)]), 0.35) - SHADING, 0);
    const across = i => Math.floor(i / w) * w + w - 1 - i % w, out = Math.max(adds(i => i), adds(across));
    // Something beside or below it that isn't skin either belongs to it: the patch is too small, or
    // it's part of a visor or a mouth. The same color going on above it is hair hanging down.
    const more = Math.max(...edge.map(pair => Math.min(...pair.map(off))));
    const hangs = mean(L.slice(0, w).flatMap((e, i) => [apart(e, at(c + i, r - 1)), apart(R[i], at(7 - c - i, r - 1))]).map(d => (d < 0.06 ? 1 : 0)));
    // The two look alike, mirrored or both drawn the same way round.
    const unlike = Math.min(...[false, true].map(turn => mean(L.map((e, i) => apart(e, R[turn ? across(i) : i])))));
    const whole = 1 - Math.min(1, Math.max(0, more - SHADING) / (mean([...L, ...R].map(off)) || 1));
    const score = out * whole - 1.5 * mean(near.map(off)) - 0.6 * unlike - 0.7 * out * hangs;
    const low = r + h - 1;                                                                // the row they stand on: usually the fifth
    pairs.push({ c, r, w, h, score, rank: score * (1 + 0.15 * (low === 4) + 0.08 * (low === 3 || low === 5) + 0.1 * (w === 2) + 0.05 * (c === 1)) });
  }
  const best = pairs.sort((a, b) => b.rank - a.rank)[0];
  let { c, r, w, h } = best;
  if (best.score < PLAIN) return { patch: null, sure: best.score > CLOSE ? 'unsure' : 'none' };
  // A plain row over a row of white and iris is the brow.
  if (w === 2 && h > 1 && [[c, c + 1], [6 - c, 7 - c]].every(([a, b]) => apart(at(a, r), at(b, r)) < SHADING && apart(at(a, r + 1), at(b, r + 1)) > 0.1)) { r++; h--; }
  return { patch: { c, r, w, h }, sure: best.score >= SURE ? 'found' : 'unsure' };
}
// The skin's color around a patch: beside it and below it.
function skinAround(face, patch) {
  const near = [], both = bothEyes(patch);
  for (let y = Math.min(...both.map(({ r }) => r)); y <= Math.min(7, Math.max(...both.map(({ r, h }) => r + h))); y++) for (let x = 1; x < 7; x++) {
    if (!both.some(({ c, r, w, h }) => x >= c && x < c + w && y >= r && y < r + h)) near.push(face[y][x].color);
  }
  return near.length ? common(near) : face[7][3].color;
}

// The eyes as the person says: a patch, "none", or "auto" to look for them. The patch has the right eye in `other`, { c, r, w, h } in the
// right half, only when it isn't the left one mirrored. (A version that is older doesn't know that: it shows the companion and leaves its file alone.)
function eyesOf(face, eyes) {
  if (eyes === 'auto') return findEyes(face);
  if (eyes === 'none') return { patch: null, sure: 'none' };
  const { c, r, w, h, other } = eyes || {}, isEye = one => [one.c, one.r, one.w, one.h].every(Number.isInteger) && one.c >= 0 && one.r >= 0 && one.w >= 1 && one.w <= 3 && one.h >= 1 && one.h <= 4 && one.c + one.w <= 4 && one.r + one.h <= 8;
  if (!isEye({ c, r, w, h }) || (other !== undefined && !isEye(mirrorOf(other ?? {})))) {
    throw new RangeError('eyes: "auto", "none", or the left eye as { c, r, w, h } in the left half of the 8 x 8 face, at most 3 wide and 4 high, with the right one as `other` in the right half when it is another');
  }
  const left = { c, r, w, h }, isAlike = !other || ['c', 'r', 'w', 'h'].every(key => mirrorOf(other)[key] === left[key]);
  return { patch: isAlike ? left : { ...left, other: { c: other.c, r: other.r, w: other.w, h: other.h } }, sure: 'found' };
}
const mirrorOf = ({ c, r, w, h }) => ({ c: 8 - c - w, r, w, h });
// Both eyes of a patch, the left one first, each where it is on the face; and as they are on the face mirrored.
export const bothEyes = ({ other, ...left }) => [left, other ?? mirrorOf(left)];
export const eyesMirrored = patch => bothEyes(patch).map(mirrorOf).reverse();

// ---------- the figure ----------
// normal: a picture normalize() gave. eyes: "auto" (look for them), "none", or a patch { c, r, w, h } (eyesOf).
// arms: "auto" (worked out from the file), "wide" (4 pixels in the file) or "slim" (3). Returns
//
//   { arms: "wide" or "slim", old,            the old layout, without left limbs of its own
//     eyes: { patch or null, sure },          see findEyes() and eyesOf()
//     tone,                                   the color of its skin
//     front: { head, body, armR, armL, legR, legL },     as seen from the front (armR is on the left)
//     right: { face, head, body, arm, leg },             its right side, and its front face
//     left: { face, head, body, arm, leg } }             its left side, mirrored to face right too
//
// each part being rows of { color, over }; over: it comes from the second layer. Head and face are
// 8 x 8, the bodies 5 rows, arms 2 x 5, legs 4 x 3.
export function readSkin(normal, { eyes = 'auto', arms = 'auto' } = {}) {
  if (!['auto', 'wide', 'slim'].includes(arms)) throw new RangeError('arms: "auto", "wide" or "slim"');
  const pic = pixelsOf(normal), slim = arms === 'auto' ? isSlim(pic) : arms === 'slim', side = sideReader(pic, slim);
  const face = side('head', 'front'), found = eyesOf(face, eyes);
  // The skin's color: around the eyes, or else the color its face has most of around their usual place.
  const tone = found.patch ? skinAround(face, found.patch) : common(face.slice(2, 6).flatMap(row => row.slice(1, 7)).map(p => p.color));

  const torso = side('body', 'front'), flank = side('body', 'right'), rows = shorten(besides(torso, flank), BODY_ROWS);
  const limb = (part, outer, { width, length }) => {
    const front = side(part, 'front'), out = side(part, outer), at = shorten(besides(front, out), length);
    const narrow = all => (width < all[0].length ? turned(pickRows(turned(all), shorten(turned(all), width))) : all);
    return { front: narrow(pickRows(front, at)), side: narrow(pickRows(out, at)) };
  };
  const armR = limb('armR', 'right', ARMS), armL = limb('armL', 'left', ARMS), legR = limb('legR', 'right', LEGS), legL = limb('legL', 'left', LEGS);
  return {
    arms: slim ? 'slim' : 'wide', old: pic.H === 32, eyes: found, tone,
    front: { head: face, body: pickRows(torso, rows), armR: armR.front, armL: armL.front, legR: legR.front, legL: legL.front },
    right: { face, head: side('head', 'right'), body: pickRows(flank, rows), arm: armR.side, leg: legR.side },
    left: { face: flipped(face), head: flipped(side('head', 'left')), body: flipped(pickRows(side('body', 'left'), rows)), arm: flipped(armL.side), leg: flipped(legL.side) },
  };
}
