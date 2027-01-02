// What only four fields of a design's body need: "fit": "careful" (a drawing resized without losing its
// thin lines), "hanging" (parts that hang from it and swing), "neck" (where its head turns) and "hands" (a
// clock's). Few of the companions here use them, companions people make can. rig.js calls what's exported here; where a design has
// none of the fields that is one early return, or no call at all.
//
// The website's script goes without all this: web/build.mjs puts empty functions in place of this module
// (WITHOUT_CARE), and the file of a companion with one of the fields (carefulFields) brings it along.

import { clamp } from './core.js';
import { dialTurns } from './dial.js';
import { eyeSize, linePx, square } from './pixels.js';

// Which of the four fields a design has, in its body, a side view or a skin with drawings of its own.
export function carefulFields({ body, skins = {} }) {
  const parts = [body, ...Object.values(skins).map(skin => skin.body)].flatMap(b => [b, b?.side, b?.side?.left]).filter(Boolean), looks = parts.flatMap(b => [b, ...Object.values(b.variants ?? {})]);
  return [parts.some(b => b.fit === 'careful') && '"fit": "careful"', parts.some(b => b.hanging) && '"hanging"', looks.some(b => b.neck) && '"neck"', parts.some(b => b.hands) && '"hands"'].filter(Boolean);
}

// ---------- resizing with care ----------
// "fit": "careful" in its body: the rows and columns left out or doubled are the ones that show it
// least, so a line one pixel thin stays and a face keeps its shape. For the drawing it shows, `art` with
// `eyes` of the kind eyeDef says (profile: its side view), at bw by bh: { cols, rows } (which of them
// show and where each one went: linesAt), the places of everything named in the drawing's squares, and
// eyesInside. Null without the field, or with a drawing made for that size (`sized`). `frames` gives the
// drawings of its idle animation, as { art, eyes }: they are all resized the same way, so nothing jumps
// from one to the next, and go without `sized`, which the other frames don't have. Worked out once for a
// drawing and a size, and kept as long as there is that drawing.
export function carefulFit(body, { profile, art: shown, eyes, eyeDef, frames, sized }, bw, bh) {
  if (body.fit !== 'careful' || (sized && !frames)) return null;
  const W = shown[0].length, H = shown.length, { style = 'pupil', closed, gaze } = eyeDef;
  const drawings = frames ? frames().filter(f => f.art.length === H && f.art[0].length === W) : [{ art: shown, eyes }], [{ art }] = drawings;
  const deep = Math.max(0, ...partsOn(body, profile, W, H).map(q => q.at[1] + q.art.length));   // (how many rows down what hangs from it reaches)
  // Its eyes count as part of the drawing: how big the ones drawn over it are, or the letters painted
  // ones are swapped by when they shut or look aside.
  const painted = style === 'none' ? [closed, ...Object.values(gaze || {})].flatMap(swap => Object.keys(swap || {})).join('') : '';
  const lips = drawings.map(d => mouthIn(d.art, profile || body));
  const [ew, eh] = eyeSize(eyeDef), like = `${ew}x${eh}${painted} ${lips.join(' ')} ${drawings.map(d => `${numberOf(d.art)}:${ew ? d.eyes.join(' ') : ''}`).join('|')}`;
  const squares = () => drawings.map(({ art, eyes }, i) => {
    const g = art.map((row, r) => [...row].map((ch, c) => (ch === ' ' ? '.' : painted.includes(ch) ? `eye ${c} ${r}` : ch)));
    for (const [c, r] of lips[i]) g[r][c] = `eye ${c} ${r}`;                  // (as an eye)
    if (ew) for (const [c, r] of eyes) for (let i = 0; i < eh; i++) for (let j = 0; j < ew; j++) if (g[r + i]?.[c + j]) g[r + i][c + j] = `eye ${c + j} ${r + i}`;
    return g;
  });
  const cols = once(art, `${bw} wide ${like}`, () => { const all = squares().flat(); return linesAt(pickLines(all[0].map((_, c) => all.map(row => row[c])), bw), W); });
  const rows = once(art, `${bh} high ${deep} ${like}`, () => { const all = squares(); return linesAt(pickLines(all[0].map((_, r) => all.flatMap(g => g[r])), bh, deep), H); });
  return { cols, rows, places: carefulPlaces(cols, rows, ew, bw, bh), eyesInside };
}

// What is worked out from a drawing is kept as long as there is that drawing, the last KEEP things of
// each (fits: drawing -> key -> thing). A drawing in a key goes by a number of its own.
const fits = new WeakMap(), numbers = new WeakMap(), KEEP = 200;
let numbered = 0;
const numberOf = art => { if (art && !numbers.has(art)) numbers.set(art, ++numbered); return art ? numbers.get(art) : 0; };
function once(art, key, make) {
  if (!fits.has(art)) fits.set(art, new Map());
  const kept = fits.get(art);
  if (!kept.has(key)) {
    if (kept.size >= KEEP) kept.delete(kept.keys().next().value);
    kept.set(key, make());
  }
  return kept.get(key);
}

// The squares of its mouth in its main drawing, where that names the middle of one ("mouths"): all that are joined to those in
// the middle and have their colors. None where that is the color of the face itself (it goes on to the edge).
function mouthIn(art, { art: main, mouths }) {
  const [x, y] = (art === main && mouths?.[0]) || [], found = [];
  if (!(y >= 0)) return found;
  const add = (c, r) => { if (!found.some(q => q[0] === c && q[1] === r)) found.push([c, r]); };
  for (const r of [Math.floor(y), Math.ceil(y)]) for (const c of [Math.floor(x), Math.ceil(x)]) add(c, r);
  const colors = new Set(found.map(([c, r]) => art[r]?.[c]));
  for (const [c, r] of found) for (const [x, y] of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]]) {
    const ch = art[y]?.[x];
    if (!ch || ch === '.' || colors.has('.') || found.length > MOUTH) return [];
    if (colors.has(ch)) add(x, y);
  }
  return found;
}
const MOUTH = 64;                                         // (more squares than that are no mouth)

// Where everything a design names in squares of its drawing goes (evenPlaces in rig.js): where its square
// went; a stretch of squares (a head, a neck, a back) from the first to the last of them that shows. An
// eye (`eye` pixels wide) slides as far as there's room for it.
function carefulPlaces(cols, rows, eye, bw, bh) {
  const row = r => Math.round(rows.at(r)), left = c => Math.round(cols.at(c)), col = c => clamp(left(c), 0, bw - 1);
  return { row, left, middle: cols.at, col, cols: ([c0, c1]) => cols.stretch(c0, c1), firstRow: r => rows.stretch(r, rows.size - 1)[0], lastRow: r => rows.stretch(0, r)[1],
    eye: (c, slide) => clamp(Math.max(left(c), Math.min(left(c) + slide, bw - eye)), 0, bw - 1),
    inset: n => [left(n), bw - 1 - left(cols.size - 1 - n)], point: ([c, r]) => [cols.at(c), rows.at(r)],
    area: ([c0, c1, r1]) => [...cols.stretch(c0, c1), rows.stretch(0, r1)[1]] };
}

// An eye stays on its own pixels: what sticks out at the drawing's edge is left off, and it (or its iris),
// `w` wide at column c, goes aside only as far as it stays inside. As drawEyes in rig.js takes them.
const eyesInside = (put, L0, R0) => ({
  put: (c, r, tag) => { if (c >= L0 && c <= R0) put(c, r, tag); },
  aside: (c, w, dx) => clamp(dx, Math.min(0, L0 - c), Math.max(0, R0 - (c + w - 1))),
});

// Where the middle of a square is in a drawing resized with care (or drawn for that size), from its top
// left corner. (What it shows can have another size than the drawing the square is named in: size.)
export function carefulSquare({ fit, W, H, bw, bh, look }, [col, row], size) {
  const [w, h] = size || [look[0].length, look.length], c = (col + 0.5) * W / w - 0.5, r = (row + 0.5) * H / h - 0.5;
  return fit ? [fit.cols.at(c) + 0.5, fit.rows.at(r) + 0.5] : [(c + 0.5) * bw / W, (r + 0.5) * bh / H];
}

// Which of a drawing's lines (its rows or its columns, each a list of letters, '.' for nothing, an
// eye's squares each a text of its own that starts with 'eye ') are shown when there are to be m of
// them: their numbers in order, some left out or some twice. One goes, or doubles, at a time, always
// the one with the lowest price. A line crosses a run of equal letters at each of its squares. Taking
// one square out of a long run hardly shows, so a square costs 1 / the length its run still has, and
// doubling one costs what its run has grown by. A line with a square that is all there is of its run
// (a thin line, a gap one pixel wide) goes after all others, one through an eye later still, and an
// empty one once the runs are two long. Of the rows (deep given) the empty ones at the bottom are
// room for what hangs from the body, down to row `deep`: they never double, the ones too many go from
// below, and the ones it needs go when only thin lines are left.
export function pickLines(lines, m, deep) {
  const n = lines.length, across = lines[0].length, grow = m > n;
  const blank = lines.map(line => line.every(ch => ch === '.'));
  let body = n;                                             // (rows from here on are that room)
  if (deep !== undefined && !blank.every(Boolean)) while (blank[body - 1]) body--;
  const eyes = lines.map(line => line.some(ch => ch.startsWith('eye ')));
  const run = lines.map(() => []), size = [], open = [];    // run[i][j]: the run square j of line i is in; open: nothing, up to the drawing's edge
  lines.forEach((line, i) => line.forEach((ch, j) => {
    const k = run[i][j] = i && lines[i - 1][j] === ch ? run[i - 1][j] : size.push(0) - 1;
    size[k]++;
    if (ch === '.' && (i === 0 || i === n - 1)) open[k] = true;
  }));
  const now = [...size], copies = lines.map(() => 1), need = Math.max(0, (deep ?? 0) - body);
  let room = n - body;
  const price = i => {
    if (i >= body) return grow ? Infinity : across * (room > need ? 0.5 : 1.5) - 0.02 - 1e-3 * i;
    if (blank[i] && !grow) return across * 0.5 - 0.01;
    let sum = 0, thin = blank[i];
    for (const k of run[i]) {
      sum += grow ? (now[k] - size[k] + 1) / size[k] : 1 / now[k];
      if (!open[k] && (grow ? size : now)[k] === 1) thin = true;
    }
    if (!thin) return sum + 1e-3 * copies[i];
    const beside = [i - 1, i + 1].filter(k => (grow ? copies[k] > 1 : copies[k] === 0)).length;   // (two thin lines side by side show more)
    return sum + across * ((grow ? 1 : 2) + beside / 4 + (eyes[i] ? 0.5 : 0));
  };
  for (let left = n; grow ? left < m : left > m; left += grow ? 1 : -1) {   // (it ends for an m that is no whole number too)
    let best = 0, least = Infinity, at = 0;
    for (let i = 0; i < n; i++) if (copies[i]) {
      const cost = price(i) + 1e-4 * Math.abs(at++ - ((grow ? n : left) - 1) / 2);   // (of two as good, the one nearer the middle)
      if (cost < least) { least = cost; best = i; }
    }
    const by = grow ? 1 : -1;
    copies[best] += by;
    if (best >= body) room += by;
    for (const k of run[best]) now[k] += by;
  }
  return copies.flatMap((times, i) => Array(times).fill(i));
}

// Where the lines of a drawing went (its rows or its columns, `size` of them) when `shown` are shown.
// at(i): where line i is: the first of its copies, or the nearest line that stayed (the one before of
// two as near). Between two lines (7.5) it's in proportion between theirs, outside the drawing as far
// out as in it. stretch(a, b): the first and the last one shown of lines a to b.
function linesAt(shown, size) {
  const last = size - 1, went = Array.from({ length: size }, (_, i) => shown.reduce((best, line, k) => (Math.abs(line - i) < Math.abs(shown[best] - i) ? k : best), 0));
  const at = i => {
    const k = clamp(Math.floor(i), 0, last), next = went[k + 1];
    return i <= 0 || next === undefined ? went[k] + i - k : went[k] + (i - k) * (next - went[k]);
  };
  const stretch = (a, b) => {
    const from = shown.findIndex(line => line >= a), to = shown.filter(line => line <= b).length - 1;
    if (from < 0 || from > to) return [Math.round(at(a)), Math.round(at(b))];     // (none of them shows)
    return [a < 0 ? a : from, b > last ? shown.length - 1 + b - last : to];
  };
  return { shown, size, at, stretch };
}

// ---------- hanging parts ----------
// Parts that hang from the body and swing by themselves ("hanging" in its body: { "parts": [{ "at":
// [col, row], "art": rows }], "turn", "every" }): tentacles, ribbons, a fringe. Each is a stiff piece
// behind the body, its top left square at [col, row] of the drawing, which has empty rows at the
// bottom for it. It turns at the middle of its top edge, `turn` degrees to either side (8 by default)
// once every `every` ms (2400), each part a little after the one before it, like a wave going through
// them. A wide part turns less far: only until its ends have moved DIP pixels apart in height, so that
// a corner never comes a whole pixel below the drawing's last row. p.pace slows them down with the rest
// of its idle animation; at 0 they hang still.
//
// Turned to the side it shows its side view's own ("hanging": { "parts" } there, none if that's
// empty) or, without that, the front's. Those of another drawing than the one shown (the front's on a
// side view, or on a look of another size) keep their size: their places are brought over in
// proportion and moved inside. What still sticks out of the drawing is left off.
// inks: what a person painted on the part (ink.js), cut as its drawing is.
export function partsOn(body, profile, w, h) {
  const own = profile?.hanging?.parts, parts = own || body.hanging?.parts;
  if (!parts?.length) return [];
  // (There is no paint yet on the parts of a left side drawn by itself.)
  const word = !own ? 'hanging' : own === body.side?.hanging?.parts ? 'sideHanging' : null, grids = word && body.ink?.drawings;
  const from = (own && profile.art) || body.art, w0 = from[0].length, h0 = from.length;
  return parts.map(({ at: [c, r], art }, i) => {
    const wide = art[0].length, long = art.length;
    let inks = grids?.[`${word}.${i}`];
    if (w0 !== w || h0 !== h) {
      c = clamp(Math.round((c + wide / 2) * w / w0 - wide / 2), 0, Math.max(0, w - wide));
      r = clamp(Math.round(r * h / h0), 0, Math.max(0, h - long));
    }
    if (c < 0 || r < 0 || c + wide > w || r + long > h) {
      const cut = rows => rows.slice(Math.max(0, -r), Math.max(0, h - r)).map(row => row.slice(Math.max(0, -c), Math.max(0, w - c)));
      art = cut(art); inks &&= cut(inks);
      c = Math.max(0, c); r = Math.max(0, r);
    }
    return { at: [c, r], art, inks, wave: i / parts.length };
  }).filter(q => q.art[0]?.length);
}
// They keep their size when the body is resized, on whole pixels, and go along with the place they hang
// from (`to`: the places in the drawing). They never come below its last row: what would is left off.
// Returns the limbs, for a body whose top left pixel is at (L0, top).
const DIP = 2;
export function hangingLimbs(body, { profile, W, H, bw, bh, places: to }, p, now, L0, top) {
  if (body.kind !== 'art') return [];
  const { turn = 8, every = 2400 } = body.hanging || {}, pace = p.pace ?? 1;
  return partsOn(body, profile, W, H).map(({ at: [c, r], art, inks, wave }) => {
    const w = art[0].length, x = Math.round(to.middle(c + (w - 1) / 2) - (w - 1) / 2), y = clamp(to.row(r), 0, bh), rows = art.slice(0, bh - y);
    const px = rows.flatMap((row, k) => [...row].flatMap((ch, j) => (ch === '.' || ch === ' ' ? [] : [square(j, k, '@' + ch, inks?.[k]?.[j])])));
    const most = Math.asin(Math.min(1, DIP / w)), widest = clamp(turn * Math.PI / 180, -most, most);
    const angle = pace ? widest * Math.sin((now * pace / every - wave) * 2 * Math.PI) : 0;
    return { kind: 'hanging', w, n: rows.length, px, pivot: [L0 + (w <= bw ? clamp(x, 0, bw - w) : x) + w / 2, top + y], ox: -w / 2, oy: 0, angle, widest, layer: 'back' };
  }).filter(limb => limb.px.length);
}
// How far a hanging part goes at its widest turn: { left, right, up } from its companion's middle and feet.
export function widestTurn({ w, n, pivot, widest }) {
  const a = Math.min(Math.abs(widest), Math.atan2(n, w / 2)), out = Math.cos(a) * w / 2 + Math.sin(a) * n;
  return { left: out - pivot[0], right: out + pivot[0], up: Math.sin(Math.min(Math.abs(widest), Math.PI / 2)) * w / 2 - pivot[1] };
}

// ---------- a head that turns at the neck ----------
// Its neck in the side view: where its head is (areas [left, right, bottom]: those columns,
// from above the drawing down to that row), the joint the head turns around, and how far it
// turns (degrees) and drops (rows) at a full nod. A front drawing can have one too ("neck" in
// its body), to tilt its head to one side or the other (pose.nod 1 or -1: a dog that wonders).
// to: where the squares of its drawing went; tall: how much taller than drawn it is.
export const neckOf = ({ head, pivot, turn, drop }, to, tall) => ({ areas: head.map(to.area), pivot: to.point(pivot), turn: turn * Math.PI / 180, drop: drop * tall });

// The head, turned at the neck by p.nod (0..1): every pixel in the head's areas (with whatever
// sits on it) and its hat leaves the body and becomes one block that turns around the joint and
// drops. (What lies too far out, isNear in rig.js, stays where it is: beside a small look of a large body, something its skin adds
// can be thousands of pixels away, and the canvas a block is drawn on would be as large.)
// Tipped up (less than 0) it lifts off the body at the front of its neck. So there the neck's lowest two rows stay with the body, too.
const NECK = 2;
export function headLimb(out, isNear, hatPx, neck, nod, L0, top) {
  const inHead = q => isNear(q) && (hatPx.has(q) || neck.areas.some(([c0, c1, r1]) => q[0] >= L0 + c0 && q[0] <= L0 + c1 && q[1] <= top + r1));
  const head = out.filter(inHead);
  if (!head.length) return null;
  const rest = out.filter(q => !inHead(q));
  out.length = 0; out.push(...rest);
  if (nod < 0) {
    const under = new Set(rest.map(q => q[0] + ',' + q[1]));
    out.push(...head.filter(([c, r]) => neck.areas.some(([c0, c1, r1]) => c >= L0 + c0 && c <= L0 + c1 && r <= top + r1 && r > top + r1 - NECK && under.has(c + ',' + (top + r1 + 1)))));
  }
  const cs = head.map(q => q[0]), rs = head.map(q => q[1]), c0 = Math.min(...cs), r0 = Math.min(...rs);
  const jx = L0 + neck.pivot[0], jy = top + neck.pivot[1];
  return { kind: 'head', w: Math.max(...cs) - c0 + 1, n: Math.max(...rs) - r0 + 1, px: head.map(([c, r, t, ink]) => square(c - c0, r - r0, t, ink)),
    pivot: [jx, jy + nod * neck.drop], ox: c0 - jx, oy: r0 - jy, angle: nod * neck.turn, layer: 'front' };
}

// ---------- a clock's hands ----------
// "hands": { "at": [col, row], "letter", "hour", "minute" } in its body: they
// turn around the hub at [col, row] of its drawing with the real time of day, the hour hand
// `hour` and the minute hand `minute` of its pixels long, drawn in palette letter `letter` as
// part of the body (so its eyes and clothes go over them). kx, ky: how much the drawing is
// resized; shift: how far its face slides when it's squeezed turning; fit: where its squares went, if
// it's resized with care. `shows`: a time, or where each of the two points, in turns from the top.
export function clockHands({ at: [c, r], letter, hour, minute }, kx, ky, shift, fit, mirrored, shows) {
  const cx = (c + 0.5) * kx - 0.5 + shift, cy = (r + 0.5) * ky - 0.5, tag = '@' + letter, turns = Array.isArray(shows) ? shows : dialTurns(shows);
  // The pixel at dx, dy from the hub.
  const at = (dx, dy) => (fit ? [fit.cols.at(c + dx) + shift, fit.rows.at(r + dy)] : [cx + dx * kx, cy + dy * ky]).map(Math.round), hub = at(0, 0);
  const px = [[...hub, tag]];
  // (Mirrored with the whole drawing they would tell another time. So they turn the other way before that.)
  for (const [i, length] of [hour, minute].entries()) {
    const a = turns[i] * (mirrored ? -2 : 2) * Math.PI;
    px.push(...linePx(...hub, ...at(Math.sin(a) * length, -Math.cos(a) * length), tag));
  }
  return px;
}
