// What happens in the middle of what (maker/editor/work.js): everything that can be open, with everything somebody can
// do meanwhile. There is one rule, and these tables are it: whatever is done in the middle does the same as after
// letting go, what was open is one step of its own and isn't lost, and the pointer that is still held does nothing
// more. Only taking it back leaves nothing.
//   node --test tools/editor-open.test.mjs
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { flat, playId } from './lib/made-plays.mjs';
import { keepPlaces } from '../maker/editor/colors.js';
import { marksOf, READY } from '../maker/editor/marks.js';
import { createWork } from '../maker/editor/work.js';
import { cleanSource } from '../maker/source.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const RED = '#e5484d', BLUE = '#3db4f5', GREEN = '#96d35f', at = (c, r) => [c + 0.5, r + 0.5];
// Something red to select, blue under where it may go, an eye, arms that were added, a side of its own, one step to undo
// and one to do again. And somebody drew it two animations.
const DRAWN = drawing(['........', '.RR.....', '.RR.....', '........', '..BBBB..', '..BBBB..', '..B..B..', '..B..B..'], { colors: { R: RED, B: BLUE }, eyes: marked([1, 1, 1, 1]), arms: { how: 'added', row: 4, color: '#112233' },
  side: { from: 'drawn', art: ['........', '........', '........', '........', '...BB...', '...BB...', '...BB...', '...B....'] } });
const START = { ...DRAWN, plays: [1, 2].map(n => flat('sleep', [DRAWN.front.art], { n })) };
const rows = (source, view = 'front') => source[view].art.map(row => row.replace(/[^.]/g, ch => ({ [RED]: 'R', [BLUE]: 'B', [GREEN]: 'G' })[source.colors[ch].toLowerCase()] ?? '?'));

// Two green ones that were copied, in a place where nothing is.
const copied = () => ({ piece: { at: [4, 1], size: [2, 1], cells: [[0, 0, GREEN], [1, 0, GREEN]] } });
// Somebody at work, with what the host and the grid are told.
function somebody() {
  const steps = [], told = { released: 0, changed: 0 };
  const work = createWork({ source: START, name: 'Bo' }, { kept: about => steps.push(about), changed: () => { told.changed++; }, release: () => { told.released++; }, clipboard: copied() });
  work.mirror(); work.look('front');
  work.choose(BLUE);
  work.shift([0, -1]); work.shift([0, 1]); work.undo();        // (one row up, so there is something to undo and to do again)
  steps.length = 0;
  return { work, steps, told };
}
const press = (work, ...places) => { work.down(places[0]); for (const place of places.slice(1)) work.move([place]); };
const pick = work => { work.tool('select'); press(work, at(1, 0), at(2, 1)); work.up(); };
const UP = START.front.art.length;                             // (the drawing's rows)

// Everything that can be open: how it's begun, how it's let go, and what it leaves in the front's first rows.
//   first: what is done before it's begun, and stays when it's taken back.
//   more: what a pointer that is still held goes on with. pointer: whether one is held.
const OPEN = {
  'a stroke': { pointer: true, begin(work) { press(work, at(6, 0), at(7, 0)); }, letGo: work => work.up(), leaves: rows => rows[0] === '.RR...BB' },
  'an eraser’s stroke': { pointer: true, begin(work) { work.tool('eraser'); press(work, at(0, 0), at(1, 0)); }, letGo: work => work.up(), leaves: rows => rows[0] === '..R.....' },
  'an area the eraser empties': { pointer: true, first(work) { work.tool('eraser'); work.tip('area'); }, begin(work) { press(work, at(1, 0)); }, letGo: work => work.up(), leaves: rows => rows[0] === '........' && rows[1] === '........' && rows[3] === '..BBBB..' },
  'a fill': { pointer: true, begin(work) { work.tool('fill'); press(work, at(1, 0)); }, letGo: work => work.up(), leaves: rows => rows[0] === '.BB.....' && rows[1] === '.BB.....' },
  'a color that is picked': { pointer: true, begin(work) { work.tool('picker'); press(work, at(5, 0), at(1, 0)); }, letGo: work => work.up(), steps: 0, after: work => work.colors().chosen === RED && work.state().tool === 'pencil' },
  'a rectangle': { pointer: true, begin(work) { work.tool('select'); press(work, at(1, 0), at(2, 1)); }, letGo: work => work.up(), steps: 0, after: work => String(work.selected()) === '1,0,2,1' },
  'a rectangle drawn with the keys': { begin(work) { work.tool('select'); work.confirm([1, 0]); work.reach([2, 1]); }, letGo: work => work.confirm([2, 1]), steps: 0, after: work => String(work.selected()) === '1,0,2,1' },
  'a selection that is dragged': { pointer: true, begin(work) { pick(work); press(work, at(1, 0), at(2, 3)); }, letGo(work) { work.up(); work.confirm([0, 0]); }, leaves: rows => rows[0] === '........' && rows[3] === '..RRBB..' && rows[4] === '..RRBB..' },
  'a selection that is dragged once more': { pointer: true, begin(work) { pick(work); press(work, at(1, 0), at(2, 0)); work.up(); press(work, at(2, 0), at(3, 3)); }, letGo(work) { work.up(); work.confirm([0, 0]); }, leaves: rows => rows[0] === '........' && rows[3] === '..BRRB..' },
  'a selection the arrows move': { begin(work) { pick(work); work.nudge([1, 0]); work.nudge([0, 3]); }, letGo: work => work.confirm([0, 0]), leaves: rows => rows[0] === '........' && rows[3] === '..RRBB..' },
  'what is pasted': { begin(work) { work.paste(); work.nudge([0, 1]); }, letGo: work => work.confirm([0, 0]), leaves: rows => rows[0] === '.RR.....' && rows[2] === '....GG..' },
  'what is pasted and dragged': { pointer: true, begin(work) { work.paste(); press(work, at(4, 1), at(5, 1)); }, letGo(work) { work.up(); work.confirm([0, 0]); }, leaves: rows => rows[1] === '.RR..GG.' },
  'a copy of a selection that is dragged': { pointer: true, begin(work) { pick(work); work.down(at(1, 0), null, true); work.move([at(2, 3)]); }, letGo(work) { work.up(); work.confirm([0, 0]); }, leaves: rows => rows[0] === '.RR.....' && rows[3] === '..RRBB..' },
  'a color that is changed': { begin(work) { work.chooser(BLUE); work.mix(RED); work.mix(GREEN); }, letGo: work => work.end(), leaves: (rows, side) => rows[3] === '..GGGG..' && side[4] === '...GG...' },
  'a new color': { begin(work) { work.chooser(BLUE, true); work.mix(GREEN); }, letGo: work => work.end(), steps: 0, after: work => work.colors().chosen === GREEN && work.colors().mixed.includes(GREEN) },
  'an eye that is dragged': { pointer: true, first: work => work.known('eyes'), begin(work) { work.down(at(1, 0), { id: 'eyes:0', way: null }); work.move([at(2, 1)]); }, letGo: work => work.up(), leaves: (rows, side, name, source) => String(source.front.eyes.boxes) === '2,1,2,1' },
  'an eye that is made larger': { pointer: true, first: work => work.known('eyes'), begin(work) { work.down(at(1, 0), { id: 'eyes:0', way: [1, 1] }); work.move([at(2, 1)]); }, letGo: work => work.up(), leaves: (rows, side, name, source) => String(source.front.eyes.boxes) === '1,0,2,1' },
  'an eye the arrows move and make larger': { first(work) { work.known('eyes'); work.hold('eyes:0'); }, begin(work) { work.nudge([0, 1]); work.nudge([1, 0], true); work.nudge([0, 1], true); work.nudge([1, 0]); }, letGo: work => work.confirm(null), leaves: (rows, side, name, source) => String(source.front.eyes.boxes) === '2,1,3,2' },
  'a line its hat sits on': { pointer: true, first: work => work.hat(true), begin(work) { work.down(at(3, 0), { id: 'head', way: null }); work.move([at(3, 2)]); }, letGo: work => work.up(), leaves: (rows, side, name, source) => source.front.head?.top >= 1 },
  'a rectangle around an arm': { pointer: true, first: work => work.aim('frame', 'arms'), begin(work) { press(work, at(1, 0), at(2, 1)); }, letGo: work => work.up(), leaves: (rows, side, name, source) => String(source.front.arms.boxes) === '1,0,2,1' },
  'a rectangle around an arm, drawn with the keys': { first: work => work.aim('frame', 'arms'), begin(work) { work.confirm([1, 0]); work.reach([2, 1]); }, letGo: work => work.confirm([2, 1]), leaves: (rows, side, name, source) => String(source.front.arms.boxes) === '1,0,2,1' },
  'the color of its arms': { first: work => work.known('arms'), begin(work) { work.tint(); work.mix(GREEN); }, letGo: work => work.end(), leaves: (rows, side, name, source) => source.front.arms.color === GREEN },
  'a name': { begin(work) { work.typing('Bob'); work.typing(' Bobby '); }, letGo: work => work.end(), leaves: (rows, side, name) => name === 'Bobby' },
};
// Everything somebody can do. Every action there is has to be here; `outside` are those of the page around it.
const DO = {
  undo: work => work.undo(), redo: work => work.redo(), look: work => work.look('side'), tool: work => work.tool('eraser'), mirror: work => work.mirror(), tip: work => work.tip(3), locked: work => work.locked(),
  press: work => work.press([7, 7]), pick: work => work.pick([2, 4]), choose: work => work.choose(RED), chooser: work => work.chooser(RED), flip: work => work.flip('across'), unselect: work => work.unselect(), paste: work => work.paste(),
  shift: work => work.shift([1, 0]), more: work => work.more(), less: work => work.less(), edge: work => work.edge('top', -1), kind: work => work.kind('floats'), firm: work => work.firm(true), faces: work => work.faces(true), side: work => work.side('front'),
  yes: work => work.yes(), no: work => work.no(),
  known: work => work.known('eyes'), aim: work => work.aim('frame', 'eyes'), tap: work => work.tap([1, 0]), hold: work => work.hold(null), ready: work => { work.known('eyes'); work.ready('dot'); }, tint: work => work.tint(),
  none: work => work.none('eyes'), find: work => work.find(), away: work => work.away(), hat: work => work.hat(false),
  tab: work => work.tab('moves'), moment: work => work.moment('sleep'), animate: work => work.animate('sleep', 'dig'), needs: work => work.needs('arms'),
  animateOwn: work => work.animateOwn(playId(1)), removeOwn: work => work.removeOwn(playId(2)), visited: work => work.visited({ source: { ...START, plays: START.plays.slice(1) }, id: playId(2), used: true }),
  carry: work => work.carry(), see: work => work.see(playId(1)), anew: work => work.anew({ ...START, picks: {} }, 'Cleo'),
};
const OUTSIDE = {
  'Use it, Back, now() and destroy()': work => work.end(), 'a lost window or a finger elsewhere': work => work.leave(),
  'another name': work => work.typing('Ada'), 'the other chooser': work => work.chooser(GREEN, true),
};
// All there is to see of it, but for the thing that is open now.
const seen = ({ work, steps }) => {
  const { question, ...state } = work.state();
  return { art: rows(work.now().source), side: work.now().source.side?.art && rows(work.now().source, 'side'), name: work.now().name, kind: work.now().source.kind, firm: work.now().source.firm, picks: work.now().source.picks, animations: work.now().source.plays, plays: work.plays()?.key,
    ...state, question: question && { ...question, does: undefined }, selected: work.selected(), colors: work.colors(), steps: steps.map(({ source, name }) => [rows(source), name]) };
};

test('every action there is, is in the table', () => assert.deepEqual(Object.keys(DO).sort(), [...somebody().work.actions].sort()));

for (const [what, { first = () => {}, begin, letGo, leaves, steps = 1, after, pointer }] of Object.entries(OPEN)) {
  const start = work => { first(work); begin(work); };
  test(`${what}: let go, it's ${steps ? 'one step' : 'no step'}`, () => {
    const one = somebody();
    start(one.work);
    assert.ok(one.work.isOpen());
    assert.equal(one.steps.length, 0, 'nothing is kept while it is open');
    letGo(one.work);
    assert.equal(one.work.isOpen(), false);
    assert.equal(one.steps.length, steps);
    const { source, name } = one.work.now();
    if (leaves) assert.ok(leaves(rows(source), rows(source, 'side'), name, source), rows(source).join('/'));
    assert.ok(after?.(one.work) ?? true);
  });
  for (const [does, act] of Object.entries({ ...DO, ...OUTSIDE })) if (!(what === 'a name' && does === 'another name')) test(`${what}, and in the middle of it: ${does}`, () => {
    const middle = somebody(), later = somebody();
    start(middle.work); start(later.work); letGo(later.work);
    middle.told.released = 0;
    act(middle.work); act(later.work);
    assert.deepEqual(seen(middle), seen(later), 'the same as after letting go');
    if (pointer) assert.ok(middle.told.released > 0, 'the pointer is let go of');
    // What was open is a step of its own.
    if (steps) { const { source, name } = middle.steps[0]; assert.ok(leaves(rows(source), rows(source, 'side'), name, source), `kept: ${rows(source).join('/')}, ${name}`); }
    // The grid says nothing of a press that has ended. If it did, it would do nothing either.
    if (pointer && !middle.work.isOpen()) { const before = seen(middle); middle.work.move([at(0, 7), at(7, 7)]); middle.work.up(); assert.deepEqual(seen(middle), before, 'going on with the pointer does nothing'); }
  });
  test(`${what}, taken back: nothing has happened`, () => {
    const one = somebody(), never = somebody();
    const before = one.work.now();
    start(one.work);
    first(never.work);
    if (/selection/.test(what)) pick(never.work); else if (!never.work.state().about) never.work.tool(one.work.state().tool);   // (what is open came after that)
    assert.equal(one.work.takeBack(), true);
    assert.equal(one.work.isOpen(), false);
    assert.equal(one.work.now(), before, 'the very same drawing');
    assert.deepEqual(seen(one), seen(never));
    assert.equal(one.work.takeBack(), false, 'and there is nothing more to take back');
  });
}

test('Undo in the middle of a stroke shows the drawing as it was before it, and Redo has the stroke', () => {
  const { work, steps } = somebody(), before = rows(work.now().source);
  press(work, at(6, 0), at(7, 0));
  work.undo();
  assert.deepEqual(rows(work.now().source), before);
  work.redo();
  assert.equal(rows(work.now().source)[0], '.RR...BB');
  assert.equal(steps.length, 3);
});

test('Undo has something to do while the very first thing is open', () => {
  const select = work => { work.tool('select'); press(work, at(1, 0), at(2, 1)); work.up(); };
  for (const does of [work => { select(work); work.nudge([0, 1]); }, work => { work.chooser(BLUE); work.mix(GREEN); }]) {
    const work = createWork({ source: START }), before = work.now();
    assert.equal(work.can().undo, false);
    does(work);
    assert.equal(work.can().undo, true);
    work.undo();
    assert.deepEqual([work.now(), work.can()], [before, { undo: false, redo: true }]);
  }
});

test('the color that is changed is worked out from the newest drawing', () => {
  const { work } = somebody();
  press(work, at(6, 0), at(7, 0));
  work.chooser(BLUE);                                          // (that keeps the stroke)
  work.mix(GREEN);
  assert.equal(rows(work.trial().source)[0], '.RR...GG', 'seen while it is changed');
  work.end();
  assert.equal(rows(work.now().source)[0], '.RR...GG');
  work.undo();
  assert.equal(rows(work.now().source)[0], '.RR...BB', 'one step');
});

test('a chooser in which nothing is changed stays when the window goes to the back', () => {
  const { work } = somebody();
  work.chooser(BLUE); work.leave();
  assert.ok(work.open('color'));
  work.mix(GREEN); work.leave();
  assert.equal(work.open('color'), null);
  assert.equal(rows(work.now().source)[3], '..GGGG..');
});

test('Delete on what floats takes only that, and what is under it stays; Undo has it back where it was seen', () => {
  for (const hold of [false, true]) {
    const { work, steps, told } = somebody(), before = rows(work.now().source);
    pick(work); press(work, at(1, 0), at(2, 3)); if (!hold) work.up();
    told.released = 0;
    work.empty();
    assert.deepEqual([rows(work.now().source)[0], rows(work.now().source)[3], work.isOpen(), told.released], ['........', '..BBBB..', false, 1]);
    work.undo();
    assert.deepEqual([rows(work.now().source)[0], rows(work.now().source)[3], steps.length], ['........', '..RRBB..', 3], 'where it was dragged to');
    work.undo();
    assert.deepEqual(rows(work.now().source), before, 'and then where it was picked up');
  }
});

// Closed while the host is told of a step: that step is the last one, and what asked for it does nothing more.
for (const [what, { first = () => {}, begin, steps = 1, leaves }] of Object.entries(OPEN)) if (steps) {
  for (const [does, act] of Object.entries({ ...DO, empty: work => work.empty(), copy: work => work.copy(), cut: work => work.copy(true), 'a press': work => work.down(at(7, 7)), ...OUTSIDE })) if (!(what === 'a name' && does === 'another name')) test(`${what}, and closed when it is kept because of: ${does}`, () => {
    const steps = [], work = createWork({ source: START, name: 'Bo' }, { kept(about) { steps.push(about); if (closes) work.close(); }, clipboard: copied() });
    let closes = false;
    work.mirror(); work.choose(BLUE); work.shift([0, -1]); work.shift([0, 1]); work.undo();
    first(work); begin(work);
    steps.length = 0; closes = true;
    act(work);
    if (!work.isOpen()) assert.equal(steps.length, 1);         // (a press on a selection that floats takes hold of it, and closes nothing)
    work.close();
    const last = work.now(), { source, name } = last;
    assert.ok(steps.length === 1 && steps[0] === last && leaves(rows(source), rows(source, 'side'), name, source), `${steps.length} kept, the last ${rows(source).join('/')}, ${name}`);
    work.undo(); press(work, at(0, 7), at(3, 7)); work.up(); work.typing('Ada'); work.end(); work.mix(GREEN); work.close();
    assert.deepEqual([work.now() === last, steps.length, work.isOpen()], [true, 1, false], 'and nothing more comes of anything');
  });
}

// (The editor lets the preview hop once for the newest drawing when it is the one that was pressed for.)
test('a press on Squishy is what the preview hops for: the last of them, and no Undo, Redo or stroke', () => {
  const { work } = somebody(), hops = () => work.plays()?.key === 'hop' && work.plays().about === work.now();
  assert.equal(work.plays(), null);
  work.firm(false);
  assert.equal(work.plays(), null, 'it was squishy already');
  work.firm(true);
  const first = work.now();
  assert.ok(hops() && first.source.firm);
  work.firm(false); work.firm(true);
  assert.ok(hops() && work.now() !== first, 'quick ones: the last');
  work.undo();
  assert.deepEqual([work.plays(), work.now().source.firm], [null, undefined]);
  work.redo();
  assert.deepEqual([work.plays(), work.now().source.firm], [null, true]);
  work.firm(false);
  assert.ok(hops());
  press(work, at(0, 7)); work.up();
  assert.equal(hops(), false, 'a stroke after it');
  work.undo();
  assert.equal(hops(), false, 'and that undone');
  press(work, at(0, 7), at(1, 7)); work.firm(true);
  assert.ok(hops(), 'in the middle of a stroke, which is kept');
  work.close(); const last = work.now(); work.firm(false);
  assert.equal(work.now(), last, 'closed, nothing comes of it');
});

test('taking back also calls off a finger that has opened nothing yet', () => {
  let held = true;
  const work = createWork({ source: START }, { release: () => { const was = held; held = false; return was; } }), before = work.now();
  assert.equal(work.takeBack(), true, 'the finger on the grid');
  assert.equal(work.takeBack(), false);
  assert.equal(work.now(), before);
});

test('a press that may not color anything opens nothing, and what is opened with the keys meanwhile goes on', () => {
  const { work, steps } = somebody();
  work.anew(drawing(['.B......', '........', '........', '........'], { colors: { B: BLUE } }), 'Bo');
  work.look('side');                                         // The front has too little for a suggestion.
  steps.length = 0;
  assert.equal(work.down(at(3, 3)), null);
  assert.deepEqual([work.isOpen(), work.state().message], [false, { at: 'locked' }]);
  work.chooser(BLUE); work.mix(GREEN);
  work.move([at(5, 5)]); work.up();
  assert.ok(work.open('color') && !steps.length, 'letting go of the press ends no chooser');
});

test('before colored rows or a side go it asks, and anything else is a no', () => {
  const { work, steps } = somebody();
  work.edge('top', -1);
  assert.deepEqual([work.state().question.lost, steps.length], [1, 0]);
  work.edge('top', -1);
  assert.equal(work.state().question.lost, 2);
  work.edge('top', 1);
  assert.equal(work.state().question.lost, 1);
  work.yes();
  assert.deepEqual([work.size(), steps.length, work.state().question], [[8, UP - 1], 1, null]);
  work.faces(true);
  assert.equal(work.state().question.about, 'side');
  work.press([0, 0]);
  assert.equal(work.state().question, null);
  work.yes();
  assert.equal(work.now().source.side.from, 'drawn', 'a yes to a question from before does nothing');
  work.faces(true); work.yes();
  assert.equal(work.now().source.faces, 'right');
  work.undo(); work.look('side'); work.redo();
  assert.equal(work.state().view, 'front', 'there is only one view again');
});

test('a side of its own can begin with nothing on it, as large as the one that was shown, and goes again without a question', () => {
  const plain = drawing(START.front.art, { colors: START.colors, eyes: START.front.eyes }), steps = [], work = createWork({ source: plain }, { kept: about => steps.push(about) });
  work.look('side');
  const { art } = work.madeSide(), isBare = () => work.now().source.side.art.every(row => /^\.+$/.test(row));
  work.side('drawn', true);
  assert.deepEqual([steps.length, work.now().source.side.from, isBare(), work.size()], [1, 'drawn', true, [art[0].length, art.length]]);
  work.side('front');
  assert.deepEqual([work.state().question, work.now().source.side], [null, { from: 'front' }]);
  work.undo(); work.press([2, 2]);
  assert.equal(isBare(), false, 'it can be colored');
  work.side('front');
  assert.equal(work.state().question.about, 'side');
  work.no(); work.undo(); work.undo();
  assert.deepEqual([work.now().source, work.state().view], [plain, 'side']);
  work.side('drawn');
  assert.deepEqual(work.now().source.side.art, art, 'without that it begins with what is made from the front');
});
test('where nothing is left without the face a side of its own begins with nothing on it', () => {
  const work = createWork({ source: drawing(Array(6).fill('BBBBBB'), { mouth: [0, 0, 5, 5], side: { from: 'plain' } }) });
  work.look('side');
  assert.equal(work.madeSide(), null);
  work.side('drawn');
  assert.deepEqual([work.now().source.side.from, new Set(work.now().source.side.art.join('')).size], ['drawn', 1]);
});

test('Mirror is as it was again after Undo and Redo of a step that turned it, and stays as somebody switched it', () => {
  const work = createWork({ source: START }), mirror = () => work.state().mirror, both = () => { press(work, at(0, 0)); work.up(); const row = rows(work.now().source)[0]; work.undo(); return row === 'B......B'; };
  work.side('front'); work.yes(); work.choose(BLUE);
  assert.deepEqual([mirror(), both()], [true, true]);
  work.faces(true);
  assert.equal(mirror(), false);
  work.undo();
  assert.deepEqual([mirror(), both()], [true, true], 'the next stroke colors both halves');
  work.faces(true); press(work, at(0, 0)); work.up(); work.faces(false);
  assert.equal(mirror(), true);
  const seen = [];
  for (const go of ['undo', 'undo', 'undo', 'redo', 'redo', 'redo']) { work[go](); seen.push(mirror()); }
  assert.deepEqual(seen, [false, false, true, false, false, true], 'one step after the other');
  // Switched by somebody.
  work.mirror(); work.undo(); work.undo(); work.undo();
  assert.equal(mirror(), false, 'off, and it stays off');
  work.faces(true); work.mirror(); work.undo();
  assert.equal(mirror(), true, 'on, and it stays on');
  work.redo();
  assert.equal(mirror(), true);
});

test('one Undo gives back a frame that was moved and made larger with the keys, however often Shift was pressed', () => {
  const { work, steps } = somebody(), before = work.now();
  work.known('eyes'); work.hold('eyes:0');
  for (const [by, shift] of [[[1, 0]], [[0, 1], true], [[0, 1]], [[1, 0], true]]) work.nudge(by, shift);
  assert.deepEqual([steps.length, String(work.trial().source.front.eyes.boxes)], [0, '2,1,3,2'], 'it is seen, and nothing is kept yet');
  work.confirm(null); work.undo();
  assert.equal(work.now(), before);
});

// ---------- ready ones and colored ones ----------
const WALKER = drawing(['........', '.BBBBBB.', '.BRBBRB.', '.BBBBBB.', '.BBBBBB.', '..B..B..', '..B..B..', '........'], { kind: 'legs', colors: { R: RED, B: BLUE }, eyes: { how: 'auto', boxes: [] }, legs: { how: 'auto', boxes: [[2, 5, 2, 6], [5, 5, 5, 6]] }, arms: { how: 'auto', boxes: [] } });
const mixed = ({ front, side }) => side?.from === 'drawn' && Object.keys(READY).find(part => side[part].how !== 'none' && (side[part].how === 'added') !== (front[part].how === 'added'));
test('another kind of body and back again brings no colored legs back beside ready ones', () => {
  for (const kinds of [['noLegs', 'legs'], ['floats', 'legs'], ['noLegs', 'floats', 'legs']]) {
    const work = createWork({ source: WALKER });
    work.known('legs'); work.ready('thin2'); work.side('drawn'); work.look('side'); work.none('legs'); work.look('front');
    for (const kind of kinds) work.kind(kind);
    const { front, side } = work.now().source;
    assert.deepEqual([front.legs.how, side.legs], ['added', { how: 'none' }], kinds.join());
  }
  // The side colored while it had no legs.
  const work = createWork({ source: WALKER });
  work.known('legs'); work.ready('thin2'); work.kind('noLegs'); work.side('drawn'); work.look('side');
  work.choose(BLUE); press(work, at(3, 7)); work.up(); work.kind('legs');
  assert.ok(!mixed(work.now().source));
});
test('whatever is done in whatever order, ready ones are never beside colored ones', () => {
  const done = new Set();
  for (let seed = 0; seed < 150; seed++) {
    const random = randomFrom(seedOf(`order ${seed}`)), whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1)), one = list => list[whole(0, list.length - 1)], square = () => [whole(0, 7), whole(0, 7)];
    const work = createWork({ source: WALKER }), said = [];
    work.side('drawn');
    for (let i = 0; i < 25; i++) {
      const part = one(['eyes', 'arms', 'legs']), { view } = work.state();
      const ACTS = { kind: () => work.kind(one(['legs', 'noLegs', 'floats'])), look: () => work.look(one(['front', 'side'])), side: () => { work.side(one(['front', 'drawn', 'drawn'])); work.yes(); }, ready: () => { work.look(view); work.known(part); work.ready(one(Object.keys(READY[part]))); },
        none: () => work.none(part), find: () => { work.look(view); work.known(part); work.find(); }, tap: () => { work.aim('eye', 'eyes'); work.tap(square()); work.yes(); }, frame: () => { work.look(view); work.aim('frame', part); press(work, at(...square()), at(...square())); work.up(); },
        stroke: () => { work.choose(one([RED, BLUE])); press(work, at(...square()), at(...square())); work.up(); }, shift: () => work.shift(one([[0, -1], [0, 1], [-1, 0], [1, 0], [0, -3]])), edge: () => { work.edge(one(['left', 'top', 'right', 'bottom']), one([-1, 1])); work.yes(); },
        away: () => { const all = work.drawn() ? marksOf(work.now().source, view, part) : []; work.look(view); work.known(part); if (all.length) work.away(one(all).id); }, undo: () => work.undo(), redo: () => work.redo() };
      const does = one(Object.keys(ACTS)), was = work.now();
      ACTS[does](); said.push(`${does} ${part}`);
      if (work.now() !== was) done.add(does);
      const { source } = work.now();
      assert.ok(!mixed(source), `${seed}: ${said.join(', ')}`);
      assert.deepEqual(cleanSource(source), source);
    }
  }
  assert.equal(done.size, 13, [...done].join());              // (looking at the other view is no step)
});

test('the last pixel of a color that somebody mixed is erased: it stands in the row of colors as before, and can be chosen again', () => {
  const { work } = somebody(), places = keepPlaces(), row = () => { const { own, mixed } = work.colors(); return places(own, mixed); }, MIXED = '#123456', has = () => Object.values(work.now().source.colors).includes(MIXED);
  work.chooser(BLUE, true); work.mix(MIXED); work.end();
  press(work, at(6, 0)); work.up();
  const before = row();
  assert.deepEqual([has(), before.includes(MIXED)], [true, true]);
  work.tool('eraser'); press(work, at(6, 0)); work.up();
  assert.deepEqual([has(), row()], [false, before]);
  work.choose(RED); work.choose(MIXED); work.tool('pencil'); press(work, at(7, 0)); work.up();
  assert.deepEqual([has(), row()], [true, before]);
});
test('a click on an eye takes it, but not when the press ends beside it', () => {
  const work = createWork({ source: WALKER }), before = work.now();
  for (const last of [[1, 2], [3, 2], [2, 1], [5, 2]]) {
    work.aim('eye', 'eyes'); work.tap([2, 2], last);
    assert.deepEqual([work.now(), work.state().message?.key, work.state().aim], [before, 'noEye', 'eye'], String(last));
    work.aim('eye', 'eyes');
  }
  work.aim('eye', 'eyes'); work.tap([2, 2], [2, 2]);
  assert.equal(String(work.now().source.front.eyes.boxes), '2,2,2,2,5,2,5,2');
});

test('the line its hat sits on is let go of as soon as something is colored, with the pointer or with the keys', () => {
  for (const [called, begin] of Object.entries({ 'a stroke': work => work.down(at(6, 6)), 'a fill': work => { work.tool('fill'); work.down(at(6, 6)); }, 'the space bar': work => { if (!work.confirm([6, 6])) work.press([6, 6]); } })) {
    let shown = null;
    const work = createWork({ source: WALKER }, { changed: () => { shown = work.state().mark; } });
    work.hat(true); work.down(at(3, 0), { id: 'head', way: null }); work.move([at(3, 1)]); work.up();
    assert.equal(shown, 'head', `${called}: it was moved, and the arrows go on with it`);
    begin(work);
    assert.deepEqual([shown, work.state().mark], [null, null], `${called}: it doesn't look taken any more, and isn't`);
    const { head } = work.now().source.front;
    work.up();
    assert.equal(work.nudge([0, 1]), false, called);
    assert.deepEqual(work.now().source.front.head, head, called);
  }
});

test('without the column its hat\'s line stands on, the line goes on beside it, and nothing is asked', () => {
  const line = (cols, top) => ({ ...WALKER, front: { ...WALKER.front, head: { cols, top } } }), headOf = work => work.now().source.front.head;
  for (const [edge, cols, top, then] of [['left', [0, 0], 1, { cols: [0, 0], top: 1 }], ['right', [7, 7], 1, { cols: [6, 6], top: 1 }], ['left', [0, 5], 1, { cols: [0, 4], top: 1 }], ['bottom', [2, 5], 7, { cols: [2, 5], top: 6 }], ['top', [2, 5], 0, { cols: [2, 5], top: 0 }]]) {
    const work = createWork({ source: line(cols, top) });
    work.hat(true); work.edge(edge, -1);
    assert.deepEqual([work.state().question, headOf(work)], [null, then], `${edge}, ${cols} at ${top}`);
    work.undo();
    assert.deepEqual(headOf(work), { cols, top });
  }
  // With nothing left to sit on it's found by itself again.
  const work = createWork({ source: line([0, 0], 1) });
  work.shift([-8, 0]);
  assert.deepEqual([headOf(work), rows(work.now().source).join('')], [undefined, '.'.repeat(64)]);
});
