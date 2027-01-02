// The clothes everybody shares, and those drawn for one companion ("wardrobe" in its design.json): what an outfit (outfits.js) has on
// the body. Few ever wear any, so the website's script goes without them: it has web/clothes-later.js in their place, and runtime/paint.js
// asks for them with the colors a person chose.
import { clamp } from './core.js';
import { isPicture } from './plays-here.js';

// (Not so in what stands in for this: outfitHere in outfits.js goes by it.)
export const HERE = true;

// What is drawn for `name` on this body (b: what the rig gives drawOutfit), in the pose p.
export function drawClothes(name, p, b) {
  const piece = b.design.wardrobe?.[name];
  // (Its eyes stay in front of them, wherever it looks.)
  const free = { ...b, put: (c, r, tag) => { if (!b.eyeSquares.has(c + ',' + r)) b.put(c, r, tag); } };
  if (piece?.front) ownPiece(piece, name, withBody(free, p));
  else CLOTHES[name]?.(withBody(free, p));
}

// Every clothes function gets the body's landmarks plus:
//   chest: the body's pixels from the arm row down, inBody(c, r): is (c, r) part of the body,
//   on(c, r, color): paint only where the body is, mid: [left, right] middle columns (or the
//   front column twice when turned, since the front is on the right before mirroring).
function withBody(b, p) {
  const cells = new Set(b.bodyPx.map(([c, r]) => c + ',' + r)), ar = belowFace(b, p);
  const inBody = (c, r) => cells.has(c + ',' + r);
  const cl = Math.floor((b.L0 + b.R0) / 2), cr = Math.ceil((b.L0 + b.R0) / 2);
  return { ...b, ar, inBody, chest: trunkOf(b.bodyPx.filter(([, r]) => r >= ar), cl, q => q[1] === ar && inBody(q[0], ar - 1)),
    on: (c, r, color) => { if (inBody(c, r)) b.put(c, r, color); },
    mid: b.side ? [b.R0 - 1, b.R0 - 1] : [cl, cr] };
}

// The row clothes begin on: the one its design says, but never over its face. They go below its eyes and below the mouth and the
// nose its design names, below where its eyes are just now when it looks down, and at the least its last row is theirs.
// (On a picture of somebody's own animation they go by its main drawing, where that lies in it, whatever the head does there.)
const EYE_ROWS = { pupil: 2, bead: 3 };
function belowFace({ ar, top, bottom, side, eyes, eyeSquares, now, design: { body } }, p) {
  const profile = (side && body.side) || null, { art, mouths = [], nose } = profile || body, look = { ...body.eyes, ...profile?.eye };
  const tall = look.h || EYE_ROWS[look.style || 'pupil'] || 1, high = (bottom - top + 1) / (art || body.art)?.length;
  const shown = p.variant || p.form || p.fly?.(now, p.view), picture = shown && isPicture(shown), eyeRows = picture ? ((profile ? profile.eyes : body.eyes.at) || []).map(([, r]) => top + Math.round(r * high)) : eyes.map(([, r]) => r);
  const under = [...eyeRows.map(r => r + tall), ...(picture ? [] : [...eyeSquares].map(at => +at.split(',')[1] + 1)), ...[...mouths, ...(nose ? [nose] : [])].map(([, r]) => top + Math.round((Math.ceil(r) + 1) * high))];
  return Math.min(bottom, Math.max(ar, ...under));
}
// Of the body's pixels from there down, without the end of what hangs into those rows beside it (the tip of a gill): a piece of its own
// that comes from above, lies to one side of the middle and stops before the others do.
function trunkOf(px, middle, fromAbove) {
  const left = new Map(px.map(q => [q.slice(0, 2).join(), q])), last = Math.max(...px.map(q => q[1])), trunk = [];
  for (const q of px) {
    if (!left.delete(q.slice(0, 2).join())) continue;
    const piece = [q];
    for (const [c, r] of piece) for (const next of [[c - 1, r], [c + 1, r], [c, r - 1], [c, r + 1]].map(at => left.get(at.join()))) if (next) { left.delete(next.slice(0, 2).join()); piece.push(next); }
    if (piece.some(([c, r]) => r === last || c === middle) || !piece.some(fromAbove)) trunk.push(...piece);
  }
  return trunk;
}

// ---------- a piece drawn for one companion ----------
// { front: { on, over, behind }, side: { ... }, arms, legs, give }: letters of its colors (LETTERS), '.' where there is nothing. A letter of
// the companion's own drawing (a capital one) is that color of it: what of the drawing would be in the way is covered with it.
//   on      rows as wide as its body, one for each from the row clothes begin on down to its last one, painted only where the body is
//   over    [column, row, rows]: what hangs in front of it, in the air too. Counted from the first square of `on`: -1 is beside it, or above
//   behind  [column, row, rows]: the same behind it
//   arms, legs   the letter its sleeves and its trouser legs have
//   give    the row of `on` that doubles first when there are more, and goes first when there are fewer (the last one, if it doesn't say)
// It goes along with the body: its columns spread as those of the drawing do, and what is beside or under the body keeps its distance.
// Nothing hangs lower than its feet.
function ownPiece({ front, side = front, arms, legs, give }, name, b) {
  const { on, over, behind } = b.side ? side : front, letters = LETTERS[name] ?? {}, { L0, R0, ar, bottom, leg, put, putUnder } = b, wide = R0 - L0 + 1, high = bottom - ar + 1;
  const rows = givingWay(on.length, high, give ?? on.length - 1), itsOwn = b.design.body.palette ?? {};
  const color = (ch = '.') => letters[ch] ?? (/[A-Z]/.test(ch) && Object.hasOwn(itsOwn, ch) ? '@' + ch : undefined);
  // Which column and which row of the piece a square shows.
  // (Its columns the same from both sides, so what is a pair stays one.)
  const { length: full } = on[0], col = c => (c < 0 ? c : c >= wide / 2 ? full - 1 - col(wide - 1 - c) : Math.floor((c + 0.5) * full / wide)), row = r => (r < 0 ? r : r >= high ? r - high + on.length : rows[r]);
  const paint = ([left, first, art], to) => {
    for (let r = Math.min(0, first); r < high + Math.max(0, leg); r++) for (let c = Math.min(0, left); c < wide + Math.max(0, left + art[0].length - full); c++) {
      const tag = color(art[row(r) - first]?.[col(c) - left]);
      if (tag) to(L0 + c, ar + r, tag);
    }
  };
  if (behind) paint(behind, putUnder);
  if (arms) b.dressArms(color(arms));
  if (legs) b.dressLegs(color(legs));
  paint([0, 0, on], b.on);
  if (over) paint(over, put);
}
// Which of n rows each of `high` rows shows: all in their order, `give` more than once or, when there are too many, not at all, and then
// those next to it.
function givingWay(n, high, give) {
  const rows = Array.from({ length: n }, (_, i) => i);
  while (rows.length < high) rows.splice(rows.indexOf(give), 0, give);
  while (rows.length > high) rows.splice(rows.reduce((best, row, i) => (Math.abs(row - give) <= Math.abs(rows[best] - give) ? i : best), 0), 1);
  return rows;
}

const SUIT = { jacket: '#2E3038', lapel: '#3A3D47', shirt: '#F4F4F4', tie: '#C0392B', knot: '#E04B3C', trousers: '#25272E' };
const HOODIE = { main: '#5B6FD6', hood: '#4553B4', pocket: '#4A5CC4', string: '#F4F1EA' };
const CAPE = { out: '#D23A3A', in: '#8F2020', clasp: '#F2C230' };
const ARMOR = { light: '#EEF2F6', mid: '#AEB8C4', dark: '#6F7B8A', legs: '#8894A3' };
const SCARF = { red: '#D8343F', fold: '#9E1F2C', stripe: '#F4F1EA', shade: '#CFC6B8' };
const GOLD = { gold: '#F2C230', light: '#FFE07A', dark: '#B8891A' };

// The letters of a piece that somebody has a drawing of their own of (ownPiece): the colors of the one everybody has.
const LETTERS = {
  suit: { j: SUIT.jacket, l: SUIT.lapel, w: SUIT.shirt, t: SUIT.tie, k: SUIT.knot, p: SUIT.trousers },
  hoodie: { m: HOODIE.main, h: HOODIE.hood, p: HOODIE.pocket, s: HOODIE.string },
  cape: { o: CAPE.out, i: CAPE.in, g: CAPE.clasp },
  armor: { l: ARMOR.light, m: ARMOR.mid, d: ARMOR.dark, p: ARMOR.legs },
  scarf: { r: SCARF.red, d: SCARF.fold, w: SCARF.stripe, s: SCARF.shade },
  chain: { g: GOLD.gold, l: GOLD.light, d: GOLD.dark },
};

const CLOTHES = {
  suit({ put, on, chest, ar, bottom, side, R0, mid: [cl, cr], dressArms, dressLegs }) {
    for (const [c, r] of chest) put(c, r, SUIT.jacket);
    if (side) {                                   // turned: the tie and shirt show at the front
      on(R0 - 2, ar, SUIT.shirt); on(R0, ar, SUIT.shirt);
      for (let r = ar; r <= bottom; r++) on(R0 - 1, r, r === ar ? SUIT.knot : SUIT.tie);
    } else {
      on(cl - 1, ar, SUIT.shirt); on(cr + 1, ar, SUIT.shirt);
      on(cl - 2, ar, SUIT.lapel); on(cr + 2, ar, SUIT.lapel);
      for (let r = ar; r <= bottom; r++) { on(cl, r, r === ar ? SUIT.knot : SUIT.tie); if (cr !== cl) on(cr, r, r === ar ? SUIT.knot : SUIT.tie); }
    }
    dressArms(SUIT.jacket);                     // sleeves; the hands stay bare
    dressLegs(SUIT.trousers);
  },

  // A hoodie with the hood down on the shoulders, drawstrings and a front pocket.
  hoodie({ put, on, chest, ar, bottom, side, mid: [cl, cr], dressArms }) {
    for (const [c, r] of chest) put(c, r, r === ar ? HOODIE.hood : HOODIE.main);
    for (const c of side ? [cl] : [cl - 1, cr + 1]) { on(c, ar + 1, HOODIE.string); on(c, ar + 2, HOODIE.string); }
    if (!side && bottom - ar >= 4) for (let c = cl - 2; c <= cr + 2; c++) on(c, bottom - 1, HOODIE.pocket);
    dressArms(HOODIE.main);
  },

  // A cape behind the body, down to its feet and wider with every row, up to three squares there. It lies on both shoulders, with its clasp at the side: in the middle that
  // would be a mouth, on all those who have no neck.
  cape({ on, putUnder, ar, bottom, leg, side, L0, R0 }) {
    const low = bottom + leg, wide = r => 1 + Math.floor(2 * clamp((r - ar) / Math.max(1, low - ar), 0, 1));
    if (side) {                                   // it trails behind (the left before mirroring), further with every row
      for (let r = ar; r <= low; r++) for (let c = L0 - wide(r) - (r === low ? 1 : 0); c <= (r > bottom ? L0 - 1 : (L0 + R0) / 2); c++) putUnder(c, r, c < L0 ? CAPE.out : CAPE.in);
      on(L0, ar, CAPE.out);
      on(L0 + 1, ar, CAPE.clasp);
    } else {
      // All of it hangs behind the body: its edges show at the sides, its inside around a round body and between the legs.
      // Beside the body it begins one row higher, on the shoulders.
      for (let r = ar - 1; r <= low; r++) for (let c = L0 - wide(r); c <= R0 + wide(r); c++) {
        const beside = c < L0 || c > R0;
        if (beside || r >= ar) putUnder(c, r, beside ? CAPE.out : CAPE.in);
      }
      for (const c of [L0, L0 + 1, R0 - 1, R0]) on(c, ar, CAPE.out);
      on(R0 - 2, ar, CAPE.clasp);
    }
  },

  // A knight's plate armor in polished steel: a breastplate with glints, shoulder pads and leggings.
  armor({ put, inBody, chest, bottom, dressArms, dressLegs }) {
    for (const [c, r] of chest) {
      const edge = !inBody(c - 1, r) || !inBody(c + 1, r) || r === bottom;
      put(c, r, edge ? ARMOR.dark : (c + r) % 4 === 0 ? ARMOR.light : ARMOR.mid);
    }
    dressArms(ARMOR.mid);
    dressLegs(ARMOR.legs);
  },

  // A scarf: a closed band in one color all around, with its fold below where there is room for that, so it shows on a red body as well as on
  // a white one. Only its loose end has stripes. That hangs at the front, no further than just below the body, so it doesn't dangle
  // between the legs of a short one.
  scarf({ put, chest, ar, bottom, leg, side, R0, L0 }) {
    const thick = bottom - ar >= 2;
    for (const [c, r] of chest) if (r === ar || (thick && r === ar + 1)) put(c, r, r === ar ? SCARF.red : SCARF.fold);
    const from = ar + (thick ? 2 : 1), low = Math.min(bottom + clamp(leg, 0, 1), from + 2), above = chest.filter(([, r]) => r === from - 1).map(([c]) => c);
    // (Under the band, also where a round body is narrower there.)
    const end = Math.min(side ? R0 - 2 : R0 - 2 - Math.floor((R0 - L0) / 6), above.length ? Math.max(...above) : R0);
    for (let r = from; r <= low; r++) { const plain = (r - from) % 2 === 0; put(end, r, plain ? SCARF.red : SCARF.stripe); put(end + 1, r, plain ? SCARF.fold : SCARF.shade); }
  },

  // A thin gold chain from shoulder to shoulder, with a small pendant at its lowest: in the middle, turned to the side nearer to the front.
  chain({ on, ar, bottom, side, L0, R0, mid }) {
    const d = clamp(bottom - ar - 1, 0, 3), low = side ? Math.round(R0 - (R0 - L0) * 0.3) : (L0 + R0) / 2;
    for (let c = L0; c <= R0; c++) {
      const out = (c - low) / Math.max(1, c < low ? low - L0 : R0 - low), r = ar + Math.round(d * (1 - out * out));
      on(c, r, c % 2 ? GOLD.gold : GOLD.dark);
    }
    for (const c of new Set(side ? [low] : mid)) on(c, ar + d + 1, GOLD.light);
  },
};
