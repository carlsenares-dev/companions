// The side bar and the head of a page (ui/menu/side.js, page.js), read as the plain trees they are: what is lit, where the Tab key
// stops, who stands where, and that there is always something to see.
//   node --test tools/menu-side.test.mjs
import './lib/pretend-page.mjs';                              // (first: the small pictures want a page while they load)
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { createPlace } = await import('../ui/menu/place.js'), { side } = await import('../ui/menu/side.js'), { page } = await import('../ui/menu/page.js'), { hasOf } = await import('../ui/menu/has.js');
const { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { draw, h } = await import('../ui/menu/tree.js');
const { inSkin, layOver, takeOff } = await import('../engine/look-over.js');
const { EVEN, riseOf } = await import('../ui/menu/pics.js'), { OUTFITS, hatHeight } = await import('../engine/outfits.js');

const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
const IDS = [...new Set(['bit', 'clawd', 'tux', ...read('index.json').slice(0, 9)])];
const all = Object.fromEntries(IDS.map(id => { const me = makeCompanion(read(`${id}/design.json`), 4); applySettings(me, {}); return [id, me]; }));

// The menu as it is with these companions on the screen; `more` is what differs from a host that has everything.
function begin(on = ['bit', 'clawd'], more = {}) {
  const place = createPlace(), at = { on: [...on], stopped: [], gone: [], fresh: [], going: [], hidden: false, narrow: false, notices: [], changed: [], density: 'comfortable', has: { make: true, hide: true }, ...more }, did = [];
  const does = {
    place, runtime: { inspect: { all } }, look: { get density() { return at.density; } }, has: at.has,
    around: { onScreen: me => ({ on: at.on.includes(me.design.id), waits: at.stopped.includes(me.design.id) }), mine: { deletedRows: () => at.gone, removes: id => at.going.includes(id) } },
    isHidden: () => at.hidden, isNarrow: () => at.narrow, onScreen: () => at.on, unfinished: () => new Set(at.changed), notices: () => at.notices,
    known: { isNew: id => at.fresh.includes(id), isUsed: () => true }, shows: what => did.push(['shows', what]), along() {}, redraw() {}, back: () => did.push('back'), hide: () => did.push('hide'), go: (page, more) => did.push(more ? [page, more.id] : page), openMake: () => did.push('make'), companion: id => did.push(id), put: (id, to) => did.push([id, to]), tab() {},
  };
  place.go('everyone');
  return { place, at, did, tree: () => side(place, does), page: (is, ...content) => page(place, does, is, ...content) };
}
// Everything in a tree, one after the other.
function* inside(tree) { yield tree; for (const child of tree.children ?? []) yield* inside(child); }
const every = (tree, fits) => [...inside(tree)].filter(node => node.props && fits(node.props, node)), isClass = name => props => (props.class ?? '').split(' ').includes(name);
const textOf = tree => (typeof tree === 'string' ? tree : (tree.children ?? []).map(textOf).join(''));
const lit = tree => every(tree, props => props['aria-current'] === 'page').map(node => node.props['data-item']);
const stops = tree => every(tree, props => 'data-item' in props && props.tabindex === '0').map(node => node.props['data-item']);
const listed = tree => every(every(tree, isClass('them'))[0], props => String(props['data-focus']).startsWith('roster:')).map(node => node.props['data-item']);
const words = tree => every(tree, (props, node) => ['h2', 'p'].includes(node.tag)).map(textOf);

test('exactly one thing is lit, whichever page is open, and the Tab key stops there', () => {
  const { place, tree } = begin();
  for (const [page, more, is = page] of [['everyone'], ['add'], ['one', { id: 'bit' }, 'bit'], ['one', { id: 'tux' }, 'tux'], ['make'], ['settings'], ['clicks', {}, 'settings']]) {
    place.go(page, more);
    assert.deepEqual([lit(tree()), stops(tree())], [[is], [is]], page);
  }
});

test('the switch of the one whose page is open is the next stop, the others’ are reached by going there', () => {
  const { place, tree } = begin();
  place.go('one', { id: 'clawd' });
  assert.deepEqual(every(tree(), props => props.role === 'switch' && props.tabindex === '0').map(node => node.props['data-focus']), ['onscreen:clawd']);
});

test('one that is only looked at has a place of its own, which says that it isn’t on the screen', () => {
  const { place, at, tree } = begin();
  place.go('one', { id: 'tux' });
  assert.deepEqual([listed(tree()), words(tree())], [['bit', 'clawd'], ['On screen', 'Not on screen']]);
  at.on.push('tux');
  assert.deepEqual([listed(tree()), words(tree())], [['bit', 'clawd', 'tux'], ['On screen']]);
});

test('one that was switched off stays where it is until the page is left, so that nothing moves under the pointer', () => {
  const { place, at, tree } = begin(['bit', 'clawd', 'tux']);
  tree();
  at.on = ['bit', 'tux'];
  assert.deepEqual(listed(tree()), ['bit', 'clawd', 'tux']);
  assert.equal(every(tree(), props => props['data-focus'] === 'onscreen:clawd')[0].props['aria-checked'], 'false');
  place.go('settings');
  assert.deepEqual(listed(tree()), ['bit', 'tux']);
});

test('a switch has the same name on and off, with what a click does as its title: “Take Clawd off screen, on” would say the opposite', () => {
  const { at, tree } = begin(['bit', 'clawd']), its = () => { const { props } = every(tree(), one => one['data-focus'] === 'onscreen:clawd')[0]; return [props['aria-label'], props['aria-checked'], props.title]; };
  assert.deepEqual(its(), ['On screen: Clawd', 'true', 'Take Clawd off screen']);
  at.on = ['bit'];
  assert.deepEqual(its(), ['On screen: Clawd', 'false', 'Put Clawd on screen']);
});

test('in the place of one that was deleted there is its Undo', () => {
  const { at, tree } = begin(['bit', 'clawd', 'tux']);
  tree();
  at.on = ['bit', 'tux'];
  at.gone = [{ id: 'clawd', name: 'Clawd', failed: null, over: false, button: null }];
  const rows = every(tree(), isClass('row')).map(node => node.props.key);
  assert.deepEqual(rows, ['bit', 'clawd', 'tux']);
  assert.match(textOf(every(tree(), isClass('gone'))[0]), /Clawd was deleted/);
  at.gone[0].failed = 'That didn’t work.';
  assert.match(textOf(every(tree(), isClass('gone'))[0]), /That didn’t work/);
});

test('one whose design is gone leaves nothing behind there: when its Undo is over, and when it was deleted elsewhere', t => {
  const { at, tree } = begin(['bit', 'clawd', 'tux']), its = all.clawd, told = t.mock.method(console, 'error', () => {});
  t.after(() => { all.clawd = its; });
  tree();
  delete all.clawd;
  at.on = ['bit', 'tux'];
  assert.deepEqual(listed(tree()), ['bit', 'tux'], 'elsewhere');
  at.gone = [{ id: 'clawd', name: 'Clawd', failed: null, over: false, button: null }];
  assert.equal(every(tree(), isClass('gone')).length, 1);
  at.gone = [];
  assert.deepEqual([listed(tree()), every(tree(), isClass('gone')).length], [['bit', 'tux'], 0], 'its time is over, and the page is still open');
  at.on = ['bit'];
  assert.equal(every(tree(), props => props['data-focus'] === 'onscreen:tux')[0].props['aria-checked'], 'false', 'the switches say what is so');
  assert.equal(told.mock.callCount(), 0, 'nobody asks for its design any more');
});

test('one row that can’t be made takes no other with it', t => {
  const { tree } = begin(['bit', 'clawd', 'tux']), its = all.clawd, told = t.mock.method(console, 'error', () => {});
  t.after(() => { all.clawd = its; });
  all.clawd = { design: null };
  assert.deepEqual([listed(tree()), told.mock.callCount()], [['bit', 'tux'], 1]);
  assert.ok(every(tree(), props => props['data-focus'] === 'appentry').length, 'and the way to every page is there');
});

test('from the side bar everything begins anew, also a companion while Add companions is open', () => {
  const { place, tree, did } = begin();
  place.go('add');
  every(tree(), props => props['data-focus'] === 'roster:clawd')[0].props.onclick();
  assert.deepEqual(did, [['one', 'clawd']], 'so Back leads nowhere from there');
});

test('nobody on the screen: that is said, and everything else is there', () => {
  const { place, tree, page, did } = begin([]);
  assert.deepEqual([words(tree()), lit(tree())], [['On screen', 'Nobody'], ['everyone']]);
  assert.deepEqual(every(tree(), props => 'data-item' in props).map(node => node.props['data-item']), ['everyone', 'add', 'make', 'settings']);
  assert.equal(every(page({ title: 'Everyone', picture: null }), isClass('stage')).length, 1, 'the picture keeps its place');
  assert.deepEqual(did, [['shows', null]]);
  assert.equal(place.page, 'everyone');
});

test('a name on the big picture says how long it is, so that a long one is smaller', () => {
  const { page } = begin(), long = is => every(page(is), (props, node) => node.tag === 'h1')[0].props.style?.['--long'];
  assert.equal(long({ title: 'Bit', picture: null }), 3);
  assert.equal(long({ title: h('button', {}, 'Chromie'), label: 'Chromie', picture: null }), 7, 'also when it can be pressed');
  assert.ok(long({ title: '\u30d3\u30c3\u30c8', picture: null }) > 5, 'Japanese letters are wider');
  assert.ok(long({ title: 'WWWWWW', picture: null }) >= 1.5 * long({ title: 'llllll', picture: null }), 'an M or a W is wider than other letters');
  assert.equal(long({ title: 'Settings' }), undefined, 'without the picture every title is as large');
});

test('what a host doesn’t have isn’t in the side bar', () => {
  const { tree } = begin(['bit'], { has: {} });
  assert.deepEqual(every(tree(), props => props.class?.startsWith('item')).map(node => node.props['data-focus']), ['everyone', 'add', 'appentry']);
});

test('while everyone is hidden the list says so, all are pale, and the page offers to show them', () => {
  const { place, at, tree, page, did } = begin();
  at.hidden = true;
  assert.deepEqual(words(tree()), ['Hidden']);
  assert.ok(every(tree(), isClass('row')).every(node => isClass('off')(node.props)));
  const [button] = every(page({ title: 'Everyone', picture: null, right: h('b', {}, 'other') }), props => props['data-focus'] === 'show');
  button.props.onclick();
  assert.equal(did.at(-1), 'hide');
  place.go('settings');
  assert.equal(every(page({ title: 'Settings' }), props => props['data-focus'] === 'show').length, 0, 'only where they would be seen');
});

test('small signs say who stopped, who keeps still and whose changes aren’t finished, each in words', () => {
  const { tree } = begin(['bit', 'clawd', 'tux'], { stopped: ['bit'], changed: ['tux'] });
  applySettings(all.clawd, { activity: 'still' });
  const signs = Object.fromEntries(every(tree(), isClass('pick')).map(node => [node.props['data-item'], every(node, props => props.role === 'img').map(one => one.props['aria-label'])]));
  applySettings(all.clawd, {});
  assert.deepEqual(signs, { bit: ['Not on screen right now'], clawd: ['Still'], tux: ['Unfinished changes'] });
});

test('its picture there is as it was chosen, also while it wears something else for a moment', () => {
  const { tree } = begin(), its = () => every(tree(), (props, node) => node.tag === 'canvas')[0].props.mark, before = its(), layer = inSkin('gold');
  layOver(all.bit, layer);
  try { assert.equal(its(), before); } finally { takeOff(all.bit, layer); }
  applySettings(all.bit, { skin: 'gold' });
  try { assert.notEqual(its(), before, 'a skin that was chosen is to be seen'); } finally { applySettings(all.bit, {}); }
});

test('many on the screen, or a compact list: the rows are lower', () => {
  const isLow = tree => isClass('many')(tree.props);
  assert.ok(IDS.length >= 9, 'enough of them for this');
  assert.deepEqual([isLow(begin(IDS.slice(0, 8)).tree()), isLow(begin(IDS.slice(0, 9)).tree()), isLow(begin(['bit'], { density: 'compact' }).tree())], [false, true, true]);
});

test('in a narrow window nothing is lit while the side bar is all there is, and what the menu has to say stands there', () => {
  const { place, at, tree } = begin(['bit'], { narrow: true, notices: [{ text: 'Not saved', close() {} }] });
  assert.deepEqual([lit(tree()), words(tree()).includes('Not saved')], [['everyone'], false]);
  place.isList = true;
  assert.deepEqual([lit(tree()), words(tree()).includes('Not saved'), stops(tree())], [[], true, ['everyone']]);
  assert.equal(at.narrow, true);
});

test('Back is there when there is somewhere to go back to, and always in a narrow window', () => {
  const { place, at, page } = begin(), hasBack = () => every(page({ title: 'Add' }), props => props['data-focus'] === 'back').length > 0;
  assert.equal(hasBack(), false);
  place.into('one', { id: 'bit' });
  assert.equal(hasBack(), true);
  place.go('add');
  at.narrow = true;
  assert.equal(hasBack(), true);
});

test('the page says its name, its tabs belong to what is under them, and the notices are read out', () => {
  const { page, at } = begin();
  at.notices = [{ text: 'Not saved' }];
  const tree = page({ title: 'Bit', picture: null, tabs: { options: [['looks', 'Looks'], ['moves', 'Moves']], now: 'moves', pick() {} } }, h('p', {}, 'here'));
  assert.deepEqual([tree.tag, tree.props['aria-label']], ['main', 'Bit']);
  const tabs = every(tree, props => props.role === 'tab');
  assert.deepEqual(tabs.map(node => [node.props['aria-selected'], node.props.tabindex]), [['false', '-1'], ['true', '0']]);
  assert.equal(every(tree, props => props.role === 'tabpanel')[0].props['aria-label'], 'Moves');
  assert.equal(textOf(every(tree, props => props.role === 'status')[0]), 'Not saved', 'without a way to close it there is no button');
});

test('a button that is held down on one page isn’t the next page’s: another companion’s, or another step’s', () => {
  const { place, page } = begin(), root = document.createElement('div'), find = () => root.querySelector('[data-focus="hero:onScreen"]');
  const put = () => { draw(root, [page({ title: 'One', right: h('button', { 'data-focus': 'hero:onScreen' }, 'Add to the screen') })]); return find(); };
  place.go('one', { id: 'tux' });
  const tux = put();
  assert.equal(put(), tux, 'the same page is the same page');
  place.turn({ tab: 'moves' });
  assert.equal(put(), tux, 'also with another tab');
  place.go('one', { id: 'clawd' });
  assert.notEqual(put(), tux);
  place.go('make', { step: { name: 'draw', of: 'bit' } });
  const step = put();
  place.go('make', { step: { name: 'draw', of: 'bit' } });
  assert.equal(put(), step);
  place.go('make', { step: { name: 'draw', of: 'tux' } });
  assert.notEqual(put(), step);
});

test('a host gives only what it has', () => {
  const small = hasOf({ runtime: { hasWeather: false }, settings: {}, together: false }), made = {}, drawing = { copy: {}, skins: {}, animations: {}, hats: {} };
  assert.deepEqual(Object.values(small).filter(Boolean), []);
  assert.deepEqual(hasOf({ runtime: { hasWeather: true }, settings: { computer() {} }, everyone: {}, opens: {}, scene() {}, made, drawing, apps: {}, appIcons: {} }),
    { make: true, editor: true, copy: true, skins: true, animations: true, hats: true, apps: true, hide: true, opens: true, computer: true, picture: true, snow: true, together: true });
  const tryIt = hasOf({ runtime: { hasWeather: true }, made, drawing: {}, snow: () => false });
  assert.deepEqual([tryIt.make, tryIt.editor, tryIt.copy, tryIt.skins, tryIt.apps, tryIt.snow], [true, true, false, false, false, false]);
  assert.equal(hasOf({ runtime: {}, drawing }).skins, false, 'nothing of one’s own without a place to keep it');
  assert.equal(hasOf({ runtime: {} }).together, true, 'how often they get together can be set wherever the host doesn’t say it itself');
});

// (They are 8 to 21 pixels high, one of one's own can be higher. A screen has one, two or three of its own to a point.)
test('the pictures in the side bar stand in the middle of their rows, beside the names: low and tall ones, in a compact list, too', () => {
  const highest = Math.max(...Object.keys(OUTFITS.head).map(name => hatHeight(name)));
  assert.ok(highest >= 3, `${highest} rows`);
  for (const [row, { h: high, even, over, hat: spare, under }] of Object.entries({ row: EVEN.row, low: EVEN.low })) for (const dots of [1, 2, 3]) for (let tall = 8; tall <= 32; tall++) {
    const each = Math.max(1, Math.min(Math.floor(even * dots), Math.floor((high + over) * dots / tall))), body = tall * each, says = `${row}, ${tall} pixels, ${dots} to a point`;
    const its = { high: high * dots, body, over: (over + spare) * dots, under: under * dots }, rise = riseOf({ ...its, hat: 0 }), room = (over + spare + high + under) * dots;
    if (tall <= 21) assert.ok(Math.abs(rise + body / 2 - (under + high / 2) * dots) <= dots, says);
    // (With a hat on it stays where it is as long as there is room for both. No hat there is, on the highest one either, is cut off.)
    for (let pixels = 1; pixels <= highest; pixels++) {
      const hat = pixels * each, with_ = riseOf({ ...its, hat });
      assert.ok(with_ >= 0 && with_ <= rise && with_ + body + hat <= room, `${says}, a hat of ${pixels}`);
      assert.ok(with_ === rise || with_ + body + hat > room - 1, `${says}, a hat of ${pixels}: lower than it has to be`);
    }
  }
});
