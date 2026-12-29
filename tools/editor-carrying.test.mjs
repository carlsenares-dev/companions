// What the companion's editor offers its own animations after each step (maker/editor/carrying.js), with the real work of the editor (work.js) and
// the real carrying (maker/carry-plays.js), without a page. Its breaks come when a test says so. What goes into which picture: tools/carry-plays.test.mjs.
// And the line under the preview, in the whole editor on a page without a browser. How it looks there: ownCarry in tools/check-editor.mjs.
//   node --test tools/editor-carrying.test.mjs
import { click, openPage, press, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCarrying } from '../maker/editor/carrying.js';
import { recolored } from '../maker/editor/tools.js';
import { createWork } from '../maker/editor/work.js';
import { textsWith } from '../maker/editor/kit.js';
import { build } from '../maker/plans/free.js';
import { paint } from '../maker/source.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { animated, flat, given, heaviest, playId } from './lib/made-plays.mjs';

const SHAPES = JSON.parse(readFileSync(new URL('../maker/shapes.json', import.meta.url), 'utf8'));
const RED = '#fe0102', PINK = '#fe01c2', BLUE = '#0044ff', SHIRT = '#e0a030';
// Somebody from the front, in more colors than one, so that everybody can tell which square is which.
const ROWS = ['...HHHHHH...', '..HHHHHHHH..', '..HSSSSSSH..', '..SSKSSKSS..', '..SSKSSKSS..', '...SSSSSS...', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.RRRRRRRRRR.', '.SSRRRRRRSS.', '...TTTTTT...', '...TT..TT...', '...TT..TT...', '...OO..OO...'];
const person = drawing(ROWS, { kind: 'legs', colors: { H: '#5a3a22', S: '#f0c49a', K: '#1b2a40', R: SHIRT, T: '#3d5a80', O: '#33272a' },
  eyes: marked([4, 3, 4, 4], [7, 3, 7, 4]), legs: marked([3, 11, 4, 13], [7, 11, 8, 13]), arms: marked([1, 6, 2, 9], [9, 6, 10, 9]) });
// With an animation as it begins, nothing colored in it.
const withPlay = (source, n = 1, as = 'idle') => given(source, animated(source, as, n, { does() {} }));
const one = withPlay(person), two = withPlay(one, 2, 'sleep');
const NOSE = [5, 5], POCKET = [4, 8];                          // (each with its other half)
// In how many pictures of an animation that color is, and whether that's all of them.
const seenIn = (source, color, n = 1) => { const { pictures } = source.plays.find(({ id }) => id === playId(n)); return pictures.filter(({ art }) => [...art.join('')].some(ch => ch !== '.' && source.colors[ch] === color)).length; };
const isIn = (source, color, n = 1) => seenIn(source, color, n) === source.plays.find(({ id }) => id === playId(n)).pictures.length;

// Somebody at work. rest(): there is time until all is worked out, and gives what is said then. piece(): one piece of it. asked: how often something was built for it.
function somebody(source, { used = null, ms = 8, isFree = () => true, builds = build } = {}) {
  const waits = [], told = { asked: 0, changed: 0, kept: [] };
  const work = createWork({ source, name: 'Bo' }, { kept(about) { told.kept.push(about); carrying.kept(about); }, carry: keep => carrying.press(keep) });
  const carrying = createCarrying({ first: work.now(), used, ms, build: (...what) => { told.asked++; return builds(...what); }, isFree: () => !work.isOpen() && isFree(), changed: () => { told.changed++; },
    later(does) { waits.push(does); return () => { waits.splice(waits.indexOf(does), 1); }; } });
  const piece = () => { carrying.goOn(); waits.shift()?.(); };
  return { work, carrying, told, waits, piece, says: carrying.says, now: () => work.now().source,
    rest() { do piece(); while (waits.length); return carrying.says(); },
    color(color, ...squares) { for (const square of squares) { work.choose(color); work.press(square); } },
    // Its eyes, moved down by a row with an arrow key. They stay open then, until something else is done.
    eyes() { work.known('eyes'); work.hold('eyes:0'); work.nudge([0, 1]); } };
}
const OFFER = { n: 1, all: 1 }, DONE = { n: 1, all: 1, isDone: true, left: 0, first: playId(1) };

// ---------- a stroke, a press, Undo ----------
test('a walk can take the first stroke that made its suggested side editable', () => {
  const source = withPlay(person, 1, 'walk'), me = somebody(source), { work } = me;
  assert.equal(source.plays[0].view, 'side');
  work.look('side');
  const { art } = work.suggestion(), r = Math.floor(art.length * 0.6);
  const columns = [...art[r]].flatMap((ch, c) => ch === '.' ? [] : [c]), c = columns[columns.length >> 1];
  work.tip(2); me.color(RED, [c, r]);
  assert.deepEqual(me.rest(), OFFER);
  me.color(PINK, [c, r - 2]); me.rest();
  work.carry();
  assert.ok(seenIn(me.now(), RED) && seenIn(me.now(), PINK));
  work.undo(); work.undo(); work.undo();
  assert.equal(me.now(), source);
  work.redo();
  assert.deepEqual(me.rest(), OFFER);
});

test('half a nose, a press, the other half, a press, and all of it back and there again', () => {
  const me = somebody(one), { work } = me;
  assert.equal(me.rest(), null, 'nothing is missing at first');
  me.color(RED, NOSE);
  assert.deepEqual([me.says(), me.rest()], [null, OFFER], 'known only once there was time');
  work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), RED), me.told.kept.length], [DONE, true, 2], 'one step, said at once');
  assert.deepEqual(me.rest(), DONE, 'until something else is done');
  me.color(PINK, POCKET);
  assert.deepEqual([me.says(), me.rest()], [DONE, OFFER], 'what stood there stays until there is an answer');
  work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), PINK), isIn(me.now(), RED)], [DONE, true, true]);
  const all = me.now();
  work.undo();
  assert.deepEqual([me.says(), seenIn(me.now(), PINK), isIn(me.now(), RED)], [OFFER, 0, true], 'Undo takes the press back, and it is offered again');
  work.undo();
  assert.deepEqual([me.says(), isIn(me.now(), RED)], [DONE, true]);
  work.redo(); work.redo();
  assert.deepEqual([me.says(), me.now() === all], [DONE, true]);
  work.undo(); work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), PINK)], [DONE, true], 'and pressed again it is the same');
});

test('of two animations it says which don\'t have it', () => {
  const me = somebody(two);
  me.color(RED, NOSE);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  me.work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), RED, 1), isIn(me.now(), RED, 2)], [{ n: 2, all: 2, isDone: true, left: 0, first: playId(1) }, true, true]);
});

test('a dance gets it, too: a stroke, the offer, a press', () => {
  const me = somebody(withPlay(person, 1, 'dance')), { work } = me, [was] = me.now().plays;
  assert.equal(was.as, 'dance'); assert.equal(me.rest(), null);
  me.color(RED, NOSE); assert.deepEqual([me.rest(), seenIn(me.now(), RED)], [OFFER, 0]);
  work.carry();
  const [play] = me.now().plays;
  assert.deepEqual([me.says(), isIn(me.now(), RED), play.as, Object.hasOwn(play, 'times'), me.now().picks.dance], [DONE, true, 'dance', false, [playId(1)]]);
  // Begun on the companion as it is now, it has what was colored before.
  const next = somebody(person); next.color(RED, NOSE); next.rest();
  next.work.visited({ source: withPlay(next.now(), 1, 'dance'), id: playId(1), begun: true });
  assert.deepEqual([next.rest(), isIn(next.now(), RED)], [null, true]);
});

test('an animation that was made after the nose has it already', () => {
  // The first one: what was there before it is nothing it lacks.
  const me = somebody(person);
  me.color(RED, NOSE);
  assert.equal(me.rest(), null);
  me.work.visited({ source: withPlay(me.now()), id: playId(1) });
  assert.deepEqual([me.rest(), isIn(me.now(), RED)], [null, true]);
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), OFFER, 'what comes after it is');
  // Also when somebody took the nose out of its pictures: that is how they are meant.
  const bare = somebody(person);
  bare.color(RED, NOSE); bare.work.visited({ source: { ...bare.now(), plays: one.plays, picks: one.picks }, id: playId(1) });
  assert.equal(bare.rest(), null);
  bare.color(PINK, POCKET); bare.rest(); bare.work.carry();
  assert.deepEqual([isIn(bare.now(), PINK), seenIn(bare.now(), RED)], [true, 0]);
  // One of two.
  const other = somebody(one);
  other.color(RED, NOSE);
  other.work.visited({ source: withPlay(other.now(), 2, 'sleep'), id: playId(2) });
  assert.deepEqual([other.rest(), isIn(other.now(), RED, 2)], [{ n: 1, all: 2 }, true]);
  other.work.carry();
  assert.deepEqual([other.says(), isIn(other.now(), RED, 1)], [{ n: 1, all: 2, isDone: true, left: 0, first: playId(1) }, true]);
});

// The pictures of one of its animations, as they look, and how wide they are.
const looks = (source, n = 1) => source.plays.find(({ id }) => id === playId(n)).pictures.map(({ art }) => art.map(row => [...row].map(ch => source.colors[ch] ?? ch).join(' ')).join('\n'));
const wide = (source, n = 1) => source.plays.find(({ id }) => id === playId(n)).pictures.map(({ art }) => art[0].length);
// What somebody gets who opens the companion as it was in that step, colors the same and presses: it's all held against that step then.
function alone(source, ...strokes) { const me = somebody(source); for (const stroke of strokes) me.color(...stroke); me.rest(); me.work.carry(); return me.now(); }
const TAIL = [[0, 8], [0, 7]];                                 // (beside the arm, so the companion is wider with it: only where one side is done at a time)

test('each animation is held against the companion it was begun on, also after Undo past that and Redo', () => {
  const me = somebody(one), { work } = me;
  me.color(RED, NOSE); me.rest();
  work.visited({ source: withPlay(me.now(), 2, 'sleep'), id: playId(2), begun: true });
  assert.deepEqual(me.rest(), { n: 1, all: 2 }, 'the second one has the nose');
  const begun = me.now();
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), { n: 2, all: 2 }, 'and nobody has the pocket');
  work.carry();
  const all = me.now();
  assert.deepEqual([me.says(), isIn(all, RED, 1), isIn(all, PINK, 1), isIn(all, PINK, 2)], [{ n: 2, all: 2, isDone: true, left: 0, first: playId(1) }, true, true, true]);
  assert.deepEqual(looks(all, 2), looks(alone(begun, [PINK, POCKET]), 2));
  const said = [];
  for (let i = 0; i < 4; i++) { work.undo(); said.push(me.rest()); }
  for (let i = 0; i < 4; i++) { work.redo(); said.push(me.rest()); }
  const [offered, second, first, done] = [{ n: 2, all: 2 }, { n: 1, all: 2 }, OFFER, { n: 2, all: 2, isDone: true, left: 0, first: playId(1) }];
  assert.deepEqual(said, [offered, second, first, null, first, second, offered, done]);
  // Another one begun from there, after an Undo to before the second.
  for (let i = 0; i < 3; i++) work.undo();
  me.color(BLUE, [5, 7]);
  work.visited({ source: withPlay(me.now(), 3, 'sleep'), id: playId(3), begun: true });
  const third = me.now();
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  work.carry();
  assert.deepEqual(looks(me.now(), 3), looks(alone(third, [PINK, POCKET]), 3));
});

test('what touches something that wasn\'t carried goes into one that was begun with that, too', () => {
  const me = somebody(one), { work } = me;
  me.color(RED, NOSE);
  work.visited({ source: withPlay(me.now(), 2, 'sleep'), id: playId(2), begun: true });
  const begun = me.now();
  me.color(PINK, [5, 4]);                                      // (right above the nose: one thing with it for the first, by itself for the second)
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  work.carry();
  assert.deepEqual([isIn(me.now(), RED, 1), isIn(me.now(), PINK, 1), isIn(me.now(), PINK, 2)], [true, true, true]);
  assert.deepEqual(looks(me.now(), 2), looks(alone(begun, [PINK, [5, 4]]), 2));
});

test('one that was begun anew after a tail the other one doesn\'t have yet: it has the tail, and what is colored after that goes where the companion has it', () => {
  // (As long as the other one lacks the tail, all of it is still held against the companion from before.)
  const wave = source => given(source, animated(source, 'idle', 2, { does: work => work.begin('wave') })), start = wave(withPlay(person, 1, 'sleep'));
  const me = somebody(start), { work } = me;
  work.mirror();
  me.color(RED, [0, 8]);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  const { plays: [other], ...bare } = me.now(), { plays, picks, colors, follows } = wave({ ...bare, plays: [other], picks: {} });
  work.visited({ source: { ...me.now(), plays, picks, colors, ...(follows && { follows }) }, id: playId(2), begun: true });
  assert.deepEqual(me.rest(), { n: 1, all: 2 });
  // Larger than the tail, and one thing with it.
  const begun = me.now(), stripe = [PINK, ...Array.from({ length: 10 }, (_, i) => [i + 1, 8])];
  me.color(...stripe);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), RED, 1), isIn(me.now(), PINK, 1), isIn(me.now(), PINK, 2)], [{ n: 2, all: 2, isDone: true, left: 0, first: playId(1) }, true, true, true]);
  assert.deepEqual(looks(me.now(), 2), looks(withoutMirror(begun, stripe), 2));
});
function withoutMirror(source, stroke) { const me = somebody(source); me.work.mirror(); me.color(...stroke); me.rest(); me.work.carry(); return me.now(); }

test('after a press everything counts from there: what was carried once isn\'t carried again with the next stroke', () => {
  const me = somebody(one), { work } = me;
  work.mirror();
  me.color(RED, NOSE);
  work.visited({ source: withPlay(me.now(), 2, 'sleep'), id: playId(2), begun: true });
  me.color(RED, ...TAIL);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  work.carry();
  const once = [1, 2].map(n => wide(me.now(), n)), pressed = me.now();
  me.color(PINK, [3, 8]);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  work.carry();
  assert.deepEqual([1, 2].map(n => wide(me.now(), n)), once);
  assert.deepEqual([1, 2].map(n => looks(me.now(), n)), [1, 2].map(n => looks(withoutMirror(pressed, [PINK, [3, 8]]), n)));
});

test('a draft opened again with an animation that came after the companion was last used', () => {
  // The first one is held against the companion as last used, the second one against the draft: what it had before that isn't known.
  const nose = somebody(one); nose.color(RED, NOSE);
  const draft = withPlay(nose.now(), 2, 'sleep'), me = somebody(draft, { used: one });
  assert.deepEqual(me.rest(), { n: 1, all: 2 }, 'the nose, for the first one');
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), { n: 2, all: 2 });
  me.work.carry();
  assert.deepEqual([isIn(me.now(), RED, 1), isIn(me.now(), PINK, 1), isIn(me.now(), PINK, 2)], [true, true, true]);
  assert.deepEqual(looks(me.now(), 2), looks(alone(draft, [PINK, POCKET]), 2));
});

test('without animations nothing is worked out, and none is left once the last one is gone', () => {
  const me = somebody(person);
  me.color(RED, NOSE); me.rest(); me.work.carry();
  assert.deepEqual([me.told.asked, me.waits.length, me.told.kept.length, me.says()], [0, 0, 1, null]);
  const last = somebody(one);
  last.color(RED, NOSE); last.rest();
  const { asked } = last.told;
  last.work.removeOwn(playId(1));
  assert.deepEqual([last.says(), last.waits.length], [null, 0], 'at once');
  last.color(PINK, POCKET); last.rest();
  assert.equal(last.told.asked, asked);
  // Made again after that, it's a first one.
  last.work.visited({ source: withPlay(last.now()), id: playId(1) });
  assert.equal(last.rest(), null);
  last.work.undo(); last.work.undo(); last.work.undo();
  assert.deepEqual(last.rest(), OFFER, 'and Undo to before it has the offer of then');
});

// ---------- which "before" ----------
test('eyes marked elsewhere: what is colored after that is offered', () => {
  const me = somebody(one);
  me.color(RED, NOSE);
  assert.deepEqual(me.rest(), OFFER);
  me.eyes(); me.work.end();
  assert.equal(me.rest(), null, 'nobody can say now which pixel is which');
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), OFFER);
  me.color(PINK, [5, 7]);
  assert.deepEqual(me.rest(), OFFER, 'also after one more');
  me.work.carry();
  assert.deepEqual([isIn(me.now(), PINK), seenIn(me.now(), RED)], [true, 0], 'the nose from before it is not');
  // Back to before it was moved: the nose again.
  for (let i = 0; i < 4; i++) me.work.undo();
  assert.deepEqual(me.rest(), OFFER);
});

test('eyes moved with an arrow key and a stroke right after: they become a step only as it begins, and it is offered', () => {
  const me = somebody(one);
  me.eyes();
  me.color(PINK, POCKET);
  assert.equal(me.told.kept.length, 2);
  assert.deepEqual(me.rest(), OFFER);
  // Pressed without any time in between.
  const quick = somebody(one);
  quick.eyes(); quick.color(PINK, POCKET); quick.work.carry();
  assert.deepEqual([quick.says(), isIn(quick.now(), PINK)], [DONE, true]);
});

test('two more kinds of eyes, one after the other, and a stroke after the second', () => {
  // (The newest of them is the one it's held against then.)
  const me = somebody(one);
  me.eyes(); me.work.end(); assert.equal(me.rest(), null);
  me.eyes(); me.work.end(); assert.equal(me.rest(), null);
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), OFFER);
});

test('another kind of body, and back with Undo: the offer from before is there again', () => {
  const me = somebody(one);
  me.color(RED, NOSE);
  me.rest();
  me.work.kind('floats');
  assert.equal(me.rest(), null);
  me.work.undo();
  assert.deepEqual([me.says(), me.rest()], [OFFER, OFFER]);
  me.work.carry();
  assert.ok(isIn(me.now(), RED));
});

test('another kind of body, and back by the menu: the offer from before is there again', () => {
  const me = somebody(one);
  me.color(RED, NOSE); me.rest();
  me.work.kind('floats'); assert.equal(me.rest(), null);
  me.work.kind('legs'); assert.deepEqual(me.rest(), OFFER);
  // Also what was colored in between.
  me.work.kind('floats'); me.color(PINK, POCKET); me.rest(); me.work.kind('legs');
  assert.deepEqual(me.rest(), OFFER);
  me.work.carry();
  assert.deepEqual([me.says(), isIn(me.now(), RED), isIn(me.now(), PINK)], [DONE, true, true]);
});

test('all of it cut and pasted again: the older one it is held against still knows it', () => {
  const me = somebody(one), { work } = me;
  me.color(RED, NOSE); me.rest();
  work.tool('select'); work.confirm([0, 0]); work.reach([11, 13]); work.confirm([11, 13]);
  work.copy(true);
  assert.equal(me.rest(), null, 'of an empty one nobody can say anything');
  work.paste(); work.confirm(null);
  assert.deepEqual(me.rest(), OFFER);
});

test('half by hand in the animation, then the other half', () => {
  const me = somebody(one);
  me.color(RED, NOSE);
  assert.deepEqual(me.rest(), OFFER);
  // Somebody goes to the animation and colors the same into all of its pictures.
  const byHand = somebody(me.now()).now(), helped = somebody(one); helped.color(RED, NOSE); helped.work.carry();
  me.work.visited({ source: { ...byHand, plays: helped.now().plays, colors: helped.now().colors, names: helped.now().names }, id: playId(1) });
  assert.equal(me.rest(), null, 'nothing is missing by now');
  me.color(RED, [5, 4]);
  assert.deepEqual(me.rest(), OFFER);
  me.work.carry();
  assert.ok(isIn(me.now(), RED));
});

test('one that goes nowhere changes nothing: it is asked against the same as before', () => {
  // Its pictures are something else altogether, so nothing has a place there. In the next step there is one with a place for it.
  const strange = given(person, { ...animated(person, 'sleep', 2, { does() {} }) }), blank = { ...strange, plays: strange.plays.map(play => ({ ...play, pictures: play.pictures.map(({ ms }) => ({ ms, art: Array(6).fill('OOOOOO') })) })) };
  const me = somebody(blank);
  me.color(RED, NOSE);
  assert.equal(me.rest(), null);
  me.work.visited({ source: { ...me.now(), plays: strange.plays }, id: playId(2) });
  assert.deepEqual(me.rest(), OFFER);
});

// ---------- opened ----------
test('used, half a nose, a press, opened again as a draft: the other half is offered, and nothing before it', () => {
  const me = somebody(one, { used: one });
  me.color(RED, NOSE); me.rest(); me.work.carry();
  const draft = somebody(me.now(), { used: one });
  assert.equal(draft.rest(), null, 'the first half is in');
  draft.color(RED, [5, 4]);
  assert.deepEqual(draft.rest(), OFFER);
});

test('a draft with a nose that was not pressed: it is offered as soon as it is opened', () => {
  const me = somebody(one);
  me.color(RED, NOSE);
  assert.deepEqual(somebody(me.now(), { used: one }).rest(), OFFER);
  assert.equal(somebody(me.now()).rest(), null, 'one that was never used has nothing to hold it against');
  assert.equal(somebody(me.now(), { used: person }).rest(), null, 'nor one that had no animations then');
  const next = somebody(me.now(), { used: person }); next.color(PINK, POCKET);
  assert.deepEqual(next.rest(), OFFER, 'but from here on');
  assert.equal(somebody(person, { used: one }).rest(), null, 'and one that has none any more has nothing to say');
});

test('feet a row shorter, a press, opened again as a draft: nothing is offered, and nothing gets shorter by it', () => {
  for (const [name, shape] of Object.entries(SHAPES)) {
    const start = withPlay(shape), { art } = start.front, r = art.findLastIndex(row => /[^.]/.test(row)), me = somebody(start, { used: start });
    me.work.tool('eraser');
    [...art[r]].forEach((ch, c) => { if (ch !== '.' && me.now().front.art[r]?.[c] !== '.') me.work.press([c, r]); });
    me.rest(); me.work.carry();
    if (me.now().plays[0].pictures === start.plays[0].pictures) continue;   // (one that nothing could be carried for has its offer still, or none)
    const draft = somebody(me.now(), { used: start }), was = draft.now();
    assert.equal(draft.rest(), null, name);
    draft.work.carry();
    assert.equal(draft.now(), was, name);
  }
});

test('a pattern put in with two presses, opened again as a draft: nothing is offered', () => {
  const start = withPlay(withPlay(SHAPES.jellyfish), 2, 'fly'), me = somebody(start, { used: start }), DARK = '#1b2a40';
  for (const squares of [[[9, 6], [10, 6], [8, 7], [11, 7]], [[5, 9], [14, 9], [6, 10], [13, 10], [7, 11], [12, 11]]]) {
    me.color(DARK, ...squares);
    assert.ok(me.rest()?.n, 'offered');
    me.work.carry();
  }
  assert.equal(somebody(me.now(), { used: start }).rest(), null);
});

test('a draft whose animation was changed by hand is held against itself, one where a color became another as a whole is not', () => {
  const me = somebody(one, { used: one });
  me.color(RED, NOSE);
  const letter = Object.keys(one.colors).find(ch => one.colors[ch] === SHIRT), draft = me.now();
  const blue = recolored(draft, letter, BLUE);
  assert.ok(isIn(blue, BLUE), 'the animation is blue there without a press');
  assert.deepEqual(somebody(blue, { used: one }).rest(), OFFER);
  const [play] = draft.plays, [first, ...rest] = play.pictures, r = first.art.findIndex(row => /[^.]/.test(row)), byHand = { ...draft, plays: [{ ...play, pictures: [{ ...first, art: first.art.with(r, '.'.repeat(first.art[r].length)) }, ...rest] }] };
  const other = somebody(byHand, { used: one });
  assert.equal(other.rest(), null);
  other.color(PINK, POCKET);
  assert.deepEqual(other.rest(), OFFER, 'but from here on');
});

// ---------- when ----------
test('nobody waits for it: a piece at a time, and none while there is no time', () => {
  let free = false;
  const me = somebody(two, { ms: 0, isFree: () => free });
  me.color(RED, NOSE); me.piece();
  assert.deepEqual([me.told.asked, me.waits.length], [0, 0]);
  free = true; me.carrying.goOn(); me.carrying.goOn();
  assert.deepEqual([me.told.asked, me.waits.length], [0, 1], 'one break before it, however often somebody says that there is time');
  let pieces = 0;
  while (me.waits.length) { me.waits.shift()(); pieces++; }
  assert.ok(pieces > 5, `in ${pieces} pieces`);
  assert.deepEqual([me.says(), me.told.changed], [{ n: 2, all: 2 }, 1], 'told once');
  // Somebody begins to color in the break.
  const other = somebody(one, { ms: Infinity, isFree: () => free });
  other.rest(); other.color(PINK, POCKET); other.carrying.goOn(); free = false;
  other.waits.shift()();
  assert.deepEqual([other.waits.length, other.told.changed, other.says()], [0, 1, null], 'only the first step has its answer');
  free = true;
  assert.deepEqual(other.rest(), OFFER);
});

test('a newer step while an older one is being worked out: each has its turn, in their order', () => {
  const me = somebody(one, { ms: 0 });
  me.color(RED, NOSE); me.piece(); me.piece(); me.piece();
  assert.equal(me.says(), null);
  me.eyes(); me.work.end(); me.piece();
  me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), OFFER);
  me.work.carry();
  assert.deepEqual([isIn(me.now(), PINK), seenIn(me.now(), RED)], [true, 0]);
  // One that was undone before it had its turn is none of those before the next.
  const back = somebody(one, { ms: 0 });
  back.eyes(); back.work.end(); back.piece(); back.work.undo();
  back.color(RED, NOSE);
  assert.deepEqual(back.rest(), OFFER);
});

test('one that can\'t be built has nothing to offer, and the next step is asked against the same as before', t => {
  const { mock } = t.mock.method(console, 'error', () => {});
  let fails = true;
  const me = somebody(one, { builds(...what) { if (fails) throw new Error('not this one'); return build(...what); } });
  me.color(RED, NOSE);
  assert.deepEqual([me.rest(), mock.callCount()], [null, 1]);
  me.work.carry(); assert.equal(me.told.kept.length, 1);
  fails = false; me.color(PINK, POCKET);
  assert.deepEqual(me.rest(), OFFER);
  me.work.carry();
  assert.deepEqual([isIn(me.now(), RED), isIn(me.now(), PINK)], [true, true]);
});

test('closed in the middle of it nothing goes on', () => {
  const me = somebody(two, { ms: 0 });
  me.color(RED, NOSE); me.piece(); me.piece(); me.carrying.goOn();
  const { asked } = me.told;
  me.carrying.destroy();
  assert.equal(me.waits.length, 0, 'the next piece is called off');
  me.carrying.goOn();
  assert.deepEqual([me.waits.length, me.told.asked, me.told.changed], [0, asked, 0]);
});

// ---------- the press ----------
test('a press while a color is still being chosen: that is a step of its own first, and goes in as well', () => {
  const me = somebody(one), { work } = me;
  me.color(RED, NOSE); me.rest();
  const { length } = me.told.kept;
  work.chooser(SHIRT); work.mix(BLUE);
  work.carry();
  assert.deepEqual([me.told.kept.length - length, Object.values(me.now().colors).includes(BLUE), isIn(me.now(), RED), isIn(me.now(), BLUE)], [2, true, true, true]);
  work.undo();
  assert.deepEqual([Object.values(me.now().colors).includes(BLUE), seenIn(me.now(), RED)], [true, 0]);
  // And a new nose in the middle of its stroke.
  const other = somebody(one);
  other.work.choose(RED); other.work.down([5.5, 5.5]); other.work.carry();
  assert.deepEqual([other.told.kept.length, isIn(other.now(), RED)], [2, true]);
});

test('a press with nothing to carry is no step, and what was offered goes', () => {
  const me = somebody(one), { work } = me;
  work.carry();
  assert.deepEqual([me.told.kept.length, me.says()], [0, null]);
  me.color(RED, NOSE); me.rest(); work.carry(); work.carry();
  assert.deepEqual([me.told.kept.length, me.says()], [2, DONE], 'pressed twice');
  // Offered, and then what is open takes that back.
  const other = somebody(one);
  other.color(RED, NOSE); assert.deepEqual(other.rest(), OFFER);
  other.work.choose('#f0c49a'); other.work.down([5.5, 5.5]); other.work.carry();
  assert.deepEqual([other.told.kept.length, other.says()], [2, null]);
});

test('no room in the file: it says so like after any step, nothing is different, and it is still offered', () => {
  // (Without most pictures of its last one there is room for a column more beside it, and not for one in each picture.)
  const { source } = heaviest(), last = source.plays.at(-1), me = somebody({ ...source, plays: source.plays.with(-1, { ...last, pictures: last.pictures.slice(0, 4) }) }), { work } = me, color = Object.values(source.colors)[3];
  work.edge('right', 1); work.choose(color); work.press([32, 9]);
  const before = work.now(), offer = me.rest();
  assert.ok(offer?.n > 0);
  work.carry();
  assert.deepEqual([work.now() === before, work.state().message, me.says()], [true, { at: 'top', key: 'fileFull' }, offer]);
  // And the next step isn't taken for the press.
  work.press([32, 12]);
  assert.ok(work.now() !== before && !me.says().isDone);
});

test('a picture that didn\'t get all of it is counted once, and one where somebody colored that place is not', () => {
  // (In the second one the pixels are gone that its ears are beside, so nobody can say where those go. In the third its nose has another color.)
  const bare = ROWS.with(4, '...SKSSKS...'), painted = ROWS.with(5, '...SSHHSS...'), start = { ...person, plays: [flat('idle', [ROWS, bare, painted])], picks: { idle: [playId(1)] } }, me = somebody(start);
  me.color(RED, NOSE); me.color(PINK, [10, 4], [11, 4]);
  assert.deepEqual(me.rest(), OFFER);
  me.work.carry();
  assert.deepEqual([me.says(), seenIn(me.now(), RED), seenIn(me.now(), PINK)], [{ ...DONE, left: 1 }, 2, 2]);
});

// ---------- the line under the preview ----------
class Watcher { observe() {} unobserve() {} disconnect() {} }
Object.assign(globalThis, { devicePixelRatio: 2, IntersectionObserver: Watcher, ResizeObserver: Watcher, location: { origin: 'https://app.test' }, getComputedStyle: () => ({ colorScheme: 'light' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
const { createEditor } = await import('../maker/editor/editor.js');

// Somebody with a nose and so many animations without it, and so many with it.
const nosed = paint(person, 'front', [NOSE, [6, 5]], RED);
function mixed(without, has) {
  const plays = Array.from({ length: without + has }, (_, i) => animated(i < without ? person : nosed, 'idle', i + 1, { does() {} }).play);
  return { ...nosed, plays, picks: {} };
}
// The same as it was last used: with all of them, and without the nose.
const unnosed = source => ({ ...source, front: person.front });
function edit(t, source, more = {}) {
  const page = openPage(), told = [], editor = createEditor(page.body, { source, used: unnosed(source), name: 'Bo', check: async design => ({ design, notes: [] }), onChange: next => { told.push(next); }, ...more });
  t.after(() => editor.destroy());
  const at = name => page.find(`[data-focus="${name}"]`), text = selector => page.find(selector)?.textContent ?? null;
  return { page, editor, told, at, text, line: () => text('.ed-preview .ed-words'), offered: () => until(() => at('carry:carry'), 'the offer') };
}

test('it says how many of its animations don\'t have it, on the button too where that stands alone, and afterwards that they have it', async t => {
  const its = n => ({ all: `Your ${n} animations`, some: `${n} of your 3 animations` });
  for (const [without, has, offer, short, long, after] of [
    [1, 0, 'Your animation doesn’t have your changes yet.', 'Change it, too', 'Change your animation, too', 'Your animation has your changes now.'],
    [2, 0, `${its(2).all} don’t have your changes yet.`, 'Change them, too', 'Change your 2 animations, too', `${its(2).all} have your changes now.`],
    [1, 2, 'One of your 3 animations doesn’t have your changes yet.', 'Change it, too', 'Change one of your 3 animations, too', 'One of your 3 animations has your changes now.'],
    [2, 1, `${its(2).some} don’t have your changes yet.`, 'Change them, too', 'Change 2 of your 3 animations, too', `${its(2).some} have your changes now.`]]) {
    const { offered, at, text, told, page } = edit(t, mixed(without, has));
    await offered();
    assert.deepEqual([text('.ed-carries'), text('.ed-carry .ed-full'), text('.ed-carry .ed-brief'), told.length], [offer, short, long, 0]);
    click(at('carry:carry'));
    assert.deepEqual([text('.ed-carried'), at('carry:carry'), page.focus(), told.length], [after, null, 'carry:see', 1]);
  }
  const t2 = textsWith();
  assert.deepEqual([1, 3].map(n => t2('carry.left', { n })), ['One picture didn’t get all of it.', '3 pictures didn’t get all of it.']);
});

test('“See them” opens the row of the first one that was changed, and is gone while that is open', async t => {
  const { offered, at, page, text } = edit(t, mixed(2, 0));
  await offered(); click(at('carry:carry'));
  click(at('carry:see'));
  assert.deepEqual([page.focus(), at('moment:idle').getAttribute('aria-expanded'), at('carry:see'), text('.ed-carried')], [`own:${playId(1)}`, 'true', null, 'Your 2 animations have your changes now.']);
  click(at('moment:idle'));
  assert.ok(at('carry:see'), 'closed, it is there again');
  // Pressed while the row is open, the keyboard goes to the grid. And one that is deleted then can't be gone to.
  click(at('moment:idle')); press(page.find('.ed-paper'), 'z', { metaKey: true });
  await offered(); click(at('carry:carry'));
  assert.deepEqual([at('carry:see'), page.focus()], [null, 'grid']);
  click(at('moment:idle')); assert.ok(at('carry:see'));
  click(at('moment:idle')); click(at(`own:delete:${playId(1)}`));
  assert.equal(at('carry:see'), null);
});

test('what is wrong with it is said first, and what could be better after it', async t => {
  // (Nobody marked its eyes, and none are found.)
  const blind = source => ({ ...source, front: { ...source.front, eyes: { how: 'auto', boxes: [] }, art: source.front.art.map(row => row.replaceAll('K', 'S')) } });
  const other = edit(t, blind(mixed(1, 0)), { used: blind(one) });
  await until(() => other.line().startsWith('It can’t blink yet.'), 'what could be better');
  await other.offered();
  assert.ok(!other.line().includes('blink'));
  click(other.at('carry:carry')); assert.ok(other.line().startsWith('Your animation has your changes now.'));
  // "Use it" finds that it can't be a companion, while something is offered.
  t.mock.method(console, 'error', () => {});
  const { offered, at, line } = edit(t, mixed(1, 0), { check: async () => { throw new Error('not this one'); } });
  await offered(); await until(() => at('use').getAttribute('aria-disabled') !== 'true', 'the preview'); click(at('use'));
  await until(() => line().startsWith('Something about this companion doesn’t work.'), 'what is wrong');
  assert.equal(at('carry:carry'), null);
});

test('a companion with animations has the place for the line, also while nothing stands there', async t => {
  for (const [source, has] of [[one, true], [person, false]]) {
    const { page, at, line } = edit(t, source), words = page.find('.ed-preview .ed-words');
    await until(() => at('use').getAttribute('aria-disabled') !== 'true', 'the preview');
    assert.deepEqual([words.hidden, words.classList.contains('ed-placed'), line()], [!has, has, '']);
  }
});
