// A skin of a person's own on its companion as it's drawn today (engine/own-skin.js): every companion in three paints,
// as it is and after made-up changes, and the rule's parts on small drawings.
//   node --test tools/own-skin.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './lib/pretend-stage.mjs';                             // (the moves need a page: this one has no browser)
import { bloomOf } from '../engine/abilities/blossoms.js';
import { fireOf } from '../engine/abilities/fire.js';
import { canTurn, lookIn } from '../engine/abilities/seasons.js';
import { asDrawing } from '../engine/block.js';
import { PAINT_LETTERS, cleanDesign } from '../engine/design-check.js';
import { LOOK_GROUPS } from '../engine/look-groups-data.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { matchOf } from '../engine/carry.js';
import { fitSkin } from '../engine/own-skin.js';
import { drawingOf, limbDrawings } from '../engine/drawings.js';
import { keyShown } from '../engine/ink.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { SKINS, lookFor } from '../engine/skins.js';

const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
// (Clawd's body is a block: with the drawing there is of it, which is what is painted.)
const CLAWD = read('clawd/design.json'), DESIGNS = new Map(read('index.json').map(id => [id, asDrawing(id === 'clawd' ? CLAWD : read(`${id}/design.json`))]));
const ID = 'my-k3v9x0qpl2aa', INKS = { a: '#ff5fa2', b: '#ffe08a', c: '#101418' };

// ---------- a companion's drawings, painted ----------
const viewsOf = body => [['front', body], ['side', body.side], ['left', body.side?.left]].filter(([, part]) => part);
const keysOf = body => viewsOf(body).flatMap(([view, part]) => [...(part.art ? [view] : []),
  ...Object.entries(part.variants ?? {}).filter(([, look]) => look.art).map(([look]) => `${view}.${look}`), ...Object.keys(part.sized ?? {}).map(size => `${view}@${size}`)]);
const isBodys = key => /^(front|side|left)([.@]|$)/.test(key);
const limbsOf = body => limbDrawings(body).map(([key]) => key);
const artOf = (body, key) => drawingOf(body, key).map(row => row.replaceAll(' ', '.'));
const gridOf = (rows, inkAt) => rows.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : inkAt(c, r, rows))).join(''));
const PAINTS = {
  'a stripe': (c, r, { length }) => (r === Math.round(length * 0.6) || r === Math.round(length * 0.6) + 1 ? 'a' : '.'),
  spots: (c, r) => (r % 5 < 2 && (c + 3 * Math.floor(r / 5)) % 6 < 2 ? 'b' : '.'),
  'nearly everything': (c, r) => (c % 7 === 3 ? '.' : r % 9 === 4 ? 'c' : 'a'),
};
// The skin somebody made on that design; more: drawings that are otherwise ({ key: { ink } or { plain } or null }).
function skinOn(design, paint = PAINTS.spots, more = {}) {
  const drawings = Object.fromEntries([...keysOf(design.body), ...limbsOf(design.body)].map(key => { const on = artOf(design.body, key); return [key, { on, ink: gridOf(on, paint) }]; }));
  for (const [key, value] of Object.entries(more)) if (value) drawings[key] = { on: drawings[key].on, ...value }; else delete drawings[key];
  const got = cleanOwnSkin({ id: ID, name: 'Sunset', palette: { ...design.body.palette }, colors: {}, inks: INKS, drawings });
  assert.ok(got && !got.left, design.id);
  return got.skin;
}
const inksOf = skin => Object.fromEntries(Object.entries(skin.drawings).filter(([, { ink }]) => ink).map(([key, { ink }]) => [key, ink]));
// Laid into its design it passes the check as it is. (That doesn't know what says that a drawing is a block's.)
function passes({ skin }, { body: { edged, ...body }, ...design }, what = design.id) {
  const { design: out, notes } = cleanDesign({ ...design, body, skins: { ...design.skins, [ID]: skin } }, { made: false });
  assert.deepEqual(notes, [], what);
  assert.deepEqual(out.skins[ID], skin, what);
}
// A copy of a design in which every drawing of its body (or those with `keys`) went through `change(rows, key)`.
function redrawn(design, change, keys = keysOf(design.body)) {
  const copy = structuredClone(design);
  for (const key of keys) { const rows = drawingOf(copy.body, key); rows.splice(0, rows.length, ...change(artOf(design.body, key), key)); }
  return copy;
}

// ---------- every companion ----------
for (const [name, paint] of Object.entries(PAINTS)) test(`every companion as it was painted (${name})`, () => {
  for (const [id, design] of DESIGNS) {
    const skin = skinOn(design, paint), before = JSON.stringify([skin, design]), got = fitSkin(skin, design);
    assert.deepEqual(got.again, [], id);
    assert.equal(got.skin.label, 'Sunset');
    assert.deepEqual(got.skin.ink.drawings, inksOf(skin), id);
    assert.equal(JSON.stringify([skin, design]), before, id);
    passes(got, design, id);
  }
});

test('every companion one row lower: all paint moves along, and every drawing is to be looked at', () => {
  for (const [id, design] of DESIGNS) {
    const low = redrawn(design, (rows, key) => (rows.length < 48 && !key.includes('@') ? ['.'.repeat(rows[0].length), ...rows] : rows));
    const skin = skinOn(design), got = fitSkin(skin, low), changed = keysOf(design.body).filter(key => skin.drawings[key].on.length !== artOf(low.body, key).length);
    assert.deepEqual(got.again, changed, id);
    for (const key of changed) assert.deepEqual(got.skin.ink.drawings[key].slice(1), skin.drawings[key].ink, `${id} ${key}`);
  }
});

test('every companion with a square gone from each drawing: whole or not at all, and what comes out passes the check', () => {
  for (const [id, design] of DESIGNS) {
    const less = redrawn(design, rows => { const r = rows.findIndex(row => /[^.]/.test(row)); return rows.map((row, i) => (i === r ? row.replace(/[^.]/, '.') : row)); });
    const got = fitSkin(skinOn(design, PAINTS['nearly everything']), less);
    // (A look can be drawn behind the body only: nothing in its drawing to take away.)
    assert.deepEqual(got.again, keysOf(design.body).filter(key => /[^.]/.test(artOf(design.body, key).join(''))), id);
    assert.ok(got.skin.ink.drawings.front, id);
    const steps = design.body.cycle?.variants.map(look => (look ? `front.${look}` : 'front')).filter(key => less.body.variants?.[key.slice(6)]?.art) ?? [];
    assert.equal(new Set(steps.map(key => key in got.skin.ink.drawings)).size < 2, true, `${id}: its steps`);
    const { notes } = cleanDesign({ ...less, skins: { [ID]: got.skin } }, { made: false });
    assert.deepEqual(notes.filter(note => JSON.stringify(note).includes('skins')), [], id);
  }
});

test('a companion that became another one: no skin at all', () => {
  const ids = [...DESIGNS.keys()];
  for (const [i, id] of ids.entries()) {
    const signs = redrawn(DESIGNS.get(id), rows => rows.map(row => row.replace(/[^.]/g, '~')));
    signs.body.palette = { '~': '#123456' };
    assert.deepEqual(fitSkin(skinOn(DESIGNS.get(ids[(i + 1) % ids.length])), signs), { skin: null, again: [] }, id);
  }
});

// ---------- the rule, on a small companion ----------
const FRONT = ['..HHHHHH..', '..HEHHEH..', '..HHMMHH..', '..BBBBBB..', '.ABBWWBBA.', '.ABBWWBBA.', '..BBBBBB..', '..F....F..'];
const SIDE = ['..HHHHH.', '..HHHEH.', '..HHHHM.', '..BBBBB.', '..BABBB.', '..BABBB.', '..BBBBB.', '...F.F..'];
const swap = (rows, r, row) => rows.map((old, i) => (i === r ? row : old));
const SHUT = swap(FRONT, 1, '..HMHHMH..'), WIDE = swap(FRONT, 2, '..HMMMMH..'), SIDE_SHUT = swap(SIDE, 1, '..HHHMH.');
const lower = rows => ['.'.repeat(rows[0].length), ...rows];
// Of the same letters, but nothing is where it was.
const other = rows => rows.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : 'HEMBAWF'[(3 * c + 5 * r + c * r) % 7])).join(''));
// And with another outline: as a step of an idle animation it isn't the same drawing in other colors either.
const strange = rows => lower(other(rows));
const PALETTE = { H: '#a03020', E: '#101010', M: '#701818', B: '#3060a0', A: '#305090', W: '#f0f0f0', F: '#303030' };
const small = ({ front = FRONT, side = SIDE, looks = { shut: SHUT, wide: WIDE }, sideLooks = { shut: SIDE_SHUT }, body = {}, ...more } = {}) => ({ id: 'somebody', name: 'Somebody', colors: {},
  body: { kind: 'art', palette: PALETTE, main: 'B', eyes: { style: 'none', at: [] }, art: front, ...body,
    variants: Object.fromEntries(Object.entries(looks).map(([look, art]) => [look, { art }])),
    side: { art: side, eyes: [], variants: Object.fromEntries(Object.entries(sideLooks).map(([look, art]) => [look, { art }])) } }, ...more });
const belt = (c, r) => (r === 3 || r === 6 ? 'a' : r === 0 ? 'b' : '.');
const painted = got => Object.keys(got.skin.ink.drawings);
const ALL = ['front', 'front.shut', 'front.wide', 'side', 'side.shut'];

test('a look added, one gone, and one with another name', () => {
  const skin = skinOn(small(), belt);
  const added = fitSkin(skin, small({ looks: { shut: SHUT, wide: WIDE, both: swap(SHUT, 2, WIDE[2]) } }));
  assert.deepEqual([added.again, painted(added)], [['front.both'], ['front', 'front.shut', 'front.wide', 'front.both', 'side', 'side.shut']]);
  assert.deepEqual(added.skin.ink.drawings['front.both'], skin.drawings['front.shut'].ink);
  const gone = fitSkin(skin, small({ looks: { wide: WIDE } }));
  assert.deepEqual([gone.again, painted(gone)], [[], ['front', 'front.wide', 'side', 'side.shut']]);
  const renamed = fitSkin(skin, small({ looks: { asleep: SHUT, wide: WIDE } }));
  assert.deepEqual([renamed.again, renamed.skin.ink.drawings['front.asleep']], [['front.asleep'], skin.drawings['front.shut'].ink]);
});

test('front not cleared: no paint anywhere, only the plain colors, and front is to be looked at', () => {
  const half = FRONT.map((row, r) => (r < 5 ? other([row])[0] : row));
  const got = fitSkin(skinOn(small(), PAINTS['nearly everything']), small({ front: half }));
  assert.deepEqual([got.again, painted(got)], [['front'], []]);
  assert.ok(Object.keys(got.skin.ink.plain).length);
});

test('side not cleared: only its own view loses the paint, unchanged drawings too', () => {
  const got = fitSkin(skinOn(small(), belt), small({ side: other(SIDE) }));
  assert.deepEqual([got.again, painted(got)], [['side'], ['front', 'front.shut', 'front.wide']]);
});

test('a look that fits badly alone is plain; in a cycle its steps share one answer, and the main drawing holds them', () => {
  const skin = skinOn(small(), belt), bad = { shut: SHUT, wide: other(WIDE) };
  assert.deepEqual(painted(fitSkin(skin, small({ looks: bad }))), ALL.filter(key => key !== 'front.wide'));
  const apart = fitSkin(skin, small({ looks: { shut: SHUT, wide: strange(WIDE) }, body: { cycle: { variants: ['shut', 'wide'], every: 200 } } }));
  assert.deepEqual([apart.again, painted(apart)], [['front.wide'], ['front', 'side', 'side.shut']]);
  const held = fitSkin(skin, small({ looks: { shut: SHUT, wide: swap(WIDE, 0, '..MFMFMF..') }, body: { cycle: { variants: ['', 'wide'], every: 200 } } }));
  assert.ok(painted(held).includes('front.wide'));
});

test('an idle animation never switches between painted and plain: one step where nothing lands leaves its view plain', () => {
  const cycle = { variants: ['', 'shut', 'wide'], every: 200 }, was = small({ body: { cycle } }), skin = skinOn(was, belt), sides = ['side', 'side.shut'], idle = looks => small({ looks, body: { cycle } });
  assert.deepEqual(painted(fitSkin(skin, was)), ALL);
  // (Drawn anew in front, the paint of the side goes with the front's.)
  assert.deepEqual(painted(fitSkin(skin, idle({ shut: SHUT, wide: strange(WIDE) }))), []);
  // Also a new step nobody has colored, and one that was kept plain (nobody knows why), but not one without paint.
  const renamed = small({ looks: { shut: SHUT, other: strange(WIDE) }, body: { cycle: { ...cycle, variants: ['', 'shut', 'other'] } } });
  assert.deepEqual(painted(fitSkin(skin, renamed)), []);
  assert.deepEqual(painted(fitSkin(skinOn(was, belt, { 'front.wide': { plain: true } }), was)), []);
  assert.deepEqual(painted(fitSkin(skinOn(was, belt, Object.fromEntries(['front', 'front.shut', 'front.wide'].map(key => [key, { plain: true }]))), was)), sides);
  assert.deepEqual(painted(fitSkin(skinOn(was, belt, { 'front.wide': { ink: WIDE.map(row => '.'.repeat(row.length)) } }), was)), ALL);
  // Steps that are all looks of their own, most of the paint in one of them: none has it when another has nothing.
  const tiny = ['HH', 'HH'], named = shut => small({ looks: { shut, wide: WIDE }, body: { cycle: { variants: ['wide', 'shut'], every: 200 } } }), of = named(tiny);
  assert.deepEqual(painted(fitSkin(skinOn(of, belt), of)), ALL);
  assert.deepEqual(painted(fitSkin(skinOn(of, belt), named(['MM', 'MM']))), ['front', ...sides]);
  // In the side view it's only that one.
  const turned = small({ sideLooks: { shut: strange(SIDE) }, body: { cycle: { variants: ['', 'shut'], every: 200 } } });
  assert.deepEqual(painted(fitSkin(skin, turned)), ['front', 'front.shut', 'front.wide']);
});

test('nor in any other companion, nor an animation of a person\'s own: drawings that are missing, drawn anew, of a size, under a look, unpainted or left plain', () => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, maybe = share => random() < share, any = list => list[Math.floor(random() * list.length)];
  const ways = [FRONT, SHUT, WIDE, lower(FRONT), ['HH', 'HH']], drawing = () => any([...ways, ...ways, other(FRONT), other(WIDE), ['MM', 'MM']]);
  const companion = has => {
    const design = small({ front: any(ways.slice(0, 3)), looks: {}, sideLooks: {} }), { body } = design, looks = () => Object.fromEntries(['one', 'two', 'over'].filter(() => maybe(0.6)).map(look => [look, { art: drawing() }]));
    body.variants = looks(); body.side = { eyes: [], ...(maybe(0.7) && { art: any(ways) }), variants: looks() };
    if (has.left) body.side.left = { ...(maybe(0.7) && { art: any(ways) }), variants: looks() };
    if (has.sized) for (const part of [body, body.side]) if (part.art && maybe(0.7)) part.sized = { '5x2': { art: drawing() } };
    if (has.careful) body.fit = 'careful';
    for (const picture of has.pictures) body.variants[picture] = { art: drawing() };
    body.cycle = has.cycle;
    return design;
  };
  let flashing = 0, whole = 0, played = 0;
  for (let i = 0; i < 1500; i++) {
    const has = { left: maybe(0.4), sized: maybe(0.4), cycle: { variants: any([['', 'one'], ['one', 'two'], ['', 'one', 'two']]), every: 200, ...(maybe(0.4) && { under: ['over'] }) }, careful: maybe(0.2), pictures: maybe(0.3) ? [0, 1, 2].map(i => `my-000000000001-${i}`) : [] }, was = companion(has), now = companion(has);
    // (Mostly as it was, so that there is paint at all.)
    for (const key of keysOf(now.body)) if (maybe(0.7) && drawingOf(was.body, key)) { const [, view, look, size] = /^(\w+?)(?:\.(.+)|@(.+))?$/.exec(key), part = { front: now.body, side: now.body.side, left: now.body.side.left }[view]; (look ? part.variants[look] : size ? part.sized[size] : part).art = drawingOf(was.body, key); }
    const skin = skinOn(was, belt, Object.fromEntries(keysOf(was.body).filter(() => maybe(0.15)).map(key => [key, maybe(0.5) ? { plain: true } : { ink: drawingOf(was.body, key).map(row => '.'.repeat(row.length)) }]))), got = fitSkin(skin, now).skin?.ink.drawings;
    if (!got) continue;
    for (const view of ['front', 'side', 'left']) {
      const keys = [...new Set(has.cycle.variants.flatMap(look => [keyShown(now.body, view, look), ...(look || has.careful || !drawingOf(now.body, `${view}@5x2`) ? [] : [`${view}@5x2`])]))];
      if (keys.some(key => got[key]) && keys.some(key => !got[key])) flashing++; else if (keys.every(key => got[key])) whole++;
    }
    const pictures = has.pictures.map(picture => got[`front.${picture}`]);
    if (pictures.some(ink => ink) && pictures.some(ink => !ink)) flashing++; else if (pictures.length && pictures.every(ink => ink)) played++;
  }
  assert.equal(flashing, 0);
  assert.ok(whole > 300 && played > 30, `only ${whole} have their paint, and ${played} animations`);
});

// ---------- a painted square stays while it stands there ----------
const stepsOn = (body, view) => [...new Set(body.cycle.variants.map(look => keyShown(body, view, look)))];
const IDLE = [...DESIGNS.values()].filter(({ body }) => body.cycle).flatMap(design => ['front', 'side'].filter(view => drawingOf(design.body, view)).map(view => ({ design, view })));
// What a skin with only that drawing painted gives all others. (Beside a painted side there is the front, unpainted.)
function fittedFrom(design, view, ink, inks = INKS) {
  const drawings = { [view]: { on: artOf(design.body, view), ink } };
  if (view !== 'front') drawings.front = { on: artOf(design.body, 'front'), ink: gridOf(artOf(design.body, 'front'), () => '.') };
  return fitSkin({ id: ID, name: 'Sunset', palette: {}, colors: {}, inks, drawings }, design).skin.ink.drawings;
}

test('every square of every main drawing is there in each step of its idle animation, alone and on a painted body', () => {
  // (Up to 25 are looked at at once, three squares apart and each in a color of its own. Two of them can want the same
  // place in a step, so one that is missing is looked at again, alone. ALL=1: every one alone.)
  const letters = [...PAINT_LETTERS].slice(1), inks = Object.fromEntries([...PAINT_LETTERS].map((letter, i) => [letter, `#${(0x100000 + i).toString(16)}`]));
  let squares = 0;
  for (const { design, view } of IDLE) for (const ground of ['.', PAINT_LETTERS[0]]) {
    const on = artOf(design.body, view), steps = stepsOn(design.body, view), all = on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
    // The squares of a list that a step doesn't have, though it has one in that place: "column,row step".
    const gone = list => {
      const mark = new Map(list.map(([c, r], i) => [`${c},${r}`, letters[i]])), got = fittedFrom(design, view, gridOf(on, (c, r) => mark.get(`${c},${r}`) ?? ground), inks);
      return list.flatMap(([c, r]) => steps.filter(key => (artOf(design.body, key)[r]?.[c] ?? '.') !== '.' && !got[key]?.join('').includes(mark.get(`${c},${r}`))).map(key => [[c, r], key]));
    };
    const some = process.env.ALL ? all.map(square => [square]) : Array.from({ length: 9 }, (_, i) => all.filter(([c, r]) => 3 * (r % 3) + c % 3 === i)).filter(list => list.length);
    for (const list of some) assert.deepEqual(gone(list).flatMap(([square]) => gone([square])), [], `${design.id} ${view} on ${ground}`);
    squares += all.length;
  }
  // (More than a hundred squares in each drawing, on both grounds.)
  assert.ok(IDLE.length >= 38 && squares > 100 * 2 * IDLE.length, `${squares} in ${IDLE.length}`);
});

test('a belt, spots and a painted body are as large in every step, and nothing is painted half', () => {
  const SHAPES = { ...PAINTS, 'two squares': (c, r, rows) => (r === Math.round(rows.length / 2) && Math.abs(2 * c + 1 - rows[r].length) <= 2 ? 'a' : '.'), belt: (c, r, { length }) => (r === Math.round(length / 2) ? 'a' : '.'), all: () => 'a' };
  for (const { design, view } of IDLE) for (const [name, shape] of Object.entries(SHAPES)) {
    const ink = gridOf(artOf(design.body, view), shape), size = rows => rows?.join('').replaceAll('.', '').length ?? 0, got = fittedFrom(design, view, ink);
    // (The jellyfish is a tenth smaller where it is squeezed. A belt of 13 squares can be 18 when two of its rows are alike.)
    for (const key of stepsOn(design.body, view)) assert.ok(size(got[key]) >= 0.84 * size(ink) && size(got[key]) <= 1.5 * size(ink), `${design.id} ${key}, ${name}: ${size(got[key])} of ${size(ink)}`);
  }
});

test('Qubit and Lull, whose steps are the same drawing in other colors: each square keeps its place', () => {
  for (const id of ['qubit', 'lull']) for (const view of ['front', 'side']) {
    const design = DESIGNS.get(id), ink = gridOf(artOf(design.body, view), PAINTS.spots), got = fittedFrom(design, view, ink), steps = stepsOn(design.body, view);
    assert.ok(steps.length > 15);
    for (const key of steps) assert.deepEqual(got[key], ink, `${id} ${key}`);
  }
  // Paint of its own on one step stays there: the others have what the main drawing has.
  const qubit = DESIGNS.get('qubit'), on = key => artOf(qubit.body, key), ink = gridOf(on('front'), belt), mine = gridOf(on('front.q5'), PAINTS.spots);
  const drawings = { front: { on: on('front'), ink }, 'front.q5': { on: on('front.q5'), ink: mine } }, skin = { id: ID, name: 'Sunset', palette: {}, colors: {}, inks: INKS, drawings }, got = fitSkin(skin, qubit).skin.ink.drawings;
  for (const key of stepsOn(qubit.body, 'front')) assert.deepEqual(got[key], key === 'front.q5' ? mine : ink, key);
  // Drawn anew, one row lower: the same, and that step has its own still.
  const all = Object.fromEntries(stepsOn(qubit.body, 'front').map(key => [key, drawings[key] ?? { on: on(key), ink }])), low = fitSkin({ ...skin, drawings: all }, redrawn(qubit, (rows, key) => (key.startsWith('front') ? lower(rows) : rows))).skin.ink.drawings;
  for (const key of stepsOn(qubit.body, 'front')) assert.deepEqual(low[key], lower(key === 'front.q5' ? mine : ink), key);
});

test('Medusa, who never stands still, has a freckle in her idle animation also when one of her looks has no place for it', () => {
  const design = DESIGNS.get('medusa'), on = artOf(design.body, 'front'), steps = stepsOn(design.body, 'front'), [group] = LOOK_GROUPS.medusa;
  let without = 0;
  on.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.' || (c + 2 * r) % 5) return;
    const got = fittedFrom(design, 'front', gridOf(on, (x, y) => (x === c && y === r ? 'a' : '.')));
    assert.ok(steps.every(key => got[key]), `${c},${r}`);
    without += group.some(key => !got[key]);
  }));
  assert.ok(without > 0);
});

test('an unpainted front has unpainted steps, so that a painted side is seen', () => {
  for (const { design, view } of IDLE) if (view === 'side') {
    const got = fittedFrom(design, 'side', gridOf(artOf(design.body, 'side'), PAINTS.spots));
    for (const key of stepsOn(design.body, 'front')) assert.match(got[key]?.join('') ?? '', /^\.+$/, `${design.id} ${key}`);
    for (const key of stepsOn(design.body, 'side')) assert.match(got[key]?.join('') ?? '', /[^.]/, `${design.id} ${key}`);
  }
});

test('a spot that a step doesn\'t have: the step has none of it and the others keep it, also without the main drawing among them', () => {
  // An ear that is folded away in one step, with nothing near it.
  const front = ['T.........', '..........', '..........', ...FRONT], folded = front.with(0, '..........'), body = { palette: { ...PALETTE, T: '#222222' } };
  for (const variants of [['', 'ear', 'folded'], ['ear', 'folded']]) {
    const design = small({ front, looks: { ear: swap(front, 3, '..HMHHHH..'), folded }, body: { ...body, cycle: { variants, every: 200 } } });
    const ink = gridOf(front, (c, r) => (r === 0 ? 'a' : '.')), got = fitSkin({ ...skinOn(design), drawings: { front: { on: front, ink } } }, design).skin.ink.drawings;
    assert.deepEqual([got.front, got['front.ear'], got['front.folded']], [ink, ink, ink.map(row => row.replace('a', '.'))], variants.join());
  }
});

test('a picture of a person\'s own animation that has nothing leaves all of them plain, however much the others have', () => {
  const play = 'my-000000000001', looks = Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => [`${play}-${i}`, i === 5 ? ['MM', 'MM'] : SHUT])), skin = skinOn(small(), belt);
  assert.deepEqual(painted(fitSkin(skin, small({ looks }))), ['front', 'side', 'side.shut']);
  const { [`${play}-5`]: _, ...others } = looks;
  assert.equal(painted(fitSkin(skin, small({ looks: others }))).length, 8);
});

test('a drawing for a size counts as a step, but not where a body is resized with care: it is never shown then', () => {
  const sized = { '5x2': { art: ['MM', 'MM'] } }, idle = more => small({ body: { cycle: { variants: ['', 'shut'], every: 200 }, sized, ...more } }), skin = skinOn(small(), belt);
  assert.deepEqual(painted(fitSkin(skin, idle())), []);
  assert.deepEqual(painted(fitSkin(skin, idle({ fit: 'careful' }))), ALL);
});

test('the order of the looks in a file changes nothing', () => {
  // (44 large new looks like one that is gone: there is only time to ask one of them for its paint.)
  let seed = 3;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, any = () => 'HEMB'[Math.floor(random() * 4)], large = () => Array.from({ length: 44 }, () => Array.from({ length: 44 }, any).join(''));
  const front = large(), old = large(), like = old.map((row, r) => (r % 11 ? row : any() + row.slice(1))), looks = Array.from({ length: 44 }, (_, i) => [`v${i}`, like]), skin = skinOn(small({ front, looks: { old }, side: SIDE }));
  const [one, two] = [looks, looks.toReversed()].map(now => fitSkin(skin, small({ front, looks: Object.fromEntries(now) })));
  assert.ok(painted(one).length > 1 && painted(one).length < 10, painted(one).join());
  assert.deepEqual(one.skin, two.skin);
});

test('paint on the pictures of a made companion\'s own animation passes the check, and goes with a picture that goes', () => {
  const id = 'my-000000000001', looks = Object.fromEntries([0, 1].map(i => [`${id}-${i}`, { art: i ? other(WIDE) : WIDE, arms: false, legs: [], hanging: false }]));
  const play = { id, label: 'Wave', as: 'idle', view: 'front', times: 2, steps: Object.keys(looks).map(look => [look, 200]) }, base = small(), design = { ...base, plays: [play] };
  Object.assign(design.body, { variants: { ...design.body.variants, ...looks } });
  for (const field of ['id', 'colors']) delete design[field];
  const { skin } = fitSkin(skinOn(design, belt), design), check = plays => cleanDesign({ ...design, plays, skins: { [ID]: skin } });
  assert.ok(skin.ink.drawings[`front.${id}-0`] && skin.ink.drawings[`front.${id}-1`]);
  const kept = check([play]);
  assert.deepEqual([kept.notes, kept.design.skins[ID].ink.drawings], [[], skin.ink.drawings]);
  const gone = check([{ ...play, as: 'nothing' }]).design;
  assert.deepEqual(Object.keys(gone.skins[ID].ink.drawings).filter(one => one.includes('my-')), []);
  assert.ok(gone.skins[ID].ink.drawings.front);
});

test('the pictures of an animation are judged as one', () => {
  const play = 'my-000000000001', looks = { [`${play}-0`]: SHUT, [`${play}-1`]: other(FRONT) }, skin = skinOn(small(), belt);
  assert.deepEqual(painted(fitSkin(skin, small({ looks }))), ['front', 'side', 'side.shut']);
  assert.deepEqual(painted(fitSkin(skin, small({ looks: { [`${play}-0`]: SHUT, [`${play}-1`]: lower(WIDE) } }))), ['front', `front.${play}-0`, `front.${play}-1`, 'side', 'side.shut']);
});

test('plain stays plain, unpainted stays unpainted, and what has no entry is to be looked at', () => {
  const low = small({ looks: { shut: lower(SHUT), wide: lower(WIDE) } }), none = { ink: FRONT.map(() => '.'.repeat(10)) };
  const got = fitSkin(skinOn(small(), belt, { 'front.shut': { plain: true }, 'front.wide': none, 'side.shut': null }), low);
  assert.deepEqual(got.again, ['front.shut', 'front.wide', 'side.shut']);
  assert.deepEqual(painted(got), ['front', 'front.wide', 'side', 'side.shut']);
  assert.ok(got.skin.ink.drawings['front.wide'].every(row => /^\.+$/.test(row)));
  // An unpainted front that changed doesn't take the side's paint away.
  assert.deepEqual(painted(fitSkin(skinOn(small(), belt, { front: none }), small({ front: lower(FRONT) }))), ALL);
  // Without an entry for the front there is still the side to go by.
  assert.deepEqual(fitSkin(skinOn(small(), belt, { front: null }), small()).again, ['front']);
});

test('a letter\'s plain color: the paint on more than half of its squares in front, or on the side for letters it lacks', () => {
  const only = letters => (c, r, rows) => (letters.includes(rows[r][c]) ? 'a' : '.');
  const plain = (design, paint, more) => fitSkin(skinOn(design, paint, more), design).skin.ink.plain;
  assert.deepEqual(plain(small(), only('BW')), { B: INKS.a, W: INKS.a });
  let n = 0;
  assert.deepEqual(plain(small({ looks: {}, side: FRONT, sideLooks: {} }), (c, r, rows) => (rows[r][c] === 'W' && n++ % 2 ? 'a' : '.')), {}, 'exactly half');
  const besides = swap(SIDE, 7, '...T.T..'), body = { palette: { ...PALETTE, T: '#222222' } };
  assert.deepEqual(plain(small({ side: besides, sideLooks: {}, body }), (c, r, rows) => (rows === undefined || 'TB'.includes(rows[r][c]) ? 'b' : '.')), { B: INKS.b, T: INKS.b });
  assert.deepEqual(plain(small({ side: besides, sideLooks: {}, body }), only('TB'), { front: { plain: true } }), { T: INKS.a });
  // A letter that isn't drawn any more has none.
  const got = fitSkin(skinOn(small(), only('BW')), redrawn({ ...small(), body: { ...small().body, palette: { ...PALETTE, V: '#eeeeee' } } }, rows => rows.map(row => row.replaceAll('W', 'V'))));
  assert.deepEqual(got.skin.ink.plain, { B: INKS.a });
});

test('a choice counts while the companion has that letter or part', () => {
  const colors = { H: '#ff0000', W: '#00ff00', arms: '#0000ff', legs: '#00ffff', iris: '#ff00ff' };
  const skin = { ...skinOn(small()), palette: { ...PALETTE, arms: '#305090', legs: '#303030', iris: '#101010' }, colors };
  assert.deepEqual(fitSkin(skin, small()).skin.colors, { H: '#ff0000', W: '#00ff00' });
  const more = small({ body: { arms: { style: 'block', row: 4, color: '#305090' }, eyes: { style: 'block', at: [[3, 1], [6, 1]], iris: '#101010' } } });
  const got = fitSkin(skin, more).skin;
  assert.deepEqual([got.colors, got.eyes], [{ H: '#ff0000', W: '#00ff00', arms: '#0000ff' }, { iris: '#ff00ff' }]);
  assert.deepEqual(fitSkin(skin, redrawn(small(), rows => rows.map(row => row.replaceAll('W', 'B')))).skin.colors, { H: '#ff0000' });
});

// ---------- a block (Clawd) ----------
const OURS = CLAWD.colors.body, clawds = (colors, more = {}) => ({ ...skinOn(DESIGNS.get('clawd')), palette: { B: OURS, arms: OURS, legs: OURS, eye: CLAWD.colors.eye }, colors, ...more });
const colorAt = (skin, tag) => lookFor({ ...CLAWD, skins: { [ID]: skin } }, ID).color(tag, 0, 0, 0);

test('a block: its color is "body" in a file, and its arms and legs have ours where nobody colored them', () => {
  const { skin, again } = fitSkin(clawds({ body: '#112233', arms: '#00ff00', eye: '#ffffff' }), CLAWD);
  assert.deepEqual([skin.colors, skin.eye, again], [{ B: '#112233', arms: '#00ff00', legs: OURS }, '#ffffff', []]);
  assert.deepEqual(['@body', '@B', '@arms', '@legs'].map(tag => colorAt(skin, tag)), ['#112233', '#112233', '#00ff00', OURS]);
  // The same for the block and for its drawing.
  assert.deepEqual(fitSkin(clawds({ body: '#112233', arms: '#00ff00', eye: '#ffffff' }), DESIGNS.get('clawd')), { skin, again });
  // Most of it painted: that says nothing about its arms and legs, as they were never pointed at.
  const most = fitSkin(clawds({}, { drawings: { front: skinOn(DESIGNS.get('clawd'), () => 'a').drawings.front } }), CLAWD).skin;
  assert.deepEqual(['@arms', '@legs'].map(tag => colorAt(most, tag)), [OURS, OURS]);
});

test('a block’s side has the paint of the front by its columns, as long as the file has no side', () => {
  const front = { on: Array(4).fill('B'.repeat(12)), ink: ['aabb....bbcc', '............', 'c..aaaaaa..c', '...a........'] }, of = drawings => fitSkin(clawds({}, { drawings }), CLAWD);
  assert.deepEqual(of({ front }), { skin: { ...of({ front }).skin, ink: { colors: INKS, plain: {}, drawings: { front: front.ink, side: ['aaab..bbc', '.........', 'cc..aaa.c', '.........'] } } }, again: ['side'] });
  // Painted, or wanted plain: that is what it has.
  const on = Array(4).fill('B'.repeat(9)), ink = ['........c', ...Array(3).fill('.........')];
  assert.deepEqual(of({ front, side: { on, ink } }).skin.ink.drawings.side, ink);
  assert.equal(of({ front, side: { on, plain: true } }).skin.ink.drawings.side, undefined);
});

test('a block’s file from before there was a drawing: its colors only, and its body’s is that of its arms and legs, whatever it says about them', () => {
  const before = (colors, more = {}) => fitSkin({ id: ID, name: 'Sunset', palette: { body: OURS, eye: CLAWD.colors.eye }, colors, inks: {}, drawings: {}, ...more }, CLAWD);
  assert.deepEqual(before({ body: '#112233', iris: '#ffffff' }), { skin: { label: 'Sunset', colors: { B: '#112233', arms: '#112233', legs: '#112233' }, eyes: { iris: '#ffffff' }, ink: { colors: {}, plain: {}, drawings: {} } }, again: [] });
  assert.deepEqual(before({ eye: '#ffffff' }).again, [], 'nothing in it to look at again');
  assert.deepEqual(before({ body: '#112233', arms: '#00ff00', legs: '#0000ff' }).skin.colors, { B: '#112233', arms: '#112233', legs: '#112233' }, 'one from today, its body colored anew there');
});

test('"body" is a color of a block only: for any other companion it is none', () => {
  const bit = DESIGNS.get('bit'), of = colors => fitSkin({ ...skinOn(bit), colors }, bit).skin;
  assert.deepEqual(of({ body: '#112233' }), of({}));
});

test('looks that moves show one right after the other (look-groups-data.js) are judged as one', () => {
  const lists = Object.entries(LOOK_GROUPS).flatMap(([id, groups]) => groups.filter(group => group.every(key => key.includes('.'))).map(group => [id, group]));
  assert.ok(lists.length);
  for (const [id, group] of lists) {
    const design = DESIGNS.get(id), none = redrawn(design, (rows, key) => (group.slice(1).includes(key) ? other(rows) : rows));
    none.body.palette = { ...PALETTE, ...none.body.palette };
    const got = painted(fitSkin(skinOn(design), none)), cycle = design.body.cycle?.variants.some(look => group.some(key => key.endsWith(`.${look}`)));
    if (!cycle) assert.deepEqual(group.filter(key => got.includes(key)), [], `${id}: ${group}`);
  }
});

// ---------- arms, legs, a tail, and what hangs from it or lies behind it ----------
const ARM = ['AB', 'AB', 'AW', 'HH'], LEG = ['BA', 'BA', 'FF'], TAIL = ['MB', 'BM', 'BB', 'AB'];
// The small companion with some of them; `limbs`: the ones that are otherwise (undefined: not there).
const LIMBS = { arms: { art: ARM, artR: ARM.map(row => row.replace('A', 'M')), sideArt: ARM }, legs: { art: [LEG, LEG.toReversed()] }, tail: { at: [0, 5], art: TAIL, tip: { art: ['HA', 'AH'] } }, behind: [[-1, 3, ['WW', 'BB']], [9, 3, ['AAA']]], hanging: { parts: [{ at: [2, 6], art: ['EH', 'HE'] }] } };
function limbed(limbs = {}, more = {}) {
  const { tail, arms, legs, ...body } = { ...LIMBS, ...limbs }, d = small({ looks: {}, sideLooks: {}, ...more, body: { arms: arms && { style: 'block', row: 4, width: 2, length: 4, ...arms }, legs: legs && { style: 'block', cols: [2, 6], width: 2, length: 3, ...legs }, ...body } });
  if (tail) d.body.side.tail = tail;
  return d;
}
const SHOWN = ['front', 'side', 'arm', 'armR', 'armSide', 'leg.0', 'leg.1', 'tail', 'tailTip', 'behind.0', 'behind.1', 'hanging.0'], all = () => 'a';
const without = (...keys) => SHOWN.filter(key => !keys.includes(key)), arms = more => ({ arms: { ...LIMBS.arms, ...more } });
const mess = rows => rows.map(row => 'V'.repeat(row.length));          // (nothing lands on a letter that wasn't there)

// Whether a step of its idle animation shows that drawing behind it.
function inIdle({ cycle, ...body }, key) {
  const [, word, look] = /^(behind|sideBehind|leftBehind)(?:\.([A-Za-z][\w-]*))?\.\d$/.exec(key) ?? [], view = { behind: body, sideBehind: body.side, leftBehind: body.side?.left }[word];
  if (!word || !cycle) return false;
  return look ? cycle.variants.includes(look) : cycle.variants.some(step => { const own = view.variants?.[step]; return !own?.behind && own?.hanging !== false; });
}
test('every companion with a painted limb redrawn: its part goes plain, and the rest is as painted', () => {
  let seen = 0;
  for (const [id, design] of DESIGNS) {
    // (All that lies behind it in that view, when an idle animation shows it and others there: it would go on and off. Where all
    // of its steps show the same one, that is plain by itself: Cthulhu's wings from the side.)
    const partOf = key => /arm|leg|tail/i.exec(key.split('.')[0])?.[0].toLowerCase() ?? key, together = (one, key) => partOf(one) === partOf(key) || (inTurns(key) && one.split('.')[0] === key.split('.')[0]);
    const skin = skinOn(design, all), there = limbsOf(design.body).filter(key => /[^.]/.test(artOf(design.body, key).join('')));
    const inTurns = key => inIdle(design.body, key) && there.some(one => one !== key && one.split('.')[0] === key.split('.')[0] && inIdle(design.body, one));
    for (const key of there) {
      const now = redrawn(design, rows => rows.map(row => row.replace(/[^.]/g, '\u03A9')), [key]), got = fitSkin(skin, now);
      assert.deepEqual(got.again, [key], id);
      assert.deepEqual(got.skin.ink.drawings, Object.fromEntries(Object.entries(inksOf(skin)).filter(([one]) => !together(one, key))), `${id} ${key}`);
      seen++;
    }
  }
  assert.ok(seen > 100, `${seen}`);
});

test('one arm drawn beyond recognition: both are plain and the rest stays painted; the same for a leg and the tip of a tail', () => {
  const skin = skinOn(limbed(), all), after = limbs => { const got = fitSkin(skin, limbed(limbs)); return [got.again, painted(got)]; };
  assert.deepEqual(after({}), [[], SHOWN]);
  for (const key of ['art', 'artR', 'sideArt']) assert.deepEqual(after(arms({ [key]: mess(ARM) })), [[{ art: 'arm', artR: 'armR', sideArt: 'armSide' }[key]], without('arm', 'armR', 'armSide')], key);
  assert.deepEqual(after({ legs: { art: [LEG, mess(LEG)] } }), [['leg.1'], without('leg.0', 'leg.1')]);
  assert.deepEqual(after({ tail: { ...LIMBS.tail, tip: { art: ['VV'] } } }), [['tailTip'], without('tail', 'tailTip')]);
  // What lies behind it or hangs from it is judged by itself.
  assert.deepEqual(after({ behind: [[-1, 3, ['VV', 'VV']], LIMBS.behind[1]] }), [['behind.0'], without('behind.0')]);
  assert.deepEqual(after({ hanging: { parts: [{ at: [2, 6], art: ['VV'] }] } }), [['hanging.0'], without('hanging.0')]);
});

test('a small change moves the paint along, and the squares of a part are counted together', () => {
  const skin = skinOn(limbed(), (c, r) => (r === 2 ? 'b' : '.'));
  // A square longer: its rows are found where they went.
  const longer = fitSkin(skin, limbed(arms({ art: ['AB', ...ARM] })));
  assert.deepEqual([longer.again, longer.skin.ink.drawings.arm], [['arm'], ['..', '..', '..', 'bb', '..']]);
  // A quarter of one arm gone is too much for it alone, and not for all three.
  const spoiled = ['VV', ...ARM.slice(1)], alone = { arms: { art: ARM } }, once = skinOn(limbed(alone), all);
  assert.deepEqual(painted(fitSkin(skinOn(limbed(), all), limbed(arms({ art: spoiled })))), SHOWN);
  assert.deepEqual(painted(fitSkin(once, limbed({ arms: { art: spoiled } }))), without('arm', 'armR', 'armSide'));
});

test('what a companion lost takes no paint along: its tail, an arm of its own, a leg', () => {
  const skin = skinOn(limbed(), all), after = limbs => { const got = fitSkin(skin, limbed(limbs)); return [got.again, painted(got)]; };
  assert.deepEqual(after({ tail: undefined }), [[], without('tail', 'tailTip')]);
  assert.deepEqual(after({ tail: { at: [0, 5], art: TAIL } }), [[], without('tailTip')]);
  assert.deepEqual(after(arms({ artR: undefined })), [[], without('armR')]);
  assert.deepEqual(after({ legs: { art: [LEG] } }), [[], without('leg.1')]);
  assert.deepEqual(after({ legs: { art: LEG } }), [['leg'], without('leg.0', 'leg.1')], 'one drawing for all legs now: another one, though it looks the same');
  assert.deepEqual(after({ arms: undefined, legs: undefined, behind: undefined, hanging: undefined }), [[], ['front', 'side', 'tail', 'tailTip']]);
});

test('a new arm, leg or tip shows right beside painted ones: then all are plain, and any other new one changes nothing', () => {
  const after = (before, now = {}) => { const got = fitSkin(skinOn(limbed(before), all), limbed(now)); return [got.again, painted(got)]; };
  assert.deepEqual(after(arms({ artR: undefined })), [['armR'], without('arm', 'armR', 'armSide')]);
  assert.deepEqual(after({ legs: { art: [LEG] } }), [['leg.1'], without('leg.0', 'leg.1')]);
  assert.deepEqual(after({ tail: { at: [0, 5], art: TAIL } }), [['tailTip'], without('tail', 'tailTip')]);
  assert.deepEqual(after(arms({ sideArt: undefined })), [['armSide'], without('armSide')]);
  assert.deepEqual(after({ behind: [LIMBS.behind[0]] }), [['behind.1'], without('behind.1')]);
  assert.deepEqual(after(arms({ artR: undefined }), arms({ artR: ['..'] }))[1], without('armR'), 'an arm that isn\'t there');
});

test('a look that draws only its tail or only its tip anew shows the other as always: they are a pair too', () => {
  const look = (tail, more) => ({ open: { tail }, ...more }), d = (variants, left) => { const got = limbed(); Object.assign(got.body.side, { variants, ...(left && { left: { eyes: [], variants: left } }) }); return got; };
  const TAILS = ['tail', 'tailTip'], after = (was, now, more) => { const got = fitSkin(skinOn(was, all, more), now); return [got.again, painted(got).filter(key => /tail/i.test(key))]; };
  for (const [key, tail] of [['tail.open', { art: ['MM', 'BA'] }], ['tailTip.open', { tip: { art: ['MM'] } }]]) {
    const now = d(look(tail)), bad = d(look({ art: tail.art && mess(tail.art), tip: tail.tip && { art: mess(tail.tip.art) } }));
    assert.deepEqual(after(now, now), [[], [...TAILS, key]]);
    assert.deepEqual(after(limbed(), now), [[key], []], `${key} is new`);
    assert.deepEqual(after(now, bad), [[key], []], `${key} is lost`);
    // Left plain it stays so, and nothing painted beside it goes.
    assert.deepEqual(after(now, now, { [key]: { plain: true } }), [[], TAILS]);
    // Only the other one of the two shows beside it.
    const beside = key === 'tail.open' ? 'tailTip' : 'tail', blank = one => ({ ink: artOf(limbed().body, one).map(() => '..') });
    assert.equal(after(limbed(), now, { [beside]: blank(beside) })[1].length, 2, `${beside} has no paint`);
    // The same on a left side drawn by itself.
    const turned = d({}, look(tail));
    assert.deepEqual(after(limbed(), turned), [[key.replace('tail', 'leftTail')], []]);
  }
  // New with a tip of its own it shows beside nothing painted, and one that only moves the tail draws nothing.
  assert.deepEqual(after(limbed(), d(look({ art: ['MM'], tip: { art: ['MM'] } })))[1], TAILS);
  assert.deepEqual(after(limbed(), d(look({ angle: 20 }))), [[], TAILS]);
});

test('a limb the person left plain or unpainted stays so and takes nothing from the others', () => {
  const none = { ink: ARM.map(() => '..') }, skin = skinOn(limbed(), all, { armR: { plain: true }, armSide: none, 'leg.0': { plain: true }, 'hanging.0': { plain: true } });
  const got = fitSkin(skin, limbed());
  assert.deepEqual([got.again, painted(got), got.skin.ink.drawings.armSide], [[], without('armR', 'leg.0', 'hanging.0'), none.ink]);
  // Also where those were drawn anew.
  const now = fitSkin(skin, limbed({ arms: { art: ARM, artR: mess(ARM), sideArt: mess([...ARM, 'AA']) }, legs: { art: [mess(LEG), LEG.toReversed()] } }));
  assert.deepEqual([now.again, painted(now), now.skin.ink.drawings.armSide], [['armR', 'armSide', 'leg.0'], without('armR', 'leg.0', 'hanging.0'), Array(5).fill('..')]);
});

test('limbs have paint only where the front has, and never give theirs to another drawing', () => {
  const skin = skinOn(limbed(), all), only = (...keys) => Object.fromEntries(SHOWN.filter(key => !keys.includes(key)).map(key => [key, { ink: artOf(limbed().body, key).map(row => row.replace(/[^.]/g, '.')) }]));
  assert.deepEqual(painted(fitSkin(skin, limbed({}, { front: FRONT.map((row, r) => (r < 5 ? other([row])[0] : row)) }))), [], 'the front is lost');
  assert.deepEqual(painted(fitSkin(skin, limbed({}, { side: other(SIDE) }))), without('side', 'armSide', 'tail', 'tailTip'), 'the side is lost');
  assert.deepEqual(painted(fitSkin(skinOn(limbed(), all, { front: { plain: true } }), limbed())), without('front'), 'the front was left plain');
  // Only an arm is painted. A new look, a new arm or a leg like it gets nothing.
  const armed = skinOn(limbed(arms({ artR: undefined, sideArt: undefined })), all, Object.fromEntries(Object.entries(only('arm')).filter(([key]) => !['armR', 'armSide'].includes(key))));
  const got = fitSkin(armed, limbed({ arms: { art: ARM, sideArt: ARM }, behind: [[-1, 3, ARM]] }, { looks: { arm: ARM } })), inked = Object.entries(got.skin.ink.drawings).filter(([, ink]) => /[^.]/.test(ink.join(''))).map(([key]) => key);
  assert.deepEqual([got.again, inked], [['front.arm', 'armSide', 'behind.0'], ['arm']]);
  // Painted on the body alone, a limb that looks just like it gets nothing either.
  const bodied = skinOn(limbed(), all, only('front', 'side')), like = fitSkin(bodied, limbed({ behind: [[0, 0, FRONT], [0, 0, SIDE], [0, 0, FRONT]] }));
  assert.deepEqual(Object.keys(like.skin.ink.drawings).filter(key => /[^.]/.test(like.skin.ink.drawings[key].join(''))), ['front', 'side']);
});

// A copy of a design in which that look has another name, wherever it's named.
function renamed(design, look, name = `${look}-too`) {
  const copy = structuredClone(design), { body } = copy, to = one => (one === look ? name : one);
  for (const part of [body, body.side, body.side?.left]) if (part?.variants) part.variants = Object.fromEntries(Object.entries(part.variants).map(([one, drawing]) => [to(one), drawing]));
  if (body.cycle) Object.assign(body.cycle, { variants: body.cycle.variants.map(to), ...(body.cycle.under && { under: body.cycle.under.map(to) }) });
  return copy;
}

test('a look we gave another name has all it had, on the body, behind it and on its tail', () => {
  // On the body: its own paint, plain colors, or nothing painted there.
  const shut = more => fitSkin(skinOn(small(), belt, more), small({ looks: { asleep: SHUT, wide: WIDE } })).skin.ink.drawings['front.asleep'];
  assert.deepEqual([shut({ 'front.shut': { ink: gridOf(SHUT, PAINTS.spots) } }), shut({ 'front.shut': { plain: true } }), shut({ 'front.shut': { ink: gridOf(SHUT, () => '.') } })], [gridOf(SHUT, PAINTS.spots), undefined, gridOf(SHUT, () => '.')]);
  // Every companion of ours that has something beside the body in a look, with another paint on each drawing.
  let looks = 0;
  for (const [id, design] of DESIGNS) for (const look of new Set(limbsOf(design.body).map(key => /^[a-zA-Z]+\.([a-zA-Z][^.]*)/.exec(key)?.[1]).filter(Boolean))) {
    let i = 0;
    const skin = skinOn(design, all, Object.fromEntries(limbsOf(design.body).map(key => [key, { ink: gridOf(artOf(design.body, key), (c, r) => 'abc'[(c + r + i) % 3]) }]).filter(() => ++i))), got = fitSkin(skin, renamed(design, look, 'other'));
    const was = Object.entries(inksOf(skin)).filter(([key]) => !isBodys(key)), now = got.skin.ink.drawings, today = key => key.split('.').map(part => (part === look ? 'other' : part)).join('.');
    for (const [key, ink] of was) assert.deepEqual(now[today(key)], ink, `${id} ${key}, ${look} renamed`);
    for (const key of limbsOf(renamed(design, look, 'other').body).filter(key => key.includes('.other'))) assert.ok(got.again.includes(key), `${id} ${key} is to be looked at`);
    looks++;
  }
  assert.ok(looks > 40, `${looks}`);
  // Whatever it was: also plain colors, or nothing painted there.
  const cycle = { variants: ['', 'flap'], every: 100 }, wing = (...rows) => [[-1, 3, rows]], d = limbed({ behind: wing('WW', 'BB'), cycle }), flap = 'behind.flap.0', open = 'behind.open.0';
  d.body.variants = { flap: { behind: wing('BB', 'WW') }, glide: { behind: wing('WWB') } };
  const blank = { ink: ['..', '..'] }, both = ['behind.0', 'behind.open.0'], was = more => skinOn(d, all, more), on = (more, now) => fitSkin(was(more), now).skin.ink.drawings, now = renamed(d, 'flap', 'open');
  const got = [{}, { [flap]: blank }, { [flap]: { plain: true } }].map(more => both.map(key => on(more, now)[key]));
  assert.deepEqual(got, [[['aa', 'aa'], ['aa', 'aa']], [['aa', 'aa'], blank.ink], [undefined, undefined]]);
  // Drawn anew besides it's another one (and a step without paint takes it from all that lies behind there). So is one whose
  // drawing another look has that is still there.
  assert.deepEqual(Object.keys(on({}, redrawn(now, mess, [open]))).filter(key => key.startsWith('behind')), []);
  const more = structuredClone(d);
  more.body.variants.soar = more.body.variants.glide;
  assert.deepEqual(['behind.glide.0', 'behind.soar.0'].map(key => !!on({}, more)[key]), [true, false]);
});

test('a side that lost its paint has none on what only it shows; one the person left plain keeps it', () => {
  // Everything there can be, with a left side drawn by itself.
  const turned = { art: SIDE, eyes: [] }, looks = ch => ({ sit: { behind: [[0, 0, [ch]]], tail: { art: [ch + 'B'], tip: { art: ['B' + ch] } } } }), hung = [{ at: [1, 5], art: ['MW'] }];
  const both = (side = {}, left = {}) => {
    const d = limbed({ legs: { art: [LEG, LEG], sideArt: [LEG, LEG] } });
    Object.assign(d.body.side, { behind: [[-1, 3, ['WB']]], hanging: { parts: hung }, variants: looks('A'), left: { ...turned, arm: ARM, leg: LEG, behind: [[-1, 3, ['BW']]], variants: looks('W'), ...left } }, side);
    return d;
  };
  const was = both(), skin = skinOn(was, all), every = Object.keys(inksOf(skin)), after = (d, from = skin) => painted(fitSkin(from, d)), only = (...sides) => every.filter(key => !sides.some(side => side.includes(key)));
  const SIDES = ['side', 'armSide', 'legSide.0', 'legSide.1', 'tail', 'tailTip', 'tail.sit', 'tailTip.sit', 'sideBehind.0', 'sideBehind.sit.0', 'sideHanging.0'], LEFT = ['left', 'leftArm', 'leftLeg', 'leftTail.sit', 'leftTailTip.sit', 'leftBehind.0', 'leftBehind.sit.0'];
  assert.deepEqual([every.length, after(was)], [26, every]);
  assert.deepEqual(only(SIDES, LEFT), ['front', 'arm', 'armR', 'leg.0', 'leg.1', 'behind.0', 'behind.1', 'hanging.0']);
  assert.deepEqual(after(both({ art: other(SIDE) })), only(SIDES));
  assert.deepEqual(after(both({}, { art: other(SIDE) })), only(LEFT));
  assert.deepEqual(after(both({ art: other(SIDE) }, { art: other(SIDE) })), only(SIDES, LEFT));
  // Left plain, or without paint: that is as somebody wants it, also when it's drawn anew.
  for (const none of [{ plain: true }, { ink: SIDE.map(row => '.'.repeat(row.length)) }]) for (const d of [was, both({ art: other(SIDE) })])
    assert.deepEqual(after(d, skinOn(was, all, { side: none })).filter(key => key !== 'side'), only(['side']), JSON.stringify(none));
  // The plain side goes on and off between a step's paint and plain colors: then it loses it as well.
  const idle = step => { const d = both(); d.body.side.variants.step = { art: step }; d.body.cycle = { variants: ['', 'step'], every: 100 }; return d; };
  assert.deepEqual(after(idle(strange(SIDE)), skinOn(idle(SIDE), all)), only(SIDES));
  // A left side without a drawing of its own shows the right one's, and one that was painted there goes with that.
  const alike = (side, left) => { const d = both(side, left); delete d.body.side.left.art; return d; };
  assert.deepEqual(after(alike({ art: other(SIDE) }), skinOn(alike(), all)), only(SIDES, LEFT));
  // Until now it showed the front's drawing from the side too, painted; the new one gets nothing of that.
  const flat = both(), fresh = skinOn(was, all, { side: null });
  delete flat.body.side.art;
  assert.deepEqual(after(both({ art: other(SIDE) }), skinOn(flat, all)), only(SIDES));
  assert.ok(after(was, fresh).includes('side') && after(was, fresh).includes('tail'), 'found on the front');
});

test('every companion whose side was drawn beyond recognition: what the front shows stays painted, and nothing else', () => {
  let limbs = 0;
  for (const [id, design] of DESIGNS) {
    if (!design.body.side?.art) continue;
    const skin = skinOn(design, all), got = painted(fitSkin(skin, redrawn(design, mess, ['side']))), left = !!design.body.side.left?.art, was = Object.keys(inksOf(skin));
    assert.deepEqual(got, was.filter(key => /^(front|arm|armR|leg|behind|hanging)([.@]|$)/.test(key) || (left && key.startsWith('left'))), id);
    if (was.some(key => !got.includes(key) && !/^(side|left)([.@]|$)/.test(key))) limbs++;
  }
  assert.ok(limbs > 50, `${limbs}`);
});

test('what an idle animation shows behind a companion has paint in all of its steps or in none, in each view for itself', () => {
  const cycle = { variants: ['', 'flap', 'flap', 'bare'], every: 100 }, wing = (...rows) => [[-2, 3, rows]], views = [['behind', 'front', 1], ['sideBehind', 'side', 1], ['leftBehind', 'side', -1]];
  // Wings in all views: a step has its own, one has none; and a look beside the idle animation.
  const winged = (change = () => {}) => {
    const d = limbed({ behind: wing('PQ', 'QP'), cycle }), { body } = d, looks = () => ({ flap: { behind: wing('QQ', 'PP') }, bare: { hanging: false }, glide: { behind: wing('PPP') } });
    body.variants = looks(); body.side.behind = wing('PQP'); body.side.variants = looks(); body.side.left = { art: SIDE, eyes: [], behind: wing('QPQ'), variants: looks() };
    change(body);
    return d;
  };
  const was = winged(), full = skinOn(was, all), keys = word => limbsOf(was.body).filter(key => key.startsWith(`${word}.`));
  // Which squares behind it have a grid, over a whole round: true, false, or both.
  const through = ({ skin }, d, view, face) => {
    const worn = lookFor({ ...d, skins: { [ID]: skin } }, ID).design, p = { armL: 'none', armR: 'none', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'none' }, view, face, ...shapesOf(worn)[view === 'side' ? 'side' : 'normal'] };
    const seen = [0, 100, 200, 300].map(now => buildCompanion(worn, p, now).px.filter(([, , tag]) => /^@[PQV]$/.test(tag)).map(q => q[3] !== undefined));
    assert.deepEqual(seen.map(squares => squares.length > 0), [true, true, true, false]);
    return [...new Set(seen.flat())];
  };
  const same = (got, lost, what) => assert.deepEqual(painted(got), Object.keys(inksOf(full)).filter(key => !lost.some(word => key.startsWith(`${word}.`))), what);
  same(fitSkin(full, was), []);
  for (const [word, view, face] of views) {
    assert.deepEqual(through(fitSkin(full, was), was, view, face), [true]);
    assert.deepEqual(keys(word), ['0', 'flap.0', 'glide.0'].map(end => `${word}.${end}`));
    for (const key of [`${word}.0`, `${word}.flap.0`]) {
      // Painted in the other step alone: a file without this drawing, or with plain colors for it.
      for (const none of [null, { plain: true }]) { const got = fitSkin(skinOn(was, all, { [key]: none }), was); same(got, [word], `${key} ${JSON.stringify(none)}`); assert.deepEqual(through(got, was, view, face), [false]); }
      // Drawn anew since, beyond recognition or just a little.
      const now = redrawn(was, mess, [key]), got = fitSkin(full, now);
      same(got, [word], key); assert.deepEqual([got.again, through(got, now, view, face)], [[key], [false]]);
      same(fitSkin(full, redrawn(was, rows => [...rows, rows[0]], [key])), [], key);
      // Unpainted there: that is as somebody wants it.
      same(fitSkin(skinOn(was, all, { [key]: { ink: artOf(was.body, key).map(row => row.replace(/[^.]/g, '.')) } }), was), [], key);
    }
    // A look beside the idle animation is judged by itself.
    assert.deepEqual(painted(fitSkin(full, redrawn(was, mess, [`${word}.glide.0`]))), Object.keys(inksOf(full)).filter(key => key !== `${word}.glide.0`));
  }
  // A step with its own wings that is new, or has another name now.
  const { variants: [, ...rest] } = cycle, more = winged(body => { body.variants.up = { behind: wing('PQ') }; body.cycle = { ...cycle, variants: ['', 'up', ...rest] }; });
  same(fitSkin(full, more), ['behind']);
  // Without an idle animation each is judged by itself.
  const still = winged(body => { delete body.cycle; });
  assert.deepEqual(painted(fitSkin(skinOn(still, all, { 'behind.flap.0': null }), still)), Object.keys(inksOf(full)).filter(key => key !== 'behind.flap.0'));
});

test('the same for each of our companions, whichever step has no paint', () => {
  const ids = new Set();
  for (const [id, design] of DESIGNS) for (const key of limbsOf(design.body).filter(one => inIdle(design.body, one))) {
    const word = key.split('.')[0], lost = Object.keys(inksOf(skinOn(design, all))).filter(one => one.split('.')[0] === word);
    if (!lost.some(one => one !== key && inIdle(design.body, one))) continue;
    assert.deepEqual(painted(fitSkin(skinOn(design, all, { [key]: null }), design)).filter(one => one.split('.')[0] === word), [], `${id} ${key}`);
    // One of them alone is painted.
    const alone = Object.fromEntries(lost.filter(one => one !== key).map(one => [one, { plain: true }])), got = fitSkin(skinOn(design, all, alone), design);
    assert.deepEqual(painted(got), Object.keys(inksOf(skinOn(design, all))).filter(one => !lost.includes(one)), `${id} only ${key}`);
    ids.add(id);
  }
  assert.ok(['cupid', 'camelia', 'ziggy', 'coffee'].every(id => ids.has(id)), [...ids].join());
});

test('the plain color comes from the front, not from the limbs, and colors that turn by themselves go for a painted limb', () => {
  const { ink } = fitSkin(skinOn(limbed(), all, { front: { plain: true }, side: { plain: true } }), limbed()).skin;
  assert.deepEqual([ink.plain, 'arm' in ink.drawings], [{}, true]);
  const d = { ...limbed(), skins: { turning: { label: 'Turning', edges: [{ F: '#ffffff' }] } } }, blank = key => ({ ink: artOf(d.body, key).map(row => row.replace(/[^.]/g, '.')) });
  const only = (...keys) => fitSkin({ ...skinOn(d, all, Object.fromEntries(SHOWN.filter(key => !keys.includes(key)).map(key => [key, blank(key)]))), from: 'turning' }, d).skin.edges;
  assert.deepEqual([only('leg.0'), only('arm')], [undefined, [{ F: '#ffffff' }]]);
});

// ---------- started from one of the companion's own skins ----------
const inOurs = (design, from) => lookFor(design, from).design ?? design;                    // (the companion with that skin's drawings)
// The skin that comes out for a person's on one of ours: `colors` chosen, `paint` on its drawings. me: somebody
// who wears it, ours: somebody in ours.
function startedFrom(design, from, colors = {}, paint = () => '.') {
  const got = fitSkin({ ...skinOn(inOurs(design, from), paint), colors, from }, design), worn = { ...design, skins: { ...design.skins, [ID]: got.skin } };
  passes(got, design, `${design.id} ${from}`);
  return { skin: got.skin, me: { design: worn, look: lookFor(worn, ID) }, ours: { design, look: lookFor(design, from) } };
}
const OWN = [...DESIGNS.values()].flatMap(design => Object.entries(design.skins ?? {}).filter(([from, base]) => !SKINS[from] && base.label).map(([from, base]) => ({ design, from, base })));
const CHOICE = '#123456', TIMES = [0, 777, 2345];

test('started from each of our own skins: everything that skin has lies under it, and the check lets it through', () => {
  for (const [id, design] of DESIGNS) for (const [from, base] of Object.entries(design.skins ?? {})) {
    if (SKINS[from] || !base.label) continue;
    const got = fitSkin({ ...skinOn(inOurs(design, from)), from }, design);
    assert.deepEqual(got.again, [], `${id} ${from}`);
    // (Painted, it doesn't turn to other colors by itself any more: "edges".)
    const { label, ink, ...rest } = got.skin, { label: its, edges, ...all } = base, under = Object.keys(base.colors ?? {});
    assert.deepEqual([label, rest], ['Sunset', { colors: {}, ...all, ...(under.length && { under }) }], `${id} ${from}`);
    passes(got, design, `${id} ${from}`);
  }
});

test('started from each of our own skins: with nothing chosen it looks like that one, with every letter chosen like the choice, in every season and at any time', () => {
  for (const { design, from, base } of OWN) {
    const what = `${design.id} ${from}`, names = Object.keys({ ...design.body.palette, ...base.colors, arms: 1, legs: 1 }), seasons = design.winter ? ['spring', 'winter'] : ['spring'];
    const colors = (look, tag) => TIMES.map(now => look.color(tag, 3, -4, now));
    const shown = ({ design, look }) => [names.map(name => ['@', '@^', '@_', '@~', '@+'].map(role => colors(look, role + name))), look.color('E', 0, 0, 0), look.color('C', 0, 0, 0),
      look.eyes, look.wear, look.extra, look.fx, look.main, look.shares, fireOf({ design, look }), bloomOf({ design, look })];
    const same = startedFrom(design, from), all = startedFrom(design, from, Object.fromEntries(names.map(name => [name, CHOICE])));
    const { colors: _, label, edges, ...fields } = base;
    for (const [field, value] of Object.entries({ ...fields, ...(edges && { edges }) })) assert.deepEqual(same.skin[field], value, `${what}: ${field}`);
    for (const season of seasons) {
      assert.deepEqual(shown({ ...same.me, look: lookIn(same.me, season) }), shown({ ...same.ours, look: lookIn(same.ours, season) }), `${what}, ${season}`);
      for (const name of names.filter(name => all.skin.colors[name] === CHOICE)) assert.deepEqual(colors(lookIn(all.me, season), '@' + name).map(color => color.slice(0, 7)), TIMES.map(() => CHOICE), `${what}, ${season}: ${name}`);
    }
  }
});

test('on each of Persephone\'s skins a letter chosen and squares painted stay as they are in spring and winter, and the rest has that skin\'s season', () => {
  const design = DESIGNS.get('persephone');
  for (const [from, turns] of [['golden', true], ['proserpina', true], ['kore', false], ['winterqueen', false]]) {
    const { body, colors, winter } = design.skins[from], art = body.art.join('').replaceAll('.', ''), changes = letter => !turns || winter.colors[letter] !== undefined && winter.colors[letter] !== colors[letter];
    const often = [...new Set(art)].map(letter => [letter, art.split(letter).length - 1]), [[chosen], [whole], [one]] = [often.find(([letter, n]) => n > 2 && changes(letter)), often.find(([letter, n]) => n <= 2 && changes(letter)), often.findLast(([letter, n]) => n > 2 && changes(letter))];
    assert.equal(new Set([chosen, whole, one]).size, 3, from);
    // All squares of one letter painted in front, and the first one of another in every drawing.
    const first = rows => { const r = rows.findIndex(row => row.includes(one)); return r < 0 ? '' : `${rows[r].indexOf(one)},${r}`; };
    const { me, ours, skin } = startedFrom(design, from, { [chosen]: CHOICE }, (c, r, rows) => (`${c},${r}` === first(rows) ? 'b' : rows[r][c] === whole && rows.join() === body.art.join() ? 'a' : '.'));
    assert.deepEqual([skin.ink.plain, canTurn(me)], [{ [whole]: INKS.a }, turns], from);
    for (const season of turns ? ['spring', 'winter'] : ['spring']) {
      const look = lookIn(me, season), its = lookIn(ours, season), seen = new Set();
      for (const view of ['front', 'side']) for (const now of TIMES) {
        const { layers } = buildCompanion(look.design, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', eyeColors: look.eyes, outfit: { body: 'none', head: 'none' }, view, face: 1, ...shapesOf(design)[view === 'side' ? 'side' : 'normal'] }, now);
        for (const [c, r, tag, ink] of layers.flatMap(l => l.px || l.limb.px)) {
          const want = INKS[ink] ?? (tag === '@' + chosen ? CHOICE : tag === '@' + whole && ink === undefined ? INKS.a : colorOf(tag, c, r, now, its));
          assert.equal(colorOf(tag, c, r, now, look, ink), want, `${from}, ${season}, ${view}: ${tag} ${ink}`);
          seen.add(INKS[ink] ? ink : tag);
        }
      }
      for (const what of ['a', 'b', '@' + chosen]) assert.ok(seen.has(what), `${from}, ${season}: ${what} is drawn`);
      // (In a drawing without paint, on limbs and what she holds, the letter that was painted whole has that color.)
      assert.deepEqual([undefined, '.'].map(ink => look.color('@' + whole, 0, -5, 0, ink)), [INKS.a, its.color('@' + whole, 0, -5, 0)], `${from}, ${season}`);
    }
  }
});

test('eyes of a person\'s choice are not hidden by what the skin it was started from has for them', () => {
  const eyes = (id, from, colors) => { const { skin, me } = startedFrom(DESIGNS.get(id), from, colors); return { eyes: skin.eyes, wear: skin.wear, shut: me.look.color('E', 0, 0, 0) }; }, iris = '#abcdef';
  // An iris only that skin has; one our design has too is another part, with a name of its own.
  assert.deepEqual(eyes('easter-bunny', 'chocolate', { eye: CHOICE }).eyes, { iris: CHOICE, white: '#FFE89A' });
  assert.deepEqual(eyes('easter-bunny', 'chocolate', { eye: CHOICE, iris }).eyes, { iris, white: '#FFE89A' });
  assert.deepEqual(eyes('lag', 'dialup', { eye: CHOICE }).eyes, { iris: '#2F3A36' });
  // A pupil, open and shut; a body of that skin with eyes of another kind, two squares high.
  assert.deepEqual(eyes('lisp-alien', 'greenscreen', { eye: CHOICE }), { eyes: { white: '#D6FFE0', iris: CHOICE }, wear: undefined, shut: CHOICE });
  assert.deepEqual(eyes('lisp-alien', 'scheme', { eye: CHOICE }).eyes, { iris: CHOICE, glow: CHOICE });
  assert.deepEqual(eyes('lisp-alien', 'scheme', { iris }).eyes, { iris, glow: iris });
  // Sunglasses would cover them; for a color of shut eyes or of anything else they stay.
  for (const part of ['eye', 'iris', 'white']) assert.deepEqual([eyes('chrome', 'incognito', { [part]: CHOICE }).wear, eyes('santa', 'summer', { [part]: CHOICE }).wear], [{ head: 'fedora' }, undefined], part);
  for (const part of ['lid', 'R']) assert.deepEqual(eyes('chrome', 'incognito', { [part]: CHOICE }).wear, { head: 'fedora', glasses: true }, part);
});

test('a skin that turns to other colors by itself keeps them when one of those letters is chosen or painted', () => {
  const corner = DESIGNS.get('corner'), { edges } = corner.skins.phosphor, on = letter => (c, r, rows) => (rows[r][c] === letter ? 'a' : '.');
  assert.ok(edges.some(swap => swap.u) && !edges.some(swap => swap.B));
  for (const [colors, paint, kept] of [[{ B: CHOICE }, on('B'), edges], [{ u: CHOICE }, undefined, undefined], [{}, on('u'), undefined]]) assert.deepEqual(startedFrom(corner, 'phosphor', colors, paint).skin.edges, kept, JSON.stringify(colors));
});

test('Persephone\'s skins that are of one season stay in it, and those with winter colors have them', () => {
  const design = DESIGNS.get('persephone'), started = from => { const got = fitSkin({ ...skinOn(design), drawings: {}, from }, design); passes(got, design, from); return got.skin; };
  assert.deepEqual([started('kore').season, started('winterqueen').season], ['spring', 'winter']);
  for (const from of ['golden', 'proserpina']) assert.deepEqual([started(from).winter, started(from).season], [design.skins[from].winter, undefined]);
});

test('the skin it was started from is gone: ours lies under it, and it is to be looked at', () => {
  const skin = skinOn(small());
  for (const from of ['robe', 'red', 'constructor', 'my-aaaaaaaaaaaa']) {
    const got = fitSkin({ ...skin, from }, small({ skins: { red: { colors: { B: '#ff0000' } }, 'my-aaaaaaaaaaaa': { label: 'Mine', colors: {} } } }));
    assert.deepEqual([got.again, got.skin], [['from'], fitSkin(skin, small()).skin], from);
  }
});

// ---------- time ----------
// (Other programs only ever make it slower: one run in time is enough, of up to 20.)
// given: makes what a run gets, anew for each, as what was compared before is kept (carry.js).
function quickest(run, limit = 0, given = () => []) {
  let best = Infinity;
  for (let i = 0; i < 20 && best >= limit; i++) { const those = given(), start = performance.now(); run(...those); best = Math.min(best, performance.now() - start); }
  return best;
}
function inTime(limit, run, what, given) {
  const best = quickest(run, limit, given);
  assert.ok(best < limit, `${what}: ${best.toFixed(0)} ms, not in ${limit.toFixed(0)}`);
}
test('all of Medusa redrawn in under 200 ms', () => {
  const medusa = DESIGNS.get('medusa'), skin = skinOn(medusa);
  let n = 0;
  for (const change of [lower, rows => rows.map(row => row.replace(/[^.]/g, ch => (n++ % 20 ? ch : '.')))]) {
    const now = redrawn(medusa, change);
    inTime(200, () => fitSkin(skin, now), `${change}`);
  }
});

// (Some computers take six times as long as others, so it's measured by what one pair of drawings takes on this one. As many are
// compared as have 90,000 squares together; without that limit it's four times as long, and twice is too much here.)
test('the largest skins there can be: no more is compared than there is time for', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const letters of ['H', 'HEMB', 'HEMBAWF']) for (const [many, side] of [[43, 48], [160, 25]]) {
    const base = Array.from({ length: side }, () => Array.from({ length: side }, () => letters[Math.floor(random() * letters.length)]));
    const near = () => base.map(row => row.map(ch => (random() < 0.1 ? letters[Math.floor(random() * letters.length)] : ch)).join(''));
    const looks = n => ({ front: near(), side: near(), looks: Object.fromEntries(Array.from({ length: n - 2 }, (_, i) => [`look${i}`, near()])), sideLooks: {} });
    const pairs = 90000 / (side * side), one = quickest(matchOf, 0, () => [near(), near()]);
    inTime(2 * pairs * one + 20, fitSkin, `${letters.length} letters, ${many} of ${side}`, () => [skinOn(small(looks(many))), small(looks(Math.min(many, 128)))]);
  }
});
