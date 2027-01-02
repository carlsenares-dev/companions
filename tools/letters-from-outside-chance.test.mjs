// A companion somebody draws and its skins, in any order, by chance: the drawing is open in one window, skins are colored in another one,
// left unfinished, used later, renamed, deleted and brought back, and the app is closed in between. A book is kept here of which thing is
// which (letters-outside.mjs) and of what was chosen for each, and after every step every pixel is looked at, in what is built. There is no
// "nearly": a color is on its thing, or its thing isn't there.
//   node --test tools/letters-from-outside-chance.test.mjs                           some orders: seconds
//   LETTER_ORDERS=2000 node --test tools/letters-from-outside-chance.test.mjs        so many (LETTER_FROM: the first one's number)
//   node tools/letters-from-outside-chance.test.mjs 2000 5000                        the same: so many, from this number on
// What goes wrong is told apart by what was promised, a test for each, with the number and the steps of the first order it's seen in.
import { quietly, world } from './lib/skin-hosts.mjs';        // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { A, D, designOf, hex, ID, NAME, put, rowsOf, small, twoColoredEyes } from './lib/drawn-skins.mjs';
import { bareOf, bookOf, coloredToday, coloringIn, inkOf, letterAt, namesAgainst, skinDrafts } from './lib/letters-outside.mjs';
import { animated } from './lib/made-plays.mjs';
import { ok, seenIn } from './lib/skins-outside.mjs';
import { readDraft, readKept } from '../engine/made-file.js';
import { cleanSource, same } from '../engine/made-source.js';
import { build } from '../maker/plans/free.js';
import { changeColor, createHistory, keepPlay, mergeColors, paint, PAINT_LETTERS, removePlay } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

mock.timers.enable({ apis: ['setTimeout'] });                 // (nothing is tried again by itself)
const [, , MANY, FIRST] = process.argv, ORDERS = Number(MANY ?? process.env.LETTER_ORDERS) || 40, FROM = Number(FIRST ?? process.env.LETTER_FROM) || 0, STEPS = 45;
const RULES = {
  drawing: 'no save changes the drawing the editor has, and it’s opened as it was',
  whole: 'whatever is saved can be read again, all of it, and reads back the same',
  elsewhere: 'a color of a skin is on nothing but the thing it was chosen for',
  missing: 'a color of a skin is on its thing whenever that is there',
  plain: 'what nobody colored in a skin has the color it has in the drawing',
  skin: 'a skin is there once, just as the last coloring gave it, whatever else is done',
  answers: 'a coloring that is used is kept, under its id, and nothing unfinished is left',
  names: 'the same thing has the same name, and something new another one',
  goes: 'everything somebody asks for is done',
};
// The names and ids of an order come from its number, too.
async function withChanceOf(seed, run) {
  const random = randomFrom(seedOf(`names in order ${seed}`)), own = Object.getOwnPropertyDescriptor(crypto, 'getRandomValues');
  Object.defineProperty(crypto, 'getRandomValues', { configurable: true, value(list) { for (let i = 0; i < list.length; i++) list[i] = Math.floor(random() * 256); return list; } });
  try { return await run(); } finally { if (own) Object.defineProperty(crypto, 'getRandomValues', own); else delete crypto.getRandomValues; }
}

const sameColor = (a, b) => a.toLowerCase() === b.toLowerCase(), MAIN = [0, 1, 2, 3, 4, 5];   // (the rows of its body)
async function byChance(seed, seen) {
  const random = randomFrom(seedOf(`orders of letters ${seed}`)), chance = p => random() < p, whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)];
  const isNew = chance(0.25), hasHalves = chance(0.25), isOld = !hasHalves && chance(0.5), isFull = chance(0.25), w = world(one(['preview', 'app'])), trail = [], found = new Map();
  const about = () => `order ${seed} (LETTER_FROM=${seed} LETTER_ORDERS=1, ${[w.kind, isNew ? 'never used' : 'used', hasHalves && 'eyes in two colors', isOld && 'from before', isFull && 'colors listed that nothing has'].filter(Boolean).join(', ')})`;
  const wrong = (rule, words) => { if (!found.has(rule)) found.set(rule, `${about()}: ${words}\nafter ${trail.join(', ')}`); };
  const book = bookOf(), names = namesAgainst(book), EYES = hasHalves ? ['1,2', '2,2', '1,3', '2,3', '5,2', '6,2', '5,3', '6,3'] : ['1,2', '6,2'], FREE = [0, 1, 3, 5].flatMap(r => Array.from({ length: 8 }, (_, c) => [c, r])).filter(at => !EYES.includes(at.join())), isEye = letter => letter === D || (hasHalves && letter === 'C');
  const knows = source => { const why = names(source); if (why) wrong('names', why); return source; };

  // Every color somebody chooses is another one, so it says by itself what it was chosen for.
  let shades = 0, dyes = 0, n = 0;
  const chosenFor = new Map(), newShade = () => hex(0x100000 + 0x101 * ++shades), newDye = () => hex(0xf00000 + 0x101 * ++dyes);
  // What a skin has: { on: thing -> color, maybe: thing -> color (of something that was away while the skin was colored), ink, name }. Never changed, only replaced.
  let kept = new Map();                                        // the skins of the companion. (As long as it never was used it can have none.)
  // All that were deleted: { id, rev, its }. (One that came back stays among them. It isn't listed as long as its companion has it, but changed
  // and deleted again there are two in the list, as it was then and as it was last: maker/skins-in-drawing.js.)
  const gone = [];
  let work = null;                                             // the coloring that isn't finished: { id, on, maybe, open (null: its editor is closed), isKept, ink (what the skin is since the last choice, null: nothing was chosen) }
  let mine, other, steps, shown = new Map();                   // shown: the skins as the drawing's editor had them when it was opened
  const from = { made: null, drafts: null }, had = { made: new Map(), drafts: new Map() };   // of what each file was saved, and with which skins

  // Every pixel of a skin on what is built. its: what it has; source: what this is built of, which the book knows.
  function looks(design, source, id, its, where) {
    if (!design.skins?.[id]) { wrong('missing', `${where}: the skin ${its.name} can’t be worn`); return; }
    const all = seenIn(design, id), { follows = {}, plays = [] } = source, thing = letter => book.thing(source, letter);
    const strays = (letter, color, at) => { const whose = chosenFor.get(color); wrong('elsewhere', `${where}, ${its.name}: ${color} was chosen for ${whose.color}, and is on ${thing(letter).color} (${letter}, ${at})`); };
    const pixel = (letter, color, at) => {
      if (letter === '.') return;                              // (erased)
      const is = thing(letter), own = source.colors[letter];
      seen.pixels++;
      if (its.on.has(is)) { if (color === its.on.get(is)) seen.on++; else if (chosenFor.has(color)) strays(letter, color, at); else wrong('missing', `${where}, ${its.name}: ${its.on.get(is)} isn’t on ${is.color} (${letter}, ${at}), that is ${color}`); return; }
      if (sameColor(color, own) || color === its.maybe.get(is)) return;
      if (chosenFor.has(color)) strays(letter, color, at); else wrong('plain', `${where}, ${its.name}: ${is.color} (${letter}, ${at}) is ${own} and is seen in ${color}`);
    };
    for (const r of MAIN) all.front[r].split(' ').forEach((color, c) => { if (!EYES.includes(`${c},${r}`)) pixel(source.front.art[r][c], color, `${c},${r}`); });
    for (const color of new Set((all.leg ?? []).join(' ').split(' '))) if (color && color !== '.') pixel(source.front.art[6][1], color, 'its legs');
    // (A pixel of an animation can go along with something on the companion: what the file says, or what has the very same color. Where it
    // goes along with an eye, the companion's own eye is there, and under it the body.)
    // Any color can have become that of the eyes, and the eyes can be painted in it by now: then it's the square that says so.
    const wide = hasHalves ? 2 : 1, eyeColors = EYES.map(at => { const [c, r] = at.split(','); return source.colors[source.front.art[r][c]]; });
    const isUnderEye = (letter, c, r, eyes = []) => eyes.some(([x, y]) => c >= x && c < x + wide && r >= y && r < y + wide) && eyeColors.some(its => sameColor(its, source.colors[letter]));
    for (const { id: play, view, pictures } of plays) pictures.forEach(({ art }, i) => (all[`${view}.${play}-${i}`] ?? []).forEach((row, r) => row.split(' ').forEach((color, c) => {
      const letter = art[r]?.[c], whose = chosenFor.get(color);
      if (!whose || !letter || letter === '.' || isEye(letter) || isEye(follows[letter]) || (whose === thing(A) && isUnderEye(letter, c, r, (view === 'side' ? design.body.side : design.body)?.variants?.[`${play}-${i}`]?.eyes)) || whose === thing(letter) || (follows[letter]?.length === 1 && source.colors[follows[letter]] && whose === thing(follows[letter]))) return;
      if (!Object.keys(source.colors).some(ch => thing(ch) === whose && sameColor(source.colors[ch], source.colors[letter]))) strays(letter, color, `${c},${r} in ${play}`);
    })));
    const drawn = new Set([...source.front.art.join('')].filter(ch => ch !== '.').map(thing));
    for (const is of its.on.keys()) if (!drawn.has(is)) seen.waits++;
  }
  // A file: what is in it against what was saved, and against what each skin has.
  const last = { made: null, drafts: null };
  function check(home, text, skins) {
    if (last[home]?.text === text && last[home].skins === skins) return;
    last[home] = { text, skins };
    const { problem, locked, source, design } = home === 'made' ? readKept(text, { id: ID, source: true }) : readDraft(text), where = home === 'made' ? 'the companion' : 'its draft';
    if (problem || locked || !source) { wrong('whole', `${where} ${problem ?? (locked ? 'has something that isn’t known' : 'has no drawing')}`); if (!source) return; }
    if (!same(cleanSource(source), source)) wrong('whole', `${where} reads back otherwise`);
    if (!same(bareOf(source), bareOf(from[home]))) wrong('drawing', `${where} has another drawing than was saved: ${JSON.stringify(source.colors)} for ${JSON.stringify(from[home].colors)}`);
    knows(book.opened(source, from[home]));
    const all = source.skins ?? [], built = home === 'made' ? design : build(source, { name: NAME }).design;
    if (!same(all.map(({ id }) => id).toSorted(), [...skins.keys()].toSorted())) wrong('skin', `${where} has the skins ${all.map(({ name }) => name).join(', ')}, and not ${[...skins.values()].map(({ name }) => name).join(', ')}`);
    for (const skin of all) {
      const its = skins.get(skin.id);
      if (!its) continue;
      if (skin.name !== its.name) wrong('skin', `${where}: ${its.name} is called ${skin.name}`);
      if (!same(inkOf(skin), its.ink)) wrong('skin', `${where}: ${its.name} has ${JSON.stringify([skin.colors, skin.palette])}, and was colored as ${JSON.stringify([its.ink.colors, its.ink.palette])}`);
      looks(built, source, skin.id, its, where);
    }
  }
  function checkAll() {
    const isUsed = w.made().has(ID);
    if (isUsed) check('made', w.made().get(ID), kept);
    if (w.drafts().has(ID)) check('drafts', w.drafts().get(ID), isUsed ? had.drafts : kept);
    if (!isUsed && !w.drafts().has(ID)) wrong('goes', 'the companion is gone');
  }
  const home = () => (w.made().has(ID) ? 'made' : 'drafts'), fileNow = () => { const file = home(), text = w[file]().get(ID), source = (file === 'made' ? readKept(text, { source: true }) : readDraft(text)).source; return book.opened(source, from[file]); };

  // ---------- the drawing ----------
  const list = source => Object.keys(source.colors), own = source => list(source).filter(letter => letter !== A && letter !== D), bodily = source => MAIN.flatMap(r => [...source.front.art[r]].filter((_, c) => !EYES.includes(`${c},${r}`))), onBody = source => [...new Set(bodily(source))].filter(letter => letter !== '.' && !isEye(letter));
  const all = (source, letter) => source.front.art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === letter && r < 6 && !EYES.includes(`${c},${r}`) ? [[c, r]] : []))), used = [];
  const color = () => { if (used.length && chance(0.25)) return one(used); used.push(newShade()); return used.at(-1); };
  const DRAWS = {
    paint: now => [paint(now, 'front', Array.from({ length: whole(1, 4) }, () => one(FREE)), chance(0.85) ? color() : now.colors[one(own(now))] ?? color())],
    recolor: now => [changeColor(now, one(hasHalves ? list(now).filter(letter => letter !== A) : own(now)), color()), true],
    merge: now => [mergeColors(now, one(own(now)), one(list(now))), true],
    cover: now => { const letter = one(onBody(now).filter(it => it !== A)); return [letter ? paint(now, 'front', all(now, letter), now.colors[A]) : now]; },
    replace(now) { const letter = one(onBody(now).filter(it => it !== A)); if (!letter || letter === letterAt(now, [[1, 6]])) return [now]; const merged = book.after(now, mergeColors(now, letter, A), { recolors: true }); return [paint(merged, 'front', all(now, letter), color()), false, merged]; },
    // The last square of a color goes, and then another thing gets that very color.
    vanish(now) {
      const letter = one(onBody(now).filter(it => it !== A)), next = letter && one(own(now).filter(it => it !== letter));
      if (!next) return [now];
      const squares = all(now, letter), isInside = squares.every(([c, r]) => c > 0 && c < 7 && r > 0), from = book.after(now, paint(now, 'front', squares, isInside && chance(0.5) ? null : now.colors[A]));
      return [changeColor(from, next, now.colors[letter]), true, from];
    },
    animate(now) { if (now.plays?.length > 1) return [now]; const it = animated(now, one(['sleep', 'attack']), ++n, { squares: 2 }); return [it && !now.plays?.some(({ as }) => as === it.play.as) ? keepPlay(now, it).source : now]; },
    stop: now => [now.plays ? removePlay(now, one(now.plays).id) : now],
  };
  const inEditor = () => { const source = steps.now(), { design } = build(source, { name: NAME }); for (const { id } of source.skins ?? []) if (shown.has(id)) looks(design, source, id, shown.get(id), 'the drawing’s editor'); };
  function draws(name) {
    const was = steps.now(), [next, recolors = false, between = was] = DRAWS[name](was);
    if (next === was || !build(next, { name: NAME }).design) return;
    knows(book.after(between, next, { recolors })); steps.push(next); inEditor();
  }
  const go = way => { for (let i = whole(1, 3); i; i--) steps[way](); inEditor(); };
  async function keeps() {
    const source = steps.now(), asked = mine.drafts.keep(ID, source, NAME);
    from.drafts = source; had.drafts = new Map(kept);
    await mine.drafts.flush();
    const { id, became, refused } = await asked;
    if (id !== ID || became !== 'kept') throw new Error(`the drawing isn’t kept: ${JSON.stringify({ id, became, refused })}`);
    seen.saves++;
  }
  async function uses() {
    const source = steps.now(), design = designOf(source);
    from.drafts = from.made = source; had.drafts = new Map(kept);
    const { id, became, refused } = await mine.drafts.use(ID, { source, design, name: NAME });
    if (id !== ID || became !== 'kept') throw new Error(`the drawing isn’t used: ${JSON.stringify({ id, became, refused })}`);
    seen.saves++;
  }
  async function opens() {
    const { source, refused } = await mine.drafts.open(ID);
    if (!source) throw new Error(`the drawing can’t be opened: ${refused?.code}`);
    const its = from[w.drafts().has(ID) ? 'drafts' : 'made'];
    if (!same(bareOf(source), bareOf(its))) wrong('drawing', `it’s opened with ${JSON.stringify(source.colors)}, and was saved with ${JSON.stringify(its.colors)}`);
    steps = createHistory(knows(book.opened(source, its))); shown = new Map(kept); inEditor();
  }

  // ---------- its skins ----------
  // A skin is opened on the companion as it is in the file: what isn't there then can have lost its color afterwards.
  async function begins(id = null) {
    const base = fileNow(), drawn = new Set(onBody(base).concat(letterAt(base, [[1, 6]])).map(letter => book.thing(base, letter))), was = work ?? (id ? kept.get(id) : { on: new Map(), maybe: new Map(), name: `Skin ${++n}` });
    const open = await coloringIn(other, { ...((work || id) && { skin: work?.id ?? id }), name: was.name }), on = new Map(), maybe = new Map(was.maybe);
    for (const [is, dye] of was.on) (drawn.has(is) ? on : maybe).set(is, dye);
    if (work?.ink && open.from !== 'draft') wrong('answers', `what was left unfinished is opened from ${open.from}`);
    if (work || id) looks(open.design(), base, open.id, { on, maybe, name: was.name }, 'the coloring');
    work = { id: open.id, name: was.name, on, maybe, open, base, isKept: work?.isKept ?? false, ink: work?.ink ?? null };
  }
  function chooses() {
    for (let i = whole(1, 2); i; i--) {
      const { base, open } = work, letter = one([...onBody(base), letterAt(base, [[1, 6]])]), square = all(base, letter)[0] ?? [1, 6], dye = newDye(), is = book.thing(base, letter);
      if (isEye(letter)) continue;
      open.color([square], dye);
      chosenFor.set(dye, is); work.on.set(is, dye); work.maybe.delete(is); work.ink = inkOf(open.result());
    }
  }
  async function leaves() {                                    // kept as a draft
    if (work.open.result().problem) return;
    const { id, became } = await work.open.keep();
    if (id !== work.id || became !== 'kept') wrong('answers', `unfinished it’s ${became} as ${id === work.id ? 'itself' : 'another one'}`);
    work.isKept = true;
  }
  async function finishes() {
    const result = work.open.result();
    if (result.problem) return;
    const { id, became, refused } = await work.open.use(), { on, maybe, name, ink } = work;
    if (refused) throw new Error(`the skin isn’t used: ${refused.code}`);
    if (id !== work.id || became !== 'kept') { wrong('answers', `used it’s ${became} as ${id === work.id ? 'itself' : 'another one'}`); throw new Error('there is another skin now'); }
    if (skinDrafts(w).length) wrong('answers', 'its draft is still there');
    // (With nothing chosen in it the skin stays as it was. The editor can have other signs for what waits in it.)
    kept = new Map(kept).set(id, { on, maybe, name, ink: ink ?? kept.get(id).ink }); work = null; seen.skins++;
  }
  const SKINS = {
    async color() {                                            // all of it at once, or the one that isn't finished
      if (work && !work.open) await begins(); else if (!work) await begins(kept.size > 3 || (kept.size && chance(0.4)) ? one([...kept.keys()]) : null);
      chooses(); await finishes();
    },
    async begin() { if (work) return; await begins(kept.size > 3 || (kept.size && chance(0.5)) ? one([...kept.keys()]) : null); chooses(); if (chance(0.7)) await leaves(); },
    async goOn() { if (!work) return; if (!work.open) await begins(); chooses(); if (chance(0.5)) await leaves(); },
    async close() { if (!work?.open) return; if (work.isKept) { await leaves(); work.open = null; } else work = null; },
    async rename() {
      if (!kept.size) return;
      const id = one([...kept.keys()]), name = `Name ${++n}`, isIn = work?.id === id;
      if (isIn && work.open) return;                           // (in its editor it has a field of its own for that)
      const { refused } = await other.skins.rename(ID, id, name);
      if (refused) throw new Error(`no other name: ${refused.code}`);
      kept = new Map(kept).set(id, { ...kept.get(id), name });
      if (isIn) work.name = name;
    },
    async remove() {
      const id = one([...kept.keys()].filter(is => is !== work?.id));
      if (!id) return;
      const { rev } = ok(await other.skins.remove(ID, id));
      gone.push({ id, rev, its: kept.get(id) }); kept = new Map(kept); kept.delete(id);
    },
    async restore() {
      const last = gone.findLast(({ id }) => !kept.has(id));
      if (chance(0.5) && last?.rev) { const { id, rev, its } = last; ok(await other.skins.restore(ID, id, rev)); kept = new Map(kept).set(id, its); return; }
      const row = one(await rowsOf(other));
      if (!row) return;
      const is = gone.findLast(({ id, its }) => id === row.id && same(its.ink, inkOf(row.source.skin)) && its.name === row.source.skin.name);
      if (!is) { wrong('skin', `the list has ${row.source.skin.name} as nobody colored it`); throw new Error('a skin nobody knows'); }
      ok(await other.drafts.restoreDeleted(row)); kept = new Map(kept).set(is.id, is.its);
    },
  };
  const DOES = {
    ...Object.fromEntries(Object.keys(DRAWS).map(name => [name, () => draws(name)])), undo: () => go('undo'), redo: () => go('redo'), keep: keeps, use: uses, ...SKINS,
    async open() { await keeps(); await opens(); },
    async restart() {
      if (!chance(0.4)) return;
      await keeps(); if (work?.open && work.isKept) await leaves();
      mine = await w.restart(); other = chance(0.6) ? await w.open() : mine;
      if (work) if (work.isKept) work.open = null; else work = null;
      for (const one of gone) one.rev = null;                  // (what was deleted is only in the list now)
      await opens();
    },
  };
  const LUCK = ['paint', 'paint', 'paint', 'recolor', 'merge', 'merge', 'merge', 'cover', 'vanish', 'vanish', 'replace', 'animate', 'stop', 'undo', 'undo', 'undo', 'redo', 'keep', 'keep', 'use', 'use', 'use', 'color', 'color', 'color', 'begin', 'begin', 'goOn', 'close', 'rename', 'remove', 'restore', 'restore', 'open', 'restart'];
  try {
    let start = hasHalves ? twoColoredEyes() : isOld ? small() : coloredToday();
    if (isFull) start = cleanSource({ ...start, colors: { ...start.colors, ...Object.fromEntries([...PAINT_LETTERS].slice(4, 62).map((letter, i) => [letter, hex(0x700000 + i)])) } });
    book.begins(start); from.made = from.drafts = start;
    mine = await w.open();
    await put(mine, start, { isNew });
    other = chance(0.6) ? await w.open() : mine;
    await opens(); checkAll();
    for (let step = 0; step < STEPS; step++) { const what = one(LUCK); if (Object.hasOwn(SKINS, what) && !w.made().has(ID)) continue; trail.push(what); await DOES[what](); seen[what] = (seen[what] ?? 0) + 1; checkAll(); }
  } catch (error) { wrong('goes', `${error.message}\n${error.stack.split('\n').find(line => line.includes('letters-from-outside-chance'))?.trim().replace(/\(?file:.*\//, '(') ?? ''}`); } finally { for (const window of [...w.windows]) window.close(); }
  return found;
}

let played = null;
const play = () => (played ??= quietly(async () => {
  const seen = { pixels: 0, on: 0, waits: 0, saves: 0, skins: 0 }, wrong = Object.fromEntries(Object.keys(RULES).map(rule => [rule, []]));
  for (let seed = FROM; seed < FROM + ORDERS; seed++) for (const [rule, words] of await withChanceOf(seed, () => byChance(seed, seen))) wrong[rule].push({ seed, words });
  return { seen, wrong };
}));
for (const [rule, promise] of Object.entries(RULES)) test(`${ORDERS} orders by chance, from number ${FROM}: ${promise}`, { timeout: 540000 }, async () => {
  const all = (await play()).wrong[rule];
  // (What is wrong in each of them in one line, and the steps of the first.)
  if (all.length) assert.fail(`not in ${all.length} of ${ORDERS}:\n${all.slice(0, 20).map(({ words }) => words.split('\n')[0]).join('\n')}\nThe first is ${all[0].words}`);
});
test('and these orders do what they say', { timeout: 540000 }, async t => {
  const { seen } = await play();
  t.diagnostic(JSON.stringify(seen));
  if (ORDERS >= 40) assert.ok(seen.saves > 5 * ORDERS && seen.skins > 2 * ORDERS && seen.on > 100 * ORDERS && seen.waits > ORDERS && ['begin', 'goOn', 'close', 'rename', 'remove', 'restore', 'open', 'restart', 'replace', 'vanish', 'animate'].every(what => seen[what] > 0), JSON.stringify(seen));
});
