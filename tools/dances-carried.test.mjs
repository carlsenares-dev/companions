// Colors that are carried into animations, when one of two becomes a dance in the meantime: it prints what is offered.
import { click, openPage, press, until } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCarrying } from '../maker/editor/carrying.js';
import { recolored } from '../maker/editor/tools.js';
import { createWork } from '../maker/editor/work.js';
import { textsWith } from '../maker/editor/kit.js';
import { build } from '../maker/plans/free.js';
import { paint, playToOpen } from '../maker/source.js';
import { cleanSource, same } from '../engine/made-source.js';
import { createPlayDraft } from '../maker/editor/play-draft.js';
import { createPlayWork } from '../maker/editor/play-work.js';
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

const design = s => build(s, { name: 'Bo' }).design;
function visit(source, id, does, how = 'use') {
  const about = playToOpen(source, design(source), id), draft = createPlayDraft({ source, name: 'Bo', id: id ?? playId(99), tell: () => null });
  const w = createPlayWork({ ...about, id: id ?? playId(99), name: 'X' }, { kept(a) { const r = w.result(a); const p = draft.take(r.out, r.problem, r.begun); p?.catch?.(() => {}); } });
  does(w);
  return how === 'use' ? draft.used(w.result().out) : draft.back();
}


test('colored, then one of two becomes a dance in its editor: both are still offered, and a press gives it to both', () => {
  for (const to of ['idle', 'dance']) for (const more of [false, true]) {
    const me = somebody(two); me.color(RED, NOSE); const before = me.rest();
    const got = visit(me.now(), playId(2), w => { w.moment(to); if (more) w.time(400); });
    me.work.visited({ source: got.source, id: playId(2), begun: got.begun, used: true });
    const after = me.rest(), as = me.now().plays[1].as; me.work.carry();
    console.log(to, more, 'before', JSON.stringify(before), 'begun', got.begun, 'after', JSON.stringify(after), as, 'pressed', JSON.stringify(me.says()), isIn(me.now(), RED, 1), isIn(me.now(), RED, 2), 'clean', same(cleanSource(me.now()), me.now()));
    me.work.undo(); console.log('  Undo', JSON.stringify(me.rest()), seenIn(me.now(), RED, 2)); me.work.undo(); console.log('  Undo', JSON.stringify(me.rest()), me.now().plays[1].as);
  }
});
