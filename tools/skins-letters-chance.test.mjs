// A drawing that stays open in the editor, and the skins of its companion, which come and go in another window meanwhile, by chance:
// letters become free in the drawing (two colors become one, one is painted over, an animation goes, Undo) and new things get them,
// while skins are colored on what is in the file, changed, renamed, deleted and brought back. Some colorings are left unfinished or stay
// open while the drawing is saved, and are used after that. The test keeps a book of its own of which thing each letter is, and it's exact:
//   - a drawing is kept just as the editor has it, and can be read back as it is
//   - every square has the color that was chosen for its thing in that skin, or its own when none was. Nothing else passes
//   - what is chosen for something that isn't there waits, and the build step says so. It counts again when that is back
//   - a color has the same name as long as it's the same thing, and something new has a name that nothing had before
//   - a coloring that is used is that skin: once in the file, and nothing unfinished is left
// Some of these companions have no names for their colors at the start, as files of before there were any, some have eyes in two colors,
// whose halves the build step gives letters of its own, some have nearly all 64 colors listed or all of them on the body, some use a
// color again that something else had, and some have the app closed in between.
//   node --test tools/skins-letters-chance.test.mjs                        some sequences: seconds
//   LETTER_RUNS=3000 node --test tools/skins-letters-chance.test.mjs       so many (LETTER_START: the first one's number)
//   node tools/skins-letters-chance.test.mjs 1000 3000                     the same without settings: 1,000 from number 3,000
import { quietly, world } from './lib/skin-hosts.mjs';        // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { squareColor } from '../engine/drawings.js';
import { readDraft } from '../engine/made-file.js';
import { lookFor } from '../engine/skins.js';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { begun, changeColor, cleanSource, createHistory, keepPlay, mergeColors, paint, PAINT_LETTERS, removePlay } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { lettersPainted, marked } from './lib/drawn-sources.mjs';
import { A, B, C, D, designOf, hex, ID, NAME, put, ROWS, rowsOf, small, sourceIn, tinted, twoColoredEyes } from './lib/drawn-skins.mjs';
import { animated } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';

const [runs, first] = process.argv.slice(2), RUNS = Number(runs ?? process.env.LETTER_RUNS) || 100, START = Number(first ?? process.env.LETTER_START) || 0, STEPS = 45;
mock.timers.enable({ apis: ['setTimeout'] });                 // (nothing is tried again by itself)
const same = (a, b) => a.toLowerCase() === b.toLowerCase(), drawnOf = ({ skins, ...drawn }) => drawn;
const NOTHING = { saves: 0, squares: 0, on: 0, waits: 0, others: 0, back: 0, later: 0, laterWaits: 0, renamed: 0, renamedWaits: 0, full: 0, nameless: 0, nothing: 0 };
const more = (from, to) => Object.fromEntries([...PAINT_LETTERS].slice(from, to).map((ch, i) => [ch, hex(0x700000 + i)]));
// All 64 colors are on its body: eight rows more above it.
const full = () => small([...Array.from({ length: 8 }, (_, r) => PAINT_LETTERS.slice(4 + 8 * r, 12 + 8 * r).padEnd(8, A)), ...ROWS], { colors: { ...small().colors, ...more(4, 64) }, legs: marked([1, 14, 2, 15], [5, 14, 6, 15]), eyes: marked([1, 10, 1, 10], [6, 10, 6, 10]) });

async function byChance(seed, seen, { crowded = false } = {}) {
  const random = randomFrom(seedOf(`letters of an open drawing ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const isNew = chance(0.5), w = world(one(['preview', 'app'])), trail = [];
  // What is special about this companion (chosen apart, so that it says which sequence this is and not how it goes on).
  const kind = randomFrom(seedOf(`the companion of ${seed}`)), hasHalves = kind() < 0.35, isCrowded = kind() < 0.2 || crowded, again = kind() < 0.4 ? 0.3 : 0, isClosed = kind() < 0.25, isNameless = kind() < 0.5, isFull = !hasHalves && !isCrowded && kind() < 0.25;
  const special = [hasHalves && 'eyes in two colors', isCrowded && 'nearly all colors listed', isFull && 'all colors on the body', again && 'colors used again', isClosed && 'closed in between', isNameless && 'no names at the start'].filter(Boolean);
  const start = (it => { const all = isCrowded ? cleanSource({ ...it, colors: { ...it.colors, ...more(4, 62) } }) : it; return isNameless ? all : begun(all); })(hasHalves ? twoColoredEyes() : isFull ? full() : small());
  const isEye = ch => ch === D || (hasHalves && ch === C);
  if (isFull) seen.full++;
  if (isNameless) seen.nameless++;

  // ---------- the book ----------
  // A thing is what somebody painted in one color, whatever color it gets: { n }.
  let count = 0;
  const things = new WeakMap(), given = new Set();             // a source in the editor -> its letters -> their things; all names there were
  // The drawing after a change. recolors: that change gives colors that are there others, so each letter is what it was. (Not one that
  // nothing was painted in, when something that is there has it now: that is no thing any more.)
  function after(now, next, recolors = false) {
    if (things.has(next)) return next;
    const were = things.get(now), its = {}, was = lettersPainted(now), is = lettersPainted(next);
    for (const [ch, color] of Object.entries(next.colors)) {
      const isIt = !!were[ch] && (recolors ? was.has(ch) || !is.has(ch) : same(now.colors[ch], color)), name = next.names?.[ch];
      its[ch] = isIt ? were[ch] : { n: ++count };
      if (isIt) assert.equal(name, now.names?.[ch], `${ch} is the same thing and has another name`);
      else { assert.ok(name && !given.has(name), `${ch} is something new, and its name is ${name}`); given.add(name); }
    }
    things.set(next, its);
    return next;
  }
  // Of each file with the drawing, the letters of today: { letter: thing }. And of each color somebody chose the thing it is for.
  const inFile = new Map(), chosen = new Map(), waiting = new Set(), goneSkins = [];
  let mine = await w.open(), other, steps, pending = null, colors = 0, n = 0;   // pending: a coloring that isn't used yet, { id, it, isKept }
  const newColor = () => hex(0x100000 + 0x101 * ++colors), had = Object.values(start.colors).slice(0, 4);
  const paintColor = () => { if (again && chance(again)) return one(had); had.push(newColor()); return had.at(-1); };

  const draft = () => readDraft(w.drafts().get(ID)).source, home = () => (w.made().has(ID) ? 'made' : 'drafts'), files = () => [...(w.made().has(ID) ? [['made', sourceIn(w)]] : []), ...(w.drafts().has(ID) && inFile.has('drafts') ? [['drafts', draft()]] : [])];
  // Every skin in that file, as the build step makes it.
  function check(where, file) {
    const its = inFile.get(where), { design, skins: notes = [] } = build(file, { name: NAME }), { art, palette } = design.body;
    for (const skin of file.skins ?? []) {
      assert.ok(!/[\u0200-\u023f]/.test(JSON.stringify(skin)), 'a skin is kept in the letters it was colored in');
      const chose = Object.entries(skin.colors).filter(([key]) => key.length === 1), its_ = new Map(chose.map(([, value]) => [chosen.get(value), value])), note = notes.find(({ id }) => id === skin.id);
      assert.ok(!its_.has(undefined) && design.skins[skin.id], 'each color is in the book, and the skin is worn');
      const me = { design, look: lookFor(design, skin.id) };
      art.forEach((row, r) => [...row].forEach((ch, c) => {
        if (!its[ch] || isEye(ch)) return;
        const value = its_.get(its[ch]), color = squareColor(me, 'front', c, r, 0);
        if (!same(color, value ?? file.colors[ch])) throw new Error(`${where}: ${ch} at ${c},${r} is the thing ${its[ch].n} (${file.colors[ch]}, ${value ?? 'no color'} in ${skin.name}) and is ${color}`);
        seen.squares++;
      }));
      for (const [key, value] of chose) {
        const isOn = its[key] === chosen.get(value) && Object.hasOwn(palette, key), at = `${where} ${skin.id} ${value}`;
        assert.equal(!!note?.colors.includes(key), !isOn, `${where}: ${value} for ${key} in ${skin.name} ${isOn ? 'counts' : 'waits'}`);
        if (isOn) { seen.on++; if (waiting.delete(at)) seen.back++; } else { seen.waits++; waiting.add(at); if (its[key] && its[key] !== chosen.get(value)) seen.others++; }
      }
    }
  }
  const isWaiting = id => sourceIn(w).skins.some(skin => skin.id === id && Object.entries(skin.colors).some(([key, value]) => inFile.get(home())[key] && inFile.get(home())[key] !== chosen.get(value)));
  function saved(where, file, source, skins) {
    assert.deepEqual(drawnOf(file), drawnOf(source), 'the drawing is kept just as the editor has it');
    assert.deepEqual([cleanSource(file), file.skins], [file, skins], 'it can be read back, and no skin has changed');
    inFile.set(where, things.get(source));
    seen.saves++;
  }

  // ---------- what somebody does ----------
  const FREE = [0, 1, 3, 5].flatMap(r => Array.from({ length: 8 }, (_, c) => [c, r])), own = source => Object.keys(source.colors).filter(ch => ch !== A && ch !== D), bodily = source => [...new Set(source.front.art.join(''))].filter(ch => ch !== '.' && !isEye(ch));
  const DRAWS = {
    paint: now => after(now, paint(now, 'front', Array.from({ length: whole(1, 4) }, () => one(FREE)), chance(0.85) ? paintColor() : one(own(now).map(ch => now.colors[ch])))),
    recolor: now => after(now, changeColor(now, one(hasHalves ? Object.keys(now.colors).filter(ch => ch !== A) : own(now)), paintColor()), true),
    // (As the editor does it: two become one where something is painted in both, else it's another color for the first.)
    merge: now => { const [from, into] = [one(own(now)), one(Object.keys(now.colors))]; return after(now, lettersPainted(now).has(into) ? mergeColors(now, from, into) : changeColor(now, from, now.colors[into]), true); },
    cover: now => { const ch = one(bodily(now).filter(it => it !== A && it !== B)); return ch ? after(now, paint(now, 'front', now.front.art.flatMap((row, r) => [...row].flatMap((it, c) => (it === ch ? [[c, r]] : []))), now.colors[A])) : now; },
    animate: now => { if (now.plays?.length > 1) return now; const it = animated(now, one(['sleep', 'attack']), ++n, { squares: 2 }); return it && !now.plays?.some(({ as }) => as === it.play.as) ? after(now, keepPlay(now, it).source) : now; },
    stop: now => (now.plays ? after(now, removePlay(now, one(now.plays).id)) : now),
  };
  const skinsNow = () => sourceIn(w).skins ?? [], idle = () => skinsNow().filter(({ id }) => id !== pending?.id);
  // A coloring in the other window, on what is in the file. skin: the one to go on with, null for a new one.
  async function opens(skin) {
    const { id, editor, refused } = await other.skins.open(ID, skin ? { skin } : {});
    assert.equal(refused, undefined);
    return { id, it: openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id, name: `Skin ${++n}` }) };
  }
  function chooses(it) {
    const its = inFile.get(home());
    for (let i = whole(1, 2); i; i--) { const ch = one(bodily(sourceIn(w))), color = newColor(); it.choose(ch, color); chosen.set(color, its[ch]); }
  }
  // (What was colored can be only under the halves of an eye, which have letters of their own: nothing has changed then, and the editor has
  // nothing to use.)
  function isNothing(it) {
    const { problem } = it.result();
    if (problem) { assert.deepEqual([problem, hasHalves], ['unchanged', true]); seen.nothing++; }
    return !!problem;
  }
  async function uses(id, it) {
    const result = it.result(), { became, refused } = await other.skins.use(ID, id, { skin: result, name: result.name });
    assert.deepEqual([became, refused], ['kept', undefined], 'it is that skin');
    assert.equal(skinsNow().filter(one => one.id === id).length, 1, 'it is there once');
    assert.deepEqual(other.skins.unfinished().filter(one => one.kind === 'companion-skin' && one.id !== pending?.id), [], 'nothing unfinished is left');
  }
  const DOES = {
    ...Object.fromEntries(Object.entries(DRAWS).map(([name, does]) => [name, () => { const next = does(steps.now()); if (build(next, { name: NAME }).design) steps.push(next); }])),
    undo: () => { for (let i = whole(1, 3); i; i--) steps.undo(); },
    redo: () => { for (let i = whole(1, 3); i; i--) steps.redo(); },
    async keep() {
      const source = steps.now(), { skins } = sourceIn(w), answer = mine.drafts.keep(ID, source, NAME);
      await mine.drafts.flush();
      assert.deepEqual(await answer, { id: ID, became: 'kept', rev: (await answer).rev });
      if (w.drafts().has(ID)) saved('drafts', draft(), source, skins);
    },
    async use() {
      const source = steps.now(), { skins } = sourceIn(w), { id, became, refused } = await mine.drafts.use(ID, { source, design: designOf(source), name: NAME });
      assert.deepEqual([id, became, refused], [ID, 'kept', undefined]);
      saved('made', sourceIn(w), source, skins);
      inFile.delete('drafts');
    },
    async color() {
      const all = idle(), skin = skinsNow().length > 3 || (all.length && chance(0.4)) ? one(all)?.id : null;
      if (skin === undefined) return;
      const { id, it } = await opens(skin);
      chooses(it);
      if (!isNothing(it)) await uses(id, it);
    },
    // One that is left as it is: unfinished in the file of its draft, or only in the editor, which stays open.
    async begin() {
      if (pending) return;
      const all = idle(), skin = skinsNow().length > 3 || (all.length && chance(0.6)) ? one(all).id : null, { id, it } = await opens(skin), isKept = chance(0.5);
      chooses(it);
      if (isNothing(it)) return;
      if (isKept) { const kept = other.skins.keep(ID, id, it.result(), it.result().name); await other.skins.flush(); assert.equal((await kept).became, 'kept'); }
      pending = { id, it, isKept, on: inFile.get(home()) };
    },
    // Something that a skin has a color for goes, something new gets its letter, and that is saved where the skins are.
    async swap() {
      const now = steps.now(), its = things.get(now), skins = pending ? [pending.it.result()] : skinsNow(), colored = new Set(skins.flatMap(({ colors }) => Object.values(colors)).map(value => chosen.get(value)));
      const ch = one(own(now).filter(it => !isEye(it) && colored.has(its[it])));
      if (!ch) return;
      const merged = after(now, mergeColors(now, ch, A), true), next = after(merged, paint(merged, 'front', [one(FREE), one(FREE)], newColor()));
      if (!build(next, { name: NAME }).design) return;
      steps.push(next);
      await DOES[home() === 'made' ? 'use' : 'keep']();
    },
    // Used after whatever came in between: from the editor that was open all the time, or opened again.
    async finish() {
      if (!pending) return;
      const { id, it, isKept, on } = pending, now = inFile.get(home());
      seen.later++;
      if (Object.keys(it.result().colors).some(ch => now[ch] && now[ch] !== on[ch])) seen.laterWaits++;
      if (isKept && (!it.isOpen || chance(0.6))) {
        const next = await opens(id);
        if (chance(0.5)) chooses(next.it);
        await uses(id, next.it);
      } else await uses(id, it);
      pending = null;
    },
    async rename() {
      if (!skinsNow().length) return;
      const { id } = one(skinsNow()), before = skinsNow(), name = `Called ${++n}`;
      seen.renamed++;
      if (isWaiting(id)) seen.renamedWaits++;
      // (In the list, or in its own editor, where the name can be all that is changed.)
      if (id !== pending?.id && chance(0.5)) { const { it } = await opens(id); it.rename(name); await uses(id, it); } else assert.deepEqual(await other.skins.rename(ID, id, name), { id });
      assert.deepEqual(skinsNow(), before.map(skin => (skin.id === id ? { ...skin, name } : skin)), 'only its name is another one');
    },
    // It's opened, nothing is changed in it, and it's used all the same.
    async look() {
      const all = idle(), before = skinsNow();
      if (!all.length) return;
      const { id, it } = await opens(one(all).id);
      await uses(id, it);
      assert.deepEqual(skinsNow(), before, 'it is as it was');
    },
    async remove() { const all = idle(); if (all.length) { const { id } = one(all), { rev } = await other.skins.remove(ID, id); assert.ok(rev); goneSkins.push([id, rev]); } },
    async restore() {
      if (goneSkins.length && chance(0.5)) { const [id, rev] = goneSkins.pop(); await other.skins.restore(ID, id, rev); return; }
      const rows = await rowsOf(other);
      if (rows.length) await other.drafts.restoreDeleted(one(rows));
    },
    async open() { if (chance(isClosed ? 0.4 : 0.15)) await opened(); },
    async close() {
      if (!isClosed || !chance(0.2)) return;
      mine = await w.restart(); other = await w.open(); goneSkins.length = 0;
      if (pending) pending = pending.isKept ? { ...pending, it: { result: pending.it.result } } : null;
      await opened();
    },
  };
  // Its drawing opened again.
  async function opened() {
    const { source, refused } = await mine.drafts.open(ID);
    assert.ok(source, `it can’t be opened: ${refused?.code}`);
    if (!w.drafts().has(ID)) inFile.delete('drafts');
    const at = w.drafts().has(ID) ? 'drafts' : 'made';
    assert.deepEqual(drawnOf(source), drawnOf(at === 'drafts' ? draft() : sourceIn(w)));
    things.set(source, inFile.get(at));
    steps = createHistory(source);
  }
  try {
    const first = [1, 2].slice(0, whole(0, 2)).reduce((now, i) => ({ ...now, skins: [...now.skins ?? [], tinted(start, i, skinId(i), { name: `Skin ${i}` })] }), start);
    await put(mine, first, { isNew });
    other = chance(0.6) ? await w.open() : mine;
    const { source } = await mine.drafts.open(ID);
    things.set(source, Object.fromEntries(Object.keys(source.colors).map(ch => [ch, { n: ++count }])));
    for (const name of Object.values(source.names ?? {})) given.add(name);
    for (const i of [1, 2]) chosen.set(hex(i), things.get(source)[A]);
    steps = createHistory(source);
    saved(home(), sourceIn(w), source, source.skins);
    for (const [where, file] of files()) check(where, file);
    // (The crowded ones are the sequences that went wrong once: the same dice, so only what there was to do then.)
    const LUCK = ['paint', 'paint', 'paint', 'recolor', 'merge', 'merge', 'cover', 'animate', 'stop', 'undo', 'undo', 'redo', 'keep', 'keep', 'keep', 'use', 'use', 'color', 'color', 'color', 'remove', 'restore', 'open', 'close', ...(crowded ? [] : ['begin', 'begin', 'finish', 'rename', 'look', 'swap', 'swap'])];
    for (let step = 0; step < STEPS; step++) {
      const what = one(LUCK);
      trail.push(what);
      await DOES[what]();
      for (const [where, file] of files()) check(where, file);
    }
  } catch (error) {
    throw new Error(`sequence ${seed} (LETTER_START=${seed} LETTER_RUNS=1, ${w.kind}, ${[isNew ? 'never used' : 'used', ...special].join(', ')}): ${error.message}\nafter ${trail.join(', ')}`, { cause: error });
  } finally { for (const window of [...w.windows]) window.close(); }
}

// (Few enough of the first ones have so many. These went wrong once: a color that nothing had any more held its letter.)
test('nearly all colors are listed, and something new gets the letter of one that nothing has any more', async () => {
  await quietly(async () => { for (const seed of [9, 246, 1010, 1509, 2050]) await byChance(seed, { ...NOTHING }, { crowded: true }); });
});

test(`${RUNS} sequences by chance, from number ${START}: what is chosen in a skin is on what it was chosen for`, { timeout: 3000000 }, async t => {
  const seen = { ...NOTHING }, wrong = [];
  await quietly(async () => { for (let seed = START; seed < START + RUNS; seed++) try { await byChance(seed, seen); } catch (error) { wrong.push(Object.assign(error, { seed })); } });
  t.diagnostic(JSON.stringify(seen));
  if (wrong.length) throw new Error(`${wrong.length} of ${RUNS} (${wrong.map(({ seed }) => seed).join(', ')}), the first: ${wrong[0].message}`, { cause: wrong[0] });
  if (RUNS >= 100) for (const [what, least] of Object.entries({ saves: 1, on: 1, waits: 1, later: 0.5, renamed: 0.5, others: 0.1, back: 0.1, laterWaits: 0.05, renamedWaits: 0.05, full: 0.03, nameless: 0.3 })) assert.ok(seen[what] > RUNS * least, `${what}: ${JSON.stringify(seen)}`);   // (it does what it says)
});
