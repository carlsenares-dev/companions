// The paint of a skin on the pictures of a companion's animations. Somebody colors a skin on the companion as it stands, square
// by square (ink.js). In a picture most of those squares are there again, only somewhere else, and there they have that paint too.
//
//   paintPictures(design, key)  → the skin with that key as it goes into the design's "skins": the same one when nothing would look
//                                 different, else a new one with a grid in its "ink" for each picture that needs one
//
//   design   one that layPlays gave (lay-plays.js), with its skins in it, each fitted to the companion without its pictures
//            (fitSkin in own-skin.js). Only its body has to be the very one from there: that is how its pictures are known.
//            It isn't changed
//
// The rule: a square of a picture that is a square of the companion at rest, only moved, looks in a skin as that square does there
// while it stands. Every other one has the plain color its letter has in that skin, as without this. So what somebody painted anew
// in a picture keeps its color, and what comes to light there (the body under an arm that swings) is plain.
//
// Which square is which (cameFrom): the pictures are only drawn, nobody says it. lay-plays.js knows how far the head and the body
// went. A square is there again when the picture has the color it has at rest where it went to. Arms, legs, a tail and what hangs
// from it have a way of their own (wayOf): they go with the body, or somewhere near that, or stay on the ground while it
// comes down, a leg can swing (its foot goes furthest, its hip stays), and an arm can be turned by a quarter or a half. The squares
// of an eye are looked for near where they are on its head, also when somebody changed a few of them: the others look as that
// eye does at rest in that skin.
//
// Known limits:
//   - Two squares in one color can't be told apart. An arm in the color of the body that goes in front of it shows the body's paint
//     there, and of two legs that pass each other one can have the other one's.
//   - Where one row was left out, so that it comes down a little, what was painted in that row isn't in that picture. Which of
//     several rows in one color it was nobody can say: then it's one without paint, if there is any.
//   - A picture that is another shape altogether (it lies curled up) has plain colors, but for eyes that shut in it.
//   - What a limb hides at rest, its upper end behind the body say, was never painted: it's plain where a picture shows it.
//   - Of an arm, a leg, an eye or a whole companion of only a few squares, one square colored anew can be enough to take it for having
//     gone somewhere else. Then a few of its squares have the paint of others, or none.
//   - A skin has 64 colors to paint with. When a picture needs one more (an eye, an arm in another letter), that square is plain.
//   - A moving skin ("fx") goes on moving over all that isn't painted. Only the painted squares are taken along there.
//
// Pure: nothing from the browser, and nothing it reads is changed.

import { squareOf, standsAtRest } from './at-rest.js';
import { PAINT_LETTERS } from './design-check.js';
import { limbDrawings } from './drawings.js';
import { howLaid } from './lay-plays.js';
import { colorOf } from './pixels.js';
import { buildCompanion } from './rig.js';
import { lookFor } from './skins.js';
import { withEyes } from './standing.js';

const EMPTY = '.';

export function paintPictures(design, key) {
  const skin = design.skins[key], how = howLaid(design);
  if (!how) return skin;
  const look = lookFor(design, key), worn = look.design || design, { colors = {}, plain = {}, drawings = {} } = skin.ink ?? {}, inks = { ...colors }, letterOf = lettersFor(inks), { pictures, kinds } = picturesIn(how, design);
  if (!pictures.every(({ name, view }) => (view === 'side' ? worn.body.side : worn.body).variants?.[name])) return skin;   // (it has drawings of its own, without these pictures)
  // The paint of each square at rest: a letter, EMPTY where its drawing has a grid, or undefined.
  const paints = new Map(), paintOf = rest => { if (!paints.has(rest)) paints.set(rest, rest.map(({ place }) => place && drawings[place.key]?.[place.r][place.c])); return paints.get(rest); };
  // What a square that isn't painted has in a picture, by its kind: { sign: for the grid, is: whether it looks another way than without
  // a grid }. In a drawing with a grid a letter doesn't have its plain color by itself (skins.js), so that is painted.
  const colorIn = (tag, ink) => colorOf(tag, 0, 0, 0, look, ink).toLowerCase(), known = { [EMPTY]: [], none: [] };
  function signOf(kind, ink) {
    const { ch, tag, role } = kinds[kind], before = colorIn(`@${ch}`), color = tag ? colorIn(look.eyes?.[role] ?? tag, ink) : before, unpainted = colorIn(`@${ch}`, EMPTY);
    const sign = look.fx || color === unpainted ? EMPTY : letterOf(color) ?? EMPTY;
    return { sign, is: (sign === EMPTY ? unpainted : color) !== before };
  }
  const out = {};
  for (const { name, view, w, ways, rest } of pictures) {
    const paint = paintOf(rest), isPainted = at => at >= 0 && paint[at] !== undefined && paint[at] !== EMPTY;
    // (Where nobody can say which of some rows was left out: the way that keeps the most paint.)
    const { from, of } = ways.length > 1 ? ways.map(way => ({ way, n: way.from.reduce((n, at) => n + isPainted(at), 0) })).reduce((best, one) => (one.n > best.n ? one : best)).way : ways[0], rows = [];
    let changes = false, row = '';
    for (let i = 0; i < from.length; i++) {
      if (of[i] < 0) row += EMPTY;
      else if (isPainted(from[i])) { row += paint[from[i]]; changes = true; }
      else {
        const its = from[i] < 0 || paint[from[i]] === undefined ? undefined : EMPTY, { sign, is } = known[its ?? 'none'][of[i]] ??= signOf(of[i], its);
        row += sign;
        changes ||= is;
      }
      if ((i + 1) % w === 0) { rows.push(row); row = ''; }
    }
    if (changes) out[`${view}.${name}`] = rows;
  }
  return Object.keys(out).length ? { ...skin, ink: { colors: inks, plain, drawings: { ...drawings, ...out } } } : skin;
}
// Color -> its letter among those to paint with; one that isn't there gets a new one. undefined: there is none left.
function lettersFor(inks) {
  const known = new Map(Object.entries(inks).map(([ch, color]) => [color.toLowerCase(), ch])), free = [...PAINT_LETTERS].filter(ch => !Object.hasOwn(inks, ch));
  return color => {
    const solid = color.slice(0, 7).toLowerCase();
    if (!known.has(solid) && free.length) { known.set(solid, free[0]); inks[free.shift()] = solid; }
    return known.get(solid);
  };
}

// ---------- which square is which ----------

// The pictures of a design and what their squares are: { pictures: [{ name, view, w, ways, rest }], kinds }. Asked again for every
// skin, and the same for all of them.
//   w     how wide the picture is         rest   the squares at rest in that view (standing)
//   ways  [{ from, of }], one number for each square of the picture, row after row. from: the one of the square at rest it is, or -1.
//         of: the one of its kind, -1 where nothing is. Mostly there is one way, and more where nobody can say which row was left
//         out in a picture (rowsOf)
//   kinds { ch: its letter, tag and role: those of the square at rest it is, if it is one }: all with these have one color
const all = new WeakMap();
function picturesIn(how, { body }) {
  if (!all.has(how)) {
    const figures = new Map(), figureIn = view => { if (!figures.has(view)) figures.set(view, standing(how.own, view)); return figures.get(view); }, kinds = [], numbers = new Map();
    const kindOf = (ch, { tag, role } = {}) => { const id = `${ch} ${tag} ${role}`; if (!numbers.has(id)) numbers.set(id, kinds.push({ ch, tag, role }) - 1); return numbers.get(id); };
    all.set(how, { kinds, pictures: how.pictures.map(({ view, name, ...where }) => {
      const { art } = (view === 'side' ? body.side : body).variants[name], { rest, ...figure } = figureIn(view), letters = art.join(''), known = new Map();
      const numberOf = (ch, at) => { const its = at < 0 ? '' : rest[at].tag + (rest[at].role ?? ''), of = known.get(ch) ?? known.set(ch, new Map()).get(ch); if (!of.has(its)) of.set(its, kindOf(ch, rest[at])); return of.get(its); };
      return { name, view, w: art[0].length, rest, ways: cameFrom(art, where, { rest, ...figure }, body.palette).map(from => ({ from, of: Int16Array.from(from, (at, i) => (letters[i] === EMPTY ? -1 : numberOf(letters[i], at))) })) };
    }) });
  }
  return all.get(how);
}

// It as it stands: { rest, eyes, under, trunk, limbs, hasEngine }.
//   rest    its squares: { c, r, color, tag, role, place }. role: which color of the engine's eyes it is, if it's one of those.
//           place: the square of a drawing it shows, { key, r, c }, none for a limb without a drawing
//   the others are numbers of those in lists. under: what the engine's eyes lie on. trunk: its head and body row by row,
//           { neck: the row its clothes begin on, face: the lowest row with an eye, rows: [{ r, squares }] }. limbs: [{ kind, squares }]
const ROLES = { white: 'white', iris: 'iris', glow: 'glow' };
function standing(own, view) {
  const { figure, behind, trunk } = own.standing(view), rest = [], numbers = new Map(), { eyes } = own.body, glow = (view === 'side' && own.body.side.eye?.glow) || eyes?.glow;
  const add = (squares, design) => {
    const { design: still, pose } = standsAtRest(withPlaces(design), view), { layers } = buildCompanion(still, { ...pose, eyeColors: glow ? ROLES : { white: ROLES.white, iris: ROLES.iris } }, 0);
    return squares.map(q => {
      const { px, limb } = layers[q.layer], [, , mark, place] = (px || limb.px)[q.at], role = q.engine ? ROLES[mark] : undefined;
      numbers.set(q, rest.length);
      return rest.push({ c: q.c, r: q.r, color: q.color, tag: q.tag, role, place }) - 1;
    });
  };
  add([...figure.squares.values()], own.base);
  const engine = figure.parts.eyes.flat().filter(q => q.engine), under = engine.flatMap(q => behind.get(squareOf(q.c, q.r)) ?? []);
  const { eyes: seen, ...limbs } = figure.parts, isEye = new Set(seen.flat()), numbersOf = squares => squares.map(q => numbers.get(q)), rows = new Map();
  for (const q of trunk.all.squares) if (!isEye.has(q)) { if (!rows.has(q.r)) rows.set(q.r, []); rows.get(q.r).push(q); }
  return { rest, eyes: numbersOf(seen.flat()), under: under.length ? add(under, withEyes(own.base, view, [])) : [],
    trunk: { neck: figure.rig.ar, face: Math.max(-Infinity, ...seen.flat().map(q => q.r)), rows: [...rows.keys()].sort((a, b) => a - b).map(r => ({ r, squares: numbersOf(rows.get(r)) })) },
    limbs: Object.entries(limbs).flatMap(([kind, list]) => list.map(squares => ({ kind, squares: numbersOf(squares) }))), hasEngine: engine.length > 0 };
}
// The design with a grid of paint that says of each square which one it is: the rig hands that on as it does with paint.
function withPlaces(design) {
  const { body } = design, all = [['front', body.art], ['side', body.side?.art], ...limbDrawings(body)].filter(([, rows]) => rows);
  return { ...design, body: { ...body, ink: { colors: {}, drawings: Object.fromEntries(all.map(([key, rows]) => [key, rows.map((row, r) => Array.from(row, (_, c) => ({ key, r, c })))])) } } };
}

// art: a picture as it is in the design. where: corner, lies and eyes as howLaid gives them.
function cameFrom(art, { corner: [left, top], lies, eyes: open }, { rest, eyes, under, trunk, limbs, hasEngine }, palette) {
  const h = art.length, w = art[0].length, solid = {}, colors = art.flatMap(row => Array.from(row, ch => (ch === EMPTY ? null : (solid[ch] ??= palette[ch].slice(0, 7).toLowerCase()))));
  const at = (c, r) => (c < left || c >= left + w || r < top || r >= top + h ? -1 : (r - top) * w + c - left), empty = () => ({ from: new Int16Array(w * h).fill(-1), colors, at });
  const by = ([dc, dr]) => ({ c, r }) => [c + dc, r + dr];
  return (lies ? rowsOf(trunk, lies, empty(), rest) : [[]]).map(rows => {
    const picture = empty(), { from } = picture;
    // These squares of it are there, moved by so much, wherever nothing else is yet and the color is right.
    const put = (squares, to) => squares.forEach((n, i) => { const [c, r] = to(rest[n], i), its = at(c, r); if (its >= 0 && from[its] < 0 && colors[its] === rest[n].color) from[its] = n; });
    // (Painted eyes that shut in it are where they were found. The engine draws its own: there the picture has what is under them.)
    if (open && !hasEngine) put(eyes, by(open));
    if (!lies) return from;
    for (const { squares, way } of rows) put(squares, by(way));
    if (!open) { const way = eyesNear(eyes, lies.head, picture, rest); if (way) put(eyes, by(way)); }
    put(under, by(lies.head));
    // (First those that went with the body, so that no other is taken for one of them.)
    const apart = limbs.filter(({ squares }) => { const its = squares.map(n => rest[n]), isThere = !fitAt(its, its.map(by(lies.body)), picture).off; if (isThere) put(squares, by(lies.body)); return !isThere; });
    for (const { kind, squares } of apart) { const way = wayOf(kind, squares.map(n => rest[n]), lies.body, picture); put(squares, (_, i) => way[i]); }
    return from;
  });
}

// Its head and its body where they went, a list for each way it can be: [{ squares, way: [columns, rows] }], those first that are
// there as a whole. Where the two went apart, each row went with one of them: all above some row with the head, all others with the
// body, and its face with the head. That is the row with which most squares have their color. Of several nobody can say (some rows in one color, one of which
// was left out so that all above came down): each of them is a way, the one nearest to its neck first.
const WAYS = 6;
function rowsOf({ neck, face, rows }, { head, body }, picture, rest) {
  if (String(head) === String(body)) return [rows.map(({ squares }) => ({ squares, way: head }))];
  const fits = rows.map(({ squares }) => [head, body].map(([dc, dr]) => fitAt(squares.map(n => rest[n]), squares.map(n => [rest[n].c + dc, rest[n].r + dr]), picture).on));
  const cuts = Array.from({ length: rows.length + 1 }, (_, cut) => cut).filter(cut => !(rows[cut]?.r <= face)).map(cut => ({ cut, fit: fits.reduce((sum, [above, under], i) => sum + (i < cut ? above : under), 0), far: Math.abs((rows[cut]?.r ?? rows.at(-1).r + 1) - neck) }));
  const most = Math.max(...cuts.map(({ fit }) => fit));
  return cuts.filter(({ fit }) => fit === most).sort((a, b) => a.far - b.far).slice(0, WAYS).map(({ cut }) => {
    const all = rows.map(({ squares }, i) => ({ squares, way: i < cut ? head : body, whole: fits[i][i < cut ? 0 : 1] === squares.length }));
    return [...all.filter(one => one.whole), ...all.filter(one => !one.whole)];
  });
}

// The places around one, up to so many squares away, the nearest first.
const around = far => { const away = Array.from({ length: 2 * far + 1 }, (_, i) => i - far); return away.flatMap(r => away.map(c => [c, r])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)); };
const NEAR = around(4), BESIDE = around(3), ENOUGH = 0.75, LEAST = 1 / 3, APART = 0.15, SWING = 4;

// How squares fit into a picture at these places: { on: how many have their color there, off: how many haven't, or are outside }.
// Those behind something that is there already are neither.
function fitAt(squares, places, { from, colors, at }) {
  let on = 0, off = 0;
  squares.forEach(({ color }, i) => { const n = at(...places[i]); if (n < 0 || (from[n] < 0 && colors[n] !== color)) off++; else if (from[n] < 0) on++; });
  return { on, off };
}
// Of several ways the one with most squares on their color, then the one with fewest off it, then the first: { places, on, off }.
function bestOf(ways, squares, picture) {
  let best = null;
  for (const places of ways) {
    const fit = fitAt(squares, places, picture);
    if (!best || fit.on > best.on || (fit.on === best.on && fit.off < best.off)) best = { places, ...fit };
    if (best.on === squares.length) break;
  }
  return best;
}

// Where eyes are that don't shut in a picture: [columns, rows] from where they are at rest, or null. Somebody can have changed a
// few squares of them, so half of them is enough.
function eyesNear(eyes, [dc, dr], picture, rest) {
  const squares = eyes.map(n => rest[n]);
  let best = null, most = squares.length / 2;
  for (const [c, r] of BESIDE) {
    const { on } = fitAt(squares, squares.map(q => [q.c + dc + c, q.r + dr + r]), picture);
    if (on > most || (on === most && !best && on)) { best = [dc + c, dr + r]; most = on; }
  }
  return best;
}

// Where the squares of an arm, a leg, a tail or something that hangs are in a picture, one place for each. That is somewhere else than
// its body says only when most of what can be seen of it is there, and more than somebody gets by coloring a few squares anew.
// [bc, br]: how far its body went.
function wayOf(kind, squares, [bc, br], picture) {
  const n = squares.length, moved = NEAR.map(([c, r]) => squares.map(q => [q.c + bc + c, q.r + br + r])), stay = fitAt(squares, moved[0], picture);
  const isGood = ({ on, off }) => on >= ENOUGH * (on + off) && on >= LEAST * n;
  // (One that is mostly behind the body has nothing against it: that alone is no reason, while it's still where the body has it.)
  const isFound = one => isGood(one) && (one.on > stay.on + APART * n || (!one.off && (one.on >= stay.on || !isGood(stay))));
  let best = bestOf(moved, squares, picture);
  if (kind === 'legs' && best.on < n) best = bestOf([best.places, ...swings(squares, [bc, br])], squares, picture);
  if (kind === 'arms' && !isFound(best)) best = bestOf(turns(squares, [bc, br]), squares, picture);
  return isFound(best) ? best.places : moved[0];
}
// A leg that swings, on the ground or with the body: its foot goes some columns to a side, and each row between the hip and the foot in
// proportion (as the ready walk has it: beginnings.js in the maker).
function* swings(squares, [bc, br]) {
  const rows = squares.map(q => q.r), top = Math.min(...rows), foot = Math.max(...rows);
  for (const [dc, dr] of br || bc ? [[bc, br], [bc, 0], [0, 0]] : [[0, 0]]) for (const hip of [top, top + 1]) for (let far = 1; far <= SWING; far++) for (const to of [far, -far]) {
    const aside = r => (r < hip ? 0 : foot === hip ? to : Math.sign(to) * Math.round(far * (r - hip) / (foot - hip)));
    yield squares.map(({ c, r }) => [c + dc + aside(r), r + dr]);
  }
}
// An arm turned by a quarter to either side, or by a half, around its shoulder: that stays near where the body has it.
function* turns(squares, [bc, br]) {
  const top = Math.min(...squares.map(q => q.r)), [{ c: c0 }] = squares.filter(q => q.r === top);
  for (const [c, r] of NEAR) for (const turned of [(x, y) => [-y, x], (x, y) => [y, -x], (x, y) => [-x, -y]]) yield squares.map(q => { const [x, y] = turned(q.c - c0, q.r - top); return [c0 + x + bc + c, top + y + br + r]; });
}
