// What is in the hand while somebody colors (maker/editor/hand.js), without a companion's drawing: a list of squares and
// their colors, with one tool of its own that no other editor has (lib/squares.js). The one rule holds for it by itself: whatever else is
// done ends what is open first and keeps it as one step, and only taking it back leaves nothing.
//   node --test tools/editor-hand.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { BLUE, createSquares, GREEN, letter, RED } from './lib/squares.js';

const at = (c, r) => [c + 0.5, r + 0.5];
function squares(more) {
  const kept = [], told = { released: 0, shown: [] };
  return { ...createSquares({ kept: about => kept.push(about), changed: what => told.shown.push(what), release() { told.released++; } }, more), kept, told };
}
const press = (work, ...places) => { const all = [work.down(places[0]), ...places.slice(1).map(place => work.move([place]))]; return all; };
// Everything that can be open there: how it begins, how it's let go, and what it leaves.
const OPEN = {
  'a stroke': { pointer: true, begin(work) { work.tool('pencil'); press(work, at(1, 0), at(2, 0)); }, letGo: work => work.up(), leaves: 'RGGR/BB..' },
  'an eraser’s stroke': { pointer: true, begin(work) { work.tool('eraser'); press(work, at(0, 0), at(0, 1)); }, letGo: work => work.up(), leaves: '...R/.B..' },
  'an area the eraser empties': { pointer: true, begin(work) { work.tool('eraser'); work.tip('area'); press(work, at(0, 1)); }, letGo: work => work.up(), leaves: 'R..R/....' },
  'a fill': { pointer: true, begin(work) { work.tool('fill'); press(work, at(0, 1)); }, letGo: work => work.up(), leaves: 'R..R/GG..' },
  'a part, the tool of its own': { pointer: true, begin(work) { press(work, at(1, 0), at(3, 0)); }, letGo: work => work.up(), leaves: 'G..G/BB..' },
  'a color that is picked': { pointer: true, begin(work) { work.tool('picker'); press(work, at(1, 0), at(0, 1)); }, letGo: work => work.up(), after: work => work.colors().chosen === BLUE },
  'a color that is changed': { begin(work) { work.chooser(RED); work.mix(BLUE); work.mix(GREEN); }, letGo: work => work.end(), leaves: 'G..G/BB..' },
  'a new color': { begin(work) { work.chooser(GREEN, true); work.mix('#123456'); }, letGo: work => work.end(), after: work => work.colors().chosen === '#123456' && work.colors().mixed.includes('#123456') },
  'a name': { begin(work) { work.typing('B'); work.typing('Bea'); }, letGo: work => work.end(), leaves: 'R..R/BB..', name: 'Bea' },
};
const DO = {
  undo: work => work.undo(), redo: work => work.redo(), mirror: work => work.mirror(), tool: work => work.tool('eraser'), tip: work => work.tip(2), locked: work => work.locked(), press: work => work.press([2, 1]), pick: work => work.pick([0, 1]), choose: work => work.choose(RED), chooser: work => work.chooser(BLUE),
  end: work => work.end(), leave: work => work.leave(), 'another name': work => work.typing('Ada'), 'another press': work => { work.down(at(3, 1)); work.up(); },
};
const seen = ({ hand, work, kept, rows, now }) => ({ rows: rows(), name: now().name, kept: kept.map(({ colors, name }) => [colors.map(letter).join(''), name]), hand: hand.state(), colors: work.colors() });

test('every action there is, is in the table', () => assert.deepEqual(squares().work.actions.filter(one => !Object.hasOwn(DO, one)), []));

for (const [what, { begin, letGo, leaves, name = 'Bo', after, pointer }] of Object.entries(OPEN)) {
  test(`${what}: let go, it's ${leaves ? 'one step' : 'no step'}`, () => {
    const one = squares();
    begin(one.work);
    assert.deepEqual([one.work.isOpen(), one.kept.length], [true, 0], 'nothing is kept while it is open');
    letGo(one.work);
    assert.deepEqual([one.work.isOpen(), one.kept.length], [false, leaves ? 1 : 0]);
    if (leaves) assert.deepEqual([one.rows(), one.now().name], [leaves, name]);
    assert.ok(after?.(one.work) ?? true);
    one.work.undo();
    assert.deepEqual([one.rows(), one.now().name], ['R..R/BB..', 'Bo'], 'and one step back it is as before');
  });
  for (const [does, act] of Object.entries(DO)) if (!(what === 'a name' && does === 'another name')) test(`${what}, and in the middle of it: ${does}`, () => {
    const middle = squares(), later = squares();
    begin(middle.work); begin(later.work); letGo(later.work);
    middle.told.released = 0;
    act(middle.work); act(later.work);
    assert.deepEqual(seen(middle), seen(later), 'the same as after letting go');
    if (leaves) assert.deepEqual(seen(middle).kept[0], [leaves.replace('/', ''), name], 'what was open is a step of its own');
    if (pointer && does !== 'another press') assert.ok(middle.told.released > 0, 'the pointer is let go of');
    if (pointer && !middle.work.isOpen()) { const before = seen(middle); assert.equal(middle.work.move([at(0, 0), at(3, 1)]), null); middle.work.up(); assert.deepEqual(seen(middle), before, 'and does nothing more'); }
  });
  test(`${what}, taken back: nothing has happened`, () => {
    const one = squares(), { chosen } = one.work.colors();
    begin(one.work);
    assert.equal(one.work.takeBack(), true);
    assert.deepEqual([one.work.isOpen(), one.rows(), one.now().name, one.kept.length, one.work.colors().chosen], [false, 'R..R/BB..', 'Bo', 0, chosen]);
    assert.equal(one.work.takeBack(), false, 'and there is nothing more to take back');
  });
  if (leaves) test(`${what}, and closed in the middle of it: that is the last step there is`, () => {
    const one = squares();
    begin(one.work); one.work.close();
    assert.deepEqual([one.kept.length, one.rows()], [1, leaves]);
    one.work.undo(); press(one.work, at(2, 1)); one.work.up(); one.work.typing('Ada'); one.work.end();
    assert.deepEqual([one.kept.length, one.rows(), one.now().name], [1, leaves, name], 'and nothing more comes of anything');
  });
}

test('a stroke gives each square once, as it gets it, and is one step with both halves while mirror is on', () => {
  const { work, hand, kept, rows } = squares();
  work.tool('pencil'); work.mirror();
  assert.deepEqual(press(work, at(0, 1), at(0, 1), at(1, 1)), [{ squares: [[0, 1], [3, 1]], color: GREEN }, { squares: [], color: GREEN }, { squares: [[1, 1], [2, 1]], color: GREEN }]);
  assert.deepEqual([hand.held().squares.length, kept.length], [4, 0]);
  work.up();
  assert.deepEqual([hand.held(), kept.length, rows()], [null, 1, 'R..R/GGGG']);
});

test('a color that is taken goes to the tool in the hand when that one colors with it, else to the first that does', () => {
  const { work, hand } = squares(), tools = {};
  for (const tool of ['part', 'pencil', 'fill', 'eraser', 'picker']) { work.tool(tool); work.choose(RED); tools[tool] = hand.tool; }
  assert.deepEqual(tools, { part: 'part', pencil: 'pencil', fill: 'fill', eraser: 'part', picker: 'part' });
});

test('where nothing can be colored the tools say so, and a tool of its own still works', () => {
  const { work, hand, kept } = squares({ blocked: true });
  assert.equal(hand.tool, 'part');
  press(work, at(0, 1)); work.up();
  assert.deepEqual([kept.length, hand.state().message], [1, null]);
  work.tool('pencil');
  assert.deepEqual([hand.tool, hand.state().message], ['part', { at: 'locked' }]);
  work.tip(2);
  assert.equal(hand.state().message, null, 'until something else is done');
});

test('while a color is mixed only the colors are shown again, and everything once Undo has something to do', () => {
  const { work, told } = squares();
  work.chooser(RED);
  told.shown.length = 0;
  for (const color of [GREEN, BLUE, RED]) work.mix(color);
  assert.deepEqual(told.shown, [undefined, 'color', undefined]);
  work.leave();
  assert.ok(work.open('color'), 'a chooser in which nothing is changed stays when the window goes to the back');
});

test('a color that an editor’s own tool colored with is one of the last ones, as after a stroke; one that is only pressed beside something isn’t', () => {
  const { work } = squares();
  press(work, at(1, 0)); work.up();
  assert.deepEqual(work.colors().last, [], 'nothing was there to color');
  press(work, at(0, 0)); work.up();
  work.tool('pencil'); work.choose(BLUE); press(work, at(1, 0)); work.up();
  assert.deepEqual(work.colors().last, [BLUE, GREEN]);
});
