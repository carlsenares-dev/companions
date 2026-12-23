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
import { cleanDesign } from '../engine/design-check.js';
import { LOOK_GROUPS } from '../engine/look-groups-data.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { drawingOf, keyShown } from '../engine/ink.js';
import { colorOf } from '../engine/pixels.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { SKINS, lookFor } from '../engine/skins.js';

const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
const DESIGNS = new Map(read('index.json').map(id => [id, read(`${id}/design.json`)]));
const ID = 'my-k3v9x0qpl2aa', INKS = { a: '#ff5fa2', b: '#ffe08a', c: '#101418' };

// ---------- a companion's drawings, painted ----------
const viewsOf = body => (body.kind === 'art' ? [['front', body], ['side', body.side], ['left', body.side?.left]].filter(([, part]) => part) : []);
const keysOf = body => viewsOf(body).flatMap(([view, part]) => [...(part.art ? [view] : []),
  ...Object.entries(part.variants ?? {}).filter(([, look]) => look.art).map(([look]) => `${view}.${look}`), ...Object.keys(part.sized ?? {}).map(size => `${view}@${size}`)]);
const artOf = (body, key) => drawingOf(body, key).map(row => row.replaceAll(' ', '.'));
const gridOf = (rows, inkAt) => rows.map((row, r) => [...row].map((ch, c) => (ch === '.' ? '.' : inkAt(c, r, rows))).join(''));
const PAINTS = {
  'a stripe': (c, r, { length }) => (r === Math.round(length * 0.6) || r === Math.round(length * 0.6) + 1 ? 'a' : '.'),
  spots: (c, r) => (r % 5 < 2 && (c + 3 * Math.floor(r / 5)) % 6 < 2 ? 'b' : '.'),
  'nearly everything': (c, r) => (c % 7 === 3 ? '.' : r % 9 === 4 ? 'c' : 'a'),
};
// The skin somebody made on that design; more: drawings that are otherwise ({ key: { ink } or { plain } or null }).
function skinOn(design, paint = PAINTS.spots, more = {}) {
  const drawings = Object.fromEntries(keysOf(design.body).map(key => { const on = artOf(design.body, key); return [key, { on, ink: gridOf(on, paint) }]; }));
  for (const [key, value] of Object.entries(more)) if (value) drawings[key] = { on: drawings[key].on, ...value }; else delete drawings[key];
  const got = cleanOwnSkin({ id: ID, name: 'Sunset', palette: { ...design.body.palette }, colors: {}, inks: INKS, drawings });
  assert.ok(got && !got.left, design.id);
  return got.skin;
}
const inksOf = skin => Object.fromEntries(Object.entries(skin.drawings).filter(([, { ink }]) => ink).map(([key, { ink }]) => [key, ink]));
// Laid into its design it passes the check as it is.
function passes({ skin }, design, what = design.id) {
  const { design: out, notes } = cleanDesign({ ...design, skins: { ...design.skins, [ID]: skin } }, { made: false });
  assert.deepEqual(notes, [], what);
  assert.deepEqual(out.skins[ID], skin, what);
}
// A copy of a design in which every drawing went through `change(rows, key)`.
function redrawn(design, change) {
  const copy = structuredClone(design);
  for (const key of keysOf(copy.body)) {
    const [, view, look, size] = /^(\w+)(?:\.([^@]+)|@(.+))?$/.exec(key), part = view === 'front' ? copy.body : view === 'side' ? copy.body.side : copy.body.side.left;
    const drawing = look ? part.variants[look] : size ? part.sized[size] : part;
    drawing.art = change(artOf(design.body, key), key);
  }
  return copy;
}

// ---------- every companion ----------
for (const [name, paint] of Object.entries(PAINTS)) test(`every companion as it was painted (${name})`, () => {
  for (const [id, design] of DESIGNS) {
    const skin = skinOn(design, paint), before = JSON.stringify([skin, design]), got = fitSkin(skin, design);
    assert.deepEqual(got.again, [], id);
    assert.equal(got.skin.label, 'Sunset');
    if (design.body.kind === 'art') assert.deepEqual(got.skin.ink.drawings, inksOf(skin), id); else assert.equal(got.skin.ink, undefined);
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
    if (design.body.kind !== 'art') continue;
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
  const ids = [...DESIGNS.keys()].filter(id => DESIGNS.get(id).body.kind === 'art');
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
  const apart = fitSkin(skin, small({ looks: { shut: SHUT, wide: other(WIDE) }, body: { cycle: { variants: ['shut', 'wide'], every: 200 } } }));
  assert.deepEqual([apart.again, painted(apart)], [['front.wide'], ['front', 'side', 'side.shut']]);
  const held = fitSkin(skin, small({ looks: { shut: SHUT, wide: swap(WIDE, 0, '..MFMFMF..') }, body: { cycle: { variants: ['', 'wide'], every: 200 } } }));
  assert.ok(painted(held).includes('front.wide'));
});

test('an idle animation never switches between painted and plain: one step where nothing lands leaves its view plain', () => {
  const cycle = { variants: ['', 'shut', 'wide'], every: 200 }, was = small({ body: { cycle } }), skin = skinOn(was, belt), sides = ['side', 'side.shut'], idle = looks => small({ looks, body: { cycle } });
  assert.deepEqual(painted(fitSkin(skin, was)), ALL);
  // (Drawn anew in front, the paint of the side goes with the front's.)
  assert.deepEqual(painted(fitSkin(skin, idle({ shut: SHUT, wide: other(WIDE) }))), []);
  // Also a new step nobody has colored, but not one the person left plain, nor one without paint.
  const renamed = small({ looks: { shut: SHUT, other: other(WIDE) }, body: { cycle: { ...cycle, variants: ['', 'shut', 'other'] } } });
  assert.deepEqual(painted(fitSkin(skin, renamed)), []);
  assert.deepEqual(painted(fitSkin(skinOn(was, belt, { 'front.wide': { plain: true } }), was)), ['front', 'front.shut', ...sides]);
  assert.deepEqual(painted(fitSkin(skinOn(was, belt, { 'front.wide': { ink: WIDE.map(row => '.'.repeat(row.length)) } }), was)), ALL);
  // Steps that are all looks of their own, most of the paint in one of them.
  const tiny = ['HH', 'HH'], named = shut => small({ looks: { shut, wide: WIDE }, body: { cycle: { variants: ['wide', 'shut'], every: 200 } } }), of = named(tiny);
  assert.deepEqual(painted(fitSkin(skinOn(of, belt), of)), ALL);
  assert.deepEqual(painted(fitSkin(skinOn(of, belt), named(['MM', 'MM']))), []);
  // In the side view it's only that one.
  const turned = small({ sideLooks: { shut: other(SIDE) }, body: { cycle: { variants: ['', 'shut'], every: 200 } } });
  assert.deepEqual(painted(fitSkin(skin, turned)), ['front', 'front.shut', 'front.wide']);
});

test('nor in any other companion: drawings that are missing, drawn anew, of a size, under a look, unpainted or left plain', () => {
  let seed = 11;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, maybe = share => random() < share, any = list => list[Math.floor(random() * list.length)];
  const ways = [FRONT, SHUT, WIDE, lower(FRONT), ['HH', 'HH']], drawing = () => any([...ways, ...ways, other(FRONT), other(WIDE), ['MM', 'MM']]);
  const companion = has => {
    const design = small({ front: any(ways.slice(0, 3)), looks: {}, sideLooks: {} }), { body } = design, looks = () => Object.fromEntries(['one', 'two', 'over'].filter(() => maybe(0.6)).map(look => [look, { art: drawing() }]));
    body.variants = looks(); body.side = { eyes: [], ...(maybe(0.7) && { art: any(ways) }), variants: looks() };
    if (has.left) body.side.left = { ...(maybe(0.7) && { art: any(ways) }), variants: looks() };
    if (has.sized) for (const part of [body, body.side]) if (part.art && maybe(0.7)) part.sized = { '5x2': { art: drawing() } };
    body.cycle = has.cycle;
    return design;
  };
  let flashing = 0, whole = 0;
  for (let i = 0; i < 1500; i++) {
    const has = { left: maybe(0.4), sized: maybe(0.4), cycle: { variants: any([['', 'one'], ['one', 'two'], ['', 'one', 'two']]), every: 200, ...(maybe(0.4) && { under: ['over'] }) } }, was = companion(has), now = companion(has);
    // (Mostly as it was, so that there is paint at all.)
    for (const key of keysOf(now.body)) if (maybe(0.7) && drawingOf(was.body, key)) { const [, view, look, size] = /^(\w+?)(?:\.(.+)|@(.+))?$/.exec(key), part = { front: now.body, side: now.body.side, left: now.body.side.left }[view]; (look ? part.variants[look] : size ? part.sized[size] : part).art = drawingOf(was.body, key); }
    const skin = skinOn(was, belt, Object.fromEntries(keysOf(was.body).filter(() => maybe(0.15)).map(key => [key, maybe(0.5) ? { plain: true } : { ink: drawingOf(was.body, key).map(row => '.'.repeat(row.length)) }]))), got = fitSkin(skin, now).skin?.ink.drawings;
    if (!got) continue;
    for (const view of ['front', 'side', 'left']) {
      const keys = [...new Set(has.cycle.variants.flatMap(look => [keyShown(now.body, view, look), ...(look || !drawingOf(now.body, `${view}@5x2`) ? [] : [`${view}@5x2`])]))].filter(key => !skin.drawings[key]?.plain);
      if (keys.some(key => got[key]) && keys.some(key => !got[key])) flashing++; else if (keys.every(key => got[key])) whole++;
    }
  }
  assert.equal(flashing, 0);
  assert.ok(whole > 300, `only ${whole} have their paint`);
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

test('Clawd has no drawing: its colors only', () => {
  const clawd = DESIGNS.get('clawd'), skin = { ...skinOn(clawd), colors: { body: '#112233', iris: '#ffffff', arms: '#00ff00' } }, got = fitSkin(skin, clawd);
  assert.deepEqual(got, { skin: { label: 'Sunset', colors: { body: '#112233' }, eyes: { iris: '#ffffff' } }, again: [] });
  assert.equal(lookFor({ ...clawd, skins: { [ID]: got.skin } }, ID).color('@body', 0, 0, 0), '#112233');
  // (The check of a design doesn't know "body" as a color of a skin yet, so only the rest goes through it.)
  passes({ skin: { ...got.skin, colors: {} } }, clawd);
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

// ---------- started from one of the companion's own skins ----------
// The skin that comes out for a person's on one of ours: `colors` chosen, `paint` on its drawings. me: somebody
// who wears it, ours: somebody in ours.
function startedFrom(design, from, colors = {}, paint = () => '.') {
  const base = design.skins[from], body = { ...design.body, ...base.body, side: { ...design.body.side, ...base.body?.side } };
  const got = fitSkin({ ...skinOn({ ...design, body }, paint), colors, from }, design), worn = { ...design, skins: { ...design.skins, [ID]: got.skin } };
  passes(got, design, `${design.id} ${from}`);
  return { skin: got.skin, me: { design: worn, look: lookFor(worn, ID) }, ours: { design, look: lookFor(design, from) } };
}
const OWN = [...DESIGNS.values()].flatMap(design => Object.entries(design.skins ?? {}).filter(([from, base]) => !SKINS[from] && base.label).map(([from, base]) => ({ design, from, base })));
const CHOICE = '#123456', TIMES = [0, 777, 2345];

test('started from each of our own skins: everything that skin has lies under it, and the check lets it through', () => {
  for (const [id, design] of DESIGNS) for (const [from, base] of Object.entries(design.skins ?? {})) {
    if (SKINS[from] || !base.label) continue;
    const got = fitSkin({ ...skinOn({ ...design, body: { ...design.body, ...base.body, side: { ...design.body.side, ...base.body?.side } } }), from }, design);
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
function inTime(limit, run, what) {
  let best = Infinity;
  for (let i = 0; i < 20 && best >= limit; i++) { const start = performance.now(); run(); best = Math.min(best, performance.now() - start); }
  assert.ok(best < limit, `${what}: ${best.toFixed(0)} ms`);
}
test('all of Medusa redrawn in under 200 ms', () => {
  const medusa = DESIGNS.get('medusa'), skin = skinOn(medusa);
  let n = 0;
  for (const change of [lower, rows => rows.map(row => row.replace(/[^.]/g, ch => (n++ % 20 ? ch : '.')))]) {
    const now = redrawn(medusa, change);
    inTime(200, () => fitSkin(skin, now), `${change}`);
  }
});

test('the largest skins there can be in under 500 ms', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const letters of ['H', 'HEMB', 'HEMBAWF']) for (const [many, side] of [[43, 48], [160, 25]]) {
    const base = Array.from({ length: side }, () => Array.from({ length: side }, () => letters[Math.floor(random() * letters.length)]));
    const near = () => base.map(row => row.map(ch => (random() < 0.1 ? letters[Math.floor(random() * letters.length)] : ch)).join(''));
    const looks = n => ({ front: near(), side: near(), looks: Object.fromEntries(Array.from({ length: n - 2 }, (_, i) => [`look${i}`, near()])), sideLooks: {} });
    const skin = skinOn(small(looks(many))), now = small(looks(Math.min(many, 128)));
    inTime(500, () => fitSkin(skin, now), `${letters.length} letters, ${many} of ${side}`);
  }
});
