// A person draws their companion and colors skins for it, in two windows, in any order: tried by somebody who knows only what is promised.
// A color of a skin is on the thing it was chosen for, or it waits until that is there again, and it's never on anything else. No save
// changes the drawing the editor has, and a skin stays as it was colored. What is in the files: letters-from-outside-files.test.mjs;
// orders by chance: letters-from-outside-chance.test.mjs.
import { quietly } from './lib/skin-hosts.mjs';               // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { designOf, ID, rowsOf } from './lib/drawn-skins.mjs';
import { drawing } from './lib/drawn-sources.mjs';
import { bareOf, begins, BELLY, BELT, BLUE, BODY, BUTTON, coloringIn, colors, drawingIn, fromBefore, goesInto, GREEN, HAT, inkOf, LEGS, letterAt, look, lookOf, MINT, moves, paints, picturesOf, PLUM, RED, SAND, savedIn, skinDrafts, skinIn, SKY, STARTS, WHITE } from './lib/letters-outside.mjs';
import { HOSTS, ok } from './lib/skins-outside.mjs';
import { readKept } from '../engine/made-file.js';
import { fitSkin } from '../engine/own-skin.js';
import { changeColor, hasRoomFor, mergeColors, paint, PAINT_LETTERS } from '../maker/source.js';

mock.timers.enable({ apis: ['setTimeout'] });
// Each in the preview and in the app, with a companion that was used and with one that never was (there is only its draft).
const each = (name, run) => { for (const kind of HOSTS) for (const isNew of [false, true]) test(`${name} (${kind}, ${isNew ? 'never used' : 'used'})`, () => quietly(() => run({ kind, isNew }))); };
const isOnce = (w, id) => { skinIn(w, id); assert.deepEqual(skinDrafts(w), [], 'nothing unfinished is left'); };

// How a thing goes and something new comes, so that the new one can get its letter: thing and fresh: their squares; own: the color that
// the new one has; under: what is seen where the thing was; back: until the thing is there again (null: it never is).
const WAYS = {
  'its belly becomes one with its body, and it gets a hat': { thing: BELLY, fresh: HAT, own: MINT, under: SKY, first() {}, goes: pen => pen.does(goesInto(BELLY, BODY)), comes: pen => pen.does(paints(HAT, MINT)), back(pen) { pen.undo(); pen.undo(); } },
  'its hat is undone, and it gets a belt': { thing: HAT, fresh: BELT, own: SAND, under: SKY, first: pen => pen.does(paints(HAT, MINT)), goes: pen => pen.undo(), comes: pen => pen.does(paints(BELT, SAND)), back: null },
};
const goesOn = (pen, way) => { way.goes(pen); way.comes(pen); };
// The skin on both of them: the thing isn't there, and the new one has its own color.
const isElsewhere = (w, id, { thing, fresh, own, under }, more = '') => assert.deepEqual(look(w, id, { thing, fresh }), { thing: under, fresh: own }, `the color waits${more}`);

// ---------- the drawing ----------
each('Skins come and go in another window, and every save has the drawing as the editor has it, to the letter', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) for (const [name, way] of Object.entries(WAYS)) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one);
    const isAsOpen = (when, how) => { const { source: saved } = savedIn(w, how); assert.deepEqual(bareOf(saved), bareOf(pen.now()), `${start}, ${name}: ${when}`); };
    if (way.first(pen)) await pen.save();
    const id = await colors(two, [[way.thing, RED]]);
    goesOn(pen, way);
    await pen.keep(); isAsOpen('kept', { draft: true });
    await pen.save(); isAsOpen('saved');
    await colors(two, [[way.fresh, BLUE]], { skin: id }); isAsOpen('the new thing is colored in the skin');
    await colors(two, [[BODY, GREEN]], { name: 'Moss' });
    pen.does(goesInto(way.fresh, BODY), paints(BUTTON, PLUM)); await pen.save(); isAsOpen('and another one comes in its place');
    pen.undo(); await pen.save(); isAsOpen('after an Undo');
    // Opened again it's that very drawing, too.
    assert.deepEqual(bareOf((await drawingIn(one)).now()), bareOf(pen.now()), `${start}, ${name}: opened again`);
  }
});

// ---------- a thing goes, and another one comes ----------
each('A skin is colored while the drawing is open, and there the thing goes and something new comes: the new one has its own color, and with the thing its color is back', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) for (const [name, way] of Object.entries(WAYS)) for (const first of ['skin', 'drawing']) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), what = `: ${start}, ${name}, first the ${first}`;
    if (way.first(pen)) await pen.save();
    const work = (await coloringIn(two)).color(way.thing, RED), uses = async () => { const { id, became } = ok(await work.use()); assert.deepEqual([id, became], [work.id, 'kept']); };
    if (first === 'skin') await uses();
    if (first === 'skin') assert.deepEqual(look(w, work.id, { thing: way.thing }), { thing: RED }, `it’s on the thing${what}`);
    goesOn(pen, way);
    await pen.save();
    if (first === 'drawing') await uses();
    isElsewhere(w, work.id, way, what);
    // Also in the editor, when it's opened again, and after the next save.
    const again = await drawingIn(one);
    assert.deepEqual(lookOf(designOf(again.now()), work.id, { thing: way.thing, fresh: way.fresh }), { thing: way.under, fresh: way.own }, `in the editor${what}`);
    again.does(paints(BUTTON, PLUM)); await again.save();
    isElsewhere(w, work.id, way, what);
    if (!way.back) continue;
    // (The first editor still has its steps.)
    again.undo(); await again.save();
    way.back(pen); await pen.save();
    assert.deepEqual(look(w, work.id, { thing: way.thing, fresh: way.fresh }), { thing: RED, fresh: SKY }, `the thing is back${what}`);
    pen.redo(); pen.redo(); await pen.save();
    isElsewhere(w, work.id, way, `, after Redo${what}`);
  }
});

each('A thing goes and something new is painted on its very squares before the next save: that has its own color', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), id = await colors(two, [[BELLY, RED]]), pen = await drawingIn(one);
  // (The skin was there before the drawing was opened, and one comes while it's open.)
  const late = await colors(two, [[BELLY, BLUE]], { name: 'Moss' });
  pen.does(goesInto(BELLY, BODY), paints(BELLY, PLUM)); await pen.save();
  assert.deepEqual([look(w, id, { BELLY }), look(w, late, { BELLY })], [{ BELLY: PLUM }, { BELLY: PLUM }]);
  pen.undo(); pen.undo(); await pen.save();
  assert.deepEqual([look(w, id, { BELLY }), look(w, late, { BELLY })], [{ BELLY: RED }, { BELLY: BLUE }]);
});

each('The same thing in another color, painted on, or in another place, is still the same thing', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]);
  pen.does(source => changeColor(source, letterAt(source, BELLY), PLUM)); await pen.save();
  assert.deepEqual(look(w, id, { BELLY }), { BELLY: RED });
  pen.does(paints(HAT, PLUM)); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: RED, HAT: RED }, 'painted on with its color');
  pen.does(source => paint(source, 'front', BELLY, SKY)); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: SKY, HAT: RED }, 'only where it is now');
  pen.does(source => changeColor(source, letterAt(source, HAT), SAND)); await pen.save();
  assert.deepEqual([look(w, id, { HAT }), look(w, 'original', { HAT })], [{ HAT: RED }, { HAT: SAND }]);
});

each('A thing is undone: with Redo its color is back, but what is painted then in the very same color is something new', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one);
  pen.does(paints(HAT, MINT)); await pen.save();
  const id = await colors(two, [[HAT, RED]]);
  pen.undo(); await pen.save();
  assert.deepEqual(look(w, id, { HAT }), { HAT: SKY });
  pen.redo(); await pen.save();
  assert.deepEqual(look(w, id, { HAT }), { HAT: RED });
  pen.undo(); pen.does(paints(HAT, MINT)); await pen.save();
  assert.deepEqual(look(w, id, { HAT }), { HAT: MINT });
});

each('Two colors become one: there the skin has its color for the second one, and after Undo both of its own', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED], [LEGS, BLUE]]), only = await colors(two, [[BELLY, GREEN]], { name: 'Moss' });
  pen.does(goesInto(BELLY, LEGS)); await pen.save();
  assert.deepEqual([look(w, id, { BELLY, LEGS }), look(w, only, { BELLY, LEGS })], [{ BELLY: BLUE, LEGS: BLUE }, { BELLY: '#1f78c2', LEGS: '#1f78c2' }]);
  pen.undo(); pen.does(goesInto(LEGS, BELLY)); await pen.save();
  assert.deepEqual([look(w, id, { BELLY, LEGS }), look(w, only, { BELLY, LEGS })], [{ BELLY: RED, LEGS: RED }, { BELLY: GREEN, LEGS: GREEN }]);
  pen.undo(); await pen.save();
  assert.deepEqual([look(w, id, { BELLY, LEGS }), look(w, only, { BELLY, LEGS })], [{ BELLY: RED, LEGS: BLUE }, { BELLY: GREEN, LEGS: '#1f78c2' }]);
});

each('One shade after the other is tried, each with a skin that colors it: a skin colors only its own', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), all = [];
  for (let n = 0; n < 10; n++) {
    const shade = `#c0ff${(16 + n).toString(16)}`, color = `#e0${(16 + n).toString(16)}24`;
    if (n) pen.undo();
    pen.does(paints(HAT, shade)); await pen.save();
    for (const { id } of all) assert.deepEqual(look(w, id, { HAT }), { HAT: shade }, `shade ${n + 1}, the skin for ${all.findIndex(is => is.id === id) + 1}`);
    all.push({ id: await colors(two, [[HAT, color]], { name: `Hat ${n}` }) });
    assert.deepEqual(look(w, all.at(-1).id, { HAT }), { HAT: color });
  }
});

each('Two skins know two things that had the same letter one after the other: each colors its own whenever that is there', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), belly = await colors(two, [[BELLY, RED]], { name: 'Belly' });
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  const hat = await colors(two, [[HAT, BLUE]], { name: 'Hat' }), both = () => [look(w, belly, { BELLY, HAT }), look(w, hat, { BELLY, HAT })];
  const withBelly = [{ BELLY: RED, HAT: SKY }, { BELLY: WHITE, HAT: SKY }], withHat = [{ BELLY: SKY, HAT: MINT }, { BELLY: SKY, HAT: BLUE }];
  assert.deepEqual(both(), withHat);
  for (let n = 0; n < 2; n++) {
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual(both(), withBelly);
    pen.redo(); pen.redo(); await pen.save();
    assert.deepEqual(both(), withHat);
  }
  // And one that was colored with the belly there again, beside a hat of its own.
  pen.undo(); pen.undo(); pen.does(paints(HAT, PLUM)); await pen.save();
  assert.deepEqual(both(), [{ BELLY: RED, HAT: PLUM }, { BELLY: WHITE, HAT: PLUM }]);
  const third = await colors(two, [[BELLY, GREEN], [HAT, SAND]], { name: 'Both' });
  assert.deepEqual([...both(), look(w, third, { BELLY, HAT })], [{ BELLY: RED, HAT: PLUM }, { BELLY: WHITE, HAT: PLUM }, { BELLY: GREEN, HAT: SAND }]);
});

each('The last square of a color goes, and something else gets that very color: what a skin has for the one is never on the other', async ({ kind, isNew }) => {
  const ERASED = { 'painted over': SKY, 'erased': null };
  const SAME = { 'by its color': source => changeColor(source, letterAt(source, HAT), WHITE), 'by making them one': (source, belly) => (source.colors[belly] ? mergeColors(source, letterAt(source, HAT), belly) : changeColor(source, letterAt(source, HAT), WHITE)) };
  for (const [start, source] of Object.entries(STARTS)) for (const [gone, over] of Object.entries(ERASED)) for (const [how, same] of Object.entries(SAME)) for (const isSaved of [false, true]) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), belly = letterAt(pen.now(), BELLY), why = `${start}, ${gone}, ${how}${isSaved ? ', saved in between' : ''}`;
    pen.does(paints(HAT, MINT)); await pen.save();
    const its = await colors(two, [[BELLY, RED]]), hats = await colors(two, [[HAT, BLUE]], { name: 'Moss' });
    pen.does(paints(BELLY, over));
    if (isSaved) await pen.save();
    pen.does(now => same(now, belly)); await pen.save();
    assert.deepEqual([look(w, 'original', { HAT }), look(w, its, { HAT })], [{ HAT: WHITE }, { HAT: WHITE }], why);
    // (The hat is still the hat, so its own color is on it, or it waits.)
    assert.ok([BLUE, WHITE].includes(look(w, hats, { HAT }).HAT), `${why}: ${look(w, hats, { HAT }).HAT}`);
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual([look(w, its, { BELLY, HAT }), look(w, hats, { BELLY, HAT })], [{ BELLY: RED, HAT: MINT }, { BELLY: WHITE, HAT: BLUE }], why);
  }
});

// ---------- as many colors as there can be ----------
// Each of the 64 colors has a square of its own, and the rest is the first one's. So something new can only have the letter of what goes.
const EDGE = 10, squareOf = n => [n % EDGE, Math.floor(n / EDGE)], shadeOf = n => `#${(0x203040 + n * 0x030201).toString(16)}`;
const FULL = { kind: 'noLegs', colors: Object.fromEntries([...PAINT_LETTERS].map((letter, n) => [letter, shadeOf(n)])) };
const fullFromBefore = () => drawing(Array.from({ length: EDGE }, (_, r) => Array.from({ length: EDGE }, (_, c) => PAINT_LETTERS[r * EDGE + c] ?? PAINT_LETTERS[0]).join('')), FULL);
const fullToday = () => Array.from({ length: 64 }, (_, n) => n).reduce((now, n) => paint(now, 'front', n ? [squareOf(n)] : Array.from({ length: EDGE * EDGE }, (_, at) => squareOf(at)), shadeOf(n)), { ...fullFromBefore(), colors: {}, front: { ...fullFromBefore().front, art: Array(EDGE).fill('.'.repeat(EDGE)) } });
each('All 64 colors are painted, one goes and another one comes: it has the only free letter, and not the color of a skin for what went', async ({ kind, isNew }) => {
  const THING = [squareOf(41)], FRESH = [squareOf(97)];
  for (const [start, source] of Object.entries({ 'from a file from before': fullFromBefore(), 'colored today': fullToday() })) {
    assert.equal(hasRoomFor(source, MINT), false);
    const { w, one, two } = await begins(kind, { source, isNew }), before = await colors(two, [[THING, RED]]), pen = await drawingIn(one), late = await colors(two, [[THING, BLUE]], { name: 'Moss' });
    pen.does(goesInto(THING, BODY), paints(FRESH, MINT)); await pen.save();
    const main = shadeOf(10);                                  // (BODY is the square of the eleventh)
    for (const id of [before, late]) assert.deepEqual(look(w, id, { THING, FRESH }), { THING: main, FRESH: MINT }, start);
    assert.deepEqual(bareOf(savedIn(w).source), bareOf(pen.now()), start);
    // One more is colored now, with all letters taken by what is there.
    const third = await colors(two, [[FRESH, GREEN]], { name: 'Third' });
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual([before, late, third].map(id => look(w, id, { THING })), [{ THING: RED }, { THING: BLUE }, { THING: shadeOf(41) }], start);
  }
});

// ---------- a coloring that isn't finished ----------
// A new skin, or changes of one that is kept. Each begins with its belly, and that goes.
const BEGUN = { 'a new skin': async () => ({}), 'changes of a kept one': async two => ({ skin: await colors(two, [[LEGS, GREEN]]) }) };
each('A coloring is left unfinished, the drawing is saved with something new in the place of a thing, and the coloring is opened again: the new one has its own color, there and in the companion', async ({ kind, isNew }) => {
  for (const [what, begun] of Object.entries(BEGUN)) for (const [start, source] of Object.entries(STARTS)) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), work = (await coloringIn(two, await begun(two))).color(BELLY, RED), why = `${what}, ${start}`;
    await work.keep();
    pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
    const again = await coloringIn(two, { skin: work.id });
    assert.deepEqual([again.from, again.look({ BELLY, HAT })], ['draft', { BELLY: SKY, HAT: MINT }], why);
    again.color(BUTTON, BLUE);                                 // (the body, by any of its squares)
    const { id, became } = ok(await again.use());
    assert.deepEqual([id, became], [work.id, 'kept'], why);
    isOnce(w, id);
    assert.deepEqual(look(w, id, { BODY, HAT }), { BODY: BLUE, HAT: MINT }, why);
    // With the belly its color may be back, or not: it was away while the skin was colored.
    pen.undo(); pen.undo(); await pen.save();
    const { BELLY: belly, HAT: hat } = look(w, id, { BELLY, HAT });
    assert.ok([RED, WHITE].includes(belly) && hat === BLUE, `${why}: ${belly}, ${hat}`);
  }
});

each('The menu’s picture of an unfinished skin has the new thing in its own color', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), work = (await coloringIn(two)).color(BELLY, RED);
  await work.keep();
  const pictured = () => { const [{ id, skin }] = two.skins.list(ID).drafts, design = designOf(bareOf(savedIn(w).source)); assert.equal(id, work.id); return lookOf({ ...design, skins: { [id]: fitSkin(skin, design).skin } }, id, { BELLY, HAT }); };
  assert.deepEqual(pictured(), { BELLY: RED, HAT: SKY });
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  assert.deepEqual(pictured(), { BELLY: SKY, HAT: MINT });
  pen.undo(); pen.undo(); await pen.save();
  assert.deepEqual(pictured(), { BELLY: RED, HAT: SKY });
});

each('A coloring is open while the drawing is saved, and then it’s used: it’s kept, there once, just as it was colored, and nothing unfinished is left', async ({ kind, isNew }) => {
  for (const [what, begun] of Object.entries(BEGUN)) for (const isKept of [false, true]) for (const [name, way] of Object.entries(WAYS)) {
    const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), why = `${what}, ${isKept ? 'with a draft' : 'open'}, ${name}`;
    if (way.first(pen)) await pen.save();
    const work = (await coloringIn(two, await begun(two))).color(way.thing, RED);
    if (isKept) await work.keep();
    goesOn(pen, way); await pen.save();
    work.color(LEGS, BLUE);
    if (isKept) await work.keep();
    const { id, became, refused } = await work.use();
    assert.deepEqual([id, became, refused], [work.id, 'kept', undefined], why);
    isOnce(w, id);
    assert.deepEqual(inkOf(skinIn(w, id)), inkOf(work.result()), why);
    assert.deepEqual(look(w, id, { thing: way.thing, fresh: way.fresh, LEGS }), { thing: way.under, fresh: way.own, LEGS: BLUE }, why);
    // The next step in the same editor, too.
    work.color(LEGS, GREEN); await work.keep();
    assert.equal(ok(await work.use()).became, 'kept', why);
    isOnce(w, id);
    if (!way.back) continue;
    way.back(pen); await pen.save();
    assert.deepEqual(look(w, id, { thing: way.thing, LEGS }), { thing: RED, LEGS: GREEN }, why);
  }
});

// ---------- a color waits, and something is done with its skin ----------
each('A skin gets another name while a color waits: nothing else of it changes, and the color is back with its thing', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]);
    pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
    const before = skinIn(w, id);
    ok(await two.skins.rename(ID, id, 'Moss'));
    const after = skinIn(w, id);
    assert.deepEqual([after.name, inkOf(after)], ['Moss', inkOf(before)], start);
    assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: SKY, HAT: MINT }, start);
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: RED, HAT: SKY }, start);
  }
});

each('The same in a drawing from before with a belt the skin doesn’t know: Undo brings belt and belly back, and the color is on the belly', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { source: fromBefore(), isNew }), id = await colors(two, [[BELLY, RED]]);
  // (The belt has no name, like all of the file: as if the app from before had painted it.)
  const { names, ...belted } = paint(savedIn(w).source, 'front', BELT, SAND), start = await drawingIn(one);
  start.does(() => belted); await start.save();
  const pen = await drawingIn(one);
  pen.does(goesInto(BELT, BODY), goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  ok(await two.skins.rename(ID, id, 'Moss'));
  assert.deepEqual(look(w, id, { BELLY, BELT, HAT }), { BELLY: SKY, BELT: SKY, HAT: MINT });
  for (const seen of [{ BELLY: SKY, BELT: SKY, HAT: SKY }, { BELLY: RED, BELT: SKY, HAT: SKY }, { BELLY: RED, BELT: SAND, HAT: SKY }]) { pen.undo(); await pen.save(); assert.deepEqual(look(w, id, { BELLY, BELT, HAT }), seen); }
  // Only the belt back, and the belly not.
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  ok(await two.skins.rename(ID, id, 'Fern'));
  assert.deepEqual(look(w, id, { BELLY, BELT, HAT }), { BELLY: SKY, BELT: SAND, HAT: MINT });
});

each('A skin is opened while a color waits and used again without a change: it stays what it was', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]);
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  const before = skinIn(w, id), work = await coloringIn(two, { skin: id });
  assert.deepEqual(work.look({ BELLY, HAT }), { BELLY: SKY, HAT: MINT });
  assert.equal(ok(await work.use()).became, 'kept');
  isOnce(w, id);
  assert.deepEqual(skinIn(w, id), before);
  pen.undo(); pen.undo(); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: RED, HAT: SKY });
});

each('A skin is colored again while a color waits: what is chosen then is on its thing, and the color that waited is on nothing else', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]);
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  await colors(two, [[HAT, BLUE]], { skin: id });
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: SKY, HAT: BLUE });
  pen.undo(); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: SKY, HAT: SKY });
  pen.undo(); await pen.save();
  const { BELLY: belly, HAT: hat } = look(w, id, { BELLY, HAT });
  assert.ok([RED, WHITE].includes(belly) && hat === SKY, `${belly}, ${hat}`);
  pen.redo(); pen.redo(); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT }), { BELLY: SKY, HAT: BLUE });
});

each('A color that waits is said, and no more once its thing is back', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]), said = () => savedIn(w).notes.find(note => note.id === id)?.colors ?? [];
  assert.deepEqual(said(), []);
  pen.does(goesInto(BELLY, BODY)); await pen.save();
  assert.equal(said().length, 1, 'nothing has its letter');
  pen.does(paints(HAT, MINT)); await pen.save();
  assert.equal(said().length, 1, 'something else has it');
  pen.undo(); pen.undo(); await pen.save();
  assert.deepEqual(said(), []);
});

// ---------- deleted, and back ----------
each('A skin is deleted, its thing goes and something new comes, and the skin comes back: as it was, and its color waits', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) for (const [name, way] of Object.entries(WAYS)) for (const how of ['Undo', 'the list', 'the list after a start']) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), why = `${start}, ${name}, with ${how}`;
    if (way.first(pen)) await pen.save();
    const id = await colors(two, [[way.thing, RED], [LEGS, GREEN]]), was = skinIn(w, id), { rev } = ok(await two.skins.remove(ID, id));
    goesOn(pen, way); await pen.save();
    if (how === 'Undo') ok(await two.skins.restore(ID, id, rev));
    else {
      const later = how === 'the list' ? two : await w.restart(), row = (await rowsOf(later)).find(one => one.id === id);
      assert.ok(row, `it’s in the list: ${why}`);
      ok(await later.drafts.restoreDeleted(row));
    }
    assert.deepEqual(skinIn(w, id), was, why);
    assert.deepEqual(look(w, id, { thing: way.thing, fresh: way.fresh, LEGS }), { thing: way.under, fresh: way.own, LEGS: GREEN }, why);
    if (!way.back || how === 'the list after a start') continue;
    way.back(pen); await pen.save();
    assert.deepEqual(look(w, id, { thing: way.thing, LEGS }), { thing: RED, LEGS: GREEN }, why);
  }
});

// ---------- closed and opened again, twice at once, handed on ----------
each('Everything is closed and opened again in between: what goes and comes after that is told apart all the same', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), first = await drawingIn(one);
    first.does(paints(HAT, MINT)); await first.save();
    const id = await colors(two, [[HAT, RED], [BELLY, BLUE]]), later = await w.restart(), pen = await drawingIn(later);
    assert.deepEqual(bareOf(pen.now()), bareOf(first.now()), start);
    pen.does(goesInto(HAT, BODY)); await pen.keep();
    const last = await w.restart(), end = await drawingIn(last);
    assert.deepEqual(bareOf(end.now()), bareOf(pen.now()), start);
    end.does(paints(BELT, SAND)); await end.save();
    assert.deepEqual(look(w, id, { HAT, BELT, BELLY }), { HAT: SKY, BELT: SAND, BELLY: BLUE }, start);
    assert.deepEqual(bareOf(savedIn(w).source), bareOf(end.now()), start);
    await colors(last, [[BELT, GREEN]], { skin: id });
    assert.deepEqual(look(w, id, { HAT, BELT, BELLY }), { HAT: SKY, BELT: GREEN, BELLY: BLUE }, start);
  }
});

each('Two editors are open on one drawing, and each paints something new: a skin for the one is no color for the other', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), mine = await drawingIn(one), theirs = await drawingIn(two);
  mine.does(paints(HAT, MINT)); await mine.save();
  const id = await colors(one, [[HAT, RED], [BELLY, BLUE]]);
  theirs.does(paints(BELT, SAND));
  const answer = ok(await two.drafts.use(ID, { design: designOf(theirs.now()), source: theirs.now(), name: 'Pebble' })), other = answer.id;
  assert.deepEqual(look(w, id, { HAT, BELT, BELLY }, { id: ID }), { HAT: RED, BELT: SKY, BELLY: BLUE });
  assert.deepEqual([answer.became, other === ID], ['as-new', false]);
  assert.deepEqual(bareOf(savedIn(w, { id: other }).source), bareOf(theirs.now()));
  for (const { id: skin } of savedIn(w, { id: other }).source.skins ?? []) assert.deepEqual(look(w, skin, { HAT, BELT, BELLY }, { id: other }), { HAT: SKY, BELT: SAND, BELLY: BLUE });
});

test('A companion that is handed on has its skins with it, and what goes and comes in the one is nothing to the other', () => quietly(async () => {
  const { w, one, two } = await begins('app'), id = await colors(two, [[BELLY, RED]]), text = w.made().get(ID), its = ok(await one.made.takeIn(text, { how: 'both' })).id;
  assert.notEqual(its, ID);
  const pen = await drawingIn(one, { id: its });
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  assert.deepEqual([look(w, id, { BELLY, HAT }, { id: its }), look(w, id, { BELLY, HAT })], [{ BELLY: SKY, HAT: MINT }, { BELLY: RED, HAT: SKY }]);
  assert.deepEqual(bareOf(readKept(w.made().get(ID), { source: true }).source), bareOf(readKept(text, { source: true }).source));
}));

// ---------- animations with colors of their own ----------
each('The belly goes and an animation comes with colors of its own: none of them has the skin’s color for the belly', async ({ kind, isNew }) => {
  for (const [start, source] of Object.entries(STARTS)) {
    const { w, one, two } = await begins(kind, { source: source(), isNew }), pen = await drawingIn(one), id = await colors(two, [[BELLY, RED]]);
    pen.does(goesInto(BELLY, BODY), moves('attack')); await pen.save();
    const { source: saved, design } = savedIn(w), pictures = picturesOf(design, saved, id), plain = picturesOf(design, saved, 'original');
    assert.ok(pictures.length > 40, 'its animation is in the companion');   // (it's one picture of the whole figure)
    assert.deepEqual(pictures, plain, start);
    assert.deepEqual(bareOf(saved), bareOf(pen.now()), start);
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual(look(w, id, { BELLY }), { BELLY: RED }, start);
    // With the belly there the pictures have it in the color of the skin, and their own colors as they are.
    pen.does(moves('attack')); await pen.save();
    const now = savedIn(w), seen = picturesOf(now.design, now.source, id), own = picturesOf(now.design, now.source, 'original');
    assert.deepEqual(seen, own.map(color => (color === WHITE ? RED : color)), start);
  }
});

each('An animation goes, and what is painted then gets a letter it had: it’s something new for every skin', async ({ kind, isNew }) => {
  const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one);
  pen.does(moves('attack')); await pen.save();
  const own = Object.keys(pen.now().colors).filter(letter => !['A', 'B', 'C', 'D'].includes(letter)), color = pen.now().colors[own[0]];
  // A color of the pictures is painted on the companion, too: that is one thing.
  pen.does(paints(HAT, color)); await pen.save();
  const id = await colors(two, [[HAT, RED]]);
  assert.deepEqual(look(w, id, { HAT }), { HAT: RED });
  pen.undo(); pen.undo(); pen.does(paints(BELT, SAND)); await pen.save();
  assert.deepEqual(look(w, id, { HAT, BELT }), { HAT: SKY, BELT: SAND });
  pen.does(paints(HAT, color)); await pen.save();
  assert.deepEqual(look(w, id, { HAT, BELT }), { HAT: color, BELT: SAND }, 'the same color, and something new');
});

// ---------- single pixels ----------
each('Pixels colored on the belly go with it, and are not on the hat that comes; with the belly they are back', async ({ kind, isNew }) => {
  for (const color of [null, RED]) {
    const { w, one, two } = await begins(kind, { isNew }), pen = await drawingIn(one), work = await coloringIn(two), DOTS = [BELLY[0]], REST = BELLY.slice(1);
    if (color) work.color(BELLY, color);
    assert.ok(work.it.paint('front', DOTS, GREEN));
    const { id } = ok(await work.use());
    assert.deepEqual(look(w, id, { DOTS, REST }), { DOTS: GREEN, REST: color ?? WHITE });
    pen.does(source => paint(source, 'front', BELLY, SKY), paints(HAT, MINT)); await pen.save();
    assert.deepEqual(look(w, id, { HAT }), { HAT: MINT });
    pen.undo(); pen.undo(); pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
    assert.deepEqual(look(w, id, { HAT }), { HAT: MINT });
    pen.undo(); pen.undo(); await pen.save();
    assert.deepEqual(look(w, id, { DOTS, REST }), { DOTS: GREEN, REST: color ?? WHITE });
  }
});
