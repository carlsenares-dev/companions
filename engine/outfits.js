// Clothes and hats. An outfit has two slots: `body` (clothes) and `head` (hats, which sit
// centered on top). Everything is drawn from the body's own landmarks, so it follows the body
// when it squashes, stretches, turns or tilts. Clothes cover the body's own pixels from the arm
// row down, so they fit any shape: Clawd's block, Chromie's ball, Foldi's folder.

import { clamp } from './core.js';
import { EVERYONE } from './made-name.js';
import { isPicture } from './plays-here.js';

export const OUTFITS = {
  body: { none: 'None', suit: 'Suit and tie', hoodie: 'Hoodie', cape: 'Hero cape', armor: 'Knight armor', scarf: 'Scarf', chain: 'Gold chain' },
  head: { none: 'None', tophat: 'Top hat', crown: 'Crown', party: 'Party hat', nightcap: 'Nightcap', fedora: 'Fedora' },
};

// A design can have clothes of its own that one of its abilities draws ("clothes" in its design.json:
// { key: label }; the player skins' armor: playerarmor.js). The ability brings them along when it loads:
// { high: how many rows they reach above the head, state(me, now) → how they are just now (`bare`: nothing
// on the head), draw(body, outfit, state, pose) → the highest row they reach; body.seat, if it sets
// that, is the row where something sits on its head (between two antlers), and body.hatOn the row a hat
// sits on, if that isn't its head; hatted: how many rows above the head that is }.
const brought = new Map();
export const bringClothes = (key, clothes) => { brought.set(key, clothes); };
export const broughtClothes = key => brought.get(key);

// ---------- hats people made ----------
// All that there are, for everybody, in the place of the ones before: [{ id, name, for, colors: { a: '#…' }, rows }], as engine/own-file.js reads
// them: rows from the lowest one up, `for` EVERYONE or the id of the one companion that can wear it. placeOf(hat) gives moved(design, view):
// so many columns to the right of the middle of its head it sits on that companion, seen from there.
//
// Where one is chosen it's its id that is kept. Where it's worn (me.outfit.head) it's called "my-…:3", with a number for each time it has changed
// (hatHere): so whatever keeps a picture or a height by the name of the hat has a new one then. Drawing and measuring go by both names. The one
// with the number is never saved, and never compared with a choice.
const made = new Map(), wardrobes = new Map();                 // made: id -> { hat, text, key, draw }. wardrobes: a design's id -> wardrobe(design, 'head')
let changes = 0;
export function bringHats(hats, placeOf) {
  const before = new Map(made);
  made.clear();
  wardrobes.clear();
  for (const hat of hats) {
    const was = before.get(hat.id), text = JSON.stringify(hat);
    made.set(hat.id, was?.text === text ? was : { ...drawnBy(JSON.parse(text), placeOf), text, key: `${hat.id}:${++changes}` });
  }
}
// One for a picture only: nobody can choose it, and those above stay as they are. Returns the name to draw it by, until another one comes with
// this `as`.
const shown = new Map();
export function showHat(hat, placeOf, as = 'shown') {
  shown.set(as, drawnBy(hat, placeOf));
  return `${as}:${++changes}`;
}
const madeHat = name => { const id = String(name).split(':', 1)[0]; return made.get(id) ?? shown.get(id); };
function drawnBy(hat, placeOf = () => () => 0) {
  const { colors, rows } = hat, moved = placeOf(hat), wide = rows[0].length;
  return { hat, draw(b, p) {
    const left = Math.round(centered(b) - wide / 2 + (b.design ? moved(b.design, p.view === 'side' ? 'side' : 'front') : 0));
    rows.forEach((row, r) => { for (let c = 0; c < wide; c++) if (row[c] !== '.') b.put(left + c, b.top - 1 - r, colors[row[c]]); });
    return b.top - rows.length;
  } };
}
// One of ours as somebody would have drawn it: { colors, rows }, as it's worn.
export function rowsOfHat(name) {
  const squares = new Map(), letters = new Map(), high = hatHeight(name);
  HATS[name]({ top: 0, L0: -4, R0: 3, put(c, r, color) { if (!letters.has(color)) letters.set(color, String.fromCharCode(97 + letters.size)); squares.set(`${c} ${r}`, [c, letters.get(color)]); } }, {});
  const half = Math.max(...[...squares.values()].map(([c]) => Math.max(-c, c + 1)));
  return { colors: Object.fromEntries([...letters].map(([color, letter]) => [letter, color])),
    rows: Array.from({ length: high }, (_, r) => Array.from({ length: 2 * half }, (_, c) => squares.get(`${c - half} ${-1 - r}`)?.[1] ?? '.').join('')) };
}
// What a hat that was chosen is called where this design wears it, or 'none' when it can't: it isn't here, or it's for another companion.
export function hatHere(design, name) {
  if (Object.hasOwn(OUTFITS.head, name)) return name;
  const its = made.get(String(name).split(':', 1)[0]);
  return its && [EVERYONE, design.id].includes(its.hat.for) ? its.key : 'none';
}

// What a design can wear in a slot: { key: label }. This is the one place that says so. Of the clothes everybody shares it's all of them,
// or those its design names ("wardrobe" in its design.json: { key: true } as everybody has it, or { key: { front, side, ... } } drawn for
// this one alone: ownPiece), and then its own ones. The hats are everybody's, and then those that people made for everybody or for it, by
// their ids. (A label of one of those is the name somebody gave it: it's never translated.)
export function wardrobe(design, slot) {
  if (slot !== 'body') {
    if (!made.size) return OUTFITS[slot];
    if (!wardrobes.has(design.id)) wardrobes.set(design.id, { ...OUTFITS[slot], ...Object.fromEntries([...made].filter(([id]) => hatHere(design, id) !== 'none').map(([id, { hat }]) => [id, hat.name])) });
    return wardrobes.get(design.id);
  }
  const { wardrobe: has, clothes } = design, shared = !has ? OUTFITS.body : Object.fromEntries(Object.entries(OUTFITS.body).filter(([key]) => key === 'none' || Object.hasOwn(has, key)));
  return clothes ? { ...shared, ...clothes } : shared;
}

// The hat and the clothes that were chosen for it (me.chosen), as far as they are here: whatever it has on for a while (me.outfit).
export function outfitHere({ design, chosen: { outfit } }) {
  return { body: Object.hasOwn(wardrobe(design, 'body'), outfit.body) ? outfit.body : 'none', head: hatHere(design, outfit.head) };
}

// All a companion has on now: its outfit (dress in settings.js), over it what it put on itself for a while
// (me.over: { key, ... }, the ability's own), and its skin's hat (`wear`) when no other is on.
export const clothesOf = me => brought.get(me.over?.key ?? me.outfit.body);
// The hat it has on. Asking changes nothing: whether its clothes leave its head bare is as wornNow last found it.
const bare = new WeakMap();
export const hatOn = (me, wear) => (me.outfit.head === 'none' && wear?.head && (!clothesOf(me) || bare.get(me)) ? wear.head : me.outfit.head);
export function wornNow(me, wear, now) {
  const clothes = clothesOf(me), state = clothes?.state(me, now);
  if (clothesOf(me) !== clothes) return wornNow(me, wear, now);          // (it came off just now)
  if (clothes) bare.set(me, !!state.bare);
  const head = hatOn(me, wear);
  return clothes ? { ...me.outfit, head, own: { clothes, state } } : head === me.outfit.head ? me.outfit : { ...me.outfit, head };
}

// How many rows a hat reaches above the top of the head it sits on (the room it needs on a web
// page), worked out from its own drawing.
const hatRows = new Map();
export function hatHeight(name, capDown = false) {
  if (!Object.hasOwn(HATS, name)) return madeHat(name)?.hat.rows.length ?? 0;
  const key = name + (capDown ? ':down' : '');
  if (!hatRows.has(key)) hatRows.set(key, -HATS[name]({ top: 0, L0: -4, R0: 3, put: () => {} }, { capDown }));
  return hatRows.get(key);
}

// And how many columns one that somebody made can reach past a head so many wide, to each side. (Ours reach out less than up.)
export const hatAside = (name, wide) => Math.max(0, Math.ceil(((madeHat(name)?.hat.rows[0].length ?? 0) - wide) / 2));
const drawHat = name => (Object.hasOwn(HATS, name) ? HATS[name] : madeHat(name)?.draw);

// Returns the highest row the outfit reaches (for placing a thought bubble above a hat).
export function drawOutfit(outfit, p, b) {
  if (!outfit) return b.top;
  const piece = b.design.wardrobe?.[outfit.body];
  // (Its eyes stay in front of them, wherever it looks.)
  const free = { ...b, put: (c, r, tag) => { if (!b.eyeSquares.has(c + ',' + r)) b.put(c, r, tag); } };
  if (piece?.front) ownPiece(piece, outfit.body, withBody(free, p));
  else CLOTHES[outfit.body]?.(withBody(free, p));
  const own = outfit.own || { clothes: brought.get(outfit.body) }, head = outfit.head, hat = drawHat(head);
  const high = own.clothes?.draw(b, outfit, own.state, p) ?? b.top;
  if (!hat) return high;
  // A hat sits on the head: the whole top of the body, or the head the design marks (a
  // head between its wings). b.putHat, if given, draws it
  // (so the hat goes along when the head turns at the neck).
  const on = { ...b, ...b.hat, top: b.hatOn ?? b.hat?.top ?? b.top };
  // (Eyes that are in the drawing: a picture of somebody's own animation can be without those of its design.)
  const eyes = on.eyes.filter(([c, r]) => b.bodyPx.some(q => q[0] === c && q[1] === r));
  return Math.min(high, hat({ ...on, top: hatRow(head, { ...on, eyes }, p), put: b.putHat || b.put }, p));
}
// The row a hat sits on: the top of the head, or where the eyes begin if they are above that, on stalks, and the hat would hide them
// all (a snail's top hat).
export function hatRow(name, { L0, R0, top, eyes = [] }, p = {}) {
  const hidden = new Set();
  if (!eyes.length || eyes.some(([, r]) => r >= top)) return top;
  drawHat(name)?.({ L0, R0, top, put: (c, r) => hidden.add(c + ',' + r) }, p);
  return eyes.every(([c, r]) => hidden.has(c + ',' + r)) ? Math.min(...eyes.map(([, r]) => r)) : top;
}

// ---------- clothes ----------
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

// Each hat is a list of rows from the bottom up; row 0 sits right on top of the body.
// Columns are relative to the body's center.
function centered({ L0, R0 }) { return (L0 + R0 + 1) / 2; }
function rowAt(put, cx, r, from, to, color) { for (let c = Math.round(cx + from); c <= Math.round(cx + to); c++) put(c, r, color); }

const HATS = {
  tophat(b) {
    const cx = centered(b), t = b.top, black = '#1B1B1F', shine = '#3A3A42';
    rowAt(b.put, cx, t - 1, -5, 4, black);                       // brim
    rowAt(b.put, cx, t - 2, -3, 2, '#B8312F');                   // band
    for (let r = 3; r <= 5; r++) { rowAt(b.put, cx, t - r, -3, 2, black); b.put(Math.round(cx - 3), t - r, shine); }
    return t - 5;
  },
  crown(b) {
    const cx = centered(b), t = b.top, gold = '#F2C230', light = '#FFE07A', dark = '#C99A1C';
    rowAt(b.put, cx, t - 1, -3, 2, dark);
    rowAt(b.put, cx, t - 2, -3, 2, gold);
    b.put(Math.round(cx - 2), t - 2, '#D8343F'); b.put(Math.round(cx + 1), t - 2, '#3D86E0');   // jewels
    for (const c of [-3, -1, 0, 2]) b.put(Math.round(cx + c), t - 3, gold);
    for (const c of [-3, 2]) b.put(Math.round(cx + c), t - 4, light);
    return t - 4;
  },
  party(b) {
    const cx = centered(b), t = b.top, pink = '#FF5FA2', yellow = '#FFD23F';
    for (let c = -3; c <= 2; c++) b.put(Math.round(cx + c), t - 1, c % 2 ? pink : yellow);
    for (let c = -2; c <= 1; c++) b.put(Math.round(cx + c), t - 2, c % 2 ? yellow : pink);
    rowAt(b.put, cx, t - 3, -1, 0, pink);
    rowAt(b.put, cx, t - 4, -1, 0, '#FFFFFF');
    return t - 4;
  },
  fedora(b) {
    const cx = centered(b), t = b.top, felt = '#26272B', band = '#8A8F98', shine = '#3B3D42';
    rowAt(b.put, cx, t - 1, -5, 4, felt);                       // a wide brim
    rowAt(b.put, cx, t - 2, -3, 2, band);                       // the band
    rowAt(b.put, cx, t - 3, -3, 2, felt);
    rowAt(b.put, cx, t - 4, -2, 1, felt);                       // the pinched crown
    b.put(Math.round(cx - 3), t - 3, shine);
    return t - 4;
  },
  // A droopy nightcap. Pulled down (p.capDown), the brim covers the eyes.
  nightcap(b, p) {
    const cx = centered(b), t = b.top + (p.capDown ? 2 : 0), blue = '#3B5BDB', stripe = '#7A93EE', white = '#F4F1EA';
    for (let c = b.L0; c <= b.R0; c++) b.put(c, t - 1, white);   // brim, as wide as the body
    rowAt(b.put, cx, t - 2, -5, 3, blue);
    rowAt(b.put, cx, t - 3, -5, 1, stripe);
    rowAt(b.put, cx, t - 4, -6, -2, blue);
    rowAt(b.put, cx, t - 5, -7, -5, blue);                       // the tip flops over to the side
    rowAt(b.put, cx, t - 4, -9, -8, white); rowAt(b.put, cx, t - 5, -9, -8, white);   // pom-pom
    return t - 5;
  },
};
