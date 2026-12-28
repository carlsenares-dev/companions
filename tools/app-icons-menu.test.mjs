// The page "From an app" (ui/app-icons.js, ui/app-list.js) when answers come late, crossed or never, and where the keyboard is
// then: on a page without a browser, with `apps` and a reader that answer when they're told to, and a menu that draws the page and
// moves the focus as ui/panel.js does. What is seen, in the real menu: tools/check-menu.mjs apps.
//   node --test tools/app-icons-menu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { click, on, openPage, press, send, type } from './lib/pretend-page.mjs';   // (first: the menu needs a page while it loads)
import { designs } from './lib/live.mjs';
globalThis.requestAnimationFrame = does => setTimeout(does, 16);   // (with the clock stopped, a frame that comes at once would never let it go on)
const { createIconsMenu } = await import('../ui/app-icons.js'), { STRINGS } = await import('../ui/strings.js');

const words = (key, vars = {}) => (typeof STRINGS[key] === 'object' ? STRINGS[key][vars.n === 1 ? 'one' : 'other'] : STRINGS[key]).replace(/\{(\w+)\}/g, (_, name) => vars[name]);
const tick = async (n = 3) => { for (let i = 0; i < n; i++) await new Promise(done => setImmediate(done)); };
const app = (name, more = {}) => ({ id: name.toLowerCase(), name, category: null, files: [`${name}.app`], ...more });
const THREE = [app('Barrow'), app('Lantern'), app('Pebble')];
const picture = (side = 4) => ({ width: side, height: side, data: new Uint8ClampedArray(side * side * 4).fill(200) });
const made3 = ['bit', 'spark', 'clawd'].map(id => ({ design: designs[id], source: { of: id, icon: true } }));
const isOff = node => node.getAttribute('aria-disabled') === 'true';

// What a promise is waited for with, answered by the test: asked[n] = { args, answer(value), refuse(error) }.
function waits() {
  const asked = [], ask = (...args) => new Promise((resolve, reject) => { asked.push({ args, answer: resolve, refuse: () => reject(new Error('no')) }); });
  return { asked, ask };
}

// The page in a menu. seen(...ids): their tiles come near what can be seen. ms(n): so much later.
function start(t, { hasEditor = true } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1e12 });
  const page = openPage(), main = document.createElement('main'), element = document.createElement('div');
  main.clientWidth = 480;
  main.append(element);
  page.body.append(main);
  const lists = waits(), pictures = waits(), readings = [], uses = [], said = [], went = [];
  let observer = null, wanted = null, instead = [], lost = false, drawn = 0;
  globalThis.IntersectionObserver = class { constructor(tell) { Object.assign(this, { tell, all: new Set() }); observer ??= this; } observe(el) { this.all.add(el); } unobserve(el) { this.all.delete(el); } disconnect() { this.all.clear(); this.isOver = true; } };
  t.mock.method(console, 'warn', () => {});
  const isSeen = node => { for (let up = node; up?.nodeType === 1; up = up.parentNode) if (up.hidden) return false; return true; };
  const at = key => page.all(`[data-focus="${key}"]`).find(isSeen) ?? null;
  // As the panel draws: the elements stay when they are the same, and then the focus goes where it was asked to. To where it goes
  // when its place is gone only if it was on the page until now: somebody can be elsewhere. (What is hidden loses it, as in a browser.)
  function draw() {
    const had = (on() !== document.body && isSeen(on())) || lost, now = isOpen ? menu.page() : [];
    if (now.length !== element.childNodes.length || now.some((node, i) => node !== element.childNodes[i])) { drawn++; element.replaceChildren(...now); }
    main.scrollTop = menu.top;
    const next = at(wanted) ?? (!had || (isSeen(on()) && on() !== document.body) ? null : instead.map(at).find(Boolean));
    next?.focus();
    lost = had && on() === document.body;
    wanted = null; instead = [];
  }
  let isOpen = true;
  const menu = createIconsMenu({
    apps: { list: lists.ask, picture: pictures.ask }, main, say: text => said.push(text), redraw: draw,
    read(from, about, answer) { const one = { from, about, answer, closed: false }; readings.push(one); return { close() { one.closed = true; } }; },
    made: { freeName: name => `${name} 2` },
    focus: (...keys) => { instead = keys; draw(); }, goTo: key => { wanted = key; draw(); }, back: () => { went.push('back'); leave(); },
    addMade: (what, isHere) => new Promise(resolve => uses.push({ what, isHere, answer: resolve })),
    change: hasEditor ? what => went.push(what) : null, usePicture: hasEditor ? file => went.push(file) : null,
  });
  function leave() { isOpen = false; menu.left(); draw(); }
  t.after(() => menu.left());
  const list = () => page.find('.app-list'), one = () => page.find('.app-in');
  return {
    page, main, menu, lists: lists.asked, pictures: pictures.asked, readings, uses, said, went, at, list, one, leave, drawn: () => drawn,
    open(app = null) { menu.open(app); return tick(); },
    async come(apps = THREE) { lists.asked.at(-1).answer(apps); await tick(); },
    async opened(apps = THREE) { await this.open(); await this.come(apps); this.ms(500); },
    ms(n) { t.mock.timers.tick(n); },
    tiles: () => page.all('.app-list .tile').filter(isSeen).map(tile => tile.querySelector('.tile-name').textContent),
    focus: () => on().dataset?.focus ?? null,
    async seen(...ids) { observer.tell(ids.map(id => ({ target: page.find(`[data-focus="apps:app:${id}"] .tile-pic`), isIntersecting: true }))); await tick(); },
    async unseen(...ids) { observer.tell(ids.map(id => ({ target: page.find(`[data-focus="apps:app:${id}"] .tile-pic`), isIntersecting: false }))); await tick(); },
    observer: () => observer,
    async click(key) { const node = at(key); if (!node) throw new Error(`nothing called ${key} to be seen`); click(node); await tick(); },
    async key(key, more) { const event = press(on(), key, more); await tick(); return event; },
    // Its large icon: the one asked for last.
    async icon() { pictures.asked.at(-1).answer(picture(256)); await tick(); },
    async characters(n = 3, reading = readings.at(-1)) { reading.answer({ characters: made3.slice(0, n) }); await tick(); },
    async picked(id = 'lantern') { await this.click(`apps:app:${id}`); this.ms(500); await this.icon(); await this.characters(); },
    ways: () => page.all('[role="radio"]').map(way => `${way.getAttribute('aria-label')}${way.getAttribute('aria-checked') === 'true' ? '*' : ''}`),
    line: () => page.find('.app-line').textContent,
  };
}

// ---------- the list ----------
test('the page opens on the search field, says that it looks only after a moment, and then how many there are', async t => {
  const m = start(t);
  await m.open();
  assert.deepEqual([m.focus(), m.list().getAttribute('aria-busy'), m.said, m.list().textContent.includes(words('apps.looking'))], ['apps:find', 'true', [], false]);
  m.ms(150);
  assert.ok(m.list().textContent.includes(words('apps.looking')));
  await m.come();
  assert.deepEqual([m.tiles(), m.focus(), m.list().getAttribute('aria-busy')], [['Barrow', 'Lantern', 'Pebble'], 'apps:find', null]);
  assert.deepEqual(m.said, [words('apps.looking'), words('apps.count', { n: 3 })]);
  assert.ok(!m.list().textContent.includes(words('apps.looking')));
});

// (An empty list can also mean that the computer couldn't tell: nobody hears that there are no apps.)
for (const [what, come] of [['an empty list', one => one.answer([])], ['a list that fails', one => one.refuse()]]) {
  test(`${what}: the apps couldn’t be listed, with Try again and the way with a picture of one's own`, async t => {
    const m = start(t);
    await m.open();
    assert.deepEqual([m.at('apps:again'), m.at('apps:picture')], [null, null]);
    come(m.lists[0]);
    await tick();
    m.ms(500);
    assert.ok(m.list().textContent.includes(words('apps.failed')) && m.list().textContent.includes(words('apps.ownPicture')));
    assert.ok(m.said.at(-1) === words('apps.failed') && m.at('apps:again'));
    const field = m.page.find('[data-files="picture"]'), file = { name: 'icon.png' }, opened = t.mock.method(field, 'click', () => {});
    await m.click('apps:picture');
    assert.equal(opened.mock.callCount(), 1);
    field.files = [file];
    send(field, 'change');
    assert.deepEqual([m.went, field.value], [[file], '']);
    await m.click('apps:again');
    await m.come();
    assert.deepEqual([m.tiles().length, m.at('apps:again'), m.at('apps:picture'), m.focus()], [3, null, null, 'apps:find']);
  });
}
test('without an editor there is no way with a picture', async t => {
  const m = start(t, { hasEditor: false });
  await m.open();
  await m.come([]);
  assert.ok(m.at('apps:again') && !m.at('apps:picture') && !m.list().textContent.includes(words('apps.ownPicture')));
});
test('Try again while the first list still hangs, and brings no other one: the page says that it looks, then once more that it couldn’t', async t => {
  const m = start(t);
  await m.open();
  m.ms(15000);
  await m.click('apps:again');
  m.ms(150);
  assert.ok(m.list().textContent.includes(words('apps.looking')) && m.said.at(-1) === words('apps.looking'));
  m.ms(14850);
  assert.ok(m.list().textContent.includes(words('apps.failed')) && m.at('apps:again') && m.said.at(-1) === words('apps.failed'));
});

test('no apps, or a list that fails or never comes: said, with Try again; a late answer still counts, and the list is asked for anew each time the page opens', async t => {
  const m = start(t);
  await m.open();
  await m.come([]);
  m.ms(500);
  assert.ok(m.list().textContent.includes(words('apps.failed')) && m.at('apps:again'));
  await m.click('apps:again');
  assert.deepEqual([m.lists.length, m.focus(), m.at('apps:again')], [2, 'apps:find', null]);
  m.lists[1].refuse();
  await tick();
  assert.ok(m.list().textContent.includes(words('apps.failed')) && m.at('apps:again'));
  await m.click('apps:again');
  m.ms(14999);
  assert.ok(!m.list().textContent.includes(words('apps.failed')));
  m.ms(1);
  assert.ok(m.list().textContent.includes(words('apps.failed')));
  await m.click('apps:again');
  m.lists[2].answer(THREE);                                      // (the one that was given up)
  await tick();
  assert.deepEqual([m.tiles().length, m.at('apps:again')], [3, null]);
  m.lists[3].refuse();
  await tick();
  assert.equal(m.tiles().length, 3, 'one that fails afterwards takes nothing away');
  m.leave();
});

test('the search hides tiles and makes none; nobody found is said once nobody types any more', async t => {
  const m = start(t);
  await m.opened([...THREE, app('Pennant')]);
  const all = m.page.all('.app-list .tile'), find = m.at('apps:find');
  m.main.scrollTop = 300;
  type(find, 'pe');
  assert.deepEqual([m.tiles(), m.main.scrollTop], [['Pebble', 'Pennant'], 0]);
  type(find, 'pebx');
  assert.ok(m.list().textContent.includes(words('apps.findNone', { q: 'pebx' })) && !m.tiles().length);
  const before = m.said.length;
  m.ms(599);
  assert.equal(m.said.length, before);
  m.ms(1);
  assert.equal(m.said.at(-1), words('apps.findNone', { q: 'pebx' }));
  await m.key('Escape');
  assert.deepEqual([find.value, m.tiles().length, m.went], ['', 4, []], 'Escape empties the field first');
  assert.ok(m.page.all('.app-list .tile').every((tile, i) => tile === all[i]));
  await m.key('Escape');
  assert.deepEqual(m.went, ['back']);
});

test('the keyboard: down into the tiles, from one to the next, and back up; Enter in the field goes to the first that was found', async t => {
  const m = start(t);
  await m.opened([...THREE, app('Ringlet')]);
  m.page.all('.app-list .tile-pick').forEach((tile, i) => { tile.box = [(i % 2) * 100, 100 + Math.floor(i / 2) * 80, 90, 70]; });
  const steps = [];
  for (const key of ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'End', 'Home']) { await m.key(key); steps.push(m.focus()); }
  assert.deepEqual(steps, ['apps:app:barrow', 'apps:app:lantern', 'apps:app:ringlet', 'apps:app:pebble', 'apps:app:barrow', 'apps:find', 'apps:app:barrow', 'apps:app:ringlet', 'apps:app:barrow']);
  assert.deepEqual(m.page.all('.app-list .tile-pick').filter(tile => tile.tabIndex === 0).map(tile => tile.dataset.focus), ['apps:app:barrow'], 'one stop for Tab');
  m.at('apps:find').focus();
  assert.equal((await m.key('Enter')).defaultPrevented, false, 'nothing is typed');
  type(m.at('apps:find'), 'l');
  await m.key('Enter');
  assert.deepEqual([m.focus(), m.menu.step], ['apps:app:lantern', 'list']);
  await m.key('Enter', { repeat: true });
  assert.equal(m.menu.step, 'list', 'a key that is held presses nothing');
});

// ---------- the small icons ----------
test('of 400 apps only those near what is seen are asked for their icon, four at a time and those in view first', async t => {
  const m = start(t), all = Array.from({ length: 400 }, (_, i) => app(`App ${i}`, { id: `a${i}` }));
  await m.opened(all);
  assert.equal(m.pictures.length, 0);
  m.main.box = [0, 0, 480, 400];
  const near = all.slice(0, 12).map(({ id }) => id);
  near.forEach((id, i) => { m.page.find(`[data-focus="apps:app:${id}"] .tile-pic`).box = [0, i < 6 ? -150 + i : 10 * i, 36, 36]; });
  await m.seen(...near);
  const asked = () => m.pictures.map(({ args }) => args[0]);
  assert.deepEqual(asked(), ['a6', 'a7', 'a8', 'a9'], 'those that can be seen');
  assert.ok(m.pictures.every(({ args }) => args[1] === 36));
  await m.unseen('a0', 'a1', 'a2');
  m.pictures[1].answer(picture(36));
  m.pictures[0].refuse();
  await tick();
  assert.deepEqual(asked().slice(4), ['a10', 'a11']);
  for (const one of m.pictures.slice(2)) one.answer(picture(36));
  await tick();
  assert.deepEqual(asked().slice(6), ['a3', 'a4', 'a5'], 'and not those that went out of sight');
  assert.ok(m.page.find('[data-focus="apps:app:a7"] canvas') && !m.page.find('[data-focus="apps:app:a6"] canvas'));
});

test('one that takes too long lets the next one go, and is there when it comes', async t => {
  const m = start(t), all = Array.from({ length: 6 }, (_, i) => app(`App ${i}`, { id: `a${i}` }));
  await m.opened(all);
  await m.seen(...all.map(({ id }) => id));
  assert.equal(m.pictures.length, 4);
  m.ms(5000);
  await tick();
  assert.equal(m.pictures.length, 6);
  m.pictures[0].answer(picture(36));
  await tick();
  assert.ok(m.page.find('[data-focus="apps:app:a0"] canvas'));
});

test('an app without an icon shows its letter and says why when it is clicked; the others are as they were', async t => {
  const m = start(t);
  await m.opened();
  await m.seen('barrow', 'lantern');
  const tile = m.at('apps:app:barrow');
  assert.ok(!isOff(tile) && !tile.textContent.includes(words('apps.noIcon')), 'nothing is known of it yet');
  m.pictures[0].refuse();
  m.pictures[1].answer(picture(36));
  await tick();
  assert.deepEqual([isOff(tile), tile.querySelector('.app-letter').textContent, tile.textContent.includes(words('apps.noIcon'))], [true, 'B', true]);
  await m.click('apps:app:barrow');
  assert.deepEqual([m.menu.step, m.page.find('.app-why').textContent, m.said.at(-1)], ['list', words('apps.no.icon', { name: 'Barrow' }), words('apps.no.icon', { name: 'Barrow' })]);
  await m.click('apps:app:lantern');
  assert.equal(m.menu.step, 'one');
});

// ---------- one app ----------
test('an app is clicked: its name, the places of three, and then the characters, the first one chosen, with the keyboard on “Use it” all along', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:lantern');
  assert.deepEqual([m.menu.step, m.focus(), isOff(m.at('apps:use')), m.page.all('.app-way').length, m.line()], ['one', 'apps:use', true, 3, '']);
  assert.equal(m.pictures.at(-1).args.join(), 'lantern,256');
  await m.click('apps:use');
  assert.equal(m.uses.length, 0);
  m.ms(150);
  assert.deepEqual([m.line(), m.said.at(-1)], [words('apps.making'), words('apps.making')]);
  await m.icon();
  assert.deepEqual([m.readings[0].about, m.readings[0].from.width], [{ name: 'Lantern', category: null }, 256]);
  const use = m.at('apps:use');
  await m.characters();
  assert.deepEqual([m.ways(), m.line(), m.said.at(-1)], [['1 of 3*', '2 of 3', '3 of 3'], words('apps.whichOne'), words('apps.came', { n: 3 })]);
  assert.deepEqual([m.focus(), m.at('apps:use') === use, isOff(use), isOff(m.at('apps:change'))], ['apps:use', true, false, false]);
});

test('one or two characters are fine too', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:lantern');
  await m.icon();
  await m.characters(1);
  assert.deepEqual([m.ways(), m.line(), m.said.at(-1)], [['1 of 1*'], words('apps.onlyOne'), words('apps.came', { n: 1 })]);
});

test('the arrow keys choose one of the three, and “Use it” takes that one, under a name that is free', async t => {
  const m = start(t);
  await m.opened();
  await m.picked();
  m.at('apps:way:0').focus();
  await m.key('ArrowRight'); await m.key('ArrowDown'); await m.key('ArrowDown'); await m.key('ArrowLeft'); await m.key('ArrowUp');
  assert.deepEqual([m.ways(), m.focus()], [['1 of 3', '2 of 3*', '3 of 3'], 'apps:way:1']);
  assert.deepEqual(m.page.all('[role="radio"]').map(way => way.tabIndex), [-1, 0, -1]);
  await m.click('apps:use');
  const [{ what, isHere }] = m.uses;
  assert.deepEqual([what, isHere()], [{ ...made3[1], name: 'Lantern 2' }, true]);
  assert.ok(isOff(m.at('apps:use')) && m.at('apps:use').getAttribute('aria-busy') === 'true');
  await m.click('apps:use'); await m.click('apps:way:2'); await m.click('apps:change');
  assert.deepEqual([m.uses.length, m.ways()[1], m.went], [1, '2 of 3*', []], 'nothing else is taken until it is answered');
});

for (const [problem, key, vars] of [['empty', 'apps.no.empty'], ['failed', 'apps.no.empty'], ['a new one', 'apps.no.empty'], ['broken', 'apps.no.icon', { name: 'Lantern' }], ['slow', 'apps.no.slow']]) {
  test(`nothing comes of its icon (${problem}): said, the keyboard on what helps, and “Another app” always there`, async t => {
    const m = start(t);
    await m.opened();
    await m.click('apps:app:lantern');
    await m.icon();
    m.readings[0].answer({ problem });
    await tick();
    assert.deepEqual([m.line(), m.said.at(-1), m.at('apps:use'), m.at('apps:change')], [words(key, vars), words(key, vars), null, null]);
    assert.equal(m.focus(), problem === 'slow' ? 'apps:retry' : 'apps:other');
    assert.ok(m.at('apps:other'));
    if (problem !== 'slow') { assert.equal(m.at('apps:retry'), null); return; }
    m.ms(500);
    await m.click('apps:retry');
    assert.deepEqual([m.pictures.length, m.focus(), m.line()], [2, 'apps:use', '']);
    await m.icon(); await m.characters();
    assert.equal(m.ways().length, 3);
  });
}

test('its icon can not be had: said, and its tile has none then; the keyboard goes to “Another app” and back to the tile', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:lantern');
  m.ms(500);
  m.pictures[0].refuse();
  await tick();
  assert.deepEqual([m.line(), m.focus(), m.page.find('.app-icon').textContent], [words('apps.no.icon', { name: 'Lantern' }), 'apps:other', 'L']);
  await m.click('apps:other');
  assert.deepEqual([m.menu.step, m.focus(), isOff(m.at('apps:app:lantern'))], ['list', 'apps:app:lantern', true]);
});

test('its icon never comes: after ten seconds that is said, and one that comes later changes nothing', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:lantern');
  m.ms(9999);
  assert.equal(m.line(), words('apps.making'));
  m.ms(1);
  assert.equal(m.line(), words('apps.no.slow'));
  await m.icon();
  assert.deepEqual([m.readings.length, m.line()], [0, words('apps.no.slow')]);
});

test('two picks, the slower first: only the second one counts', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:barrow');
  m.ms(500);
  await m.click('apps:other');
  m.ms(500);
  await m.click('apps:app:pebble');
  m.pictures[0].answer(picture(256));
  await tick();
  assert.equal(m.readings.length, 0, 'the first icon came for nobody');
  m.ms(500);
  await m.icon();
  await m.click('apps:other');
  assert.ok(m.readings[0].closed);
  m.ms(500);
  await m.click('apps:app:barrow');
  await m.characters(3, m.readings[0]);
  assert.deepEqual([m.ways(), m.page.find('.app-head h1').textContent], [[], 'Barrow'], 'nor do its characters');
});

// ---------- there and back ----------
test('“Another app” and Escape lead back to the list as it was: the search, the place, the keyboard on that tile', async t => {
  const m = start(t);
  await m.opened([...THREE, app('Pennant')]);
  type(m.at('apps:find'), 'pe');
  m.main.scrollTop = 240;
  const tiles = m.page.all('.app-list .tile');
  await m.picked('pennant');
  assert.equal(m.main.scrollTop, 0);
  await m.click('apps:other');
  assert.deepEqual([m.focus(), m.at('apps:find').value, m.tiles(), m.main.scrollTop, m.drawn()], ['apps:app:pennant', 'pe', ['Pebble', 'Pennant'], 240, 1]);
  assert.ok(m.page.all('.app-list .tile').every((tile, i) => tile === tiles[i]) && m.lists.length === 1);
  m.ms(500);
  await m.picked('pebble');
  await m.key('Escape');
  assert.deepEqual([m.menu.step, m.focus()], ['list', 'apps:app:pebble']);
  await m.key('Escape', { repeat: true });
  assert.deepEqual(m.went, [], 'a key that is held goes one step');
  await m.key('Escape');
  assert.deepEqual(m.went, ['back']);
});

test('the second click of a double click presses nothing that came under the pointer; the keyboard is never too fast', async t => {
  const m = start(t);
  await m.opened();
  await m.click('apps:app:lantern');
  await m.icon(); await m.characters();
  m.ms(399);
  await m.click('apps:use');
  assert.equal(m.uses.length, 0);
  send(m.at('apps:use'), 'click', { detail: 0 });
  assert.equal(m.uses.length, 1);
  await m.click('apps:other');
  assert.equal(m.menu.step, 'one');
  m.ms(1);
  await m.click('apps:other');
  await m.click('apps:app:barrow');
  assert.equal(m.menu.step, 'list');
});

test('“Change it” opens the editor with the chosen one and its name; without an editor there is no such button', async t => {
  const m = start(t);
  await m.opened();
  await m.picked();
  await m.click('apps:way:2');
  await m.click('apps:change');
  assert.deepEqual(m.went, [{ source: made3[2].source, name: 'Lantern 2' }]);
  assert.deepEqual(m.ways(), ['1 of 3', '2 of 3', '3 of 3*'], 'they are there for the way back');
});
test('no “Change it” in a menu without an editor', async t => {
  const m = start(t, { hasEditor: false });
  await m.opened();
  await m.picked();
  assert.ok(m.at('apps:use') && !m.at('apps:change'));
});

test('“Use it” is refused: the three stay, why stands over the buttons, and pressed again it tries again', async t => {
  const m = start(t);
  await m.opened();
  await m.picked();
  await m.click('apps:use');
  m.uses[0].answer({ refused: { code: 'too-many', text: 'Too many.' } });
  await tick();
  assert.deepEqual([m.page.find('.app-no').textContent, m.said.at(-1), m.ways().length, m.focus(), isOff(m.at('apps:use'))], ['Too many.', 'Too many.', 3, 'apps:use', false]);
  await m.click('apps:use');
  assert.deepEqual([m.uses.length, m.page.find('.app-no').hidden], [2, true]);
});

test('an app that was dropped comes right away, also over another one; “Another app” then shows the list', async t => {
  const m = start(t);
  await m.open(THREE[2]);
  assert.deepEqual([m.menu.step, m.focus(), m.lists.length, m.pictures[0].args[0]], ['one', 'apps:use', 1, 'pebble']);
  await m.come();
  assert.ok(!m.said.includes(words('apps.count', { n: 3 })), 'the list is not what is seen');
  await m.icon();
  await m.open(app('Wisp'));
  assert.deepEqual([m.readings[0].closed, m.page.find('.app-head h1').textContent, m.lists.length], [true, 'Wisp', 1]);
  m.ms(500);
  await m.click('apps:other');
  assert.deepEqual([m.tiles().length, m.focus()], [3, 'apps:find'], 'it is not in the list');
});

for (const [when, open] of Object.entries({
  'the list is on its way': async () => {},
  'small icons are': async m => { await m.come(); await m.seen('barrow'); },
  'its icon is': async m => { await m.come(); m.ms(500); await m.click('apps:app:barrow'); },
  'its characters are': async m => { await m.come(); m.ms(500); await m.click('apps:app:barrow'); await m.icon(); },
  '“Use it” is': async m => { await m.come(); m.ms(500); await m.picked('barrow'); await m.click('apps:use'); },
})) {
  test(`the page is left while ${when}: what comes then does nothing, says nothing and fails nobody`, async t => {
    const m = start(t), errors = t.mock.method(console, 'error', () => {});
    await m.open();
    await open(m);
    const said = m.said.length, isHere = m.uses[0]?.isHere;
    m.leave();
    if (isHere) assert.equal(isHere(), false);
    for (const { answer } of m.lists) answer(THREE);
    for (const [i, { answer, refuse }] of m.pictures.entries()) if (i % 2) refuse(); else answer(picture());
    for (const one of m.readings) { assert.ok(one.closed); one.answer({ characters: made3 }); }
    for (const { answer } of m.uses) answer({ refused: { code: 'failed', text: 'No.' } });
    await tick();
    m.ms(60000);
    await tick();
    assert.deepEqual([m.said.length, m.page.find('.app-list'), m.observer().isOver, errors.mock.callCount()], [said, null, true, 0]);
    // Opened again it's a new page.
    m.menu.open();
    assert.equal(m.lists.length, 2);
  });
}
