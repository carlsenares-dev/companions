// The animations somebody drew for their own companion, in its editor's tab "Animations", without a page: which row each stands in,
// what a click on one does and what taking it off leaves (maker/editor/own-moves.js), and what the host is told and what is
// kept while one is being drawn on its own screen (maker/editor/play-draft.js), which is one step of the companion's
// (visited in maker/editor/work.js). How they look and where the keyboard goes: tools/editor-own-rows.test.mjs. All of it together, in a
// browser: ownMoves in tools/check-editor.mjs.
//   node --test tools/editor-own-moves.test.mjs
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MADE_DEFAULTS, MADE_MOVES } from '../engine/made-moves.js';
import { keyOf, momentsOf, picked } from '../maker/editor/moves.js';
import { nextName, ownMoves, ownPicked } from '../maker/editor/own-moves.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import { cleanSource, keepPlay, PAINT_LETTERS, pickMove, playToOpen, removePlay, setKind } from '../maker/source.js';
import { animated, flat, given, heaviest, playId } from './lib/made-plays.mjs';

const read = async name => cleanSource(JSON.parse(await readFile(new URL(`./maker/${name}.json`, import.meta.url), 'utf8')));
const [bit, jellyfish] = (await Promise.all(['bit', 'jellyfish'].map(read))).map(source => ({ ...source, picks: {} }));
const made = source => build(source, { name: '' }), own = source => ownMoves(source, made(source)), DEFAULTS = MADE_DEFAULTS.legs.idle, id = playId(1);
const kept = (source, as, n = 1, pick = true) => keepPlay(source, animated(source, as, n), { pick }).source;
const row = (source, as) => own(source).rows[as].map(one => [one.id, one.on, one.plays, one.why]);
const wider = source => ({ ...source, plays: source.plays.map(play => ({ ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(line => `${line}.`) })) })) });
const FULL = Object.keys(MADE_MOVES).filter(one => MADE_MOVES[one].as.includes('idle')).slice(0, 12);

// ---------- the rows ----------
test('without any there is a row for each moment they can draw one for, and all of them are empty', () => {
  assert.deepEqual(own(bit), { rows: { walk: [], sleep: [], attack: [], idle: [] }, gone: [], isFull: false });
  assert.deepEqual(own(jellyfish), { rows: { fly: [], sleep: [], attack: [], idle: [] }, gone: [], isFull: false });
  assert.deepEqual(ownMoves(bit, null), own(bit), 'also before it has been built');
});

test('each stands in the row of its moment, whether it\'s picked or not', () => {
  const source = kept(kept(kept(bit, 'sleep', 1), 'sleep', 2, false), 'idle', 3);
  assert.deepEqual([row(source, 'sleep'), row(source, 'idle'), row(source, 'walk')], [[[playId(1), true, true, null], [playId(2), false, false, null]], [[playId(3), true, true, null]], []]);
  assert.equal(own(source).rows.sleep[1].play, source.plays[1], 'it is the one in the source');
});

test('sixteen are the most', () => {
  const some = Array.from({ length: 16 }, (_, i) => flat('sleep', [bit.front.art], { n: i + 1 }));
  assert.deepEqual([own({ ...bit, plays: some.slice(1) }).isFull, own({ ...bit, plays: some }).isFull], [false, true]);
});

test('one that is picked and can\'t be played says why, and one that isn\'t picked says nothing', () => {
  const source = wider(kept(bit, 'sleep'));
  assert.deepEqual(row(source, 'sleep'), [[id, true, false, 'size']]);
  assert.deepEqual(row({ ...source, picks: {} }, 'sleep'), [[id, false, false, null]]);
  const empty = { ...source, plays: [{ ...source.plays[0], pictures: [{ art: bit.front.art.map(line => '.'.repeat(line.length)), ms: 200 }] }] };
  assert.deepEqual(row(empty, 'sleep'), [[id, true, false, 'empty']]);
  assert.deepEqual(momentsOf(source, made(source).design).find(({ as }) => as === 'sleep').on, [made(bit).design.moves.sleep], 'and what it does instead is on');
});

test('one whose moment the body no longer has is in no row, and is there again with that body', () => {
  const walks = kept(bit, 'walk'), floats = setKind(walks, 'floats');
  assert.deepEqual(own(floats).gone.map(one => [one.id, one.on, one.why]), [[id, false, 'walk']]);
  assert.ok(!Object.hasOwn(own(floats).rows, 'walk'));
  assert.equal(ownPicked(floats, id).source, floats, 'and nobody can pick it');
  assert.deepEqual([own(setKind(floats, 'legs')).gone, row(setKind(floats, 'legs'), 'walk')[0][1]], [[], true]);
  const lands = setKind(kept(jellyfish, 'fly'), 'noLegs');
  assert.deepEqual(own(lands).gone.map(one => [one.id, one.why]), [[id, 'fly']]);
  // It isn't picked, and that says the same: there's nothing the build step would say about it.
  assert.deepEqual(own({ ...floats, picks: {} }).gone.map(one => one.why), ['walk']);
});

test('one that floats has a row for flying, with the way it does that by itself', () => {
  const fly = source => momentsOf(source, made(source).design).find(({ as }) => as === 'fly'), { several, on, tiles, waits } = fly(jellyfish);
  assert.deepEqual([several, on, tiles.map(one => [one.id, one.on]), waits], [false, [null], [[null, true]], []]);
  const flies = kept(jellyfish, 'fly');
  assert.deepEqual([fly(flies).on, fly(flies).own, row(flies, 'fly')], [[], [id], [[id, true, true, null]]]);
  const back = picked(flies, made(flies).design, 'fly', null);
  assert.deepEqual([back.source.picks, back.source.plays, back.key], [{}, flies.plays, 'far'], 'which takes its place, and it is still there');
  assert.deepEqual(picked(jellyfish, made(jellyfish).design, 'fly', null), { source: jellyfish, key: 'far', full: false }, 'and is no step while it\'s on');
  assert.equal(fly(bit), undefined);
});

// ---------- picking ----------
test('where only one can be on it takes the place of what was, and a second click only plays it', () => {
  const source = pickMove(kept(kept(bit, 'sleep', 1, false), 'sleep', 2, false), 'sleep', 'dig'), one = ownPicked(source, playId(1));
  assert.deepEqual([one.source.picks, one.key, one.full], [{ sleep: playId(1) }, 'nap', false]);
  assert.deepEqual(ownPicked(one.source, playId(1)), { source: one.source, key: 'nap', full: false });
  assert.deepEqual(ownPicked(one.source, playId(2)).source.picks, { sleep: playId(2) });
});

test('for now and then it joins the others, and taking it off gives what was there before', () => {
  const source = kept(bit, 'idle', 1, false), on = ownPicked(source, id);
  assert.deepEqual([on.source.picks, on.key], [{ idle: [...DEFAULTS, id] }, `stage.${id}`]);
  const off = ownPicked(on.source, id);
  assert.deepEqual([off.source.picks, off.key], [{}, null], 'nobody chose anything, so it does what it does by itself');
  // Beside something else somebody chose.
  const chosen = { ...source, picks: { idle: ['popup'] } };
  assert.deepEqual(ownPicked(ownPicked(chosen, id).source, id).source.picks, { idle: ['popup'] });
  // Somebody took everything off, before or after.
  const alone = { ...source, picks: { idle: [id] } };
  assert.deepEqual(ownPicked(alone, id).source.picks, { idle: [] });
  const none = { ...source, picks: { idle: [] } }, only = ownPicked(none, id);
  assert.deepEqual([only.source.picks, ownPicked(only.source, id).source.picks], [{ idle: [id] }, { idle: [] }]);
  assert.deepEqual(removePlay(alone, id).picks, {}, 'deleted is something else: then it does what it does by itself');
});

test('a thirteenth isn\'t picked, and says so', () => {
  const source = { ...kept(bit, 'idle', 1, false), picks: { idle: FULL } };
  assert.equal(cleanSource(source).picks.idle.length, 12);
  assert.deepEqual(ownPicked(source, id), { source, key: null, full: true });
});

test('the preview is asked for each by a key it knows', () => {
  assert.deepEqual(['walk', 'fly', 'sleep', 'attack', 'idle'].map(as => keyOf(as, id)), ['near', 'far', 'nap', 'pests:bug', `stage.${id}`]);
});

test('a new one gets the first number none of them has', () => {
  const named = (...names) => ({ plays: names.map(name => ({ name })) }), nameOf = n => `My animation ${n}`;
  assert.deepEqual([nextName(bit, nameOf), nextName(named('My animation 1', 'Hoppla'), nameOf), nextName(named('My animation 2'), nameOf), nextName(named('My animation 1', 'My animation 2'), nameOf)], ['My animation 1', 'My animation 2', 'My animation 1', 'My animation 3']);
  assert.equal(nextName(named('Mine'), () => 'Mine'), 'Mine', 'a text without the number ends it, too');
});

// ---------- while one is being drawn ----------
// A host that writes down what it's told.
function drawing(source, { which = playId(9), answer = () => 'kept' } = {}) {
  const told = [], draft = createPlayDraft({ source, name: 'Bo', id: which, tell(now) { told.push(now); return answer(now); } });
  return { draft, told };
}

test('every step is told as the companion with the animation in it, not picked yet, and the same answer gives the same source', async () => {
  const { draft, told } = drawing(bit), [one, two] = [animated(bit, 'sleep', 9), animated(bit, 'sleep', 9, { squares: 5 })];
  assert.equal(await draft.take(null, 'none'), 'kept');
  assert.equal(draft.now(), bit, 'nobody has begun: it\'s the very source');
  assert.equal(await draft.take(one, null), 'kept');
  assert.deepEqual([draft.now().plays, draft.now().picks], [[one.play], {}]);
  draft.take(two, null); draft.take(one, null);
  assert.equal(told[3], told[1]);
  // Undone to nothing.
  draft.take(null, 'none');
  assert.deepEqual([told.at(-1) === bit, draft.now() === bit, draft.used().source === bit], [true, true, true]);
});

test('one that was picked stays so on the way, also for another moment, and one that wasn\'t doesn\'t become so', () => {
  const was = kept(bit, 'sleep', 9), sleeps = drawing(was), again = { ...animated(bit, 'attack', 9) };
  sleeps.draft.take(again, null);
  assert.deepEqual([sleeps.draft.now().picks, sleeps.draft.now().plays.length], [{ attack: playId(9) }, 1]);
  const loose = drawing({ ...was, picks: { sleep: 'dig' } });
  loose.draft.take(again, null);
  assert.deepEqual([loose.draft.now().picks, loose.draft.used().source.picks, loose.draft.used().says], [{ sleep: 'dig' }, { sleep: 'dig', attack: playId(9) }, null]);
});

test('nothing different is the very source it began with', () => {
  const was = kept(bit, 'idle', 9), { draft, told } = drawing(was);
  draft.take({ play: was.plays[0], colors: was.colors, follows: was.follows ?? {} }, null);
  assert.deepEqual([told[0] === was, draft.used().source === was], [true, true]);
});

test('one that was only opened, with nothing changed in it, is picked once it\'s used', () => {
  const was = kept(bit, 'sleep', 9, false), { draft, told } = drawing(was), { out } = createPlayWork(playToOpen(was, made(was).design, playId(9))).result();
  const { source, says, problem } = draft.used(out);
  assert.deepEqual([source.picks, says, problem, told.length], [{ sleep: playId(9) }, null, null, 0]);
  assert.deepEqual([source.plays, source.colors, draft.now() === was], [was.plays, was.colors, true], 'and nothing else is different');
  const full = { ...kept(bit, 'idle', 9, false), picks: { idle: FULL } }, twelve = drawing(full), idle = createPlayWork(playToOpen(full, made(full).design, playId(9))).result();
  const { work } = at(full), used = twelve.draft.used(idle.out);
  work.visited({ ...used, id: playId(9), used: true });
  assert.deepEqual([used.source === full, used.says, work.state().message, work.can().undo], [true, 'twelve', { at: 'moves', key: 'twelve' }, false], 'no step, and its row says why');
});

test('while it can\'t be shown the last one that could be stays, for the host and on the way out', () => {
  const { draft, told } = drawing(bit), one = animated(bit, 'sleep', 9);
  draft.take(one, null);
  for (const why of ['empty', 'room', 'size', 'kind', 'wrong']) assert.equal(draft.take(null, why), undefined);
  assert.deepEqual([told.length, draft.now().plays, draft.used().source.plays], [1, [one.play], [one.play]]);
});

test('when the host can\'t keep it, that is its answer, and the draft is still there', async () => {
  const { draft } = drawing(bit, { answer: () => Promise.reject(new Error('full')) }), one = animated(bit, 'sleep', 9);
  await assert.rejects(draft.take(one, null), /full/);
  assert.deepEqual([draft.now().plays, draft.problem(), draft.isTold()], [[one.play], null, true]);
});

test('twelve for now and then: it is kept and not picked', () => {
  const full = { ...bit, picks: { idle: FULL } }, { draft } = drawing(full);
  draft.take(animated(bit, 'idle', 9), null);
  const { source, says, problem } = draft.used();
  assert.deepEqual([source.plays.length, source.picks, says, problem], [1, full.picks, 'twelve', null]);
});

test('no color is left: it says so, and the last one that could be kept stays', async () => {
  // Every letter there is belongs to the companion.
  const colors = Object.fromEntries([...PAINT_LETTERS].map((ch, i) => [ch, `#0000${(16 + i).toString(16)}`]));
  const rows = Array.from({ length: 8 }, (_, r) => PAINT_LETTERS.slice(r * 8, r * 8 + 8)), full = cleanSource({ ...bit, kind: 'noLegs', colors, front: { ...bit.front, art: rows, eyes: { how: 'none' }, legs: { how: 'none' }, arms: { how: 'none' } }, side: { from: 'front' } });
  assert.equal(Object.keys(full.colors).length, 64);
  const { draft, told } = drawing(full), fits = { play: flat('idle', [rows], { n: 9 }), colors, follows: {} }, over = { ...fits, colors: { ...colors, A: '#e5484d' } };
  draft.take(fits, null);
  const last = draft.now();
  await assert.rejects(draft.take(over, null), ({ problem }) => problem === 'colors');
  assert.deepEqual([draft.problem(), draft.now() === last, told.length], ['colors', true, 1]);
  await draft.take(fits, null);
  assert.equal(draft.problem(), null, 'another color, and it can be kept again');
});

test('the file has no room: the host is told all the same, and it says so until it\'s smaller', async () => {
  const { source: filled } = heaviest(), answer = play => ({ play, colors: filled.colors, follows: filled.follows ?? {} });
  const big = flat('sleep', Array.from({ length: 24 }, () => filled.front.art), { n: 99 });
  assert.ok(hasRoom(filled, 'Bo') && !hasRoom(given(filled, answer(big)), 'Bo', filled));
  const { draft, told } = drawing(filled, { which: playId(99), answer: () => Promise.reject(new Error('too large')) });
  await assert.rejects(draft.take(answer(big), null), ({ problem }) => problem === 'file');
  assert.deepEqual([draft.problem(), told.length, told[0].plays.at(-1).id, draft.used().problem], ['file', 1, playId(99), 'file']);
  await assert.rejects(draft.take(null, 'none'), /too large/);
  assert.deepEqual([draft.problem(), draft.now() === filled], [null, true]);
});

// ---------- in the companion's own steps ----------
const at = source => { const told = [], work = createWork({ source, name: 'Bo' }, { kept: about => told.push(about) }); work.tab('moves'); return { work, told }; };

test('a visit is one step: Undo takes all of it back, Redo brings it back, and the row of its moment is open', () => {
  const { work, told } = at(bit), { draft } = drawing(bit);
  for (const squares of [1, 2, 3]) draft.take(animated(bit, 'sleep', 9, { squares }), null);
  const { source } = draft.used();
  work.visited({ ...draft.used(), id: playId(9), used: true });
  assert.deepEqual([told.length, work.now().source, work.state().tab, work.state().moment, work.plays().key, work.plays().id], [1, source, 'moves', 'sleep', 'nap', playId(9)]);
  work.undo();
  assert.deepEqual([work.now().source === bit, work.can().undo, work.plays()], [true, false, null]);
  work.redo();
  assert.equal(work.now().source, source);
});

test('back without "Use it" keeps it and plays nothing, and with nothing different it\'s no step', () => {
  const { work, told } = at(bit), { draft } = drawing(bit);
  draft.take(animated(bit, 'idle', 9), null);
  work.visited({ source: draft.now(), id: playId(9) });
  assert.deepEqual([told.length, work.now().source.plays.length, work.now().source.picks, work.plays(), work.state().moment], [1, 1, {}, null, 'idle']);
  work.moment('idle'); work.moment('sleep');
  work.visited({ source: work.now().source, id: playId(8) });
  assert.deepEqual([told.length, work.state().moment], [1, 'sleep'], 'nobody began: the row that was open still is');
});

test('one that was used and couldn\'t be picked says so in its row', () => {
  const full = { ...bit, picks: { idle: FULL } }, { work } = at(full), { draft } = drawing(full);
  draft.take(animated(bit, 'idle', 9), null);
  work.visited({ ...draft.used(), id: playId(9), used: true });
  assert.deepEqual([work.state().message, work.state().moment, work.plays(), work.now().source.plays.length], [{ at: 'moves', key: 'twelve' }, 'idle', null, 1]);
  work.animateOwn(playId(9));
  assert.deepEqual([work.state().message, work.can().undo], [{ at: 'moves', key: 'twelve' }, true]);
});

test('a click on one is a step that plays it, and taking it off one that doesn\'t', () => {
  const { work, told } = at(kept(bit, 'idle', 1, false));
  work.animateOwn(id);
  assert.deepEqual([told.length, work.plays().key, work.plays().about === work.now()], [1, `stage.${id}`, true]);
  work.animateOwn(id);
  assert.deepEqual([told.length, work.plays(), work.now().source.picks], [2, null, {}]);
});

test('deleted at once, and Undo brings it back with its pick and its colors', () => {
  const { work, told } = at(kept(bit, 'sleep')), before = work.now().source;
  assert.ok(Object.keys(before.colors).length > Object.keys(bit.colors).length);
  work.removeOwn(id);
  assert.deepEqual([told.length, work.now().source.plays, work.now().source.picks, work.now().source.colors], [1, undefined, {}, bit.colors]);
  work.undo();
  assert.equal(work.now().source, before);
  work.removeOwn(playId(7));
  assert.equal(work.now().source, before, 'one that isn\'t there is no step');
});
