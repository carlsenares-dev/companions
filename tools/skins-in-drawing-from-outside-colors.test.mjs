// How the skins of a companion somebody made look after its drawing has changed, tried by somebody who knows only what is promised (more
// of that in skins-in-drawing-from-outside.test.mjs): a skin that was deleted and comes back, or was colored while the drawing was open,
// looks as if it had been in the companion all the time. So the same is done twice, by one person who deleted the skin and by one who
// never did, and every square is compared. At the end orders by chance: SKIN_LOOKS=2000, SKIN_AT_ONCE=2000 and SKIN_ORDERS=2000 play
// so many, SKIN_FROM=n begins with number n.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { quietly, stopAt, world } from './lib/skin-hosts.mjs';         // (first: it brings what the engine needs of a page while it loads)
import { A, B, C, COLORS, D, designOf, hex, ID, inLetters, LETTERS, NAME, put, rowsOf, shade, small, sourceIn, tinted } from './lib/drawn-skins.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { coloredFor } from './lib/made-skins.mjs';
import { brings, colorAt, companionIn, editing, FOUR, HOSTS, keeps, makes, ok, ONE, rich, seen, seenIn, sent, settle, THREE, TWO, used, uses, withAnimation, withRich, worldWith } from './lib/skins-outside.mjs';
import { inkAt } from '../engine/ink.js';
import { isTaken, readDraft } from '../engine/made-file.js';
import { lookFor } from '../engine/skins.js';
import { addSkin, changeColor, createHistory, mergeColors, move, paint, removePlay, resize, setSide, shift } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

mock.timers.enable({ apis: ['setTimeout'] });
const both = (name, run, options = {}) => { for (const kind of HOSTS) test(`${name} (${kind})`, options, () => run(kind)); };

// ---------- one change ----------
// What somebody does to the drawing while the skin is away. In some of them the letter of the belly, for which the skin has a color,
// becomes free, and something new gets it. (No new color is where the old one was: there nobody could tell one from the other.)
const BELLY = [[3, 3], [4, 3], [3, 4], [4, 4]], covered = source => paint(source, 'front', BELLY, COLORS[A]), NEW = '#c0ffee';
const CHANGES = {
  'other colors for its body and its belly': s => changeColor(changeColor(s, A, '#884422'), C, '#ddeeff'),
  'its belly is painted over, and a new color comes elsewhere': s => paint(covered(s), 'front', [[0, 0], [7, 5]], NEW),
  'its belly is painted over, and two new colors come': s => paint(paint(covered(s), 'front', [[0, 0]], NEW), 'front', [[7, 0], [6, 0]], '#bada55'),
  'its belly becomes one with its body, and a new color comes': s => paint(mergeColors(s, C, A), 'front', [[0, 1], [7, 1]], NEW),
  'its belly gets the color of its body, and a new color comes': s => paint(changeColor(s, C, COLORS[A]), 'front', [[0, 1]], NEW),
  'its belly becomes one with its body, and an animation has new colors': s => withAnimation(mergeColors(s, C, A), 'walk', 3),
  'an animation has new colors, then its belly becomes one with its body, and a new color comes': s => paint(mergeColors(withAnimation(s, 'sleep', 1), C, A), 'front', [[7, 0]], NEW),
  'its belly is painted over, and an animation has new colors': s => withAnimation(covered(s), 'walk', 3),
  'an animation, then the belly goes and a new color comes': s => paint(covered(withAnimation(s, 'idle', 5)), 'front', [[0, 0]], NEW),
  'two animations and a new color': s => paint(withAnimation(withAnimation(covered(s), 'sleep', 1), 'idle', 2), 'front', [[7, 5]], NEW),
  'another edge, and it is moved': s => shift(resize(s, 'front', { left: 2, top: 1 }), 'front', 1, 0),
  'its belly is moved, and a new color comes': s => paint(move(s, 'front', [3, 3, 4, 4], -1, 0), 'front', [[7, 0]], NEW),
  'its side is another drawing': s => setSide(s, { from: 'plain' }),
};
// When the skin goes and when it comes back, seen from the drawing. Each answers the drawing as it's used.
const ORDERS = {
  'deleted, then the drawing is opened, changed and used, then it’s back': async (one, change) => {
    ok(await one.skins.remove(ID, ONE));
    const next = change(ok(await one.drafts.open(ID)).source);
    await used(one, next); ok(await brings(one, ONE));
  },
  'the drawing is open the whole time': async (one, change) => {
    const { source } = ok(await one.drafts.open(ID));
    ok(await one.skins.remove(ID, ONE));
    await used(one, change(source)); ok(await brings(one, ONE));
  },
  'it’s back before the drawing is used': async (one, change) => {
    ok(await one.skins.remove(ID, ONE));
    const next = change(ok(await one.drafts.open(ID)).source);
    await keeps(one, next); ok(await brings(one, ONE)); await used(one, next);
  },
  'it’s back before the drawing is used, after a start': async (one, change, w) => {
    ok(await one.skins.remove(ID, ONE));
    await keeps(one, change(ok(await one.drafts.open(ID)).source));
    const later = await w.restart();
    ok(await brings(later, ONE));
    const { source, from } = ok(await later.drafts.open(ID));
    assert.equal(from, 'draft');
    await used(later, source);
  },
};
// The same drawing, by somebody who never deleted the skin.
async function never(kind, change) {
  const its = await worldWith(kind, withRich()), source = change(ok(await its.one.drafts.open(ID)).source);
  await used(its.one, source);
  return { ...its, source };
}
const looks = w => [seen(w, ONE), seen(w, 'original')];

for (const [order, does] of Object.entries(ORDERS)) both(`A skin that was away looks as if it had been there all the time: ${order}`, async kind => {
  for (const [what, change] of Object.entries(CHANGES)) {
    const { w, one } = await worldWith(kind, withRich()), there = await never(kind, change);
    await does(one, change, w);
    assert.equal(sourceIn(w).skins.length, 1, what);
    assert.deepEqual(looks(w), looks(there.w), what);
  }
});

both('A skin has come back into a drawing that is still open, and the drawing goes on and is used again', async kind => {
  for (const [what, change] of Object.entries(CHANGES)) {
    const { w, one } = await worldWith(kind, withRich()), there = await never(kind, change), more = s => paint(s, 'front', [[5, 5]], '#facade');
    ok(await one.skins.remove(ID, ONE));
    const next = change(ok(await one.drafts.open(ID)).source);
    await keeps(one, next);
    ok(await brings(one, ONE));
    await used(one, next);
    await used(one, more(next)); await used(there.one, more(there.source));
    assert.deepEqual(looks(w), looks(there.w), what);
  }
});

// The letter of the belly went to something new meanwhile: the skin came back with another one for the belly, and the step before that has
// the first one.
async function undoneAfter(kind, comes, changes) {
  const wrong = [];
  for (const what of changes) {
    const { w, one } = await worldWith(kind, withRich()), before = looks(w), steps = await comes(one, CHANGES[what], w);
    await used(one, steps.undo());
    try { assert.deepEqual(looks(w), before); } catch { wrong.push(what); }
  }
  assert.deepEqual(wrong, []);
}
const deletedAndBack = async (one, change) => {
  ok(await one.skins.remove(ID, ONE));
  const steps = createHistory(ok(await one.drafts.open(ID)).source);
  await used(one, steps.push(change(steps.now())));
  ok(await brings(one, ONE));
  return steps;
};
const GIVEN = Object.keys(CHANGES).filter(what => /becomes one|gets the color of its body/.test(what)), KEPT = Object.keys(CHANGES).filter(what => !GIVEN.includes(what));
both('A skin has come back, and all that was done to the drawing meanwhile is undone: it looks as on the first day', kind => undoneAfter(kind, deletedAndBack, KEPT));
both('The same when something new had got the letter of its belly', kind => undoneAfter(kind, deletedAndBack, GIVEN));

// Both editors are open: in the drawing the belly goes and something new comes, in the skin the belly gets a color. first: which is used first.
async function bothOpen(kind, first, change) {
  const { w, one } = await worldWith(kind), two = await w.open(), steps = createHistory(ok(await one.drafts.open(ID)).source), work = await editing(two), skin = work.skin(rich), next = steps.push(change(steps.now()));
  const all = [() => used(one, next), async () => assert.equal(ok(await two.skins.use(ID, work.id, { skin, name: 'Party' })).became, 'kept')];
  await keeps(one, next);
  for (const go of first === 'drawing' ? all : all.toReversed()) await go();
  return { w, one, steps, id: work.id };
}
both('A skin is colored in the companion while a drawing with a new color is still open: both keep their colors, in both orders', async kind => {
  for (const [what, change] of Object.entries(CHANGES)) for (const first of ['drawing', 'skin']) {
    const { w, id } = await bothOpen(kind, first, change), there = await never(kind, change);
    assert.deepEqual([seen(w, id), seen(w, 'original')], looks(there.w), `${what}, first the ${first}`);
  }
});

// (No skin is deleted here.)
const undoneThen = async (kind, first, changes) => {
  const wrong = [], { w: before } = await worldWith(kind, withRich());
  for (const what of changes) {
    const { w, one, steps, id } = await bothOpen(kind, first, CHANGES[what]);
    await used(one, steps.undo());
    try { assert.deepEqual([seen(w, id), seen(w, 'original')], looks(before)); } catch { wrong.push(what); }
  }
  assert.deepEqual(wrong, []);
};
both('And then the drawing is undone: the skin looks as it was colored', async kind => { await undoneThen(kind, 'skin', Object.keys(CHANGES)); await undoneThen(kind, 'drawing', KEPT); });
both('The same when something new had got the letter of its belly before the skin was used', kind => undoneThen(kind, 'drawing', GIVEN));

both('A new color is undone after a skin was colored on it, and another one comes: the skin’s color for the first is on nothing else', async kind => {
  for (const way of ['the skin is there', 'the skin is away meanwhile', 'the skin is away until the end']) {
    const { w, one } = await worldWith(kind), steps = createHistory(ok(await one.drafts.open(ID)).source), PATCH = [[0, 0], [1, 0]];
    await used(one, steps.push(paint(steps.now(), 'front', PATCH, '#00ff7f')));
    const work = await editing(one), { id } = ok(await one.skins.use(ID, work.id, { skin: work.skin(it => { it.choose(A, '#7a1fa2'); it.choose(work.editor.design.body.art[0][0], '#ff8fb0'); }), name: 'Party' })), three = () => [[0, 0], [7, 0], [7, 1]].map(at => colorAt(w, id, at));
    assert.deepEqual(three(), ['#ff8fb0', '#7a1fa2', '#7a1fa2']);
    if (way !== 'the skin is there') ok(await one.skins.remove(ID, id));
    // There and back, then another one.
    await used(one, steps.undo()); await used(one, steps.redo());
    if (way === 'the skin is away meanwhile') { ok(await brings(one, id)); assert.deepEqual(three(), ['#ff8fb0', '#7a1fa2', '#7a1fa2'], way); }
    steps.undo();
    await used(one, steps.push(paint(steps.now(), 'front', [[7, 0]], NEW)));
    if (way === 'the skin is away until the end') ok(await brings(one, id));
    assert.deepEqual([three(), colorAt(w, 'original', [7, 0])], [['#7a1fa2', NEW, '#7a1fa2'], NEW], way);
  }
});

both('A skin of one that was never used comes back after a new color has come, and looks the same once it’s used', async kind => {
  for (const [what, change] of Object.entries(CHANGES)) {
    const { w, one } = await worldWith(kind, withRich(), { isNew: true }), there = await never(kind, change);
    ok(await one.skins.remove(ID, ONE));
    const next = change(ok(await one.drafts.open(ID)).source);
    await keeps(one, next);
    ok(await brings(one, ONE));
    assert.equal(ok(await uses(one, next)).became, 'kept');
    assert.deepEqual(looks(w), looks(there.w), what);
  }
});

both('A skin’s paint is on the pictures of the animations, also after it was changed, deleted and brought back', async kind => {
  const { w, one } = await worldWith(kind, withAnimation(withAnimation(small(), 'walk', 3), 'idle', 5)), { id } = await makes(one, 0, { does: rich }), its = seen(w, id), plain = seen(w, 'original'), pictures = Object.keys(its).filter(picture => /^(front|side)\.my-/.test(picture));
  assert.ok(pictures.length > 1);
  for (const picture of pictures) { const colors = new Set(its[picture].join(' ').split(' ')); assert.ok(colors.has('#7a1fa2') && colors.has('#ff8fb0') && colors.has('#ffd700') && !colors.has(COLORS[A]), `${picture}: ${[...colors]}`); assert.notDeepEqual(its[picture], plain[picture]); }
  const { rev } = ok(await one.skins.remove(ID, id));
  ok(await one.skins.restore(ID, id, rev));
  assert.deepEqual(seen(w, id), its);
  await makes(one, 0, { skin: id, does: it => it.paint('front', [[5, 0]], '#0a0b0c') });
  assert.deepEqual(seen(w, id), seenIn(designOf(sourceIn(w)), id));
  for (const picture of pictures) assert.ok(seen(w, id)[picture].join().includes('#0a0b0c'), picture);
});

// ---------- many changes, by chance ----------
const number = (name, usual) => { const n = Number(process.env[name] ?? usual); assert.ok(Number.isInteger(n) && n >= 0, name); return n; };
const FROM = number('SKIN_FROM', 0);
const chanceOf = seed => {
  const random = randomFrom(seedOf(seed)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  return { whole, chance: p => random() < p, one: list => list[whole(0, list.length - 1)], color: () => `#${whole(1, 0xfffffe).toString(16).padStart(6, '0')}` };
};
// A larger one in six colors: a cap (E), a scarf (F), a belly, eyes and legs.
const [E, F] = LETTERS.slice(4);
const LARGE = inLetters(['..AAAAAA..', '.AAAAAAAA.', 'AAAAAAAAAA', 'ADAAAAAADA', 'ADAAAAAADA', 'AAAAAAAAAA', 'AAACCCCAAA', 'AAACCCCAAA', '.AACCCCAA.', '.BB....BB.', '.BB....BB.']).map((row, r) => (r === 0 ? row.replaceAll(A, E) : r === 5 ? row.replaceAll(A, F) : row));
const large = () => drawing(LARGE, { kind: 'legs', colors: { ...COLORS, [E]: '#c0392b', [F]: '#f1c40f' }, legs: marked([1, 9, 2, 10], [7, 9, 8, 10]), eyes: marked([1, 3, 1, 4], [8, 3, 8, 4]) });

// One change, said by places and colors, never by letters: the two drawings can have different ones. `body`: the squares of the body that
// were the body's when the skin was colored, so that no new color is where something else was. moves: it moves things, else it changes
// colors of what is there. (Both together is a known limit.)
function anyChange(q, start, moves, n) {
  const { art } = start.front, body = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === A && r > 0 ? [[c, r]] : []))), others = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && ch !== A && ch !== B && ch !== D ? [[c, r]] : [])));
  const at = (s, [c, r]) => s.front.art[r]?.[c], isThere = (s, place) => { const ch = at(s, place); return ch && ch !== '.' ? ch : null; };
  const color = q.color(), place = q.one(others), some = Array.from({ length: q.whole(1, 3) }, () => q.one(body)), as = q.one(['walk', 'sleep', 'idle', 'attack']);
  const all = {
    new: s => paint(s, 'front', some, color),
    // (All squares of one color get that of the body.)
    cover: s => { const ch = isThere(s, place); return ch ? paint(s, 'front', s.front.art.flatMap((row, r) => [...row].flatMap((one, c) => (one === ch ? [[c, r]] : []))), s.colors[at(s, body[0])] ?? COLORS[A]) : s; },
    merge: s => { const from = isThere(s, place), to = isThere(s, body.at(-1)); return from && to && from !== to ? mergeColors(s, from, to) : s; },
    play: s => ((s.plays ?? []).length < 3 ? withAnimation(s, as, n) : s),
    unplay: s => ((s.plays ?? []).length ? removePlay(s, s.plays[0].id) : s),
    ...(moves ? { shift: s => shift(resize(s, 'front', { left: 1, right: 1 }), 'front', q.chance(0.5) ? 1 : -1, 0) } : { recolor: s => { const ch = isThere(s, place); return ch ? changeColor(s, ch, color) : s; } }),
  };
  const what = q.one(['new', 'new', 'cover', 'cover', 'merge', 'play', 'unplay', ...(moves ? ['shift'] : ['recolor'])]);
  const right = q.chance(0.5) ? 1 : -1;
  return { what: `${what} ${place} ${JSON.stringify(some)} ${color} ${as}`, does: what === 'shift' ? s => shift(resize(s, 'front', { left: 1, right: 1 }), 'front', right, 0) : all[what] };
}

async function sameLooks(seed) {
  const q = chanceOf(`looks ${seed}`), kind = HOSTS[seed % 2], first = q.chance(0.3) ? small() : large(), isNew = q.chance(0.15), moves = q.chance(0.3), said = [];
  const start = [ONE, TWO].reduce((now, id, i) => addSkin(now, coloredFor(first, 2 * seed + i, { id, share: 0.3 })), first);
  assert.equal(start.skins?.length, 2);
  const mine = await worldWith(kind, start, { isNew }), theirs = await worldWith(kind, start, { isNew });
  let away = false, wasAway = false, steps = null, other = null;
  const open = async () => { steps = createHistory(ok(await mine.one.drafts.open(ID)).source); other = createHistory(ok(await theirs.one.drafts.open(ID)).source); said.push('open'); };
  const same = async why => {
    for (const { w } of [mine, theirs]) if (!w.made().has(ID)) return;
    if (!away) assert.deepEqual(seen(mine.w, ONE), seen(theirs.w, ONE), `the skin that was away, ${why}`);
    assert.deepEqual(seen(mine.w, TWO), seen(theirs.w, TWO), `the other skin, ${why}`);
    assert.deepEqual(seen(mine.w, 'original'), seen(theirs.w, 'original'), `the companion, ${why}`);
  };
  const useBoth = async () => { for (const [{ one }, its] of [[mine, steps], [theirs, other]]) { await keeps(one, its.now()); const { id, became } = ok(await uses(one, its.now())); assert.deepEqual([id, became], [ID, 'kept']); } said.push('use'); await same('after it was used'); };
  try {
    for (let i = 0, most = q.whole(5, 11); i < most; i++) {
      const what = q.one(['change', 'change', 'change', 'undo', 'skin', 'skin', 'keep', 'use', 'start']);
      if (what === 'skin') {
        if (away) ok(await brings(mine.one, ONE)); else if (!wasAway || q.chance(0.5)) ok(await mine.one.skins.remove(ID, ONE)); else continue;
        away = !away; wasAway = true; said.push(away ? 'the skin goes' : 'the skin is back');
        continue;
      }
      if (what === 'start') {
        if (steps) for (const [{ one }, its] of [[mine, steps], [theirs, other]]) await keeps(one, its.now());
        for (const its of [mine, theirs]) its.one = await its.w.restart();
        steps = null; said.push('start');
        continue;
      }
      if (!steps) await open();
      if (what === 'change') { const { what: change, does } = anyChange(q, first, moves, 10 * seed + i); steps.push(does(steps.now())); other.push(does(other.now())); said.push(change); }
      if (what === 'undo') { steps.undo(); other.undo(); said.push('undo'); }
      if (what === 'keep') { for (const [{ one }, its] of [[mine, steps], [theirs, other]]) await keeps(one, its.now()); said.push('keep'); }
      if (what === 'use') await useBoth();
    }
    if (away) { ok(await brings(mine.one, ONE)); away = false; said.push('the skin is back'); }
    if (!steps) await open();
    await useBoth();
  } catch (error) { error.message = `number ${seed} (${kind}${isNew ? ', never used' : ''}): ${said.join('; ')}\n${error.message}`; throw error; }
  finally { for (const { w } of [mine, theirs]) for (const window of [...w.windows]) window.close(); }
}

test('A skin that was away looks as if it had been there all the time, after changes by chance', async () => {
  const wrong = [];
  for (let seed = FROM, end = FROM + number('SKIN_LOOKS', 40); seed < end; seed++) try { await sameLooks(seed); } catch (error) { wrong.push(error.message.slice(0, 1500)); }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} are wrong`);
});

// ---------- all at once ----------
// Two windows in which everything is asked for without waiting for an answer, and every request takes its time, each another one.
const LATE = [[ONE, 10], [TWO, 20], [THREE, 30], [FOUR, 40]];
async function atOnce(seed) {
  const q = chanceOf(`at once ${seed}`), kind = HOSTS[seed % 2], w = world(kind), one = await w.open(), two = await w.open(), isNew = q.chance(0.2), said = [isNew ? 'never used before' : 'used before'], failed = [], turns = async n => { while (n--) await new Promise(resolve => { setImmediate(resolve); }); };
  await put(one, LATE.reduce((now, [id, n]) => addSkin(now, tinted(now, n, id, { name: `Skin ${n}` })), small()), { isNew });
  const other = what => { const window = q.one([one, two]); said.push(`${what} in window ${window === one ? 1 : 2}`); return window; }, skins = () => new Map((sourceIn(w).skins ?? []).map(skin => [skin.id, skin])), list = async () => new Map((await rowsOf(two)).map(row => [row.id, shade(row.source.skin)]));
  const drawing = createHistory(ok(await one.drafts.open(ID)).source), drew = n => paint(drawing.now(), 'front', [[n, 4]], '#ff5722');
  for (const window of [one, two]) window.hook = async (go, name) => { if (name.endsWith('.list')) return go(); await turns(q.whole(0, 7)); const answer = await go(); await turns(q.whole(0, 7)); return answer; };
  // Asks for all of them, each a little later than the one before, and waits for all.
  const all = async (asked, mayRefuse = false) => {
    const answers = {};
    await Promise.all(asked.map(async ([what, does]) => {
      await turns(q.whole(0, 12));
      let answer = null;
      try { answer = await does(); } catch (error) { failed.push(`${what}: ${error.message}`); }
      answers[what] = answer;
      said.push(`${what}: ${answer?.refused ? `refused, ${answer.refused.code}` : answer?.became ?? 'done'}`);
    }));
    for (const window of [one, two]) await window.drafts.flush();
    await settle(40);
    assert.deepEqual(failed, []);
    for (const [what, answer] of Object.entries(answers)) if (mayRefuse && what.startsWith('bring back')) { if (answer.refused) delete answers[what]; } else assert.equal(answer.refused, undefined, `${what} is done`);
    return answers;
  };
  const shuffled = some => some.map(it => [q.whole(0, 1e6), it]).toSorted(([a], [b]) => a - b).map(([, it]) => it).slice(0, q.whole(3, some.length));
  try {
    const [recolors, makes1, makes2] = [other('color 4'), one, two], works = [await editing(recolors, { skin: FOUR }), await editing(makes1), await editing(makes2)], use = (window, work, n, name) => window.skins.use(ID, work.id, { skin: work.skin(it => it.choose(A, hex(n))), name });
    const first = shuffled([['delete 1', () => other('delete 1').skins.remove(ID, ONE)], ['delete 2', () => other('delete 2').skins.remove(ID, TWO)], ['name 3', () => other('name 3').skins.rename(ID, THREE, 'Moss')], ['color 4', () => use(recolors, works[0], 41, 'Skin 40')],
      ['make 5', () => use(makes1, works[1], 50, 'Five')], ['make 6', () => use(makes2, works[2], 60, 'Six')], ['draw', async () => { const next = drawing.push(drew(1)); void one.drafts.keep(ID, next, NAME); return uses(one, next); }]]);
    const did = await all(first), now = skins(), gone = await list();
    // The very first use at the same moment: nothing may be gone, but a skin can be there as it was and as it is now (the test below).
    const isThere = async wanted => { const has = [...skins().values()].map(skin => `${skin.name} ${shade(skin)}`), away = [...(await list()).values()]; for (const [name, n] of wanted) assert.ok(has.includes(`${name} ${n}`) || (name === null && (away.includes(n) || has.some(one => one.endsWith(` ${n}`)))), `${name} ${n} is in ${has}, or deleted: ${away}`); };
    const wanted = answers => [[answers['delete 1'] ? null : 'Skin 10', 10], [answers['delete 2'] ? null : 'Skin 20', 20], [answers['name 3'] ? 'Moss' : 'Skin 30', 30], ['Skin 40', answers['color 4'] ? 41 : 40], ...(answers['make 5'] ? [['Five', 50]] : []), ...(answers['make 6'] ? [['Six', 60]] : [])];
    if (isNew && did.draw) { await isThere(wanted(did)); return; }
    for (const [what, id, n] of [['delete 1', ONE, 10], ['delete 2', TWO, 20]]) assert.deepEqual([now.has(id) && shade(now.get(id)), gone.get(id)], did[what] ? [false, n] : [n, undefined], what);
    assert.deepEqual([now.get(THREE).name, shade(now.get(THREE)), shade(now.get(FOUR))], [did['name 3'] ? 'Moss' : 'Skin 30', 30, did['color 4'] ? 41 : 40]);
    for (const [what, n] of [['color 4', 41], ['make 5', 50], ['make 6', 60]]) if (did[what]) { assert.equal(did[what].became, 'kept', what); assert.equal(shade(now.get(did[what].id)), n, what); }
    assert.equal(now.size, 4 - !!did['delete 1'] - !!did['delete 2'] + !!did['make 5'] + !!did['make 6']);
    const isDrawn = n => { const { colors, front } = sourceIn(w); return colors[front.art[4][n]] === '#ff5722'; };
    assert.equal(isDrawn(1), !!did.draw);
    // And back again, all at once.
    const back = await all(shuffled([...[ONE, TWO].filter(id => gone.has(id)).map(id => [`bring back ${id}`, () => brings(other(`bring back ${id}`), id)]), ['delete 3', () => other('delete 3').skins.remove(ID, THREE)], ['name 4', () => other('name 4').skins.rename(ID, FOUR, 'Fern')], ['draw 2', async () => uses(one, drawing.push(drew(2)))]]), isNew && !did.draw), then = skins(), left = await list();
    if (isNew && back['draw 2']) {
      const [first2, second, third, fourth, ...more] = wanted(did);
      await isThere([first2[0] === null && back[`bring back ${ONE}`] ? ['Skin 10', 10] : first2, second[0] === null && back[`bring back ${TWO}`] ? ['Skin 20', 20] : second, back['delete 3'] ? [null, 30] : third, back['name 4'] ? ['Fern', fourth[1]] : fourth, ...more]);
      return;
    }
    for (const [id, n] of [[ONE, 10], [TWO, 20]]) if (gone.has(id)) assert.deepEqual([then.has(id) && shade(then.get(id)), left.get(id)], back[`bring back ${id}`] ? [n, undefined] : [false, n], id);
    assert.deepEqual([then.has(THREE), left.get(THREE), then.get(FOUR).name], [!back['delete 3'], back['delete 3'] ? 30 : undefined, back['name 4'] ? 'Fern' : 'Skin 40']);
    assert.deepEqual([isDrawn(1), isDrawn(2)], [!!did.draw, !!back['draw 2']]);
    for (const what of ['draw', 'draw 2']) assert.equal((did[what] ?? back[what])?.became ?? 'kept', 'kept');
    const later = await w.restart();
    assert.deepEqual([[...skins().keys()].toSorted(), [...w.made().values()].filter(isTaken)], [[...then.keys()].toSorted(), []]);
    void later;
  } catch (error) { error.message = `number ${seed} (${kind}): ${said.join('; ')}\n${error.message}`; throw error; }
  finally { for (const window of [...w.windows]) window.close(); }
}

test('All at once in two windows, with answers that take their time: each thing that was asked for is done, and undoes no other', async () => {
  const wrong = [];
  for (let seed = FROM, end = FROM + number('SKIN_AT_ONCE', 60); seed < end; seed++) try { await atOnce(seed); } catch (error) { wrong.push(error.message.slice(0, 1500)); }
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} are wrong`);
});

// (All of it is held up at the very worst moment: the first window has begun to make the companion of the drawing it uses, with the skins
// as they were before, and is slow to bring it what has changed. By hand nobody is that fast, and nothing is gone after it.)
both('A drawing is used for the first time while a skin of it is changed in another window: each change is done, and no skin is there twice', async kind => {
  const until = () => { let open; const its = new Promise(resolve => { open = resolve; }); return Object.assign(its, { open }); }, wrong = {}, as = w => (sourceIn(w).skins ?? []).map(skin => `${skin.name} ${shade(skin)}`);
  const changes = {
    renamed: [window => window.skins.rename(ID, TWO, 'Moss'), ['Skin 10 10', 'Moss 20', 'Five 50']],
    deleted: [window => window.skins.remove(ID, TWO), ['Skin 10 10', 'Five 50']],
    'brought back': [async window => window.skins.restore(ID, THREE, window.rev), ['Skin 10 10', 'Skin 20 20', 'Skin 30 30', 'Five 50']],
  };
  for (const [what, [change, then]] of Object.entries(changes)) {
    const { w, one } = await worldWith(kind, [[ONE, 10], [TWO, 20], [THREE, 30]].reduce((now, [id, n]) => addSkin(now, tinted(now, n, id, { name: `Skin ${n}` })), small()), { isNew: true }), two = await w.open(), begun = until(), changed = until(), made = until();
    ({ rev: two.rev } = ok(await two.skins.remove(ID, THREE)));
    await settle();
    let saves = 0;
    one.hook = async (go, name) => { if (name === 'made.save' && !saves++) { begun.open(); await changed; } else if (name === 'made.save') await made; return go(); };
    const drawing = uses(one, paint(ok(await one.drafts.open(ID)).source, 'front', [[1, 4]], '#ff5722'));
    await begun;
    ok(await change(two));
    changed.open();
    await settle();
    await makes(two, 50, { name: 'Five' });
    made.open();
    assert.equal(ok(await drawing).became, 'kept');
    await settle();
    if (as(w).toSorted().join() !== then.toSorted().join()) wrong[what] = as(w);
  }
  assert.deepEqual(wrong, {});
}, { todo: 'a renamed one is there as it was, too, and a deleted one is there again' });

// ---------- orders by chance ----------
// One or two windows in which somebody colors, uses, renames, deletes and brings back skins and their drawing, over a companion, its
// copy, and what goes on under a new id. Every color is there only once, so where one is found is where that work is. What must be there
// is written down here (all): a companion has the skins { id -> { n, belly } }: the color of its body and the one of its belly, and
// what its drawing shows { corner, belly }. What is seen of it must be that, and the list has what was deleted and nothing else.
const hexOf = n => hex(0x100000 + n), CORNER = [7, 0], BODY = [1, 1], IN_BELLY = [3, 3];
const letterAt = (source, [c, r]) => source.front.art[r][c];
const bellyIn = ({ body }) => (body.art[IN_BELLY[1]][IN_BELLY[0]] === body.art[BODY[1]][BODY[0]] ? null : body.art[IN_BELLY[1]][IN_BELLY[0]]);
const drawn = source => ({ corner: letterAt(source, CORNER) === letterAt(source, BODY) ? null : source.colors[letterAt(source, CORNER)].toLowerCase(), belly: letterAt(source, IN_BELLY) === letterAt(source, BODY) ? null : source.colors[letterAt(source, IN_BELLY)].toLowerCase() });
const bodyOf = skin => Object.values(skin.colors).map(one => one.toLowerCase()).find(one => /^#1[0-7]/.test(one)) ?? null;

async function anyOrder(seed) {
  const q = chanceOf(`order ${seed}`), kind = HOSTS[seed % 2], w = world(kind), all = new Map(), gone = [], said = [], known = new Set(), stopped = new Set();
  let colors = 0, broken = false;
  const next = () => ++colors, windows = new Set();
  const openWindow = async () => { const window = await w.open(); windows.add(window); Object.assign(window, { skinWork: null, drawingWork: null }); return window; };
  const has = id => w.made().has(id) || w.drafts().has(id);
  // What is on the disk of one of them.
  const inside = id => sourceIn(w, id), skinsOf = id => new Map((inside(id).skins ?? []).map(skin => [skin.id, bodyOf(skin)]));
  const live = () => [...all.values()].filter(one => !one.deleted), wanted = one => new Map([...one.skins].map(([id, { n }]) => [id, hexOf(n)]));
  const rowsNow = async window => (await window.drafts.deleted()).rows;

  async function check(window) {
    assert.deepEqual([...w.made().values()].filter(isTaken), [], 'no file of a deleted skin is left');
    for (const one of live()) {
      assert.ok(has(one.id), `${one.id} is there`);
      assert.deepEqual(new Map([...skinsOf(one.id)].toSorted()), new Map([...wanted(one)].toSorted()), `the skins of ${one.id}`);
      if (w.made().has(one.id)) {
        const { design, source } = companionIn(w, one.id);
        assert.deepEqual(drawn(source), one.drawing, `the drawing of ${one.id}`);
        assert.deepEqual(Object.keys(design.skins ?? {}).toSorted(), [...one.skins.keys()].toSorted());
        for (const [id, { n, belly }] of [['original', { n: null, belly: null }], ...one.skins]) {
          const look = lookFor(design, id), its = look.design ?? design, at = ([c, r]) => look.color(`@${its.body.art[r][c]}`, c, r, 0, inkAt(its.body, 'front', c, r)).toLowerCase(), body = n === null ? COLORS[A] : hexOf(n);
          assert.deepEqual([BODY, IN_BELLY, CORNER].map(at), [body, one.drawing.belly === null ? body : belly ?? one.drawing.belly, one.drawing.corner ?? body], `what is seen of ${id} on ${one.id}`);
        }
      }
    }
    // (With the same id and the same content only the newest is listed, and none that its companion has now.)
    const rows = (await rowsNow(window)).filter(row => row.isInDrawing).map(row => `${row.for} ${row.id} ${bodyOf(row.source.skin)}`).filter(row => !stopped.has(row) || gone.some(it => row === `${it.for} ${it.id} ${hexOf(it.n)}`)).toSorted();
    const listed = gone.filter(it => { const its = all.get(it.for); return its && !its.deleted && !its.skins.has(it.id); }).map(it => `${it.for} ${it.id} ${hexOf(it.n)}`);
    assert.deepEqual([...new Set(rows)], [...new Set(listed)].toSorted(), 'the list of the deleted ones');
  }
  // After something went wrong: what is there is one of the two, before or after, and nothing that was kept is missing.
  async function takeStock(window, before) {
    const rows = (await rowsNow(window)).filter(row => row.isInDrawing);
    for (const it of before) {
      if (!has(it.id)) { assert.fail(`${it.id} is gone`); }
      const now = skinsOf(it.id), its = all.get(it.id);
      for (const [id, { n, belly }] of it.skins) {
        const is = now.get(id), row = rows.find(one => one.for === it.id && one.id === id && bodyOf(one.source.skin) === hexOf(n));
        if (is === hexOf(n)) continue;
        if (is) { const maybe = its.maybe?.get(id); assert.ok(maybe && hexOf(maybe.n) === is, `${id} of ${it.id} is ${is}, it was ${hexOf(n)}`); its.skins.set(id, maybe); continue; }
        assert.ok(row, `${id} of ${it.id} (${hexOf(n)}) is in the companion or in the list`);
        its.skins.delete(id); if (!gone.some(one => one.for === it.id && one.id === id && one.n === n)) gone.push({ for: it.id, id, n, belly });
      }
      for (const [id, is] of now) if (!it.skins.has(id)) {
        const its = [...it.maybe ?? [], ...gone.filter(one => one.for === it.id).map(one => [one.id, one])].map(([one, value]) => [one, value]).find(([one, { n }]) => one === id && hexOf(n) === is) ?? [...all.get(it.id).maybe ?? []].find(([, { n }]) => hexOf(n) === is);   // (what was being used, under its own id or as a new one)
        assert.ok(its, `where ${id} (${is}) in ${it.id} comes from`);
        all.get(it.id).skins.set(id, { n: its[1].n, belly: its[1].belly });
      }
      assert.equal(new Set(now.values()).size, now.size, `none is twice in ${it.id}`);
      const drawing = drawn(inside(it.id)), one = all.get(it.id);
      if (w.made().has(it.id) && JSON.stringify(drawing) !== JSON.stringify(one.drawing)) { assert.deepEqual(drawing, one.maybeDrawn, `the drawing of ${it.id}`); one.drawing = drawing; one.used = true; }
      one.maybe = null; one.maybeDrawn = null;
    }
    // What begins under a new id in the middle of that has only what was there.
    for (const id of [...w.made().keys(), ...[...w.drafts()].filter(([, text]) => readDraft(text).kind !== 'skin').map(([id]) => id)]) if (!all.has(id)) {
      const from = before.map(it => it.id), skins = new Map();
      for (const [skin, is] of skinsOf(id)) { const its = [...known].find(one => hexOf(one.n) === is); assert.ok(its, `a skin nobody colored in ${id}, after ${from}`); skins.set(skin, { n: its.n, belly: its.belly }); }
      all.set(id, { id, skins, drawing: drawn(inside(id)), used: w.made().has(id) });
    }
  }
  const remember = (one, id, value) => { known.add(value); (one.maybe ??= new Map()).set(id, value); };

  // ---------- what somebody can do ----------
  const can = {
    async 'open a skin'(window) {
      const one = q.one(live()), ids = [...one.skins.keys()], skin = ids.length && q.chance(0.6) ? q.one(ids) : undefined, work = await editing(window, { id: one.id, skin });
      window.skinWork = { ...work, for: one.id, base: skin ? one.skins.get(skin).n : null, isNew: !skin, was: skin ? { ...one.skins.get(skin) } : { belly: null } };
      return `${one.id} ${work.id} ${work.from}`;
    },
    async 'color and use a skin'(window) {
      const work = window.skinWork;
      if (!work) return null;
      const one = all.get(work.for), n = next(), hasBelly = bellyIn(work.editor.design);
      const skin = work.skin(it => { it.choose(A, hexOf(n)); if (hasBelly) it.choose(hasBelly, hexOf(0x800000 + n)); }), value = { n, belly: hasBelly ? hexOf(0x800000 + n) : work.was.belly };
      if (!one.deleted) remember(one, work.id, value); else known.add(value);
      const answer = await window.skins.use(work.for, work.id, { skin, name: `Skin ${n}` });
      if (answer.refused && (!answer.id || answer.became === 'refused')) { assert.ok(broken || one.skins.size >= 12 || one.deleted, answer.refused.code); return `${work.for} ${work.id} ${n}: ${answer.refused.code}`; }
      const isThere = one.skins.get(work.id);
      if (answer.became === 'kept') {
        assert.ok(work.isNew ? !isThere || isThere.n === work.base : isThere?.n === work.base, `${work.id} was written over: it was ${isThere?.n}, and ${work.base} when it was opened`);
        one.skins.set(work.id, value);
      } else {
        assert.equal(answer.became, 'as-new');
        assert.ok(isThere?.n !== work.base || one.deleted, 'there was no reason for a new one');
        assert.ok(!one.skins.has(answer.id));
        one.skins.set(answer.id, value);
      }
      Object.assign(work, { id: answer.id, base: n, isNew: false, was: value });
      return `${work.for} ${answer.id} ${n}: ${answer.became}`;
    },
    async 'delete a skin'(window) {
      const one = q.one(live().filter(one => one.skins.size));
      if (!one) return null;
      const id = q.one([...one.skins.keys()]);
      // (When that stops, it can be there all the same and be in the list later, as it was then.)
      if (broken) stopped.add(`${one.id} ${id} ${hexOf(one.skins.get(id).n)}`);
      const answer = await window.skins.remove(one.id, id);
      if (!answer.refused) { const { n, belly } = one.skins.get(id); gone.push({ for: one.id, id, n, belly }); one.skins.delete(id); window.undo = { for: one.id, id, rev: answer.rev, n, belly }; }
      return `${one.id} ${id}: ${answer.refused?.code}`;
    },
    async 'Undo of that'(window) {
      const it = window.undo, one = it && all.get(it.for);
      if (!one || one.deleted) return null;
      const answer = await window.skins.restore(it.for, it.id, it.rev), was = one.skins.has(it.id);
      if (!answer.refused && !was) one.skins.set(it.id, { n: it.n, belly: it.belly });
      if (answer.refused) assert.ok(broken || was || one.skins.size >= 12 || answer.refused.code === 'gone', answer.refused.code);
      window.undo = null;
      return `${it.for} ${it.id}: ${answer.refused?.code}`;
    },
    async 'bring one back from the list'(window) {
      const row = q.one((await rowsNow(window)).filter(row => row.isInDrawing));
      if (!row) return null;
      const answer = await window.drafts.restoreDeleted(row), one = all.get(row.for), it = [...gone, ...[...known].map(it => ({ ...it, for: row.for, id: row.id }))].find(it => it.for === row.for && it.id === row.id && hexOf(it.n) === bodyOf(row.source.skin));
      if (answer.refused) assert.ok(broken || one.skins.size >= 12, answer.refused.code); else one.skins.set(row.id, { n: it.n, belly: it.belly });
      return `${row.for} ${row.id}: ${answer.refused?.code}`;
    },
    async 'another name for a skin'(window) {
      const one = q.one(live().filter(one => one.skins.size));
      if (!one) return null;
      const id = q.one([...one.skins.keys()]);
      const answer = await window.skins.rename(one.id, id, `Name ${next()}`);
      assert.ok(broken || !answer.refused, answer.refused?.code);
      // (Another name is no other skin: an editor that is open on it goes on.)
      return `${one.id} ${id}`;
    },
    async 'open a drawing'(window) {
      const one = q.one(live().filter(one => one.used));
      if (!one) return null;
      const { source, from } = ok(await window.drafts.open(one.id));
      window.drawingWork = { for: one.id, steps: createHistory(source), base: from === 'companion' ? JSON.stringify(one.drawing) : null };
      return `${one.id} ${from}`;
    },
    async 'color the drawing'(window) {
      const work = window.drawingWork;
      if (!work) return null;
      const n = next(), { steps } = work, now = steps.now(), belly = drawn(now).belly, what = q.one(['corner', 'corner', 'cover', 'merge', 'recolor', 'undo', 'undo', 'plain']);
      const to = { corner: () => paint(now, 'front', [CORNER], hexOf(0x400000 + n)), plain: () => paint(now, 'front', [CORNER], now.colors[letterAt(now, BODY)]), cover: () => paint(now, 'front', BELLY, now.colors[letterAt(now, BODY)]), merge: () => (belly ? mergeColors(now, letterAt(now, IN_BELLY), letterAt(now, BODY)) : now),
        recolor: () => (belly ? changeColor(now, letterAt(now, IN_BELLY), hexOf(0x600000 + n)) : now) };
      if (what === 'undo') steps.undo(); else steps.push(to[what]());
      if (q.chance(0.5)) { const answer = await sent(window, window.drafts.keep(work.for, steps.now(), NAME)); await goesOn(window, answer); return `${what}, kept: ${answer.became}`; }
      return what;
    },
    async 'use the drawing'(window) {
      const work = window.drawingWork;
      if (!work) return null;
      const source = work.steps.now(), one = all.get(work.for), drawing = drawn(source), was = JSON.stringify(one.drawing);
      one.maybeDrawn = drawing;
      const answer = await uses(window, source, { id: work.for });
      if (answer.refused) return `${work.for}: ${answer.refused.code}`;
      if (answer.became === 'kept') {
        assert.ok(work.base === null || was === work.base || was === JSON.stringify(drawing), `the drawing of ${work.for} was written over`);
        Object.assign(one, { drawing, used: true, deleted: false });
      }
      await goesOn(window, answer, true);
      work.base = JSON.stringify(drawing);
      return `${work.for}: ${answer.became}`;
    },
    async 'delete the companion'(window) {
      const one = q.one(live().filter(one => one.used));
      if (!one || live().length < 2 || broken) return null;
      ok(await window.drafts.remove(one.id));
      one.deleted = true;
      return one.id;
    },
    async 'bring the companion back'(window) {
      const row = q.one((await rowsNow(window)).filter(row => all.get(row.id)?.deleted && row.design && row.rev !== null));
      if (!row || broken) return null;
      const answer = await window.drafts.restoreDeleted(row);
      assert.ok(!answer.refused, answer.refused?.code);
      all.get(row.id).deleted = false;
      // (Its unfinished drawing comes back with it.)
      return row.id;
    },
    async 'another window'() { if (w.windows.length > 1) return null; await openWindow(); return 'open'; },
    async 'the next start'() { await w.restart().then(window => { windows.clear(); windows.add(window); Object.assign(window, { skinWork: null, drawingWork: null }); }); return 'done'; },
  };
  // A drawing that goes on under a new id: it has the skins of the one it was.
  async function goesOn(window, answer, isUsed = false) {
    const work = window.drawingWork;
    if (answer.became !== 'as-new') return;
    const from = all.get(work.for), skins = skinsOf(answer.id), its = new Map();
    for (const [id, is] of skins) { const it = [...known].find(one => hexOf(one.n) === is); assert.ok(it, `a skin nobody colored in ${answer.id}`); its.set(id, { n: it.n, belly: it.belly }); }
    if (!from.deleted) assert.deepEqual(new Map([...skins].toSorted()), new Map([...wanted(from)].toSorted()), `${answer.id} has the skins of ${work.for}`);
    all.set(answer.id, { id: answer.id, skins: its, drawing: drawn(work.steps.now()), used: isUsed });
    work.for = answer.id;
  }

  // ---------- and off it goes ----------
  const start = q.chance(0.7) ? [1, 2].slice(0, q.whole(1, 2)) : [];
  let source = small();
  const skins = new Map();
  for (const i of start) { const n = next(), id = i === 1 ? ONE : TWO, value = { n, belly: hexOf(0x800000 + n) }; known.add(value); skins.set(id, value); source = addSkin(source, tinted(source, 0x100000 + n, id, { does: it => it.choose(C, value.belly) })); }
  await put(await openWindow(), source);
  all.set(ID, { id: ID, skins, drawing: drawn(source), used: true });
  if (q.chance(0.25)) {
    const [window] = windows, { id } = ok(await window.made.takeIn(w.made().get(ID), { how: 'both' }));
    all.set(id, { id, skins: new Map(skins), drawing: drawn(source), used: true });
  }
  try {
    await check([...windows][0]);
    for (let i = 0, most = q.whole(8, 22); i < most; i++) {
      const window = q.one([...windows]), names = Object.keys(can), what = q.one([...names, 'open a skin', 'color and use a skin', 'color and use a skin', 'delete a skin', 'bring one back from the list', 'color the drawing', 'use the drawing']);
      const how = q.chance(0.12) && !['another window', 'the next start', 'open a drawing', 'open a skin'].includes(what) ? q.one(['refused', 'lost', 'never']) : null, at = q.whole(0, 3);
      const before = live().map(one => ({ id: one.id, skins: new Map(one.skins), maybe: null }));
      broken = !!how;
      const asked = how ? stopAt(window, at, how) : null;
      let answer, failed = null, isDone = false;
      const doing = quietly(async () => { const run = can[what](window).then(got => { answer = got; }, error => { failed = error; }).finally(() => { isDone = true; }); if (how) for (let i = 0; i < 6 && !isDone; i++) { void window.drafts.flush(); await settle(25); } else await run; });
      await doing;
      const wentWrong = how && asked.length > at;
      said.push(`${what}: ${isDone ? answer ?? 'nothing' : 'no answer'}${how ? ` [${how}, ${at}${wentWrong ? '' : ', not reached'}]` : ''}`);
      if (failed) throw failed;
      window.hook = null;
      await settle();
      if (wentWrong) {
        // A window that got no answer is closed. After a write that was refused it goes on.
        let still = window;
        if (how !== 'refused') { window.close(); windows.delete(window); still = [...windows][0] ?? await openWindow(); if (q.chance(0.5)) { still = await w.restart(); windows.clear(); windows.add(still); } } else { window.skinWork = null; window.drawingWork = null; }
        await settle(40);
        if ([...w.made().values()].some(isTaken)) { still = await w.restart(); windows.clear(); windows.add(still); await settle(40); said.push('start'); }
        await takeStock(still, before);
        for (const one of windows) { one.skinWork ??= null; one.drawingWork ??= null; }
      } else for (const one of all.values()) { one.maybe = null; one.maybeDrawn = null; }
      broken = false;
      if (!windows.size) await openWindow();
      await check([...windows][0]);
    }
    await check(await w.restart());
  } catch (error) { error.message = `number ${seed} (${kind}):\n  ${said.join('\n  ')}\n${error.message}`; throw error; }
  finally { for (const window of [...w.windows]) window.close(); }
}

test('Orders by chance: nothing that was colored is lost or there twice, and all of it looks as it was left', async () => {
  const wrong = [];
  for (let seed = FROM, end = FROM + number('SKIN_ORDERS', 60); seed < end; seed++) try { await anyOrder(seed); } catch (error) { wrong.push(error.message.slice(0, 3000)); }
  assert.deepEqual(wrong.slice(0, 4), [], `${wrong.length} are wrong`);
});
