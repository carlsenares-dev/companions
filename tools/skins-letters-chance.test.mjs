// A drawing that stays open in the editor, and the skins of its companion, which come and go in another window meanwhile, by chance:
// letters become free in the drawing (two colors become one, one is painted over, an animation goes, Undo) and new things get them,
// while skins are colored on what is in the file, changed, deleted and brought back. The drawing is saved from the editor that was open
// all the time, whose letters are others than those in the file by then. After every save each color somebody chose in a skin is on the
// thing it was chosen for, and on nothing else. Some of these companions have eyes in two colors, whose halves the build step gives letters
// of its own, some have nearly all 64 colors listed, some use a color again that something else had, and some have the app closed in between.
//   node --test tools/skins-letters-chance.test.mjs                        some sequences: seconds
//   LETTER_RUNS=3000 node --test tools/skins-letters-chance.test.mjs       so many (LETTER_START: the first one's number)
import { quietly, world } from './lib/skin-hosts.mjs';        // (first: it brings what the engine needs of a page while it loads)
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { openColoring } from '../maker/coloring.js';
import { build } from '../maker/plans/free.js';
import { changeColor, cleanSource, createHistory, keepPlay, mergeColors, paint, PAINT_LETTERS, removePlay } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { A, B, C, D, designOf, hex, ID, NAME, put, rowsOf, small, sourceIn, tinted, twoColoredEyes } from './lib/drawn-skins.mjs';
import { animated } from './lib/made-plays.mjs';
import { skinId } from './lib/made-skins.mjs';

const RUNS = Number(process.env.LETTER_RUNS) || 100, START = Number(process.env.LETTER_START) || 0, STEPS = 45;
mock.timers.enable({ apis: ['setTimeout'] });                 // (nothing is tried again by itself)
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
// Every square of its front and of the pictures of its animations: [name of the square, letter].
const squaresOf = ({ front, plays = [] }) => [['front', front.art], ...plays.flatMap(({ id, pictures }) => pictures.map(({ art }, i) => [`${id} ${i}`, art]))].flatMap(([name, art]) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[`${name} ${c},${r}`, ch]]))));
const looksOf = source => squaresOf(source).map(([at, ch]) => `${at} ${source.colors[ch].toLowerCase()}`);

async function byChance(seed, seen, { crowded = false } = {}) {
  const random = randomFrom(seedOf(`letters of an open drawing ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const isNew = chance(0.5), w = world(one(['preview', 'app'])), trail = [];
  // What is special about this companion (chosen apart, so that it says which sequence this is and not how it goes on).
  const kind = randomFrom(seedOf(`the companion of ${seed}`)), hasHalves = kind() < 0.35, isCrowded = kind() < 0.2 || crowded, again = kind() < 0.4 ? 0.3 : 0, isClosed = kind() < 0.25;
  const special = [hasHalves && 'eyes in two colors', isCrowded && 'nearly all colors listed', again && 'colors used again', isClosed && 'closed in between'].filter(Boolean);
  const begin = () => { const it = hasHalves ? twoColoredEyes() : small(); return isCrowded ? cleanSource({ ...it, colors: { ...it.colors, ...Object.fromEntries([...PAINT_LETTERS].slice(4, 62).map((ch, i) => [ch, hex(0x700000 + i)])) } }) : it; };
  const isEye = ch => ch === D || (hasHalves && ch === C);
  let mine = await w.open();
  // A thing is what somebody painted in one color, whatever letter it has and whatever color it gets.
  let count = 0;
  const things = new WeakMap();                                // a source in the editor -> its letters -> { n }
  // The drawing after a change. recolors: that change gives colors that are there others, so each letter is what it was.
  function after(now, next, recolors = false) {
    const were = things.get(now) ?? {};
    if (!things.has(next)) things.set(next, Object.fromEntries(Object.entries(next.colors).map(([ch, color]) => [ch, were[ch] && (recolors || same(now.colors[ch], color)) ? were[ch] : { n: ++count }])));
    return next;
  }
  // Of each file with the drawing, the letters of today: { letter: thing }. And of each color somebody chose the thing it is for.
  const inFile = new Map(), chosen = new Map(), goneSkins = [];
  // How a thing looks in a file: { color, squares }. looks: file -> thing -> that, as it was before the last step. inSkin: what a skin itself
  // knows of what its color is for: how that looked then, without the pictures. That's all there is to tell a thing by, so what has its
  // color or one of its squares then counts as that, and what has neither as something else.
  const lookOf = (file, letter) => ({ color: file.colors[letter], squares: new Set(squaresOf(file).filter(([, ch]) => ch === letter).map(([at]) => at)) });
  const looks = new Map([['made', new Map()], ['drafts', new Map()]]), inSkin = new Map(), isLike = (one, was) => !!was && (same(was.color, one.color) || [...one.squares].some(at => was.squares.has(at)));
  const taken = { made: new Map(), drafts: new Map() }, waits = { made: new Set(), drafts: new Set() }, wereIn = new Set();
  let was = null;                                              // where its skins were before the last step: 'made' or 'drafts'
  let colors = 0, n = 0, steps;
  const newColor = () => hex(0x100000 + 0x101 * ++colors), had = Object.values(begin().colors).slice(0, 4);
  const paintColor = () => { if (again && chance(again)) return one(had); had.push(newColor()); return had.at(-1); };
  function check(home, file) {
    const its = inFile.get(home), used = new Map(squaresOf(file).map(([, ch]) => [ch, its[ch]])), before = looks.get(was);
    for (const skin of file.skins ?? []) for (const [key, value] of Object.entries(skin.colors)) {
      const thing = chosen.get(value);
      if (key.length > 1 || !thing) continue;
      const [at] = [...used].find(([, one]) => one === thing) ?? [], other = used.get(key);
      seen.colors++;
      if (at === key) { seen.on++; taken[home].delete(value); waits[home].delete(value); continue; }
      if (other) {
        const known = [taken[home], taken.made].some(all => all.get(value) === other);
        if (!known && ![before.get(thing), before.get(taken[home].get(value)), before.get(taken.made.get(value)), ...file.skins.map(one => inSkin.get(one.colors[key]))].some(was => isLike(lookOf(file, key), was))) throw new Error(`${home}: ${value} is for the thing ${thing.n}, which is ${at ? `${at} (${file.colors[at]})` : 'gone'}, and colors ${key}, the thing ${other.n} (${file.colors[key]})`);
        taken[home].set(value, other);
        if (!known) seen.like++;
      } else if (at) {
        const known = [waits[home], waits.made].some(all => all.has(value));
        // (A skin that has just come back knows only what it was colored on. And two skins that know the thing under two letters can't both have
        // it: that is a known limit of maker/source.js.)
        if (!known && isLike(lookOf(file, at), (wereIn.has(value) && before.get(thing)) || inSkin.get(value)) && !file.skins.some(one => one.palette[at])) throw new Error(`${home}: ${value} is for the thing ${thing.n}, which is ${at} (${file.colors[at]}), and waits under ${key}`);
        waits[home].add(value);
        if (!known) seen.waits++;
      }
    }
  }
  // (After each step: how things look now, and which colors the skins in there have.)
  function look(home, file) { const its = inFile.get(home); looks.set(home, new Map(squaresOf(file).map(([, ch]) => [its[ch], ch]).map(([thing, ch]) => [thing, lookOf(file, ch)]))); }
  function saved(home, file, source, skins) {
    assert.deepEqual(looksOf(file), looksOf(source), 'the drawing looks as it did');
    assert.deepEqual(file.skins, skins, 'and no skin has changed');
    const its = things.get(source), here = squaresOf(source), now = {}, listed = {};
    for (const [ch, color] of Object.entries(file.colors)) { const one = its[ch] && same(source.colors[ch], color) ? ch : Object.keys(source.colors).find(it => same(source.colors[it], color)); listed[ch] = its[one]; }   // (also those nothing has now)
    squaresOf(file).forEach(([, ch], i) => { assert.ok(!now[ch] || now[ch] === its[here[i][1]], 'one letter for two things'); now[ch] = its[here[i][1]]; });
    inFile.set(home, { ...listed, ...now });
    if (squaresOf(file).some(([, ch], i) => ch !== here[i][1])) seen.others++;
    seen.saves++;
  }
  const { readDraft } = await import('../engine/made-file.js');
  const draft = () => readDraft(w.drafts().get(ID)).source, home = () => (w.made().has(ID) ? 'made' : 'drafts'), files = () => [...(w.made().has(ID) ? [['made', sourceIn(w)]] : []), ...(w.drafts().has(ID) && inFile.has('drafts') ? [['drafts', draft()]] : [])];
  const checkAll = () => { for (const [home, file] of files()) check(home, file); for (const [home, file] of files()) look(home, file); was = home(); wereIn.clear(); for (const { colors: its } of sourceIn(w).skins ?? []) for (const value of Object.values(its)) wereIn.add(value); };

  const FREE = [0, 1, 3, 5].flatMap(r => Array.from({ length: 8 }, (_, c) => [c, r])), own = source => Object.keys(source.colors).filter(ch => ch !== A && ch !== D), bodily = source => [...new Set(source.front.art.join(''))].filter(ch => ch !== '.' && !isEye(ch));
  const DRAWS = {
    paint: now => after(now, paint(now, 'front', Array.from({ length: whole(1, 4) }, () => one(FREE)), chance(0.85) ? paintColor() : one(own(now).map(ch => now.colors[ch])))),
    recolor: now => after(now, changeColor(now, one(hasHalves ? Object.keys(now.colors).filter(ch => ch !== A) : own(now)), paintColor()), true),
    merge: now => { const [from, into] = [one(own(now)), one(Object.keys(now.colors))]; return after(now, mergeColors(now, from, into), true); },
    cover: now => { const ch = one(bodily(now).filter(it => it !== A && it !== B)); return ch ? after(now, paint(now, 'front', now.front.art.flatMap((row, r) => [...row].flatMap((it, c) => (it === ch ? [[c, r]] : []))), now.colors[A])) : now; },
    animate: now => { if (now.plays?.length > 1) return now; const it = animated(now, one(['sleep', 'attack']), ++n, { squares: 2 }); return it && !now.plays?.some(({ as }) => as === it.play.as) ? after(now, keepPlay(now, it).source) : now; },
    stop: now => (now.plays ? after(now, removePlay(now, one(now.plays).id)) : now),
  };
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
      // (The draft is the companion now: what a skin's color was found on there, it is on here.)
      if (inFile.delete('drafts')) { for (const [value, thing] of taken.drafts) taken.made.set(value, thing); for (const value of waits.drafts) waits.made.add(value); }
    },
    // Skins, in the other window: on what is in the file.
    async color() {
      const { skins } = other, all = sourceIn(w).skins ?? [], skin = all.length > 3 || (all.length && chance(0.4)) ? one(all).id : null, its = inFile.get(home());
      const { id, editor } = await skins.open(ID, skin ? { skin } : {}), it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id, name: `Skin ${++n}` });
      const fresh = new Set(), learn = (color, ch) => { const { color: was, squares } = lookOf(sourceIn(w), ch); inSkin.set(color, { color: was, squares: new Set([...squares].filter(at => at.startsWith('front'))) }); };
      for (let i = whole(1, 2); i; i--) { const ch = one(bodily(sourceIn(w))), color = newColor(); it.choose(ch, color); fresh.add(color); chosen.set(color, its[ch]); learn(color, ch); }
      // (A skin that is colored again knows what it has colors for as that looks now.)
      for (const [ch, color] of Object.entries(it.result().colors ?? {})) if (its[ch] && !fresh.has(color)) learn(color, ch);
      const result = it.result();
      if (result.problem) return;                              // (nothing has changed: its eyes are no letter of their own)
      const { became, refused } = await skins.use(ID, id, { skin: result, name: result.name });
      assert.deepEqual([became, refused], ['kept', undefined]);
    },
    async remove() { const all = sourceIn(w).skins ?? []; if (all.length) { const { id } = one(all), { rev } = await other.skins.remove(ID, id); assert.ok(rev); goneSkins.push([id, rev]); } },
    async restore() {
      if (goneSkins.length && chance(0.5)) { const [id, rev] = goneSkins.pop(); await other.skins.restore(ID, id, rev); return; }
      const rows = await rowsOf(other);
      if (rows.length) await other.drafts.restoreDeleted(one(rows));
    },
    async open() { if (chance(isClosed ? 0.4 : 0.15)) await opened(); },
    async close() { if (!isClosed || !chance(0.2)) return; mine = await w.restart(); other = await w.open(); goneSkins.length = 0; await opened(); },
  };
  // Its drawing opened again: each letter in the editor is what has it in the file.
  async function opened() {
    const { source, refused } = await mine.drafts.open(ID);
    assert.ok(source, `it can’t be opened: ${refused?.code}`);
    if (!w.drafts().has(ID)) inFile.delete('drafts');
    const at = w.drafts().has(ID) ? 'drafts' : 'made', its = inFile.get(at), there = squaresOf(at === 'drafts' ? draft() : sourceIn(w)), is = Object.fromEntries(squaresOf(source).map(([, ch], i) => [ch, its[there[i][1]]]));
    things.set(source, Object.fromEntries(Object.keys(source.colors).map(ch => [ch, is[ch] ?? its[ch] ?? { n: ++count }])));
    steps = createHistory(source);
  }
  let other;
  try {
    const first = [1, 2].slice(0, whole(0, 2)).reduce((now, i) => ({ ...now, skins: [...now.skins ?? [], tinted(begin(), i, skinId(i), { name: `Skin ${i}` })] }), begin());
    await put(mine, first, { isNew });
    other = chance(0.6) ? await w.open() : mine;
    const { source } = await mine.drafts.open(ID);
    after(source, source);
    steps = createHistory(source);
    saved(home(), sourceIn(w), source, source.skins);
    checkAll();
    const LUCK = ['paint', 'paint', 'paint', 'recolor', 'merge', 'merge', 'cover', 'animate', 'stop', 'undo', 'undo', 'redo', 'keep', 'keep', 'keep', 'use', 'use', 'color', 'color', 'color', 'remove', 'restore', 'open', 'close'];
    for (let step = 0; step < STEPS; step++) {
      const what = one(LUCK);
      trail.push(what);
      await DOES[what]();
      checkAll();
    }
  } catch (error) {
    throw new Error(`sequence ${seed} (LETTER_START=${seed} LETTER_RUNS=1, ${w.kind}, ${[isNew ? 'never used' : 'used', ...special].join(', ')}): ${error.message}\nafter ${trail.join(', ')}`, { cause: error });
  } finally { for (const window of [...w.windows]) window.close(); }
}

// (Few enough of the first ones have so many. These went wrong once: a color that nothing had any more held its letter.)
test('nearly all colors are listed, and something new gets the letter of one that nothing has any more', async () => {
  await quietly(async () => { for (const seed of [9, 246, 1010, 1509, 2050]) await byChance(seed, { saves: 0, others: 0, colors: 0, on: 0, like: 0, waits: 0 }, { crowded: true }); });
});

test(`${RUNS} sequences by chance, from number ${START}: what is chosen in a skin is on what it was chosen for`, { timeout: 540000 }, async t => {
  const seen = { saves: 0, others: 0, colors: 0, on: 0, like: 0, waits: 0 }, wrong = [];
  await quietly(async () => { for (let seed = START; seed < START + RUNS; seed++) try { await byChance(seed, seen); } catch (error) { wrong.push(Object.assign(error, { seed })); } });
  t.diagnostic(JSON.stringify(seen));
  if (wrong.length) throw new Error(`${wrong.length} of ${RUNS} (${wrong.map(({ seed }) => seed).join(', ')}), the first: ${wrong[0].message}`, { cause: wrong[0] });
  if (RUNS >= 100) assert.ok(seen.saves > RUNS && seen.others > RUNS / 20 && seen.on > RUNS, JSON.stringify(seen));   // (it does what it says)
});
