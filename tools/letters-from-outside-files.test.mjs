// What the files of a companion somebody drew say about which thing is which, tried by somebody who knows only what is promised: a color gets
// a name that nothing else ever gets ("names" in a source), a skin notes the names of what it was colored on ("of"), and files from before
// that open and go on as they are. What a person sees of it: letters-from-outside.test.mjs. Changes by chance:
//   NAME_RUNS=3000 node --test tools/letters-from-outside-files.test.mjs        so many (NAME_START: the first one's number)
//   node tools/letters-from-outside-files.test.mjs 3000 5000                    the same: so many, from this number on
// An app from before, of any commit: EARLIER=<commit>, else that is left out.
import { quietly } from './lib/skin-hosts.mjs';               // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';
import { COLORS, designOf, ID, inLetters, NAME, small, sourceIn, tinted, twoColoredEyes } from './lib/drawn-skins.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import { bareOf, begins, BELLY, BELT, BLUE, BODY, bookOf, coloredToday, coloringIn, colors, drawingIn, fromBefore, goesInto, GREEN, HAT, inkOf, LEGS, letterAt, look, MINT, moves, namesAgainst, paints, PLUM, RED, SAND, savedIn, skinIn, SKY, WHITE } from './lib/letters-outside.mjs';
import { animated } from './lib/made-plays.mjs';
import { HOSTS, ok } from './lib/skins-outside.mjs';
import { readDraft, readKept, readTaken, writeDraft, writeMade, writeTaken } from '../engine/made-file.js';
import { cleanSource, same } from '../engine/made-source.js';
import { cleanOwnSkin, writeSkin } from '../engine/own-file.js';
import { build } from '../maker/plans/free.js';
import { addSkin, changeColor, createHistory, emptySource, fill, flip, keepPlay, lay, mergeColors, move, paint, PAINT_LETTERS, partColors, removePlay, replaceSkin, setPart, setSide, shift, withPartColors } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

mock.timers.enable({ apis: ['setTimeout'] });
const [, , MANY, FIRST] = process.argv, RUNS = Number(MANY ?? process.env.NAME_RUNS) || 60, START = Number(FIRST ?? process.env.NAME_START) || 0, STEPS = 60;
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').trim();
const pattern = /^[a-z0-9]{6}$/, nameOf = (source, squares) => source.names?.[letterAt(source, squares)];
const isWhole = source => { assert.ok(cleanSource(source), 'it can be read'); assert.deepEqual(cleanSource(source), source, 'it reads back the same'); };

// ---------- the names of colors ----------
test('A new color gets a name of its own, and keeps it while it’s painted on, changed and moved', () => {
  const first = paint(emptySource('legs', 8, 8), 'front', [[1, 1]], RED), name = nameOf(first, [[1, 1]]);
  assert.match(name ?? 'none', pattern);
  assert.deepEqual(Object.keys(first.names), Object.keys(first.colors));
  isWhole(first);
  const second = paint(first, 'front', [[2, 2]], BLUE), other = nameOf(second, [[2, 2]]);
  assert.match(other ?? 'none', pattern);
  assert.notEqual(other, name);
  for (const [what, next] of Object.entries({ 'painted on': paint(second, 'front', [[3, 3]], RED), 'another color': changeColor(second, letterAt(second, [[1, 1]]), GREEN), 'moved': shift(second, 'front', 2, 0), 'filled': fill(second, 'front', [5, 5], SAND) })) {
    assert.deepEqual([next.names[letterAt(first, [[1, 1]])], next.names[letterAt(second, [[2, 2]])]], [name, other], what);
    isWhole(next);
  }
  // Painted over and painted again while its color is still listed: the same thing.
  const gone = paint(second, 'front', [[1, 1]], BLUE);
  if (gone.colors[letterAt(first, [[1, 1]])]) assert.equal(nameOf(paint(gone, 'front', [[6, 6]], RED), [[6, 6]]), name);
});

test('An empty drawing has no names, nor an empty list of them', () => {
  assert.equal(Object.hasOwn(emptySource('legs', 8, 8), 'names'), false);
  const { source } = JSON.parse(read('./maker/saved-free-1.json'));
  assert.equal(Object.hasOwn(cleanSource({ ...source, names: {} }), 'names'), false);
});

test('A letter that is given again has another name, whichever way it became free: Undo, one color becomes another, an animation goes', () => {
  const start = coloredToday(), steps = createHistory(start), names = new Set(Object.values(start.names ?? {}));
  assert.equal(names.size, 4);
  const isNew = (source, squares, what) => { const name = nameOf(source, squares); assert.match(name ?? 'none', pattern, what); assert.ok(!names.has(name), what); names.add(name); };
  for (let n = 0; n < 5; n++) { steps.push(paint(start, 'front', HAT, `#c0ff${10 + n}`)); isNew(steps.now(), HAT, `try ${n}`); steps.undo(); }
  const merged = goesInto(BELLY, BODY)(start), hat = paint(merged, 'front', HAT, MINT);
  assert.equal(letterAt(hat, HAT), letterAt(start, BELLY), 'the hat has the letter the belly had');
  isNew(hat, HAT, 'after the belly went');
  const played = moves('attack')(start), only = Object.keys(played.colors).filter(letter => !start.colors[letter]);
  assert.ok(only.length > 0);
  for (const letter of only) assert.match(played.names?.[letter] ?? 'none', pattern, 'a color that only the pictures have');
  const stopped = removePlay(played, played.plays[0].id);
  assert.deepEqual(stopped.names, start.names);
  const after = paint(stopped, 'front', HAT, MINT);
  assert.ok(only.includes(letterAt(after, HAT)));
  assert.ok(!Object.values(played.names).includes(nameOf(after, HAT)), 'after an animation went');
  // And the other way round: an animation gets the letter of the belly.
  const given = keepPlay(merged, animated(merged, 'attack', 4)).source, letter = letterAt(start, BELLY);
  assert.ok(given.colors[letter], 'a picture has the letter the belly had');
  assert.notEqual(given.names[letter], start.names[letter]);
  for (const source of [hat, played, stopped, after, given]) isWhole(source);
});

test('Two colors become one: the first one’s name goes with it, and the second keeps its own', () => {
  const start = coloredToday(), [belly, body] = [letterAt(start, BELLY), letterAt(start, BODY)], next = mergeColors(start, belly, body);
  assert.equal(Object.keys(start.names ?? {}).length, 4);
  assert.deepEqual(next.names, Object.fromEntries(Object.entries(start.names).filter(([letter]) => letter !== belly)));
  assert.deepEqual(changeColor(start, belly, start.colors[body]).names, next.names, 'by giving it the color of the other one, too');
  isWhole(next);
});

test('A ready part and a pasted piece bring colors: what is new has a name, and what is here keeps its own', () => {
  const start = coloredToday(), hung = (letters => ({ how: 'added', parts: [{ at: [3, 5], art: letters }] }))(['Y', 'Z']);
  const { source: ready, part } = withPartColors(setPart({ ...start, kind: 'legs' }, 'front', 'hanging', { how: 'none' }), hung, { Y: PLUM, Z: COLORS[letterAt(small(), BELLY)] });
  assert.equal(part.parts[0].art[1], letterAt(start, BELLY));
  assert.match(ready.names?.[part.parts[0].art[0]] ?? 'none', pattern);
  assert.equal(nameOf(ready, BELLY), nameOf(start, BELLY));
  assert.deepEqual(partColors(ready, part), { [part.parts[0].art[0]]: PLUM, [part.parts[0].art[1]]: WHITE });
  isWhole(ready);
  const pasted = lay(start, 'front', { cells: [[0, 0, MINT], [1, 0, WHITE]] }, [2, 0]);
  assert.match(nameOf(pasted, [[2, 0]]) ?? 'none', pattern);
  assert.equal(nameOf(pasted, [[3, 0]]), nameOf(start, BELLY));
  isWhole(pasted);
});

// ---------- the files ----------
test('Names go through every file as they are, and nothing in it is unknown', () => {
  const source = moves('attack')(paint(coloredToday(), 'front', HAT, MINT)), design = designOf(source);
  assert.ok(source.names, 'it has names');
  const made = readKept(writeMade({ design: { ...design, id: ID }, source }), { id: ID, source: true }), draft = readDraft(writeDraft({ name: NAME, was: null, source }));
  assert.deepEqual([made.problem, made.locked, made.source], [undefined, false, source]);
  assert.deepEqual([draft.problem, !!draft.locked, draft.source], [undefined, false, source]);
  assert.equal(writeMade({ design: made.design, source: made.source }), writeMade({ design: { ...design, id: ID }, source }));
  // The design is what every app before this one runs: it has nothing of that.
  assert.equal(JSON.stringify(design).includes('names'), false);
});

test('A name that can’t be right is left out alone, and the file isn’t written over then', () => {
  const source = paint(small(), 'front', HAT, MINT), letter = letterAt(source, HAT), design = { ...designOf(source), id: ID };
  const withNames = names => cleanSource({ ...source, names });
  assert.deepEqual(withNames({ [letter]: 'abc123' })?.names, { [letter]: 'abc123' });
  const free = PAINT_LETTERS.at(-1);
  for (const [what, names] of Object.entries({ 'a letter without a color': { [free]: 'abc124' }, 'too long': { A: 'abc1234' }, 'too short': { A: 'abc12' }, 'capitals': { A: 'ABC123' }, 'a number': { A: 123456 }, 'a list': { A: ['abc123'] }, 'a sentence': { A: 'the hat' }, 'no letter': { legs: 'abc125' } })) {
    const got = withNames({ [letter]: 'abc123', ...names });
    assert.deepEqual(got.names, { [letter]: 'abc123' }, what);
    const { locked, problem } = readKept(writeMade({ design, source: { ...source, names: { [letter]: 'abc123', ...names } } }), { id: ID, source: true });
    assert.deepEqual([problem, locked], [undefined, true], what);
  }
  for (const names of ['abc123', 7, null, ['abc123']]) { const got = cleanSource({ ...source, names }); assert.ok(got); assert.equal(got.names, undefined); }
});

// ---------- what a skin notes ----------
test('A skin notes the names of what it was colored on, for the letters it has', () => quietly(async () => {
  for (const isNew of [false, true]) {
    const { w, one, two } = await begins('preview', { isNew }), { source } = savedIn(w), work = (await coloringIn(two)).color(BELLY, RED), skin = work.result();
    assert.ok(source.names, 'its colors have names');
    assert.deepEqual(skin.of, Object.fromEntries(Object.keys(skin.palette).filter(letter => source.names[letter]).map(letter => [letter, source.names[letter]])));
    assert.equal(skin.of[letterAt(source, BELLY)], source.names[letterAt(source, BELLY)]);
    ok(await work.use());
    assert.deepEqual(inkOf(skinIn(w, work.id)), inkOf(skin));
    // It notes them of the companion the person looked at, not of the file as it is when the skin is saved.
    const late = (await coloringIn(two, { name: 'Moss' })).color(BELLY, BLUE), pen = await drawingIn(one);
    pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
    ok(await late.use());
    // (Whether the hat has the belly's letter now or another one: that name isn't in the file any more.)
    const letter = letterAt(source, BELLY);
    assert.deepEqual([skinIn(w, late.id).of?.[letter], savedIn(w).source.names[letter] === source.names[letter]], [source.names[letter], false]);
  }
}));

test('On a companion without names a skin notes none, and with some of them just those', () => quietly(async () => {
  const { w, one, two } = await begins('preview', { source: fromBefore() }), first = await colors(two, [[BELLY, RED]]), pen = await drawingIn(one);
  assert.equal(Object.hasOwn(skinIn(w, first), 'of'), false);
  pen.does(paints(HAT, MINT)); await pen.save();
  const second = await colors(two, [[HAT, BLUE]], { name: 'Moss' }), { names } = savedIn(w).source;
  assert.deepEqual(Object.keys(names ?? {}), [letterAt(pen.now(), HAT)]);
  assert.deepEqual(skinIn(w, second).of, names);
}));

test('What a skin notes goes through every file, also that of a deleted one, and what can’t be right is left out', () => {
  const source = coloredToday(), skin = { ...tinted(small(), 7), of: { A: 'abc123', C: 'xyz789' } }, got = cleanOwnSkin(skin, { inFile: false });
  assert.deepEqual([got.left, got.skin], [false, skin]);
  for (const next of [addSkin(source, skin), replaceSkin(addSkin(source, tinted(small(), 8)), skin)]) {
    assert.deepEqual(next.skins, [skin]);
    isWhole(next);
    assert.deepEqual(readDraft(writeDraft({ name: NAME, was: null, source: next })).source, next);
  }
  assert.deepEqual(readTaken(writeTaken({ for: ID, skin, after: [], colors: {} }))?.skin, skin);
  for (const of of [{ A: 'ABC' }, { A: 5 }, { A: 'a'.repeat(5000) }, { A: { b: 'abc123' } }, 'abc123', 7, ['abc123']]) {
    const { skin: clean, left } = cleanOwnSkin({ ...skin, of }, { inFile: false });
    assert.equal(left, true, JSON.stringify(of).slice(0, 40));
    assert.deepEqual(clean.of ?? {}, {});
  }
});

test('Skins for a companion of ours have nothing of it, and their files stay as they are', () => {
  const skin = tinted(small(), 7), { of, ...rest } = skin;
  assert.equal(of, undefined, 'colored on a design without names');
  assert.equal(writeSkin({ for: 'bit', skin: rest }), writeSkin({ for: 'bit', skin }));
  assert.equal(readKept(writeSkin({ for: 'bit', skin })).locked, false);
});

// ---------- files from before ----------
// (Places on the companion. Its arms are cut out of its drawing there, so on the grid everything is two columns further on.)
const OLD = 'my-tinrobot0001', robotPlaces = { BODY: [[1, 3]], MOUTH: [[4, 6], [5, 6], [6, 6], [7, 6]], CHEST: [[3, 9], [4, 9]], TOP: [[8, 2], [9, 2]] }, onGrid = Object.fromEntries(Object.entries(robotPlaces).map(([name, squares]) => [name, squares.map(([c, r]) => [c + 2, r])]));
async function robot(kind) {
  const { w, one } = await begins(kind, { source: null }), text = read('./maker/saved-free-1.json');
  assert.ok((await one.made.takeIn(text)).id);
  return { w, one, two: await w.open(), text };
}
for (const kind of HOSTS) test(`A companion from before opens, is colored, drawn on, closed and opened again, and only what is new has a name (${kind})`, () => quietly(async () => {
  const { w, one, two, text } = await robot(kind), its = { id: OLD }, { MOUTH, CHEST, TOP } = robotPlaces, places = { MOUTH, CHEST, TOP };
  const { source: was } = JSON.parse(text);
  assert.equal(w.made().get(OLD), text, 'it’s kept as it came');
  const pen = await drawingIn(one, its);
  assert.deepEqual(pen.now(), was);
  const id = await colors(two, [[places.CHEST, RED], [places.MOUTH, BLUE]], its);
  assert.deepEqual([savedIn(w, its).source.names, savedIn(w, its).source.skins[0].of], [undefined, undefined]);
  assert.deepEqual(look(w, id, places, its), { MOUTH: BLUE, CHEST: RED, TOP: was.colors.R });
  pen.does(paints(onGrid.TOP, MINT)); await use(one, pen);
  const { source } = savedIn(w, its), letter = letterAt(source, onGrid.TOP);
  assert.deepEqual(bareOf(source), bareOf(pen.now()));
  assert.deepEqual(Object.keys(source.names ?? {}), [letter]);
  assert.deepEqual(look(w, id, places, its), { MOUTH: BLUE, CHEST: RED, TOP: MINT });
  pen.does(goesInto(onGrid.CHEST, onGrid.BODY)); await use(one, pen);
  assert.deepEqual(look(w, id, places, its), { MOUTH: BLUE, CHEST: was.colors.R, TOP: MINT });
  const later = await w.restart(), again = await drawingIn(later, its);
  assert.deepEqual(bareOf(again.now()), bareOf(pen.now()));
  again.does(source => changeColor(source, letterAt(source, onGrid.MOUTH), GREEN)); await use(later, again);
  assert.deepEqual(look(w, id, places, its), { MOUTH: BLUE, CHEST: was.colors.R, TOP: MINT });
  pen.undo(); pen.undo();
  again.does(() => ({ ...pen.now(), skins: again.now().skins })); await use(later, again);
  assert.deepEqual(look(w, id, places, its), { MOUTH: BLUE, CHEST: RED, TOP: was.colors.R });
}));
// (Its name stays its own.)
const use = async (window, pen) => { const { id, became, refused } = await window.drafts.use(OLD, { design: designOf(pen.now(), 'Tin'), source: pen.now(), name: 'Tin' }); assert.deepEqual([id, became, refused], [OLD, 'kept', undefined]); };

for (const kind of HOSTS) test(`Companions from before are only looked at: their files stay as they are, to the letter (${kind})`, () => quietly(async () => {
  const { w, one, two } = await robot(kind), player = read('./skin/saved-1.json'), { id } = await one.made.takeIn(player);
  assert.equal(id, 'my-courier00001');
  const before = new Map(w.made());
  for (const window of [one, two]) { ok(await window.drafts.open(OLD)); window.skins.list(OLD); window.skins.list(id); }
  const later = await w.restart();
  ok(await later.drafts.open(OLD));
  await later.drafts.flush();
  assert.deepEqual([w.made(), w.drafts().size], [before, 0]);
  assert.deepEqual([w.made().get(OLD), w.made().get(id)], [read('./maker/saved-free-1.json'), player]);
  for (const text of [read('./maker/saved-free-1.json'), read('./maker/saved-free-2.json'), player]) assert.deepEqual([readKept(text, { source: true }).locked, readKept(text).problem], [false, undefined]);
}));

for (const kind of HOSTS) for (const isNew of [false, true]) test(`A skin from before is on its thing as long as that is there, and what then gets its letter has its own color (${kind}, ${isNew ? 'never used' : 'used'})`, () => quietly(async () => {
  const id = 'my-000000000001', DARK = '#102030', source = addSkin(fromBefore(), tinted(fromBefore(), 0x102030, id, { does(it) { it.choose(letterAt(small(), BELLY), RED); it.choose(letterAt(small(), LEGS), BLUE); } }));
  const { w, one } = await begins(kind, { source, isNew }), pen = await drawingIn(one);
  assert.deepEqual(look(w, id, { BELLY, LEGS }), { BELLY: RED, LEGS: BLUE });
  pen.does(goesInto(BELLY, BODY), paints(HAT, MINT)); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, HAT, LEGS }), { BELLY: DARK, HAT: MINT, LEGS: BLUE });   // (its body has another color in this skin, too)
  assert.deepEqual([skinIn(w, id), bareOf(savedIn(w).source)], [source.skins[0], bareOf(pen.now())]);
  pen.undo(); pen.undo(); await pen.save();
  assert.deepEqual(look(w, id, { BELLY, LEGS }), { BELLY: RED, LEGS: BLUE });
}));

test('An app from before runs a companion with names, and never writes over it', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js']) : null;
  if (!app) return t.skip('that version isn’t here');
  try {
    const source = paint(coloredToday(), 'front', HAT, MINT), text = writeMade({ design: { ...designOf(source), id: ID }, source }), { readKept: before } = await app.load('engine/made-file.js');
    assert.ok(source.names, 'it has names');
    const { design, locked, problem } = before(text, { id: ID, source: true });
    assert.deepEqual([problem, locked, design], [undefined, true, readKept(text, { id: ID }).design]);
  } finally { await app.close(); }
});

// ---------- by chance ----------
// Somebody draws, by chance, with everything that brings a color or takes one: the names say the same as a book that is kept here of
// what was done, in every step and after every Undo, and each of them can be read back.
function byChance(seed) {
  const random = randomFrom(seedOf(`names of colors ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const isOld = chance(0.4), isFull = chance(0.3), book = bookOf(), wrong = namesAgainst(book), trail = [];
  const shade = () => `#${whole(0x100000, 0xffffff).toString(16)}`, had = Object.values(COLORS), color = () => { if (chance(0.3)) return one(had); had.push(shade()); return had.at(-1); };
  let start = chance(0.3) ? twoColoredEyes() : isOld ? fromBefore() : coloredToday();
  if (isFull) start = cleanSource({ ...start, colors: { ...start.colors, ...Object.fromEntries([...PAINT_LETTERS].filter(letter => !start.colors[letter]).slice(0, whole(50, 60)).map(letter => [letter, shade()])) } });
  const steps = createHistory(book.begins(start)), view = source => (source.side?.from === 'drawn' && chance(0.4) ? 'side' : 'front'), square = () => [whole(0, 7), whole(0, 5)], squares = () => Array.from({ length: whole(1, 4) }, square);
  let n = 0;
  const DOES = {
    paint: now => paint(now, view(now), squares(), chance(0.1) ? null : color()), fill: now => fill(now, view(now), square(), color()),
    recolor: now => changeColor(now, one(Object.keys(now.colors)), color()), merge: now => mergeColors(now, one(Object.keys(now.colors)), one(Object.keys(now.colors))),
    paste: now => lay(now, view(now), { cells: Array.from({ length: whole(1, 5) }, (_, i) => [i % 3, Math.floor(i / 3), color()]) }, square()) ?? now,
    part(now) {
      const got = withPartColors(now, { how: 'added', parts: [{ at: square(), art: ['YZ', 'Z.'] }] }, { Y: color(), Z: color() });
      return got ? setPart(got.source, 'front', 'hanging', got.part) : now;
    },
    noPart: now => setPart(now, 'front', 'hanging', { how: 'none' }), side: now => setSide(now, { from: one(['drawn', 'front']) }), flip: now => flip(now, view(now), [0, 0, 7, 5]), move: now => move(now, view(now), [0, 0, 3, 3], whole(-1, 2), 0),
    animate(now) {
      if (!build(now).design) return now;
      const { plays = [] } = now, old = plays.length && chance(0.4) ? one(plays) : null, as = old?.as ?? one(['sleep', 'attack', 'walk', 'idle']);
      if (!old && plays.length > 3) return now;
      const it = animated({ ...now, plays: plays.filter(play => play !== old) }, as, ++n, { ...(old && { id: old.id }), squares: whole(1, 3) });
      return it ? keepPlay(now, it).source : now;
    },
    stop: now => (now.plays?.length ? removePlay(now, one(now.plays).id) : now),
  };
  for (let step = 0; step < STEPS; step++) {
    const what = one(['paint', 'paint', 'paint', 'fill', 'recolor', 'merge', 'merge', 'paste', 'part', 'noPart', 'side', 'flip', 'move', 'animate', 'stop', 'undo', 'undo', 'redo']);
    trail.push(what);
    if (DOES[what]) { const was = steps.now(), next = DOES[what](was); if (next !== was) steps.push(book.after(was, next, { recolors: what === 'recolor' || what === 'merge' })); } else for (let i = whole(1, 3); i; i--) steps[what]();
    const why = wrong(steps.now()) ?? (same(cleanSource(steps.now()), steps.now()) ? null : 'it can’t be read back as it is');
    if (why) return `drawing ${seed} (NAME_START=${seed} NAME_RUNS=1${isOld ? ', from before' : ''}${isFull ? ', nearly all colors listed' : ''}): ${why}\nafter ${trail.join(', ')}`;
  }
  return null;
}
test(`${RUNS} drawings by chance, from number ${START}: what is the same thing has the same name, and what is new a new one`, () => {
  const wrong = [];
  for (let seed = START; seed < START + RUNS; seed++) { const why = byChance(seed); if (why) wrong.push(why); }
  // (What is wrong in each of them in one line, and the steps of the first.)
  assert.equal(wrong.length, 0, `${wrong.length} of ${RUNS}:\n${wrong.slice(0, 20).map(why => why.split('\n')[0]).join('\n')}\nThe first is ${wrong[0]}`);
});
