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
import { added, tinted } from '../maker/editor/marks.js';
import { keyOf, momentsOf, picked } from '../maker/editor/moves.js';
import { nextName, ownMoves, ownPicked, shownColors } from '../maker/editor/own-moves.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { createWork } from '../maker/editor/work.js';
import { build } from '../maker/plans/free.js';
import { hasRoom } from '../maker/room.js';
import { cleanSource, keepPlay, PAINT_LETTERS, pickMove, pickPlay, playToOpen, removePlay, setKind } from '../maker/source.js';
import { allNamed, calledOtherwise } from './lib/drawn-sources.mjs';
import { animated, flat, given, heaviest, playId } from './lib/made-plays.mjs';

const read = async name => cleanSource(JSON.parse(await readFile(new URL(`./maker/${name}.json`, import.meta.url), 'utf8')));
const [bit, jellyfish] = (await Promise.all(['bit', 'jellyfish'].map(read))).map(source => allNamed({ ...source, picks: {} }));
const made = source => build(source, { name: '' }), own = source => ownMoves(source, made(source)), DEFAULTS = MADE_DEFAULTS.legs.idle, id = playId(1);
const kept = (source, as, n = 1, pick = true) => keepPlay(source, animated(source, as, n), { pick }).source;
const row = (source, as) => own(source).rows[as].map(one => [one.id, one.on, one.plays, one.why]);
const wider = source => ({ ...source, plays: source.plays.map(play => ({ ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(line => `${line}.`) })) })) });
const RED = '#e5484d', LIME = '#00ff01';
const FULL = Object.keys(MADE_MOVES).filter(one => MADE_MOVES[one].as.includes('idle')).slice(0, 12);

// ---------- the rows ----------
test('without any there is a row for each moment they can draw one for, and all of them are empty', () => {
  assert.deepEqual(own(bit), { rows: { walk: [], hop: [], travel: [], sleep: [], fight: [], attack: [], win: [], lose: [], idle: [], dance: [], pointer: [] }, gone: [], isFull: false });
  assert.deepEqual(own(jellyfish), { rows: { fly: [], travel: [], sleep: [], fight: [], attack: [], win: [], lose: [], idle: [], dance: [], pointer: [] }, gone: [], isFull: false });
  assert.deepEqual(ownMoves(bit, null), own(bit), 'also before it has been built');
});

test('each stands in the row of its moment, whether it\'s picked or not', () => {
  const source = kept(kept(kept(bit, 'sleep', 1), 'sleep', 2, false), 'idle', 3);
  assert.deepEqual([row(source, 'sleep'), row(source, 'idle'), row(source, 'walk')], [[[playId(1), true, true, null], [playId(2), false, false, null]], [[playId(3), true, true, null]], []]);
  assert.equal(own(source).rows.sleep[1].play, source.plays[1], 'it is the one in the source');
});

test('a flier keeps a travel animation and can take it off alongside its ready ways', () => {
  const source = setKind(kept(bit, 'travel'), 'floats');
  assert.deepEqual(row(source, 'travel'), [[id, true, false, 'kind']]);
  assert.ok(momentsOf(source, made(source).design).find(one => one.as === 'travel').tiles.length);
  assert.deepEqual(row(ownPicked(source, id).source, 'travel'), [[id, false, false, 'kind']]);
});

test('Use it and its tile both explain a thirteenth trip', () => {
  const full = { ...bit, picks: { travel: Array.from({ length: 12 }, (_, i) => playId(i + 2)) } };
  const draft = createPlayDraft({ source: full, name: 'Trip', id, tell() {} });
  const result = draft.used(animated(full, 'travel', 1));
  assert.equal(result.says, 'twelve');
  assert.equal(result.source.plays[0].id, id);
  const work = createWork({ source: result.source });
  work.animateOwn(id);
  assert.equal(work.state().message.key, 'twelve');
});

test('a thirteenth fight is saved off and joins the end once a place is free', () => {
  const move = animated(bit, 'fight', 1), ids = Array.from({ length: 13 }, (_, i) => playId(i + 1));
  let source = bit;
  for (const id of ids) {
    const draft = createPlayDraft({ source, name: 'Bo', id, tell() {} });
    const kept = draft.used({ ...move, play: { ...move.play, id } });
    assert.equal(kept.says, id === ids.at(-1) ? 'twelve' : null);
    source = kept.source;
  }
  assert.deepEqual(source.picks.fight, ids.slice(0, 12));
  assert.equal(ownPicked(source, ids[12]).full, true);
  const off = ownPicked(source, ids[1]), again = ownPicked(off.source, ids[12]);
  assert.equal(again.key, 'stage.' + ids[12]);
  const back = cleanSource(JSON.parse(JSON.stringify(again.source)));
  assert.deepEqual(back.picks.fight, ids.filter(id => id !== ids[1]));
  assert.deepEqual(row(back, 'fight').filter(([, on]) => on).map(([id]) => id), back.picks.fight);
  assert.equal(back.plays.length, 13);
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

test('a dance joins the others, a click takes it off, and Show me is asked for just that one', () => {
  const source = kept(kept(bit, 'dance', 1, false), 'dance', 2, false), on = ownPicked(source, id), both = ownPicked(on.source, playId(2)), off = ownPicked(both.source, id);
  assert.deepEqual([on, both, off].map(({ source: { picks }, key }) => [picks, key]), [[{ dance: [id] }, `stage.${id}`], [{ dance: [id, playId(2)] }, `stage.${playId(2)}`], [{ dance: [playId(2)] }, null]]);
  assert.deepEqual(row(both.source, 'dance'), [[id, true, true, null], [playId(2), true, true, null]]);
  assert.deepEqual(row(off.source, 'dance'), [[id, false, false, null], [playId(2), true, true, null]]);
  assert.deepEqual([off.full, ownPicked(off.source, playId(2)).source.picks], [false, {}], 'none is on: that is the same as none chosen');
  // Whatever body it has it can dance.
  assert.deepEqual(own(setKind(both.source, 'floats')).gone, []);
});

test('a thirteenth isn\'t picked, and says so', () => {
  const source = { ...kept(bit, 'idle', 1, false), picks: { idle: FULL } };
  assert.equal(cleanSource(source).picks.idle.length, 12);
  assert.deepEqual(ownPicked(source, id), { source, key: null, full: true });
});

test('the preview is asked for each by a key it knows', () => {
  assert.deepEqual(['walk', 'fly', 'sleep', 'attack', 'idle', 'dance'].map(as => keyOf(as, id)), ['near', 'far', 'nap', 'pests:bug', `stage.${id}`, `stage.${id}`]);
});

test('a new one gets the first number none of them has', () => {
  const named = (...names) => ({ plays: names.map(name => ({ name })) }), nameOf = n => `My animation ${n}`;
  assert.deepEqual([nextName(bit, nameOf), nextName(named('My animation 1', 'Hoppla'), nameOf), nextName(named('My animation 2'), nameOf), nextName(named('My animation 1', 'My animation 2'), nameOf)], ['My animation 1', 'My animation 2', 'My animation 1', 'My animation 3']);
  assert.equal(nextName(named('Mine'), () => 'Mine'), 'Mine', 'a text without the number ends it, too');
});

// ---------- the colors of their pictures ----------
test('a letter that follows a part has the color that part has now, as when it plays', () => {
  // Ready legs have a color, and no letter of the source is it. In an animation the companion stands there with them.
  const inColor = (source, color) => tinted(source, 'front', 'legs', color), was = kept(inColor(added(setKind(bit, 'legs'), 'front', 'legs', 'block2'), LIME), 'sleep'), of = source => shownColors(source, made(source).design);
  const legs = Object.keys(was.follows).filter(ch => was.follows[ch] === 'legs'), now = inColor(was, RED), shown = of(now), { plays: [{ steps: [[look]] }], body } = made(now).design;
  assert.equal(legs.length, 1, 'its pictures have a letter for them');
  assert.equal(of(was), was.colors, 'with nothing different those are the very colors of the source');
  assert.deepEqual([now.colors[legs[0]], shown[legs[0]].toLowerCase(), { ...shown, [legs[0]]: null }], [LIME, RED, { ...now.colors, [legs[0]]: null }]);
  assert.ok([...body.variants[look].art.join('')].some(ch => body.palette[ch]?.toLowerCase() === RED), 'and that is how it plays');
  assert.equal(shownColors(now, null), now.colors, 'before it has been built each has its own');
});

// ---------- one there is no place for beside the others ----------
// Bit with n animations for now and then that are on, of so many pictures each: no two alike, and each has a red square.
const another = k => { let left = k; return bit.front.art.map(row => row.replace(/B/g, ch => (left-- === 0 ? 'R' : ch))); };
const crowd = (n, many) => allNamed({ ...bit, colors: { ...bit.colors, R: RED }, plays: Array.from({ length: n }, (_, i) => flat('idle', Array.from({ length: many }, (_, k) => another(i * many + k)), { n: i + 1 })), picks: { idle: Array.from({ length: n }, (_, i) => playId(i + 1)) } });
const shownIn = ({ plays, colors }, i) => new Set(plays[i].pictures.flatMap(({ art }) => [...art.join('')].map(ch => colors[ch]?.toLowerCase())));
// Somebody opens one of them, or a new one, and does something there.
function visit(source, id, does) {
  const which = id ?? playId(13), work = createPlayWork({ ...playToOpen(source, made(source).design, id), ...(!id && { as: 'idle', name: 'Mine', id: which }) }), { draft } = drawing(source, { which });
  does(work);
  const got = work.result();
  draft.take(got.out, got.problem);
  return { work, got, draft };
}
const colorOne = (work, color, n = 0) => { const { art } = work.picture(), all = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]]))); work.choose(color); work.press(all[n]); };
const begun = work => { work.begin('still'); colorOne(work, LIME); colorOne(work, RED, 5); };
// What each square of the pictures of those that were there before stands for.
const standFor = ({ plays, colors, follows = {} }, n) => plays.slice(0, n).map(({ pictures }) => pictures.map(({ art }) => art.map(row => [...row].map(ch => (ch === '.' ? '' : `${colors[ch].toLowerCase()} ${follows[ch] ?? ''}`)))));

test('beside twelve that are on a new one is kept, also with Back, and so is one that isn’t on and gets changed', t => {
  const twelve = crowd(12, 1), more = { ...twelve, plays: [...twelve.plays, flat('idle', [another(30)], { n: 13 })] };
  t.mock.method(globalThis.crypto, 'getRandomValues', bytes => bytes.fill(7));   // (Back and Use it each build it, and a new color gets its name by chance: from here on it's the same one)
  assert.ok(own(more).rows.idle.slice(0, 12).every(one => one.plays));
  const recolored = work => { work.choose(RED); work.chooser(RED); work.mix(LIME); work.end(); };
  for (const [source, id, does] of [[twelve, null, begun], [more, playId(13), recolored]]) {
    const { got, work, draft } = visit(source, id, does), back = draft.back(), used = draft.used();
    assert.deepEqual([got.problem, got.design?.plays.map(one => one.id)], [null, [playId(13)]], 'it is shown by itself');
    assert.ok([...shownIn(back.source, 12)].includes(LIME), 'what was painted is there');
    assert.deepEqual([Object.keys(back.source.names).toSorted(), calledOtherwise(source, back.source)], [Object.keys(back.source.colors).toSorted(), []], 'each color has a name, and what was there has the one it had');
    assert.deepEqual([back.source.plays.length, back.source.picks, back.says], [13, twelve.picks, null]);
    assert.deepEqual([used.source, used.says, used.problem], [back.source, 'twelve', null]);
    assert.deepEqual([standFor(back.source, 12), own(back.source).rows.idle.map(one => one.plays)], [standFor(source, 12), [...Array(12).fill(true), false]], 'and the others are as they were');
    assert.equal(work.pictureRoom(), 23, 'it can have as many pictures as any other');
  }
});

test('the pictures of the others leave no room: it’s kept and picked, and its row says so', () => {
  const full = crowd(2, 24), { got, work, draft } = visit(full, null, begun), back = draft.back(), used = draft.used();
  assert.deepEqual(own(full).rows.idle.map(one => one.plays), [true, true]);
  assert.deepEqual([got.problem, got.design?.plays.map(one => one.id), work.pictureRoom()], [null, [playId(13)], 23]);
  assert.deepEqual([back.source.plays.length, back.source.picks], [3, full.picks]);
  assert.deepEqual([used.says, used.problem, row(used.source, 'idle')], [null, null, [[playId(1), true, true, null], [playId(2), true, true, null], [playId(13), true, false, 'room']]]);
  assert.deepEqual(standFor(used.source, 2), standFor(full, 2));
  // Another one off, and it plays.
  assert.deepEqual(own(pickPlay(used.source, playId(1), false)).rows.idle.map(one => one.plays), [false, true, true]);
});

// ---------- while one is being drawn ----------
// A host that writes down what it's told.
function drawing(source, { which = playId(9), answer = () => 'kept' } = {}) {
  const told = [], draft = createPlayDraft({ source, name: 'Bo', id: which, tell(now) { told.push(now); return answer(now); } });
  return { draft, told };
}

test('every step is told as the companion with the animation in it, not picked yet, and the same answer gives the same source', async () => {
  const { draft, told } = drawing(bit), [one, two] = [animated(bit, 'sleep', 9), animated(bit, 'sleep', 9, { squares: 5 })];
  assert.equal(await draft.take(null, 'none'), undefined);
  assert.equal(draft.now(), bit, 'nobody has begun: it\'s the very source');
  assert.equal(await draft.take(one, null), 'kept');
  assert.deepEqual([draft.now().plays, draft.now().picks], [[one.play], {}]);
  draft.take(two, null); draft.take(one, null);
  assert.equal(told[2], told[0]);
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

test('a step the draft cannot hold bars Back and a late “Use it”', async () => {
  const { draft, told } = drawing(bit), one = animated(bit, 'sleep', 9);
  draft.take(one, null);
  await assert.rejects(draft.take(null, 'wrong'), { problem: 'wrong' });
  assert.deepEqual([told.length, draft.problem(), draft.used(one).problem], [1, 'wrong', 'wrong']);
});

test('an erased picture survives Back and closing, and a late “Use it” cannot pick the older one', () => {
  const { draft, told } = drawing(bit), one = animated(bit, 'sleep', 9);
  draft.take(one, null);
  const open = source => createPlayWork(playToOpen(cleanSource(source), made(source).design, playId(9)));
  const work = open(draft.now()), [w, h] = work.size();
  work.tool('select'); work.down([0.5, 0.5]); work.move([[w - 0.5, h - 0.5]]); work.up(); work.empty();
  const { draft: erased, problem } = work.result();
  assert.equal(problem, 'empty');
  assert.ok(erased);
  draft.take(erased, problem);
  assert.deepEqual([draft.isNewest(), draft.problem(), draft.used(one).problem], [true, null, 'empty']);
  for (const source of [draft.back().source, told.at(-1)]) {
    assert.deepEqual(open(source).picture().art, Array(h).fill('.'.repeat(w)));
    assert.deepEqual(source.picks, {});
  }
  draft.take(null, 'none');
  assert.equal(draft.now(), bit);
});

test('one that was picked and isn\'t any more says why on the way back, as when it\'s used', () => {
  const was = kept({ ...bit, picks: { idle: FULL } }, 'sleep', 9), { draft } = drawing(was), idle = animated(bit, 'idle', 9);
  assert.deepEqual([was.picks.sleep, draft.back()], [playId(9), { source: was, says: null, begun: false }]);
  draft.take(idle, null);
  assert.deepEqual([draft.back().says, draft.used().says, draft.back().source === draft.now(), draft.now().picks], ['twelve', 'twelve', true, { idle: FULL }]);
  draft.take({ play: was.plays[0], colors: was.colors, follows: was.follows ?? {} }, null);
  assert.deepEqual(draft.back(), { source: was, says: null, begun: false }, 'and nothing once it is again');
  // It was off all the while.
  const off = drawing({ ...was, picks: { idle: FULL } }); off.draft.take(idle, null);
  assert.equal(off.draft.back().says, null);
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
  // Even an unplayable step has to fit in the file.
  await assert.rejects(draft.take(answer(big), 'room'), { problem: 'file' });
  assert.deepEqual([draft.problem(), told.length], ['file', 2]);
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
