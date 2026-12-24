// Somebody's own skins on a companion's page, as somebody meets them: the whole menu with its real editor, on a page without a
// browser, over real files, in the preview and in the app. Only the buttons on the page are pressed, and what is there is read from the
// page and from the files after the next start, so nothing of how it's built stands in here. What is held against it: nothing
// somebody colored goes without a word, it can be brought back, and no other skin or companion is changed.
//   node --test --test-concurrency=1 tools/skins-way-outside.test.mjs            WAY_RUNS=200 WAY_SEED=0: so many by chance, from this one on
import { openPage, press, send, type } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import nodeTest, { mock } from 'node:test';

// ---------- a page on which the whole menu can stand ----------
class Watcher { observe() {} unobserve() {} disconnect() {} }
const PLACE = { width: 800, height: 600 };                    // (where the grid is laid out: it asks for the room it has)
class SizeWatcher extends Watcher {
  constructor(does) { super(); this.does = does; }
  observe(target) { setTimeout(() => this.does?.([{ target, contentRect: { left: 0, top: 0, ...PLACE } }], this)); }
  disconnect() { this.does = null; }
}
const { prototype } = document.createElement('div').constructor, { querySelectorAll, getBoundingClientRect } = prototype;
const beside = (el, by) => { const all = el.parentNode?.children ?? []; return all[all.indexOf(el) + by] ?? null; };
Object.defineProperties(prototype, Object.getOwnPropertyDescriptors({ clientWidth: PLACE.width, clientHeight: PLACE.height, offsetWidth: PLACE.width, offsetHeight: PLACE.height, scrollWidth: 0, scrollHeight: 0, scrollTo() {},
  get disabled() { return this.hasAttribute('disabled'); }, set disabled(is) { if (is) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); },
  get nextElementSibling() { return beside(this, 1); }, get previousElementSibling() { return beside(this, -1); },
  get firstElementChild() { return this.children[0] ?? null; }, get lastElementChild() { return this.children.at(-1) ?? null; },
  toggleAttribute(key, is = !this.hasAttribute(key)) { if (is) this.setAttribute(key, ''); else this.removeAttribute(key); return is; },
  compareDocumentPosition: () => 0, setSelectionRange() {}, select() {}, blur() {},
  querySelectorAll(selector) { return selector === '*' ? [...this.inside()] : querySelectorAll.call(this, selector); },
  getClientRects() { return [this.getBoundingClientRect()]; },
  getBoundingClientRect() {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map(side => parseFloat(this.style[side]));
    return width ? { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } : getBoundingClientRect.call(this);
  } }));
Object.assign(globalThis, { IntersectionObserver: Watcher, ResizeObserver: SizeWatcher, location: { origin: 'https://app.test' }, Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
mock.timers.enable({ apis: ['setTimeout'] });

const { world, refusal } = await import('./lib/skin-hosts.mjs'), { settle } = await import('./lib/skin-windows.mjs'), { ID, put, small } = await import('./lib/drawn-skins.mjs'), { seenIn } = await import('./lib/skins-outside.mjs');
const { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { LIMITS, readDraft } = await import('../engine/made-file.js'), { effective } = await import('../runtime/own.js');
const { mountSettings } = await import('../ui/panel.js'), { createDrawingMenu } = await import('../ui/drawing.js'), { createSkinsMenu } = await import('../ui/skins-menu.js'), { STRINGS } = await import('../ui/strings.js');
const { createSkinEditor } = await import('../maker/editor/skin-editor.js'), { createEditor } = await import('../maker/editor/editor.js'), { createFigures } = await import('../maker/editor/figure.js'), { STARTER } = await import('../maker/editor/colors.js');
const { openColoring } = await import('../maker/coloring.js'), { checkDesign } = await import('../maker/stage-check.js'), { build } = await import('../maker/plans/free.js'), { randomFrom, seedOf } = await import('../preview/gallery/random.js');

// ---------- time, and the words ----------
const passes = async (ms, step = 100) => { for (let at = 0; at < ms; at += step) { mock.timers.tick(step); await settle(2); } await settle(); };
async function until(done, what = String(done)) {
  for (let i = 0; i < 600; i++) { if (done()) return; mock.timers.tick(i < 200 ? 2 : 5); await settle(1); }
  throw new Error(`never: ${what}`);
}
// What a promise comes to while time goes on.
async function over(promise, what = 'an answer') {
  let is = null;
  promise.then(value => { is = { value }; }, error => { is = { error }; });
  await until(() => is, what);
  if (is.error) throw is.error;
  return is.value;
}
const words = (name, vars = {}) => { const all = STRINGS[name]; return (typeof all === 'object' ? all[vars.n === 1 ? 'one' : 'other'] : all).replace(/\{(\w+)\}/g, (_, at) => vars[at]); };
// (What a failure prints has no path of this computer in it.)
const here = new URL('../', import.meta.url).href;
const test = (name, run, options = {}) => nodeTest(name, options, async t => { try { await run(t); } catch (error) { if (typeof error.stack === 'string') error.stack = error.stack.replaceAll(here, ''); throw error; } });

// ---------- skins ----------
const BIT = 'bit', GHOST = 'ghost', HOSTS = ['preview', 'app'], NAMES = { [BIT]: 'Bit', [GHOST]: 'Ghost', [ID]: 'Pebble' };
// What is seen of a skin on its companion: the color of every square of every drawing.
const lookOf = (base, skin) => JSON.stringify(seenIn(effective(base, { skins: [skin] }).design, skin.id));
const same = (is, was, what) => assert.ok(is === was, `${what}: other colors than it had`);
const widest = design => { const count = {}; for (const ch of design.body.art.join('')) if (ch !== '.') count[ch] = (count[ch] ?? 0) + 1; return Object.keys(count).sort((a, b) => count[b] - count[a])[0]; };
// The squares of a companion's front that can be colored one by one, those of its largest color.
const figures = new WeakMap();
function squaresOf(design) {
  if (!figures.has(design)) {
    const front = createFigures(design, 'my-000000000000').at('front', openColoring(design, { id: 'my-000000000000', name: 'x' }).worn()), letter = widest(design);
    figures.set(design, front.squares.filter(one => one.key === 'front' && one.letter === letter).map(({ c, r }) => [c, r]));
  }
  return figures.get(design);
}
// A skin that is there already, made in this window without its menu.
async function has(window, whose, name, color, does = null) {
  const { id, editor } = await over(window.skins.open(whose)), it = openColoring(editor.design, { id, name });
  it.choose([widest(editor.design)], color);
  does?.(it, editor.design);
  const answer = await over(window.skins.use(whose, id, { skin: it.result(), name }));
  assert.equal(answer.refused, undefined, JSON.stringify(answer.refused));
  return answer.id;
}
// The same for unfinished work, on a new skin or on the one with that id.
async function begun(window, whose, name, color, skin = null) {
  const { id, editor } = await over(window.skins.open(whose, skin ? { skin } : {})), it = openColoring(editor.design, editor.skin ? { skin: editor.skin } : { id, name });
  it.choose([widest(editor.design)], color);
  const asked = window.skins.keep(whose, id, it.result(), name);
  await window.drafts.flush();
  const answer = await over(asked);
  assert.equal(answer.refused, undefined, JSON.stringify(answer.refused));
  return answer.id;
}
// What the files have now: each skin of a companion, and each unfinished one, by its id.
const filesOf = (w, whose) => [...w.made().values()].map(text => JSON.parse(text)).filter(file => file.format === 'companion-skin' && file.for === whose).map(({ skin }) => skin).concat(JSON.parse(w.made().get(whose) ?? '{}').source?.skins ?? []);
const draftsOf = (w, whose) => [...w.drafts().values()].map(readDraft).filter(({ kind, source }) => kind === 'skin' && source?.for === whose);

// ---------- somebody at the menu ----------
// The menu of a window, on its page. skins: those of the window, or with something around them.
let last = null;
async function sit(t, w, window, { whose = BIT, skins = window.skins, on = [BIT] } = {}) {
  last?.();
  const page = openPage(), root = document.createElement('div'), { runtime } = window, looks = new Map();
  page.body.append(root);
  for (const id of on) if (runtime.inspect.all[id]) runtime.setOnScreen(id, true);
  const all = new Proxy(runtime.inspect.all, { get(from, id) {
    if (!from[id]) return undefined;
    const own = runtime.own?.get(id) ?? [], base = from[id].design, had = looks.get(id);
    const me = had?.base === base && had.own === own ? had.me : makeCompanion(own.length ? effective(base, { skins: own }).design : base, 1);
    looks.set(id, { base, own, me });
    applySettings(me, runtime.getCompanion(id));
    return me;
  } });
  const seen = { ...runtime, setPreference() {}, setOptions() {}, inspect: { all, get cast() { return runtime.getOptions().companions.map(id => all[id]).filter(Boolean); } }, getOptions: () => ({ ...runtime.getOptions(), size: 5, activity: 'normal', alive: true }) };
  const { remove, restore, deleted, restoreDeleted } = window.drafts, me = { w, window, whose, root, editor: null, given: null, told: [] };
  me.panel = mountSettings({ root, runtime: seen, made: { ...window.made, remove, restore, deleted, restoreDeleted }, drawing: { menu: createDrawingMenu, drafts: window.drafts, open: createEditor, check: checkDesign, build, skins: { menu: createSkinsMenu, skins,
    open(el, given) {
      const onChange = (skin, name, why) => { me.told.push({ skin, name, why }); return given.onChange(skin, name, why); };
      me.given = given;
      return (me.editor = createSkinEditor(el, { ...given, onChange }));
    } } } });
  me.up = () => { if (last === me.up) last = null; me.panel.destroy(); root.remove(); };
  last = me.up;
  t.after(me.up);
  const find = key => root.querySelectorAll(`[data-focus="${key}"]`)[0] ?? null, text = el => el?.textContent.trim() ?? null, all$ = selector => root.querySelectorAll(selector);
  const inRow = selector => all$(`.look-body ${selector}`), isOff = key => !find(key) || find(key).disabled || find(key).getAttribute('aria-disabled') === 'true';
  Object.assign(me, {
    find, isOff, all: all$,
    keys: () => all$('[data-focus]').map(el => el.dataset.focus),
    focus: () => document.activeElement.dataset?.focus ?? null,
    isOpen: () => !!root.querySelector('.companion-maker'),
    words: () => all$('.notice p').map(text), heard: () => text(root.querySelector('.said')) ?? '',
    bar: () => text(root.querySelector('.ed-state')),
    wears: () => runtime.getCompanion(me.whose).skin,
    // One's own skins on the page, by name: [{ name, id, isOn, isUnfinished }], and the lines under them: [{ text, keys }].
    tiles: () => inRow('[data-focus^="own:my-"]').map(el => ({ id: el.dataset.focus.slice(4), name: text(el), isOn: el.getAttribute('aria-pressed') === 'true', isUnfinished: !!el.querySelector('.stillmark') })),
    lines: () => inRow('.draft').map(el => ({ text: text(el), keys: el.querySelectorAll('[data-focus]').map(one => one.dataset.focus) })),
    names: () => me.tiles().map(one => one.name).sort(),
    line: name => me.lines().find(one => one.text.includes(name)) ?? null,
    // A press: with the mouse, or with the keyboard.
    async press(key, { by = 'mouse' } = {}) {
      const el = find(key);
      if (!el) throw new Error(`There is no ${key} among: ${me.keys().filter(one => /^(own:|skin|made|back|use)/.test(one)).join(' ')}`);
      el.focus();
      if (by === 'mouse') el.click(); else press(el, 'Enter');
      await settle();
    },
    // The button in the line of that skin: "change", "delete", "continue", "discard", "undo" …
    key(what, name) { const line = me.lines().find(one => (!name || one.text.includes(name)) && one.keys.some(key => key.startsWith(`skin:${what}:`))); return line?.keys.find(key => key.startsWith(`skin:${what}:`)) ?? null; },
    async does(what, name, how) { const key = me.key(what, name); assert.ok(key, `there is “${what}” for ${name ?? 'one'} among: ${JSON.stringify(me.lines())}`); await me.press(key, how); },
    async wear(name) { const tile = me.tiles().find(one => one.name === name); assert.ok(tile, `there is ${name} among: ${me.names()}`); await me.press(`own:${tile.id}`); },
    async page(id) { me.whose = id; me.panel.choose(id); await settle(); },

    // ---------- in the editor ----------
    async laid() { await until(() => me.isOpen() && find('grid')?.style['--sq'], 'the grid is there'); await settle(); },
    async make() { await me.press('skins:make'); await me.laid(); },
    async change(name) { if (!me.tiles().find(one => one.name === name)?.isOn) await me.wear(name); await me.does('change', name); await me.laid(); },
    async goOn(name) { if (me.key('continue', name)) { await me.does('continue', name); await me.laid(); } else await me.change(name); },
    pointer(kind, [c, r]) {
      const grid = find('grid'), box = grid.getBoundingClientRect(), sq = parseFloat(grid.style['--sq']);
      return send(grid, `pointer${kind}`, { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: kind === 'move' ? -1 : 0, buttons: kind === 'up' ? 0 : 1, clientX: box.left + (c + 0.5) * sq, clientY: box.top + (r + 0.5) * sq });
    },
    hand(tool, color) {
      find(`tool:${tool}`).click();
      const swatch = root.querySelector(`.ed-colors [data-color="${color}"]`);
      if (!swatch.classList.contains('on')) swatch.click();
      if (find('tool:mirror')?.getAttribute('aria-pressed') === 'true') find('tool:mirror').click();
    },
    // One square in one color, up to the host hearing of it. isHeld: the button of the mouse stays down.
    async dot(n, color = STARTER[5 + n % 12], { isHeld = false } = {}) {
      const squares = squaresOf(me.given.design), square = squares[n % squares.length], { length } = me.told;
      me.hand('pencil', color);
      me.pointer('down', square);
      if (isHeld) return;
      me.pointer('up', square);
      await until(() => me.told.length > length, 'the step is told');
      await settle();
    },
    // The whole body in one color.
    async part(color) { const { length } = me.told; me.hand('part', color); me.pointer('down', squaresOf(me.given.design)[0]); me.pointer('up', squaresOf(me.given.design)[0]); await until(() => me.told.length > length, 'the step is told'); await settle(); },
    async call(name) { const { length } = me.told; type(find('name'), name); press(find('name'), 'Enter'); await until(() => me.told.length > length, 'the name is told'); await settle(); },
    // What is on the grid: { look, name }.
    now() { const { skin, name } = me.editor.now(); return { look: skin && lookOf(me.given.design, skin), name }; },
    async ready() { await until(() => !isOff('use'), '“Use it” can be pressed'); },
    async use() { await me.ready(); await me.press('use'); },
    // “Use it”, and all that comes of it.
    async used() { await me.use(); await until(() => !me.isOpen() || !isOff('use'), '“Use it” is over'); await settle(); },
    async back() { await me.press('back'); assert.ok(!me.isOpen()); },
    async sent() { await passes(1000); },
    async finish() { return over(me.panel.finish(), 'the window can close'); },
  });
  await settle();
  me.panel.choose(whose);
  await settle();
  return me;
}

// ---------- worlds ----------
// One window on that host with somebody at its menu. For Bit there are two skins already, and one for another companion: whatever
// happens, those stay as they are (bystanders()).
async function begin(t, kind, { whose = BIT, skins, on, isBare = false } = {}) {
  const w = world(kind), window = await w.open(), stand = [];
  if (whose === ID) await put(window, small());
  if (!isBare) for (const [id, name, color] of [[BIT, 'Fern', '#4caf50'], [GHOST, 'Mist', '#aabbcc']]) { const skin = await has(window, id, name, color); stand.push([skin, w.made().get(skin)]); }
  if (!isBare) for (const id of [BIT, GHOST]) window.runtime.setCompanion(id, { skin: 'original' });
  await settle();
  const me = await sit(t, w, window, { whose, on, ...(skins && { skins: skins(window.skins) }) });
  me.bystanders = () => { for (const [skin, text] of stand) assert.equal(w.made().get(skin), text, 'a skin nobody touched is as it was'); };
  return me;
}
// All windows are closed, and the menu is opened at the next start.
async function again(t, me) {
  const { w } = me;
  me.up();
  const window = await w.restart(), next = await sit(t, w, window, { whose: me.whose });
  return Object.assign(next, { bystanders: me.bystanders });
}
// Whether it's kept as { look, name }, and one can go on with it: after the next start it's on the page, and opened it has these colors.
async function isKept(t, me, { look, name }, what = name) {
  const next = await again(t, me);
  assert.ok(next.tiles().some(one => one.name === name) || next.line(name), `${what}: ${name} is on the page after the next start, among ${JSON.stringify([next.names(), next.lines()])}`);
  await next.goOn(name);
  const now = next.now();
  assert.equal(now.name, name, `${what}: its name`);
  same(now.look, look, what);
  await next.back();
  return next;
}
const refuses = async (me, ...what) => { for (const one of what) me.w.refuse.add(one); };
const each = (name, run, { hosts = HOSTS, of = [BIT, ID], ...options } = {}) => { for (const kind of hosts) for (const whose of of) test(`${name} (${kind}, ${whose === ID ? 'one somebody made' : 'one of ours'})`, async t => { const { error } = console; console.error = () => {}; try { await run(t, kind, whose); } finally { console.error = error; } }, options); };

// ---------- 1. “Use it”, and what it can answer ----------
each('“Use it”: the skin is kept with its colors and its name, it’s worn, and the page has it', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make();
  await me.part(STARTER[5]); await me.dot(3); await me.call('Sunset');
  const made = me.now();
  await me.used();
  assert.ok(!me.isOpen());
  const [tile] = me.tiles().filter(one => one.isOn);
  assert.equal(tile?.name, 'Sunset');
  assert.deepEqual([me.wears(), me.focus(), tile.isUnfinished], [tile.id, `own:${tile.id}`, false]);
  assert.ok(me.heard().includes(words('made.skin.wears', { name: NAMES[whose], skin: 'Sunset' })), me.heard());
  assert.equal(draftsOf(me.w, whose).length, 0);
  await isKept(t, me, made);
  me.bystanders();
});
