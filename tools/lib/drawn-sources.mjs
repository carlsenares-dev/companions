// Drawings as somebody might paint them in the pixel editor, for tests of maker/source.js and maker/plans/free.js:
// drawing(rows, more) is a source from a few rows, anySource(seed) one by chance, always the same for a seed: blobs,
// lines and single squares, with marks and added parts anywhere, also where nothing is painted. anyWalker(seed) is a body
// with eyes, legs and hanging parts in both views, each painted, added or missing, its legs of any length, some as large
// as a drawing can be. An added part often has a color that nothing else has. anyAdded is an added part by chance, also at
// every edge and beyond it. notKept says what a design doesn't show of what was painted and added.
import { ACTIONS } from '../../engine/catalog.js';
import { cleanSource, KINDS, MOST, PAINT_LETTERS, PARTS } from '../../engine/made-source.js';
import { MADE_MOVES } from '../../engine/made-moves.js';
import { newColorName } from '../../engine/made-name.js';
import { buildCompanion } from '../../engine/rig.js';
import { lookFor } from '../../engine/skins.js';
import { mixHex } from '../../engine/color.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

const COLORS = { B: '#3db4f5', D: '#1f78c2', K: '#1b2a40', W: '#ffffff', P: '#ff8fb0', G: '#4caf50', L: '#8b5a2b' };
// A source without the names of its colors: those are given by chance, so two that were painted alike have others.
export const unnamed = ({ names, ...source }) => source;
// The same source with a name for each of its colors, as in the app. Those it has stay: its skins have noted them.
export const allNamed = source => ({ ...source, names: Object.fromEntries(Object.keys(source.colors).map(ch => [ch, source.names?.[ch] ?? newColorName()])) });
// The letters that have the color they had in `was` and in `now` another name, or none any more. What a skin says of such a color would wait
// for good, so where everything is as it was there are none.
export const calledOtherwise = (was, now) => Object.keys(was.colors).filter(ch => now.colors[ch]?.toLowerCase() === was.colors[ch].toLowerCase() && now.names?.[ch] !== was.names?.[ch]);
// Every letter something is drawn in: rows of squares, and what a part beside the drawing says of its color ("@K", "@~K"). And those a
// drawing itself is in, without the pictures of its animations.
export function lettersIn(value, isArt = false) {
  if (typeof value === 'string') return isArt ? [...value].filter(ch => ch !== '.') : value[0] === '@' && !value.endsWith('main') ? [value.at(-1)] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, one]) => lettersIn(one, isArt || /^(art|artR|sideArt)$/.test(key)));
}
export const drawnIn = ({ front, side }) => new Set(lettersIn([front, side ?? {}]));
// make(n), made once for each n and then the same one: what is painted a second time is something new, with another name.
export const once = make => { const all = new Map(); return n => all.get(n) ?? all.set(n, make(n)).get(n); };
export const marked = (...boxes) => ({ how: 'painted', boxes });
export const NONE = { how: 'none' };

// more: { kind, colors, eyes, legs, arms, hanging, mouth, head, side, ... }: the front's parts and the source's fields.
export function drawing(rows, { colors, eyes = NONE, legs = NONE, arms = NONE, hanging = NONE, mouth, head, ...more } = {}) {
  const used = new Set([...rows.join(''), ...(more.side?.art || []).join('')].filter(ch => ch !== '.'));
  const json = { plan: 'free', by: 1, kind: 'noLegs', colors: colors || Object.fromEntries([...used].map(ch => [ch, COLORS[ch] || '#808080'])),
    front: { art: rows, eyes, legs, arms, hanging, ...(mouth && { mouth }), ...(head && { head }) }, picks: {}, ...more };
  if (!json.faces) json.side = more.side?.art ? { from: 'drawn', eyes: NONE, legs: NONE, arms: NONE, hanging: NONE, ...more.side } : more.side || { from: 'front' };
  const source = cleanSource(json);
  if (!source) throw new Error('That isn\'t a source');
  return source;
}

// A mouth a person marked, one that was found, or that there is none: by turns, whatever else is in the drawing.
const mouthOf = (box, n) => [box, { how: 'auto', boxes: [box] }, NONE][n % 3];

export function anySource(seed) {
  const random = randomFrom(seedOf(`drawing ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)];
  const letters = [...PAINT_LETTERS].slice(0, chance(0.1) ? 64 : whole(1, 6)), hex = () => `#${Array.from({ length: 6 }, () => one([...'0123456789abcdef'])).join('')}`;
  const colors = Object.fromEntries(letters.map(ch => [ch, chance(0.1) ? '#000000' : hex()]));
  const view = () => {
    const w = chance(0.1) ? 48 : whole(4, 26), h = chance(0.1) ? 48 : whole(4, 26), cells = Array.from({ length: h }, () => Array(w).fill('.'));
    const box = (most = 1) => { const c = whole(0, w - 1), r = whole(0, h - 1); return [c, r, Math.min(w - 1, c + whole(0, Math.ceil(w * most) - 1)), Math.min(h - 1, r + whole(0, Math.ceil(h * most) - 1))]; };
    const paint = ([c0, r0, c1, r1], ch, round) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (!round || ((2 * c - c0 - c1) / (c1 - c0 + 1)) ** 2 + ((2 * r - r0 - r1) / (r1 - r0 + 1)) ** 2 <= 1) cells[r][c] = ch; };
    if (chance(0.8)) paint([Math.floor(w * 0.1), Math.floor(h * 0.1), Math.ceil(w * 0.85) - 1, Math.ceil(h * 0.7) - 1], one(letters), chance(0.5));   // something like a body
    for (let i = whole(0, 5); i > 0; i--) paint(box(0.5), chance(0.2) ? '.' : one(letters), chance(0.5));
    for (let i = whole(0, 12); i > 0; i--) cells[whole(0, h - 1)][whole(0, w - 1)] = one(letters);
    const part = name => {
      if (chance(0.35)) return NONE;
      if (chance(0.12)) return added(name);
      const size = { eyes: 0.15, legs: 0.3, arms: 0.35, hanging: 0.4 }[name], boxes = Array.from({ length: name === 'arms' ? whole(1, 2) : whole(1, chance(0.1) ? MOST[name] : 4) }, () => box(chance(0.1) ? 1 : size));
      return { how: one(['auto', 'painted']), boxes, ...(name === 'eyes' && chance(0.2) && { keep: true }), ...(name === 'arms' && chance(0.3) && { turn: boxes.map(() => (chance(0.7) ? [whole(0, 2 * w), whole(0, 2 * h)] : null)) }) };
    };
    const added = name => { const own = [...PAINT_LETTERS].filter(ch => !colors[ch]).slice(-1); for (const ch of own) colors[ch] = hex(); return anyAdded(name, [w, h], letters, { whole, one, chance, color: hex }, own); };
    const cols = [whole(0, w - 1), whole(0, w - 1)].sort((a, b) => a - b);
    return { art: cells.map(row => row.join('')), ...Object.fromEntries(PARTS.map(name => [name, part(name)])), ...(chance(0.4) && { mouth: mouthOf(box(0.3), w) }), ...(chance(0.2) && { head: { cols, top: whole(0, h - 1) } }) };
  };
  const names = as => Object.keys(MADE_MOVES).filter(id => MADE_MOVES[id].as.includes(as)), picks = {};
  for (const as of ['walk', 'hop', 'sleep', 'attack']) if (chance(0.3)) picks[as] = one(names(as));
  for (const as of ['travel', 'idle']) if (chance(0.3)) picks[as] = [...new Set(Array.from({ length: whole(0, 5) }, () => one(names(as))))];
  if (chance(0.2)) picks.no = [one(ACTIONS).id];
  const kind = one(KINDS), faces = chance(0.12);
  const source = { plan: 'free', by: 1, kind, ...(kind === 'floats' && { height: whole(1, 12) }), ...(chance(0.15) && { firm: true }), ...(faces && { faces: 'right' }), colors, front: view(),
    ...(!faces && { side: one([{ from: 'front' }, { from: 'front' }, { from: 'plain' }, { from: 'drawn', ...view() }]) }), picks };
  if (chance(0.3)) picks.pointer = one(names('pointer'));
  return cleanSource(source);
}

const byChance = seed => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[Math.floor(random() * list.length)], chance = p => random() < p;
  return { whole, one, chance, color: () => `#${whole(0, 0xffffff).toString(16).padStart(6, '0')}` };
};
// A part (PARTS) added to a drawing of w by h, painted in `letters`. As a person would say it, so it isn't always right.
// own: letters that only this part has.
export function anyAdded(name, [w, h], painted, { whole, one, chance, color }, own = []) {
  const letters = own.length && chance(0.4) ? own : painted;
  const near = size => one([whole(0, size - 1), whole(0, 2), whole(size - 3, size - 1)]), tint = () => one([color(), color(), ...(letters.length ? [`@${one(letters)}`, `@~${one(letters)}`] : []), '@main', '@~main']);
  const art = (wide, high) => { const rows = Array.from({ length: high }, () => Array.from({ length: wide }, () => (chance(0.8) ? one(letters) : '.')).join('')); return /[^.]/.test(rows.join('')) ? rows : [...rows.slice(1), one(letters).repeat(wide)]; };
  const parts = {
    eyes: () => ({ style: one(['pupil', 'block', 'bead', 'notch']), at: Array.from({ length: whole(1, 3) }, () => [near(w), near(h)]), color: color(), ...(chance(0.4) && { w: whole(1, 6), h: whole(1, 6) }), ...(chance(0.3) && { white: tint() }), ...(chance(0.3) && { iris: tint() }), ...(chance(0.2) && { lid: tint() }), ...(chance(0.2) && { glow: tint() }) }),
    legs() {
      const cols = Array.from({ length: whole(1, 5) }, () => (chance(0.15) ? one([whole(-16, -1), whole(w, w + 15)]) : near(w))).sort((a, b) => a - b), width = whole(1, 8), length = whole(1, 16);
      if (chance(0.3)) return { cols, color: color(), ...(chance(0.5) && { length: whole(1, 2) }) };
      const drawn = () => (chance(0.5) ? art(width, length) : Array.from({ length: one([cols.length, whole(1, 5)]) }, () => art(width, length)));
      return { style: 'block', cols, width, length, color: color(), ...(chance(0.6) && letters.length && { art: drawn() }), ...(chance(0.4) && letters.length && { sideArt: drawn() }) };
    },
    arms: () => ({ row: chance(0.3) ? one([whole(-16, -1), whole(h, h + 15)]) : near(h), color: color(), ...(chance(0.5) && { style: 'block', width: whole(1, 6), length: whole(1, 16), hand: color() }) }),
    hanging: () => ({ parts: Array.from({ length: whole(1, 3) }, () => { const wide = whole(1, Math.min(4, w)), high = chance(0.7) ? whole(1, 9) : whole(10, 32); return { at: [Math.min(near(w), w - wide), Math.min(one([near(h), whole(0, 47), h, 47]), 48 - high)], art: letters.length ? art(wide, high) : ['.'] }; }) }),
  };
  return { how: 'added', ...parts[name]() };
}
export function anyWalker(seed) {
  const q = byChance(`walker ${seed}`), { whole, one, chance } = q, letters = [...'BDKWPGL'], long = chance(0.9) ? 6 : 18;
  const colors = { ...COLORS }, own = () => { const ch = PAINT_LETTERS.at(-1 - (Object.keys(colors).length - letters.length)); colors[ch] = q.color(); return [ch]; };
  const view = () => {
    const w = chance(0.92) ? whole(5, 18) : whole(44, 48), h = chance(0.92) ? whole(4, 10) : whole(36, 46), top = whole(0, 2), left = Math.min(whole(0, 3), 48 - w), wide = Math.min(48, left + w + whole(0, 3)), rows = Math.min(48, top + h + long + 1), cells = Array.from({ length: rows }, () => Array(wide).fill('.')), low = top + h;
    const put = (c, r, ch) => { if (cells[r]?.[c] !== undefined) cells[r][c] = ch; };
    for (let r = top; r < low; r++) for (let c = left; c < left + w; c++) if ((r !== top && r !== low - 1) || (c !== left && c !== left + w - 1) || chance(0.5)) put(c, r, chance(0.9) ? 'B' : one(letters));
    const parts = { eyes: NONE, legs: NONE, arms: NONE, hanging: NONE }, some = [w + left, low], how = () => one(['painted', 'painted', 'added', 'none']);
    const legs = how(), eyes = how(), hanging = chance(0.2) ? how() : 'none';
    if (legs === 'painted') {
      const width = whole(1, 3), n = whole(1, 3), boxes = [];
      for (let i = 0; i < n; i++) { const c = left + i * (width + 1) + whole(0, 1), tall = whole(1, long); if (c + width > wide) break; for (let r = low; r < low + tall; r++) for (let x = c; x < c + width; x++) if (chance(0.9)) put(x, r, one(letters)); boxes.push([c, low - whole(0, 1), c + width - 1, low + tall - 1]); }
      parts.legs = marked(...boxes);
    } else if (legs === 'added') parts.legs = anyAdded('legs', some, letters, q, own());
    if (hanging === 'painted') { const c = whole(left, left + w - 2); for (let r = low; r < low + whole(1, 4); r++) { put(c, r, 'G'); put(c + 1, r, 'G'); } parts.hanging = marked([c, low, c + 1, low + 3]); } else if (hanging === 'added') parts.hanging = anyAdded('hanging', some, letters, q, own());
    if (eyes === 'painted') parts.eyes = marked(...Array.from({ length: whole(1, 2) }, () => { const c = whole(left, left + w - 2), r = whole(top, low - 2); for (let x = c; x < c + 2; x++) for (let y = r; y < r + 2; y++) if (chance(0.7)) put(x, y, one(letters)); return [c, r, c + 1, r + 1]; }));
    else if (eyes === 'added') parts.eyes = anyAdded('eyes', some, letters, q, own());
    // (Often without empty edges, so that what was added goes over them.)
    if (chance(0.5)) { while (cells.length > 4 && cells.at(-1).every(ch => ch === '.')) cells.pop(); while (cells[0].length > 4 && cells.every(row => row.at(-1) === '.')) cells.forEach(row => row.pop()); }
    return { art: cells.map(row => row.join('')), ...parts };
  };
  const front = view(), side = view(), alike = one(['no', 'no', 'eyes', 'legs']);
  // (Sometimes the same added part in both, or nearly.)
  if (alike !== 'no' && front[alike].how === 'added') side[alike] = { ...front[alike], ...(alike === 'eyes' && chance(0.7) && one([() => ({ color: q.color() }), () => ({ iris: `@${own()}` }), () => ({ white: `@~${own()}` })])()) };
  return cleanSource({ plan: 'free', by: 1, kind: one(['legs', 'legs', 'legs', 'noLegs', 'floats']), colors, front, side: { from: 'drawn', ...side }, picks: {} });
}

// How a design looks when it stands still, as the engine draws it: { x: { y: color } } flattened to a Map
// "column,row" -> "#rrggbb", from its own left and top edge on. face: from the side, 1 facing right, -1 left.
export function atRest(design, view = 'front', face = 1) {
  return fromEdge(new Map(pictureOf(design, view, face)));
}
function pictureOf(design, view, face = 1) {
  const { body, shapes } = design, art = view === 'side' ? body.side.art : body.art, shape = shapes?.[view === 'side' ? 'side' : 'normal'];
  const drawn = buildCompanion(design, { view, face, bw: art[0].length, bh: art.length, leg: shape?.[2] ?? body.legs.length ?? 1, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', pace: 0, outfit: { head: 'none', body: 'none' } }, 0);
  const { arms } = body, named = { E: body.eyes.color, '@arms': arms?.color, '@legs': body.legs.color, '@hands': arms?.hand, '@armsR': arms?.right?.color ?? arms?.color, '@handsR': arms?.right?.hand ?? arms?.hand };
  const look = lookFor(design), color = tag => (tag[0] === '#' ? tag : named[tag] ?? body.palette[tag.slice(1)] ?? (/^@~?(.|main)$/.test(tag) ? look.color(tag, 0, 0, 0) : `no color for ${tag}`)).toLowerCase();
  return drawn.px.map(([c, r, tag]) => [`${c},${r}`, color(tag)]);
}
// The same for a painted drawing.
export const asPainted = (art, colors) => fromEdge(new Map(art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${c},${r}`, colors[ch].toLowerCase()]])))));
function fromEdge(cells) {
  const at = [...cells].map(([key, color]) => [...key.split(',').map(Number), color]), left = Math.min(...at.map(q => q[0])), top = Math.min(...at.map(q => q[1]));
  return new Map(at.map(([c, r, color]) => [`${c - left},${r - top}`, color]).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// What the engine draws of added eyes at rest, worked out from what README.md says about eyes: [[column, row, color]]. In
// one that goes over the right edge of a drawing `wide` columns wide the iris stays inside: any color will do there
// (null). A color that isn't one ("@K", "@~K", "@main") is looked up in `colors`, where `main` is the main one.
export function eyesAtRest({ style = 'pupil', at, w = 2, h = 3, color = '#1A1A1A', white = '#FFFFFF', iris, glow }, colors, wide) {
  const plain = tint => { const [, shade, name] = /^@(~?)(.+)$/.exec(tint) || []; return (!name ? tint : shade ? mixHex(colors[name], 0.78) : colors[name]).toLowerCase(); }, dark = plain(iris ?? (style === 'block' ? '#1A1A1A' : color)), pale = plain(white), out = new Map();
  const put = (c, r, ch) => out.set(`${c},${r}`, [c, r, ch]);
  at.forEach(([c, r], i) => {
    const cut = c + (style === 'block' ? w : 2) > wide, inner = x => x === (i === 0 ? (style === 'block' ? w - 1 : 1) : 0), at = x => (cut ? null : inner(x) ? dark : pale);
    if (style === 'notch') { put(c, r, dark); if (glow) put(c, r - 1, plain(glow)); }
    if (style === 'pupil') for (const y of [0, 1]) for (const x of [0, 1]) put(c + x, r + y, y === 1 ? at(x) : pale);
    if (style === 'block') for (let x = 0; x < w; x++) put(c + x, r, at(x));
    if (style === 'bead') for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(c + x, r + y, x === 0 && y === 0 ? pale : dark);
  });
  return [...out.values()];
}
// And of added legs, from the row under its body on, with the column in the drawing.
function legsAtRest({ how, ...legs }, view, colors, wide) {
  const body = { kind: 'art', art: Array(4).fill('.'.repeat(wide - 1) + Object.keys(colors)[0]), palette: colors, eyes: { style: 'none', at: [] }, legs };
  const { px, L0, bottom } = buildCompanion({ body }, { view, face: 1, bw: wide, bh: 4, leg: legs.length ?? 1, eyes: 'center', legs: 'stand', pace: 0 }, 0), named = { '@legs': legs.color, '@feet': legs.foot };
  return px.filter(q => q[1] > bottom).map(([c, r, tag]) => [c - L0, r - bottom - 1, (named[tag] ?? colors[tag.slice(1)]).toLowerCase()]);
}
// What a design doesn't show at rest of a view of its source: [] when every painted square is where it was, in its color,
// and so are its added eyes (they're over the drawing, but not over added legs), hanging parts and legs. Where the view
// lies in the picture is looked for, and in which row its legs begin.
export function notKept(design, view, { kind, colors, [view]: { art, eyes, hanging, legs } }) {
  const wanted = new Map(), hidden = new Set(), wide = art[0].length, high = art.length, main = lookFor(design).main;
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') wanted.set(`${c},${r}`, colors[ch].toLowerCase()); }));
  // (In front of the body or behind it: either is right where both are.)
  if (hanging.how === 'added') for (const { at, art: rows } of hanging.parts) rows.forEach((row, r) => [...row].forEach((ch, c) => { const key = `${at[0] + c},${at[1] + r}`; if (ch !== '.') wanted.set(key, wanted.has(key) ? null : colors[ch].toLowerCase()); }));
  const under = 1 + Math.max(...[...wanted.keys()].map(key => Number(key.split(',')[1])));   // (its legs begin here, or lower when an eye does)
  if (eyes.how === 'added') for (const [c, r, color] of eyesAtRest(eyes, { ...colors, main }, wide)) if (c >= wide) hidden.add(`${c},${r}`); else if (r >= 0) wanted.set(`${c},${r}`, wanted.has(`${c},${r}`) || !design.body.legs.cols ? color : null);
  const shown = new Map(pictureOf(design, view)), all = [...wanted].map(([key, color]) => [...key.split(',').map(Number), color]);
  // Added legs: where one is, there is its color, something painted, or an eye (also what goes over the drawing's right
  // edge of it, which shows once legs make it wider).
  const added = kind === 'legs' && legs.how === 'added' ? [...new Map(legsAtRest(legs, view, colors, wide).map(q => [`${q[0]},${q[1]}`, q])).values()] : [];
  const legsLost = (dc, dr) => range(under, under + 8).map(low => added.filter(([c, r, color]) => ![wanted, hidden].some(all => all.has(`${c},${r + low}`)) && shown.get(`${c + dc},${r + low + dr}`) !== color)).reduce((a, b) => (b.length < a.length ? b : a), added);
  let best = null;
  const [c0, r0] = [...shown.keys()].map(key => key.split(',').map(Number)).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1])]);
  // (First where both begin at the same edges, which is nearly always right.)
  const likely = [r0 - Math.min(...all.map(q => q[1])), c0 - Math.min(...all.map(q => q[0]))];
  for (const [dr, dc] of [likely, ...range(r0 - high, r0 + high + 1).flatMap(dr => range(c0 - wide, c0 + wide + 1).map(dc => [dr, dc]))]) {
    const lost = [];
    for (const [c, r, color] of all) { const got = shown.get(`${c + dc},${r + dr}`); if (got === undefined || (color && got !== color)) { lost.push([c, r, color, got]); if (best && lost.length >= best.length) break; } }
    if (!best || lost.length < best.length) best = lost;
    if (!best.length) return legsLost(dc, dr);
  }
  return best;
}
