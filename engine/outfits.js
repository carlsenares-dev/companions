// Clothes and hats. An outfit has two slots: `body` (clothes) and `head` (hats, which sit
// centered on top). Everything is drawn from the body's own landmarks, so it follows the body
// when it squashes, stretches, turns or tilts. Clothes cover the body's own pixels from the arm
// row down, so they fit any shape: Clawd's block, Chromie's ball, Foldi's folder. They are
// drawn in clothes.js, and the hats here.

import { HERE, drawClothes } from './clothes.js';
import { EVERYONE } from './made-name.js';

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
// What a hat that was chosen is called where this design wears it, or 'none' when it can't: it isn't here, or it's for another companion.
export function hatHere(design, name) {
  if (Object.hasOwn(OUTFITS.head, name)) return name;
  const its = made.get(String(name).split(':', 1)[0]);
  return its && [EVERYONE, design.id].includes(its.hat.for) ? its.key : 'none';
}

// What a design can wear in a slot: { key: label }. This is the one place that says so. Of the clothes everybody shares it's all of them,
// or those its design names ("wardrobe" in its design.json: { key: true } as everybody has it, or { key: { front, side, ... } } drawn for
// this one alone: clothes.js), and then its own ones. The hats are everybody's, and then those that people made for everybody or for it, by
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
// (Those that its ability draws are here with it. The others can come later: runtime/paint.js.)
export function outfitHere({ design, chosen: { outfit } }) {
  return { body: Object.hasOwn(HERE ? wardrobe(design, 'body') : design.clothes ?? {}, outfit.body) ? outfit.body : 'none', head: hatHere(design, outfit.head) };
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
  drawClothes(outfit.body, p, b);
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

// ---------- hats ----------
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
  // A droopy nightcap. Pulled down (p.capDown), the brim covers the eyes. Between eyes on stalks it stands up straight behind
  // them and isn't pulled down: its tip would lie over one of them, its brim over the face below.
  nightcap(b, p) {
    const between = !!b.eyes?.some(([c, r]) => c < b.L0 && r < b.top);
    const cx = centered(b), t = b.top + (p.capDown && !between ? 2 : 0), blue = '#3B5BDB', stripe = '#7A93EE', white = '#F4F1EA';
    for (let c = b.L0; c <= b.R0; c++) b.put(c, t - 1, white);   // brim, as wide as the body
    if (between) {
      const put = (c, r, tag) => b.bodyPx.some(q => q[0] === c && q[1] === r) || b.put(c, r, tag);      // (not over the stalks)
      [[3, blue], [2, stripe], [1, blue], [1, white]].forEach(([w, tag], i) => rowAt(put, cx, t - 2 - i, -w, w - 1, tag));      // (the last one: its pom-pom)
      return t - 5;
    }
    rowAt(b.put, cx, t - 2, -5, 3, blue);
    rowAt(b.put, cx, t - 3, -5, 1, stripe);
    rowAt(b.put, cx, t - 4, -6, -2, blue);
    rowAt(b.put, cx, t - 5, -7, -5, blue);                       // the tip flops over to the side
    rowAt(b.put, cx, t - 4, -9, -8, white); rowAt(b.put, cx, t - 5, -9, -8, white);   // pom-pom
    return t - 5;
  },
};
