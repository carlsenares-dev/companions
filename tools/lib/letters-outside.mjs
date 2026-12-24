// Somebody draws a companion of their own and colors skins for it, and what they see of that, for tests that know only what is promised
// of it (letters-from-outside*.test.mjs): a color of a skin is on the thing it was chosen for, or it waits, and is on nothing else.
// Colors are read from the design that is built, as the engine shows it, and a color is chosen by a square, not by its letter.
//
//   const { w, one, two } = await begins('app', { isNew });    // two windows, and in both of them the companion
//   const pen = await drawingIn(one);                          // its drawing, open in the editor: pen.does(paints(HAT, '#c0ffee')), pen.undo() …
//   await pen.save();                                          // "Use it", or for one that was never used: it's kept
//   const work = await coloringIn(two);                        // a skin, open in its editor: work.color(BELLY, RED)
//   ok(await work.use());
//   look(w, work.id, { BELLY, HAT })                           // { BELLY: '#e01b24', HAT: '#c0ffee' }
import assert from 'node:assert/strict';
import { ok, seenIn, settle, withAnimation, worldWith } from './skins-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import { A, B, C, COLORS, D, designOf, ID, NAME, ROWS, small, sourceIn } from './drawn-skins.mjs';
import { marked, NONE } from './drawn-sources.mjs';
import { readDraft, readKept } from '../../engine/made-file.js';
import { openColoring } from '../../maker/coloring.js';
import { build } from '../../maker/plans/free.js';
import { createHistory, emptySource, mergeColors, paint, setPart } from '../../maker/source.js';

// ---------- the companion ----------
// Places of small() (drawn-skins.mjs) in columns and rows. Of the hat, the belt and the button nothing is there at first: it's all body.
export const BODY = [[0, 1]], BELLY = [[3, 3], [4, 3], [3, 4], [4, 4]], LEGS = [[1, 6], [2, 6], [5, 6], [6, 6], [1, 7], [2, 7], [5, 7], [6, 7]], HAT = [[2, 0], [3, 0], [4, 0]], BELT = [[2, 5], [3, 5], [4, 5], [5, 5]], BUTTON = [[7, 1]];
export const WHITE = COLORS[C], SKY = COLORS[A], RED = '#e01b24', BLUE = '#1c39bb', GREEN = '#2e8b57', MINT = '#c0ffee', PLUM = '#8e4585', SAND = '#c2b280';
export const letterAt = (source, [[c, r]]) => source.front.art[r][c];
// The same drawing twice: from a file from before a color had a name, and colored today, square by square.
export const fromBefore = () => small();
export function coloredToday() {
  const of = ch => ROWS.flatMap((row, r) => [...row].flatMap((is, c) => (is === ch ? [[c, r]] : [])));
  const all = [A, B, C, D].reduce((now, ch) => paint(now, 'front', of(ch), COLORS[ch]), emptySource('legs', 8, 8)), { eyes, legs } = small().front;
  return Object.entries({ eyes, legs, arms: NONE, hanging: NONE }).reduce((now, [part, value]) => setPart(now, 'front', part, value), all);
}
export const STARTS = { 'from a file from before': fromBefore, 'colored today': coloredToday };

// source: how it is at first. isNew: it was never used, so there is only its draft.
export async function begins(kind, { source = coloredToday(), isNew = false } = {}) {
  const { w, one } = await worldWith(kind, source, { isNew }), two = await w.open();
  await settle();
  return { w, one, two };
}

// ---------- its drawing ----------
export const paints = (squares, color) => source => paint(source, 'front', squares, color);
export const goesInto = (squares, others) => source => mergeColors(source, letterAt(source, squares), letterAt(source, others));   // (one color becomes another one)
export const moves = as => source => withAnimation(source, as, 3);
export async function drawingIn(window, { id = ID } = {}) {
  const opened = ok(await window.drafts.open(id)), steps = createHistory(opened.source), { made, drafts } = window;
  return {
    from: opened.from, now: steps.now, undo: steps.undo, redo: steps.redo,
    does(...changes) { for (const change of changes) { const was = steps.now(); steps.push(change(was)); assert.notEqual(steps.now(), was, 'there is something to undo'); } return steps.now(); },
    async keep() { const asked = drafts.keep(id, steps.now(), NAME); await drafts.flush(); assert.equal(ok(await asked).became, 'kept'); },
    async use() { assert.deepEqual(await drafts.use(id, { design: designOf(steps.now()), source: steps.now(), name: NAME }), { id, became: 'kept' }); },
    save() { return made.drawing(id) ? this.use() : this.keep(); },
  };
}
// Its file: the source of the companion, or of the draft of one that was never used, and what is built of it. Whatever was saved can be
// read whole, and nothing in it is unknown.
export function savedIn(w, { id = ID, draft = !w.made().has(id) } = {}) {
  if (draft) {
    const { problem, locked, source } = readDraft(w.drafts().get(id));
    assert.deepEqual([problem, !!locked], [undefined, false], 'the draft can be read whole');
    const { design, skins: notes = [] } = build(source, { name: NAME });
    return { source, design, notes };
  }
  const { problem, locked, source, design } = readKept(w.made().get(id), { id, source: true });
  assert.deepEqual([problem, locked], [undefined, false], 'the file can be read whole');
  return { source, design, notes: build(source, { name: NAME }).skins ?? [] };
}
// A source without the skins in it: the drawing alone.
export const bareOf = ({ skins, ...drawn }) => drawn;

// ---------- its skins ----------
// Of each place the color that is seen there: one color, or all there are when it isn't one.
// (Its legs are cut out of its body, and are one drawing for both.)
const colorsAt = ({ front, leg = [] }, places) => Object.fromEntries(Object.entries(places).map(([name, squares]) => [name, [...new Set(squares.flatMap(([c, r]) => front[r]?.split(' ')[c] ?? leg.join(' ').split(' ')))].join(' and ')]));
export const lookOf = (design, skin, places) => colorsAt(seenIn(design, skin), places);
export const look = (w, skin, places, how) => lookOf(savedIn(w, how).design, skin, places);
export async function coloringIn(window, { skin, name = 'Sunset', id = ID } = {}) {
  const { id: its, from, editor } = ok(await window.skins.open(id, skin ? { skin } : {})), it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id: its, name });
  const letters = ([c, r]) => { const all = Object.fromEntries(it.drawings().map(one => [one.key, one.on])); return all.front[r]?.[c] ?? all.leg[0][0]; };
  return {
    id: its, from, it, result: () => it.result(),
    design: () => ({ ...editor.design, skins: { [its]: it.worn() } }),
    color([square], color) { assert.ok(it.choose(letters(square), color), 'there is something to color'); return this; },
    look(places) { return lookOf(this.design(), its, places); },
    async keep() { const asked = window.skins.keep(id, its, it.result(), editor.name || name); await window.skins.flush(); return ok(await asked); },
    use: () => window.skins.use(id, its, { skin: it.result(), name: editor.name || name }),
  };
}
// All of it at once: this skin gets these colors, [[place, color], …], and is used. Resolves to its id.
export async function colors(window, chosen, how) {
  const work = await coloringIn(window, how);
  for (const [squares, color] of chosen) work.color(squares, color);
  const { id, became } = ok(await work.use());
  assert.deepEqual([id, became], [work.id, 'kept']);
  return id;
}
// The color of every pixel in the pictures of its animations that isn't an eye, in this skin, one picture after the other.
export function picturesOf(design, { plays = [] }, skin) {
  const seen = seenIn(design, skin);
  return plays.flatMap(({ id, view, pictures }) => pictures.flatMap(({ art }, i) => {
    const rows = seen[`${view}.${id}-${i}`];
    return (rows ?? []).flatMap((row, r) => row.split(' ').filter((color, c) => color !== '.' && art[r][c] !== D));
  }));
}
// The drafts of skins there are.
export const skinDrafts = w => [...w.drafts().values()].map(text => readDraft(text)).filter(({ kind }) => kind === 'skin');
// What there is of a skin beside its id and its name.
export const inkOf = ({ id, name, ...rest }) => rest;
export const skinIn = (w, id) => { const all = (sourceIn(w).skins ?? []).filter(one => one.id === id); assert.equal(all.length, 1, 'the skin is there once'); return all[0]; };
export const lettersIn = ({ palette, colors: chosen, drawings }) => new Set([...Object.keys(palette), ...Object.keys(chosen), ...Object.values(drawings).flatMap(({ on }) => on.join('').replaceAll('.', '').split(''))].filter(name => name.length === 1));

// ---------- which thing is which ----------
// What a person calls one thing, whatever letter it has: all that was painted in one color, and in that color it gets when it's changed as a
// whole. This is kept here by what was done, step by step, and nothing is asked of the names in the file. A color that is listed and that
// nothing is painted in is no thing: painted in again it's the one it was, but what else gets that very color stays itself, or is
// something new (`was`: what it was before, whose color of a skin may be on it), and is never what was erased.
//   book.begins(source)                        a drawing nobody knows anything of yet
//   book.after(was, next, { recolors })        next came of was. recolors: by another color for a thing, or by making two of them one
//   book.opened(source, from)                  the same drawing, read from a file: each thing is where it was
//   book.thing(source, letter)                 { n, color, isReal, was }, the same object for the same thing. isReal: it was painted once
const sameColor = (a, b) => a.toLowerCase() === b.toLowerCase();
export const squaresIn = ({ front, side, plays = [] }) => [front.art, side?.art ?? [], ...plays.flatMap(({ pictures }) => pictures.map(({ art }) => art))].flatMap(art => [...art.join('')]);
// Every letter that something is painted in: squares, pictures, and the parts beside the drawing (their art, or a color they have: "@C").
const NOT_PAINTED = new Set(['colors', 'names', 'skins', 'follows', 'picks']);
export function paintedIn(source, found = new Set()) {
  const look = value => { if (typeof value === 'string') { if (value[0] === '@' && !value.endsWith('main')) found.add(value.at(-1)); } else if (value && typeof value === 'object') for (const [key, one] of Object.entries(value)) if (/^(art|artR|sideArt)$/.test(key)) for (const ch of [one].flat(Infinity).join('')) found.add(ch); else if (!NOT_PAINTED.has(key)) look(one); };
  look(source);
  return found;
}
export function bookOf() {
  const things = new WeakMap(), of = source => { if (!things.has(source)) throw new Error('nobody knows this drawing'); return things.get(source); };
  let count = 0;
  function put(source, which) {
    if (things.has(source)) return source;
    const its = Object.fromEntries(Object.entries(source.colors).map(([letter, color]) => [letter, which(letter, color) ?? { n: ++count, color, isReal: false }]));
    for (const letter of paintedIn(source)) if (its[letter]) its[letter].isReal = true;
    things.set(source, its);
    return source;
  }
  // What was painted before where this letter is now, and what isn't there any more (something that only a part had).
  function before(was, next, letter) {
    const there = squaresIn(was), left = [...paintedIn(was)].filter(ch => !Object.hasOwn(next.colors, ch)), all = new Set([...squaresIn(next).flatMap((ch, i) => (ch === letter ? [there[i]] : [])), ...left].map(ch => of(was)[ch]).filter(Boolean));
    return [...new Set([...all].flatMap(one => [one, ...one.was ?? []]))];
  }
  return {
    begins: source => put(source, () => null),
    after(was, next, { recolors = false } = {}) {
      const there = paintedIn(was), now = paintedIn(next);
      return put(next, (letter, color) => {
        if (!Object.hasOwn(was.colors, letter)) return null;
        if (recolors && !there.has(letter) && now.has(letter)) return { n: ++count, color, isReal: true, was: before(was, next, letter) };
        return recolors || sameColor(was.colors[letter], color) ? of(was)[letter] : null;
      });
    },
    // (By its squares, then by its letters, then by its colors: that holds also where a file has other letters than the editor.)
    opened(source, from) {
      const there = squaresIn(from), byPlace = new Map(squaresIn(source).map((letter, i) => [letter, there[i]])), its = of(from);
      return put(source, (letter, color) => its[byPlace.get(letter)] ?? (from.colors[letter] && sameColor(from.colors[letter], color) ? its[letter] : its[Object.keys(from.colors).find(one => sameColor(from.colors[one], color))]));
    },
    thing: (source, letter) => of(source)[letter],
  };
}
// Whether the names say the same as such a book, over all the drawings it's asked about: a thing has one letter and one name as long as there
// is anything of it, and what is new has a name or a letter that nothing had. Gives what is wrong, or null.
export function namesAgainst(book) {
  const called = new Map(), all = new Map();
  return source => {
    const { colors, names = {} } = source, extra = Object.keys(names).filter(letter => !Object.hasOwn(colors, letter));
    if (extra.length) return `${extra} has a name and no color`;
    if (source.names && !Object.keys(names).length) return 'an empty list of names';
    for (const letter of Object.keys(colors)) {
      const thing = book.thing(source, letter), its = `${letter} ${names[letter] ?? 'without a name'}`;
      if (names[letter] !== undefined && !/^[a-z0-9]{6}$/.test(names[letter])) return `${letter} is called ${names[letter]}`;
      if (!thing.isReal) continue;                             // (listed, and never painted: nobody can have colored it)
      if (called.has(its) && called.get(its) !== thing) return thing.was ? `${its} (${colors[letter]}) is ${thing.was.map(one => one.color).join(' and ')} now, which got the color of ${called.get(its).color}, and nothing was painted in that any more` : `${its} (${colors[letter]}) is something new, and was ${called.get(its).color} before`;
      if (all.has(thing) && all.get(thing) !== its) return `${all.get(thing)} (${thing.color}) is ${its} now`;
      called.set(its, thing); all.set(thing, its);
    }
    return null;
  };
}
