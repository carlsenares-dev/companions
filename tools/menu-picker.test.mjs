// The grid that stands alone (ui/menu/picker.js): who is shown and in which order, that it always shows what its host says and never what was
// pressed, and what it leaves behind. What needs a browser is tools/webkit/page-picker.js.
//   node --test tools/menu-picker.test.mjs
import { click, openPage, press, type } from './lib/pretend-page.mjs';     // (first: the small pictures want a page while they load)
import { readFileSync } from 'node:fs';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
// (Nothing is laid out there: everything that is on the page counts as seen, and nothing has the pointer on it.)
const { prototype } = document.createElement('div').constructor, { matches } = prototype;
Object.assign(prototype, { setSelectionRange() {}, getClientRects() { return this.isConnected ? [{}] : []; }, matches(selector) { return selector !== ':hover' && matches.call(this, selector); } });
const watched = new Set();
globalThis.ResizeObserver = class { observe() { watched.add(this); } disconnect() { watched.delete(this); } };
const { mountPicker } = await import('../ui/menu/picker.js'), { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { setLanguage } = await import('../engine/i18n.js');
const { GROUP_ORDER, groupOf } = await import('../ui/groups.js');

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));
const IDS = read('companions/index.json'), DESIGNS = Object.fromEntries(IDS.map(id => [id, read(`companions/${id}/design.json`)])), MINE = 'my-000000000001';
const person = design => { const me = makeCompanion(design, 4); applySettings(me, {}); return me; };
const EVERYBODY = Object.fromEntries(IDS.map(id => [id, person(DESIGNS[id])])), pip = () => person({ ...DESIGNS.bit, id: MINE, name: 'Pip', group: 'Yours', kind: '', about: '' });
const settled = () => new Promise(done => setTimeout(done));

// (None of them is left for the next test: who listens to the page is counted.)
const opened = [];
afterEach(() => { for (const picker of opened.splice(0)) picker.destroy(); });
// A host with a grid. It has room for `most`: one more sends the first one home. more: what else mountPicker gets.
function begin({ page = openPage(), all = { ...EVERYBODY }, here = ['bit', 'clawd'], most = 5, saved = {}, ...more } = {}) {
  const hears = {}, asked = [], writes = [], at = { here };
  const runtime = { inspect: { all }, getPreference: (key, otherwise = null) => saved[key] ?? otherwise, setPreference: (...what) => writes.push(what), setCompanion: (...what) => writes.push(what), setOptions: (...what) => writes.push(what), setOnScreen: (...what) => writes.push(what),
    on(kind, does) { (hears[kind] ??= new Set()).add(does); return () => hears[kind].delete(does); } };
  const root = document.createElement('div');
  page.body.append(root);
  const picker = mountPicker({ root, runtime, chosen: () => at.here, pick(id, on) { asked.push([id, on]); at.here = on ? [...at.here, id].slice(-most) : at.here.filter(one => one !== id); }, ...more });
  opened.push(picker);
  const tiles = () => root.querySelectorAll('.tile-pick');
  return { page, root, picker, at, asked, writes, hears, tiles, on: key => root.querySelector(`[data-focus="${key}"]`), tell: (kind, what) => { for (const does of [...hears[kind] ?? []]) does(what); },
    ids: () => tiles().map(node => node.dataset.focus.slice(5)), pressed: () => tiles().filter(node => node.getAttribute('aria-pressed') === 'true').map(node => node.dataset.focus.slice(5)), heads: () => page.all('h2').map(node => node.textContent),
    kinds: () => page.all('.kinds button').map(node => node.textContent), kind: () => page.find('.kinds [aria-pressed="true"]')?.textContent ?? null };
}
const NAMES = { Critters: 'Animals', Mythology: 'Myths' };

// ---------- who is shown ----------
test('everybody is there once, in the groups of the menu, one’s own first', () => {
  const one = begin({ all: { ...EVERYBODY, [MINE]: pip() } }), groups = GROUP_ORDER.map(group => [group, Object.values({ ...EVERYBODY, [MINE]: pip() }).filter(({ design }) => groupOf(design) === group).map(({ design }) => design.id)]);
  assert.deepEqual(one.heads(), GROUP_ORDER.map(group => NAMES[group] ?? group));
  assert.deepEqual(one.ids(), groups.flatMap(([, ids]) => ids));
  assert.equal(one.ids()[0], MINE);
  assert.deepEqual(one.kinds(), ['All', ...one.heads()]);
  assert.equal(one.kind(), 'All');
});

test('without any of one’s own there is no “Yours”, and nobody is new, used before or never used', () => {
  const one = begin({ saved: { 'panel.known': '["bit"]', 'panel.used': '["bit","dog"]' } });
  assert.deepEqual(one.kinds(), ['All', ...GROUP_ORDER.slice(1).map(group => NAMES[group] ?? group)]);
});

test('a kind shows those alone, and the search looks among everybody', () => {
  const one = begin();
  click(one.on('kind:group:Mythology'));
  assert.deepEqual([one.kind(), one.heads(), one.ids().every(id => DESIGNS[id].group === 'Mythology'), one.ids().includes('zeus')], ['Myths', [], true, true]);
  click(one.on('search'));
  assert.equal(one.page.focus(), 'find', 'the field has the focus as soon as it’s there');
  assert.equal(one.page.find('.kinds'), null, 'it stands in the place of the kinds');
  type(one.on('find'), 'crab');
  assert.ok(one.ids().includes('ferris') && one.ids().length < 20);
  press(one.on('find'), 'Enter');
  assert.equal(one.page.focus(), `pick:${one.ids()[0]}`, 'Enter goes on to the first of them');
  const field = one.on('find');
  assert.equal(one.on('clear').getAttribute('aria-label'), 'Clear');
  click(one.on('clear'));
  assert.equal(one.on('find'), field);
  assert.deepEqual([field.value, one.page.focus(), one.on('clear').getAttribute('aria-label')], ['', 'find', 'Close']);
  click(one.on('clear'));
  assert.deepEqual([one.kind(), one.page.focus(), one.on('find')], ['Myths', 'search', null], 'Close brings back the kind from before');
});

test('nobody found: it says so, and one press shows everybody again', () => {
  const one = begin();
  click(one.on('kind:group:Apps')); click(one.on('search')); type(one.on('find'), 'qqqq');
  assert.equal(one.page.find('.nobody').textContent, 'Nobody foundShow all');
  click(one.on('showAll'));
  assert.deepEqual([one.ids().length, one.kind(), one.page.focus()], [IDS.length, 'All', 'search']);
});

test('the search isn’t there by itself; whoever types opens it, and Escape ends it before it means anything to the host', () => {
  const one = begin(), heard = [];
  one.root.addEventListener('keydown', event => heard.push(event.key));
  assert.deepEqual([one.on('find'), one.page.focus()], [null, null]);
  one.on('pick:bit').focus();
  for (const [key, more] of [[' ', {}], ['a', { metaKey: true }], ['Tab', {}]]) { press(one.on('pick:bit'), key, more); assert.equal(one.on('find'), null, key); }
  press(one.on('kind:all'), 'c');
  assert.equal(one.page.focus(), 'find');
  heard.length = 0;
  assert.ok(press(one.on('find'), 'Escape').defaultPrevented);
  assert.deepEqual([heard, one.on('find'), one.page.focus()], [[], null, 'search'], 'also while nothing is typed yet');
  assert.ok(!press(one.on('search'), 'Escape').defaultPrevented);
  assert.deepEqual(heard, ['Escape'], 'the next one is the host’s');
});

test('Escape on a result ends the search before the host can close its sheet', () => {
  const one = begin(), heard = [];
  one.root.addEventListener('keydown', event => { if (event.key === 'Escape') heard.push(event.key); });
  click(one.on('search'));
  type(one.on('find'), 'crab');
  press(one.on('find'), 'Enter');
  assert.ok(document.activeElement === one.tiles()[0]);
  assert.ok(press(document.activeElement, 'Escape').defaultPrevented);
  assert.deepEqual([heard, one.on('find'), one.page.focus(), one.ids().length], [[], null, 'search', IDS.length]);
  assert.ok(!press(document.activeElement, 'Escape').defaultPrevented);
  assert.deepEqual(heard, ['Escape']);
});

// ---------- who is there ----------
test('each says who and what it is, and whether it’s there', () => {
  const one = begin(), named = id => ['aria-label', 'aria-pressed', 'type'].map(what => one.on(`pick:${id}`).getAttribute(what));
  assert.deepEqual([named('ferris'), named('bit'), named('snowman')], [['Ferris, crab', 'false', 'button'], [`Bit, ${DESIGNS.bit.kind}`, 'true', 'button'], ['Snowman', 'false', 'button']]);
  assert.deepEqual(one.tiles().filter(node => node.querySelector('.ic')).map(node => node.dataset.focus), ['pick:bit', 'pick:clawd'], 'a check mark, not only a color');
  assert.equal(one.page.all('[role="switch"]').length, 0);
});

test('a press asks the host, and one more than it has room for sends the first one home', async () => {
  const one = begin({ here: ['bit', 'clawd', 'tux', 'dog', 'cat'] }), node = one.on('pick:fox');
  click(node);
  await settled();
  assert.deepEqual([one.asked, one.pressed().sort()], [[['fox', true]], ['cat', 'clawd', 'dog', 'fox', 'tux']]);
  assert.equal(one.on('pick:fox'), node, 'what was pressed is the same button');
  assert.equal(one.page.focus(), 'pick:fox');
  click(node);
  await settled();
  assert.deepEqual([one.asked.at(-1), one.pressed().includes('fox')], [['fox', false], false]);
});

test('a press that changes nothing leaves everything as it was: refused, failed, or not answered yet', async () => {
  const errors = [], { error } = console;
  console.error = what => errors.push(what);
  try {
    for (const pick of [() => {}, () => { throw new Error('no'); }, async () => { throw new Error('no'); }, () => new Promise(() => {})]) {
      const one = begin({ pick }), before = one.root.textContent;
      click(one.on('pick:fox'));
      await settled();
      assert.deepEqual([one.pressed().sort(), one.root.textContent, one.page.focus()], [['bit', 'clawd'], before, 'pick:fox']);
    }
  } finally { console.error = error; }
  assert.equal(errors.length, 2);
});

test('what a host needs a while for is seen once it’s done', async () => {
  let done;
  const one = begin({ pick: id => new Promise(go => { done = () => { one.at.here = [id]; go(); }; }) });
  click(one.on('pick:fox'));
  await settled();
  assert.deepEqual(one.pressed().sort(), ['bit', 'clawd']);
  done();
  await settled();
  assert.deepEqual(one.pressed(), ['fox']);
});

test('refresh and whatever the runtime tells show what the host says now', async () => {
  const one = begin();
  one.at.here = ['tux'];
  assert.deepEqual(one.pressed().sort(), ['bit', 'clawd']);
  one.picker.refresh();
  await settled();
  assert.deepEqual(one.pressed(), ['tux']);
  one.at.here = ['dog', 'one-that-is-not-here'];
  one.tell('change', { type: 'onScreen' });
  await settled();
  assert.deepEqual(one.pressed(), ['dog']);
});

test('one that somebody makes meanwhile comes to the front, and goes again', async () => {
  const all = { ...EVERYBODY }, one = begin({ all });
  all[MINE] = pip();
  one.tell('change', { type: 'designs', id: MINE, how: 'added' });
  await settled();
  assert.deepEqual([one.ids()[0], one.kinds()[1]], [MINE, 'Yours']);
  click(one.on('kind:group:Yours'));
  assert.deepEqual(one.ids(), [MINE]);
  delete all[MINE];
  one.tell('change', { type: 'designs', id: MINE, how: 'removed' });
  await settled();
  assert.deepEqual([one.ids().length, one.kind()], [IDS.length, 'All'], 'its kind is gone, so everybody is there');
});

test('nothing is saved, whatever somebody does there', async () => {
  const one = begin();
  click(one.on('kind:group:Apps')); click(one.on('search')); type(one.on('find'), 'fox'); click(one.on('pick:fox')); click(one.on('clear'));
  await settled();
  one.picker.destroy();
  assert.deepEqual(one.writes, []);
});

// ---------- how it looks, and what stays ----------
test('the look is the menu’s, unless the host says another one, which counts from the next drawing on', async () => {
  const saved = { 'panel.theme': 'dark', 'panel.color': 'rose' }, around = document.createElement('div'), look = {}, one = begin({ saved, look, themeRoot: around });
  const menu = one.page.find('.companions-menu'), its = () => [menu, around].map(({ dataset }) => [dataset.theme, dataset.color]);
  assert.deepEqual(its(), [['dark', 'rose'], ['dark', 'rose']]);
  Object.assign(look, { theme: 'light', color: 'mint' });
  one.picker.refresh();
  await settled();
  assert.deepEqual(its(), [['light', 'mint'], ['light', 'mint']]);
});

test('it speaks the language of the menu', async t => {
  t.after(() => setLanguage('en'));
  const one = begin();
  setLanguage('de', { 'companion.dog.name': 'Gerste', 'group.Critters': 'Tiere' });
  one.tell('change', { type: 'options' });
  await settled();
  assert.deepEqual([one.on('pick:dog').querySelector('.name').textContent, one.on('kind:group:Critters').textContent, one.page.find('.companions-menu').lang], ['Gerste', 'Tiere', 'de']);
});

test('a redraw leaves the focus in another grid or in the host’s small menu', async () => {
  const one = begin(), other = begin({ page: one.page }), tile = other.on('pick:bit');
  tile.focus();
  one.picker.refresh();
  await settled();
  assert.ok(document.activeElement === tile);
  const pop = document.createElement('div'), item = document.createElement('button');
  pop.className = 'pop';
  pop.dataset.opener = 'search';
  pop.append(item);
  one.page.body.append(pop);
  item.focus();
  one.picker.refresh();
  await settled();
  assert.ok(document.activeElement === item);
});

test('the Tab key stops at the search, the kinds and once in each part', () => {
  const one = begin(), stops = one.page.all('button').filter(node => node.tabIndex >= 0).map(node => node.dataset.focus);
  assert.deepEqual(stops, ['search', 'kind:all', ...one.page.all('section').map(part => part.querySelector('.tile-pick').dataset.focus)]);
});

test('only pictures still in either grid are watched, even when none came into view', () => {
  const one = begin(), { page } = one, other = begin({ page });
  const check = () => {
    const pictures = page.all('canvas.pic'), watched = page.observed();
    assert.equal(watched.length, pictures.length);
    assert.ok(pictures.every(canvas => watched.includes(canvas)));
  };
  assert.equal(page.observed().length, 2 * IDS.length);
  click(one.on('kind:group:Mythology'));
  check();
  one.picker.destroy();
  check();
  other.tell('destroy');
  assert.equal(page.observed().length, 0);
});

test('once it’s destroyed nothing of it is left: no element, no style, and nobody who listens', async () => {
  const lists = new Map(), count = target => {
    const { addEventListener: add, removeEventListener: remove } = target, on = [];
    lists.set(target, on);
    target.addEventListener = function (type, does, ...more) { on.push([type, does]); return add.call(this, type, does, ...more); };
    target.removeEventListener = function (type, does, ...more) { const i = on.findIndex(([its, one]) => its === type && one === does); if (i >= 0) on.splice(i, 1); return remove.call(this, type, does, ...more); };
    return () => { delete target.addEventListener; delete target.removeEventListener; };
  };
  const stops = [document, document.defaultView].map(count), one = begin(), heard = () => [...lists.values(), ...Object.values(one.hears).map(on => [...on])].flat().length;
  assert.ok(heard() > 3 && watched.size > 0, `${heard()} listen, ${watched.size} watched`);
  watched.clear();
  one.picker.refresh();                                       // (what was still to be drawn isn't any more)
  one.picker.destroy();
  one.picker.destroy();
  assert.deepEqual([one.root.childNodes.length, heard()], [0, 0]);
  one.picker.refresh();
  await settled();
  assert.equal(one.root.childNodes.length, 0);
  const other = begin();
  other.tell('destroy');
  assert.equal(other.root.childNodes.length, 0, 'it goes with its runtime');
  for (const stop of stops) stop();
});

test('a name keeps its words whole: only a long one has a place in its middle where it can go on in the next line', () => {
  const name = 'Donaudampfschiff', one = begin({ all: { ...EVERYBODY, [MINE]: person({ ...DESIGNS.bit, id: MINE, name, group: 'Yours', kind: '', about: '' }) } }), named = id => one.on(`pick:${id}`).querySelector('.name');
  assert.deepEqual(['bit', 'wolpertinger', MINE].map(id => named(id).textContent), ['Bit', 'Wolper\u00ADtinger', 'Donaudam\u00ADpfschiff']);
  assert.deepEqual(['bit', 'wolpertinger', MINE].map(id => named(id).className), ['name', 'name long', 'name long']);
  assert.equal(one.on(`pick:${MINE}`).getAttribute('aria-label'), name, 'it’s read as it’s written');
});

// ---------- what comes along ----------
test('none of the menu’s pages comes with it, nor its big picture, an editor or another page’s styles', () => {
  const found = new Set(), follow = url => {
    if (found.has(url.href)) return;
    found.add(url.href);
    for (const [, path] of readFileSync(url, 'utf8').matchAll(/(?:^(?:import|export)\b[^;'"]*?\bfrom\s*|^import\s*|\bimport\()'(\.[^']+)'/gm)) follow(new URL(path, url));
  };
  const root = new URL('../', import.meta.url);
  follow(new URL('ui/menu/picker.js', root));
  const files = [...found].map(href => href.slice(root.href.length));
  assert.ok(files.includes('ui/menu/everybody.js') && files.includes('ui/portrait.js'), 'it follows what is imported');
  assert.deepEqual(files.filter(file => /^(?:maker|runtime|preview)\/|^ui\/menu\/(?:pages\/|menu|page|side|picture|still|sample|own-moves|changes|history)/.test(file)), []);
  assert.deepEqual(files.filter(file => file.startsWith('ui/menu/css/')).map(file => file.slice(12, -3)).sort(), ['add', 'frame', 'look', 'parts', 'picker']);
});
