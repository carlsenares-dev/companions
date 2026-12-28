// Where somebody is in the menu and the way back (ui/menu/place.js).
//   node --test tools/menu-place.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlace } from '../ui/menu/place.js';

const where = ({ page, id, tab, step, kind, query }) => ({ page, id, tab, step, kind, query });

test('Back leads through every page to the first one, each as it was left', () => {
  const place = createPlace();
  place.go('add');
  place.turn({ kind: 'animals', query: 'ca' });
  const before = where(place);
  place.into('one', { id: 'cat' }, { top: 340, focus: 'tile:cat' });
  place.turn({ tab: 'moves' });
  place.into('make', { step: { name: 'draw', of: 'cat' } }, { top: 12 });
  assert.deepEqual(where(place), { page: 'make', id: null, tab: 'looks', step: { name: 'draw', of: 'cat' }, kind: 'all', query: '' });
  assert.equal(place.back().top, 12);
  assert.deepEqual([place.page, place.id, place.tab], ['one', 'cat', 'moves']);
  const { top, focus } = place.back();
  assert.deepEqual([where(place), top, focus, place.hasBack], [before, 340, 'tile:cat', false]);
  assert.equal(place.back(), null);
});

test('the side bar begins a page anew, with nothing to go back to', () => {
  const place = createPlace();
  place.go('add');
  place.turn({ kind: 'animals', query: 'ca' });
  place.into('one', { id: 'cat' });
  place.go('add');
  assert.deepEqual(where(place), { page: 'add', id: null, tab: 'looks', step: null, kind: 'all', query: '' });
  assert.equal(place.hasBack, false);
});

test('which kind of a companion’s looks is open stays for the next one, also by way of Add companions, and every other page begins anew', () => {
  const place = createPlace();
  place.go('one', { id: 'bit' });
  assert.equal(place.looks, 'skin');
  place.turn({ looks: 'hat' });
  place.go('one', { id: 'cat' });
  assert.equal(place.looks, 'hat');
  place.turn({ tab: 'moves' });
  place.go('one', { id: 'bit' });
  assert.deepEqual([place.tab, place.looks], ['looks', 'hat']);
  place.go('one', { id: 'cat', looks: 'size' });
  assert.equal(place.looks, 'size', 'what is asked for goes first');
  place.go('settings');
  place.go('one', { id: 'cat' });
  assert.equal(place.looks, 'skin');
  place.go('add');
  place.into('one', { id: 'cat' });
  place.turn({ looks: 'clothes' });
  place.back();
  place.into('one', { id: 'bit' });
  assert.equal(place.looks, 'clothes', 'from one tile to the next it’s still the clothes');
});

test('Back leads to the kind of looks that was open there', () => {
  const place = createPlace();
  place.go('one', { id: 'bit' });
  place.turn({ looks: 'hat' });
  place.into('make', { step: { name: 'draw' } });
  place.into('one', { id: 'cat', looks: 'skin' });
  place.back();
  place.back();
  assert.deepEqual([place.id, place.looks], ['bit', 'hat']);
});

test('Back passes over the page of a companion that is gone', () => {
  const place = createPlace();
  place.go('add');
  place.into('one', { id: 'my-000000000001' });
  place.into('make', { step: { name: 'draw' } });
  place.back(id => id !== 'my-000000000001');
  assert.equal(place.page, 'add');
});

test('in a narrow window the side bar comes first, a page lies over it, and Back leads there at last', () => {
  const place = createPlace();
  assert.equal(place.isList, true);
  place.go('settings');
  assert.equal(place.isList, false);
  place.into('clicks');
  place.back();
  assert.deepEqual([place.page, place.isList], ['settings', false]);
  place.back();
  assert.deepEqual([place.page, place.isList], ['settings', true]);
});

test('where somebody is: a companion’s page, Make your own and the pages inside it, of which the one with what was deleted has a name', () => {
  const place = createPlace(), at = () => ['bit', 'make', 'bin'].filter(place.isAt);
  assert.deepEqual(at(), []);
  place.go('one', { id: 'bit' });
  assert.deepEqual(at(), ['bit']);
  place.go('make');
  assert.deepEqual(at(), ['make']);
  for (const [name, is] of [['yours', ['make']], ['bin', ['make', 'bin']], ['apps', []]]) {
    place.into('make', { step: { name } });
    assert.deepEqual(at(), is, name);
    place.back();
  }
});

test('what is tried on and a small menu are over with the page and with the tab, a part that was opened stays open', () => {
  const place = createPlace(), begin = () => { Object.assign(place, { trying: { id: 'bit', skin: 'gold' }, pop: 'level' }); };
  place.fold('basics');
  for (const go of [() => place.go('one', { id: 'bit' }), () => place.turn({ tab: 'moves' }), () => place.into('make'), () => place.back()]) {
    begin(); go();
    assert.deepEqual([place.trying, place.pop, place.isOpen('basics')], [null, null, true]);
  }
  place.fold('basics');
  assert.equal(place.isOpen('basics'), false);
});

test('nobody in the side bar moves under the pointer: one that is switched off stays until the page is left', () => {
  const place = createPlace();
  assert.deepEqual(place.list(['bit', 'cat', 'neko']), ['bit', 'cat', 'neko']);
  assert.deepEqual(place.list(['bit', 'neko']), ['bit', 'cat', 'neko']);
  assert.deepEqual(place.list(['bit', 'neko', 'cat']), ['bit', 'cat', 'neko'], 'switched on again: where it was');
  assert.deepEqual(place.list(['bit', 'neko', 'ares']), ['bit', 'cat', 'neko', 'ares']);
  place.turn({ tab: 'moves' });
  assert.equal(place.list(['neko']).length, 4, 'a tab is the same page');
  place.go('settings');
  assert.deepEqual(place.list(['neko']), ['neko']);
});

test('one that was just deleted keeps its place in the side bar for as long as it can be brought back', () => {
  const place = createPlace();
  place.list(['bit', 'my-000000000001', 'neko']);
  place.go('everyone');
  assert.deepEqual(place.list(['bit', 'neko'], ['my-000000000001']), ['bit', 'my-000000000001', 'neko']);
  place.go('settings');
  assert.deepEqual(place.list(['bit', 'neko']), ['bit', 'neko']);
});

test('one that is being deleted keeps its place until the answer comes, and is never put in the list for that', () => {
  const place = createPlace(), mine = 'my-000000000001', isGoing = id => id === mine;
  place.list(['bit', mine, 'neko']);
  place.go('everyone');                                        // (it's gone already, and its Undo isn't there yet)
  place.list(['bit', 'neko'], [], isGoing);
  assert.deepEqual(place.list(['bit', 'neko'], [mine]), ['bit', mine, 'neko']);
  const other = createPlace();
  other.go('one', { id: mine });
  assert.deepEqual(other.list(['bit', 'neko'], [], isGoing), ['bit', 'neko'], 'it wasn’t on the screen');
});

test('what a page worked out holds until it is left', () => {
  const place = createPlace();
  let count = 0;
  const ask = () => place.still('new', () => ++count);
  assert.deepEqual([ask(), ask()], [1, 1]);
  place.turn({ query: 'a' });
  assert.equal(ask(), 1, 'also while somebody searches');
  place.go('add');
  assert.equal(ask(), 2);
});

test('what a page worked out is there again when Back leads to it, and not on the page between', () => {
  const place = createPlace(), ask = value => place.still('new', () => value);
  place.go('add');
  ask('of the first page');
  place.into('one', { id: 'cat' });
  assert.equal(ask('of the second'), 'of the second');
  place.back();
  assert.equal(ask('anew'), 'of the first page');
  place.go('add');
  assert.equal(ask('anew'), 'anew', 'from the side bar it begins anew');
});
