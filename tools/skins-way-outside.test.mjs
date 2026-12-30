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
const { prototype } = document.createElement('div').constructor, { getBoundingClientRect } = prototype;
const beside = (el, by) => { const all = el.parentNode?.children ?? []; return all[all.indexOf(el) + by] ?? null; };
// Selectors, each read only once: also one right after another (+), one right in another (>), and what the pointer or the keyboard is on (never).
const PART = /([a-z][\w-]*)|\.([\w-]+)|\[([\w-]+)(?:([*^$]?)="([^"]*)")?\]|:not\(([^)]*)\)|:(enabled|scope|hover|focus-visible)|\*/gi, read = new Map();
const HOW = { '': (has, value) => has === value, '*': (has, value) => has.includes(value), '^': (has, value) => has.startsWith(value), $: (has, value) => has.endsWith(value) };
function checks(compound) {
  const parts = [...compound.matchAll(PART)];
  if (parts.map(([all]) => all).join('') !== compound) throw new Error(`The page here doesn't know ${compound}`);
  return parts.map(([, tag, cls, name, how, value, not, state]) => {
    if (tag) return el => el.tag === tag.toLowerCase();
    if (cls) return el => ` ${el.getAttribute('class') ?? ''} `.replace(/\s/g, ' ').includes(` ${cls} `);
    if (name) return el => { const has = el.getAttribute(name); return has !== null && (value === undefined || HOW[how](has, value)); };
    if (not) { const all = checks(not); return (el, scope) => !all.every(is => is(el, scope)); }
    return state === 'enabled' ? el => !el.disabled : state === 'scope' ? (el, scope) => el === scope : () => !state;
  });
}
const readOf = selector => { if (!read.has(selector)) read.set(selector, selector.split(/,(?![^(]*\))/).map(one => one.trim().split(/\s*([+>])\s*|\s+/).filter(Boolean).map(part => (/^[+>]$/.test(part) ? part : checks(part))))); return read.get(selector); };
function isOne(el, parts, scope, last = parts.length - 1) {
  if (el?.nodeType !== 1 || !parts[last].every(is => is(el, scope))) return false;
  if (!last) return true;
  const how = parts[last - 1];
  if (how === '+') return isOne(beside(el, -1), parts, scope, last - 2);
  if (how === '>') return isOne(el.parentNode, parts, scope, last - 2);
  for (let up = el.parentNode; up?.nodeType === 1; up = up.parentNode) if (isOne(up, parts, scope, last - 1)) return true;
  return false;
}
const isAny = (el, selector, scope = el) => readOf(selector).some(parts => isOne(el, parts, scope));
Object.defineProperties(prototype, Object.getOwnPropertyDescriptors({ clientWidth: PLACE.width, clientHeight: PLACE.height, offsetWidth: PLACE.width, offsetHeight: PLACE.height, scrollWidth: 0, scrollHeight: 0, scrollTo() {},
  get disabled() { return this.hasAttribute('disabled'); }, set disabled(is) { if (is) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); },
  get nextElementSibling() { return beside(this, 1); }, get previousElementSibling() { return beside(this, -1); },
  get firstElementChild() { return this.children[0] ?? null; }, get lastElementChild() { return this.children.at(-1) ?? null; },
  toggleAttribute(key, is = !this.hasAttribute(key)) { if (is) this.setAttribute(key, ''); else this.removeAttribute(key); return is; },
  compareDocumentPosition: () => 0, setSelectionRange() {}, select() {}, animate: () => ({ cancel() {}, finished: Promise.resolve() }),
  blur() { if (document.activeElement === this) document.activeElement = document.body; },
  after(...nodes) { const next = this.parentNode.childNodes[this.parentNode.childNodes.indexOf(this) + 1] ?? null; for (const one of nodes) this.parentNode.insertBefore(one, next); },
  replaceWith(...nodes) { this.before(...nodes); this.remove(); },
  matches(selector) { return isAny(this, selector); },
  closest(selector) { for (let up = this; up?.nodeType === 1; up = up.parentNode) if (isAny(up, selector, this)) return up; return null; },
  querySelectorAll(selector) {
    const found = [], look = el => { for (const one of el.childNodes) if (one.nodeType === 1) { if (isAny(one, selector, this)) found.push(one); look(one); } };
    look(this);
    return found;
  },
  getClientRects() { return [this.getBoundingClientRect()]; },
  getBoundingClientRect() {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map(side => parseFloat(this.style[side]));
    return width ? { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } : getBoundingClientRect.call(this);
  } }));
Object.assign(globalThis, { IntersectionObserver: Watcher, ResizeObserver: SizeWatcher, location: { origin: 'https://app.test' }, Node: { DOCUMENT_POSITION_FOLLOWING: 4 },
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });
document.defaultView.matchMedia = globalThis.matchMedia;
mock.timers.enable({ apis: ['setTimeout'] });
// (Whoever answers a question has read it first: the clock is that much further by then, or the click would count as a double one's second.)
let reading = 0;
const now = Date.now;
Date.now = () => now() + reading;
// (A browser takes a missing time as none. The pretended clock takes it as no number, and then a timer can come never.)
const { setTimeout: after } = globalThis;
globalThis.setTimeout = (does, ms = 0, ...more) => after(does, ms, ...more);

const { world, refusal } = await import('./lib/skin-hosts.mjs'), { settle } = await import('./lib/skin-windows.mjs'), { ID, put, small, twoColoredEyes, inLetters, designOf } = await import('./lib/drawn-skins.mjs'), { marked } = await import('./lib/drawn-sources.mjs'), { seenIn } = await import('./lib/skins-outside.mjs');
const { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js'), { LIMITS, readDraft } = await import('../engine/made-file.js'), { effective } = await import('../runtime/own.js');
const { mountSettings } = await import('../ui/menu.js'), { createDrawingMenu } = await import('../ui/drawing.js'), { createSkinsMenu } = await import('../ui/skins-menu.js'), { STRINGS } = await import('../ui/strings.js');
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
async function sit(t, w, window, { whose = BIT, skins = window.skins, on = [whose] } = {}) {
  last?.();
  const page = openPage(), root = document.createElement('div'), { runtime } = window, people = new Map(), heard = new Set(), { all: here } = runtime.inspect;
  page.body.append(root);
  for (const id of Object.keys(here)) runtime.setOnScreen(id, on.includes(id));
  // Who is there, as the real runtime has it: a companion stays the same one when the skins somebody made for it are others, and it says so.
  function person(id) {
    if (!here[id]) { people.delete(id); return undefined; }
    const own = runtime.own.get(id) ?? [], base = here[id].design, had = people.get(id), its = () => makeCompanion(own.length ? effective(base, { skins: own }).design : base, 1);
    const me = had?.base !== base ? its() : had.own !== own ? Object.assign(had.me, its()) : had.me;
    people.set(id, { base, own, me });
    applySettings(me, runtime.getCompanion(id));
    return me;
  }
  const tell = change => { for (const id of people.keys()) person(id); for (const fn of [...heard]) fn(change); };
  for (const [name, change] of [['setOwn', { type: 'own' }], ['addDesign', { type: 'designs', how: 'added' }], ['replaceDesign', { type: 'designs', how: 'replaced' }], ['removeDesign', { type: 'designs', how: 'removed' }]]) {
    const does = runtime[name];
    runtime[name] = (id, ...more) => { const answer = does(id, ...more), done = () => tell({ ...change, id: id.id ?? id }); if (answer?.then) return answer.then(value => { done(); return value; }); done(); return answer; };
  }
  runtime.on('change', tell);
  const all = new Proxy(here, { get: (_, id) => person(id) });
  const seen = { ...runtime, setPreference() {}, setOptions() {}, isReady: () => true, ready: async () => {}, hasWeather: false, getPreference: (_, fallback) => fallback, on: (type, fn) => { if (type !== 'change') return runtime.on(type, fn); heard.add(fn); return () => heard.delete(fn); },
    inspect: { all, get cast() { return runtime.getOptions().companions.map(person).filter(Boolean); } }, getOptions: () => ({ ...runtime.getOptions(), size: 5, activity: 'normal', gatherings: 'normal', events: {}, alive: true }) };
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
  const find = key => (root.querySelector('.companion-maker') ?? root).querySelector(`[data-focus="${key}"]`) ?? null, text = el => el?.textContent.trim() ?? null, all$ = selector => root.querySelectorAll(selector);
  const inRow = selector => all$(`.page ${selector}`), isOff = key => !find(key) || find(key).disabled || find(key).getAttribute('aria-disabled') === 'true';
  Object.assign(me, {
    find, isOff, all: all$,
    keys: () => all$('[data-focus]').map(el => el.dataset.focus),
    focus: () => document.activeElement.dataset?.focus ?? null,
    isOpen: () => !!root.querySelector('.companion-maker'),
    words: () => all$(me.isOpen() ? '.editing .notice p' : '.tree .notice p').map(text), heard: () => text(root.querySelector('.said')) ?? '',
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
      if (by === 'mouse') el.click(); else if (!send(el, 'keydown', { key: 'Enter' }).defaultPrevented) send(el, 'click', { detail: 0 });
      await settle();
    },
    // The button in the line of that skin: "change", "delete", "continue", "discard", "undo" …
    key(what, name) { const line = me.lines().find(one => (!name || one.text.includes(name)) && one.keys.some(key => key.startsWith(`skin:${what}:`))); return line?.keys.find(key => key.startsWith(`skin:${what}:`)) ?? null; },
    async does(what, name, how) { const key = me.key(what, name); assert.ok(key, `there is “${what}” for ${name ?? 'one'} among: ${JSON.stringify([me.lines(), me.tiles()])}`); if (what === 'forgood' || what === 'cancel') reading += 1000; await me.press(key, how); },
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
      await until(() => me.told.length > length, 'the stroke is told');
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
    // “Recently deleted”, on the page “Make your own”: its rows, or those with that name.
    async bin(name = '') {
      me.panel.openMake(); await passes(100);
      if (!find('made:bin')) return [];
      await me.press('made:bin');
      return all$('.bin .tile.gone').map(el => ({ text: text(el), name: text(el.querySelector('.name span')), canBeBack: !!el.querySelector('button'), async back() { el.querySelector('button').click(); await passes(100); } })).filter(one => one.text.includes(name));
    },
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
  const chosen = [BIT, GHOST, ID].filter(id => me.window.runtime.inspect.all[id]).map(id => [id, me.window.runtime.getCompanion(id).skin]), window = await w.restart();
  // (What was chosen is kept with the companion's other settings. That part is only played here, and not for each of them.)
  for (const [id, skin] of chosen) if (window.runtime.getCompanion(id).skin !== skin) window.runtime.setCompanion(id, { skin });
  await settle();
  const next = await sit(t, w, window, { whose: me.whose });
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
// A request of this window that is held: done when it's let go.
function holds(me, what) {
  const { window } = me, before = window.hook, { promise, resolve } = Promise.withResolvers(), held = { asked: false, go() { if (window.hook === mine) window.hook = before; resolve(); } };
  const mine = window.hook = async (go, name, ...more) => { if (what instanceof RegExp ? !what.test(name) : name !== what) return before(go, name, ...more); held.asked = true; await promise; return before(go, name, ...more); };
  return held;
}
const keptIn = (me, name) => { const skin = filesOf(me.w, me.whose).find(one => one.name === name); return skin ? lookOf(baseOf(me), skin) : null; };
const baseOf = ({ window, whose }) => { const { skins, ...bare } = window.runtime.inspect.all[whose].design; return whose === ID ? bare : window.runtime.inspect.all[whose].design; };
const isSaid = (me, text, what = 'above the menu') => assert.ok(me.words().some(one => one.includes(text)), `${what}: “${text}” among ${JSON.stringify(me.words())}`);
const each = (name, run, { hosts = HOSTS, of = [BIT, ID], ...options } = {}) => { for (const kind of hosts) for (const whose of of) test(`${name} (${kind}, ${whose === ID ? 'one somebody made' : 'one of ours'})`, async t => { const { error } = console; console.error = () => {}; try { await run(t, kind, whose); } finally { console.error = error; } }, options); };

// ---------- 1. “Use it”, and what it can answer ----------
each('A window that wanted to close and stayed open: the keyboard is where it was, or on something that is seen when that isn’t any more', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), key = 'skins:make', button = me.find(key);
  button.focus();
  me.panel.lock(true); me.panel.lock(false); await settle();
  assert.equal(me.focus(), key);
  me.panel.lock(true);
  button.getClientRects = () => [];                          // (another part of the page came over it meanwhile)
  me.panel.lock(false); await settle();
  assert.ok(me.focus() && document.activeElement !== button, `it’s on ${me.focus()}`);
}, { hosts: HOSTS.slice(0, 1) });

each('“Use it”: the skin is kept with its colors and its name, it’s worn, and the page has it', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make();
  await me.part(STARTER[5]); await me.dot(3); await me.call('Sunset');
  const made = me.now();
  await me.used();
  assert.ok(!me.isOpen());
  const [tile] = me.tiles().filter(one => one.isOn);
  assert.equal(tile?.name, 'Sunset');
  assert.deepEqual([me.wears(), me.focus(), tile.isUnfinished, me.words()], [tile.id, `own:${tile.id}`, false, []]);
  assert.ok(me.heard().includes(words('made.skin.wears', { name: NAMES[whose], skin: 'Sunset' })), me.heard());
  assert.equal(draftsOf(me.w, whose).length, 0);
  await isKept(t, me, made);
  me.bystanders();
});

each('A name is enough for a skin of one’s own, and it’s there with that name', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make();
  await me.call('Just a name');
  const made = me.now();
  assert.ok(made.look, 'there is something to keep');
  await me.used();
  await isKept(t, me, made);
}, { hosts: ['app'] });

each('Another skin is chosen while “Use it” is still saving: the new one is kept, and what was chosen last stays on', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.part(STARTER[6]); await me.call('Sunset');
  const made = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  me.window.runtime.setCompanion(whose, { skin: 'gold' });
  save.go();
  await until(() => !me.isOpen(), 'the page again'); await settle();
  const tile = me.tiles().find(one => one.name === 'Sunset');
  assert.deepEqual([me.wears(), tile?.isOn, me.focus(), me.words()], ['gold', false, `own:${tile?.id}`, []]);
  assert.ok(me.heard().includes(words('made.skin.saved', { skin: 'Sunset' })), me.heard());
  await isKept(t, me, made);
  me.bystanders();
});

for (const what of ['made.save', 'drafts.save']) each(`“Use it” can’t be saved (${what}): the editor stays with what is colored and says why, and the same press works once it can`, async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make();
  me.w.refuse.add(what);
  await me.dot(2); await me.call('Sunset');
  const made = me.now();
  await me.used();
  assert.ok(me.isOpen(), 'the editor stays');
  isSaid(me, 'couldn’t be saved');
  assert.deepEqual([me.wears(), keptIn(me, 'Sunset')], ['original', null]);
  assert.deepEqual(me.now(), made);
  me.w.refuse.clear();
  await me.used();
  assert.ok(!me.isOpen());
  assert.equal(me.tiles().find(one => one.isOn)?.name, 'Sunset');
  assert.deepEqual(me.words(), [], 'and nothing is said any more');
  await isKept(t, me, made);
  me.bystanders();
});

each('It’s saved but can’t be put on: that is said, what was on stays on, and it can be put on with the same press', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Before', STARTER[8]);
  const before = me.wears();
  await me.make(); await me.dot(2); await me.call('Sunset');
  const made = me.now();
  me.w.refuse.add('settings.save');
  await me.used();
  assert.ok(me.isOpen(), 'the editor stays');
  isSaid(me, words('made.skin.no.not-worn'));
  assert.equal(me.wears(), before);
  same(keptIn(me, 'Sunset'), made.look, 'it’s kept');
  me.w.refuse.clear();
  await me.used();
  assert.deepEqual([me.isOpen(), me.tiles().find(one => one.isOn)?.name], [false, 'Sunset']);
  await isKept(t, me, made);
});

each('It’s saved but can’t be put on, and somebody goes back: it’s one like any other, and a click puts it on', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(2); await me.call('Sunset');
  const made = me.now();
  me.w.refuse.add('settings.save');
  await me.used();
  await me.back();
  assert.deepEqual(me.tiles().filter(one => one.name === 'Sunset').map(one => one.isOn), [false]);
  me.w.refuse.clear();
  await me.wear('Sunset');
  assert.equal(me.tiles().find(one => one.isOn)?.name, 'Sunset');
  const next = await isKept(t, me, made);
  assert.equal(next.tiles().filter(one => one.name === 'Sunset').length, 1, 'and there is one of it');
  me.bystanders();
});

for (const how of ['changed', 'deleted']) each(`The skin was ${how} in another window while somebody colored it: “Use it” makes a skin of its own, says so, and the other one stays as it was left there`, async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), old = await has(me.window, whose, 'Sunset', STARTER[7]), other = await me.w.open(), first = keptIn(me, 'Sunset');
  await settle();
  await me.change('Sunset'); await me.dot(1); await me.sent();
  if (how === 'changed') await over(other.skins.open(whose, { skin: old }).then(({ editor }) => { const it = openColoring(editor.design, { skin: editor.skin }); it.choose([widest(editor.design)], '#101010'); return other.skins.use(whose, old, { skin: it.result(), name: 'Theirs' }); }));
  else assert.equal((await over(other.skins.remove(whose, old))).refused, undefined);
  await settle();
  const theirs = filesOf(me.w, whose).find(one => one.id === old);
  assert.deepEqual([me.isOpen(), me.words()], [true, []], 'nothing moves and nothing is said meanwhile');
  await me.dot(2);
  const made = me.now();
  await me.used();
  const on = me.tiles().find(one => one.isOn);
  assert.ok(!me.isOpen() && on && on.id !== old, 'the new one is worn');
  isSaid(me, words('made.skin.usedAsNew'));
  assert.equal(on.name, 'Sunset');
  const files = filesOf(me.w, whose);
  same(lookOf(baseOf(me), files.find(one => one.id === on.id)), made.look, 'the new one');
  assert.deepEqual(files.find(one => one.id === old), theirs, 'the old one is as the other window left it');
  if (how === 'deleted') {
    const [row] = await me.bin('Sunset');
    await row.back();
    same(lookOf(baseOf(me), filesOf(me.w, whose).find(one => one.id === old)), first, 'the old one is back as it was');
  }
  me.bystanders();
});

for (const [isOn, isWorn] of [[true, true], [false, true], [true, false]]) each(`Colored on while “Use it” was saving${isOn ? '' : ', of a companion that isn’t on the screen'}${isWorn ? '' : ', with another skin chosen meanwhile'}: what was used is kept, the editor stays, and what came after is there, too`, async (t, kind, whose) => {
  const me = await begin(t, kind, { whose, on: isOn ? [whose] : [] });
  await me.make(); await me.part(STARTER[6]); await me.call('Sunset');
  const made = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  await me.dot(4);
  const since = me.now();
  if (!isWorn) me.window.runtime.setCompanion(whose, { skin: 'gold' });
  save.go();
  await until(() => me.words().length, 'it’s said');
  assert.ok(me.isOpen() && since.look !== made.look);
  assert.deepEqual(me.words(), [words(isOn && isWorn ? 'made.sinceOn' : 'made.sinceOff')]);
  assert.deepEqual(me.now(), since);
  await me.back();
  same(keptIn(me, 'Sunset'), made.look, 'what was used');
  const tile = me.tiles().find(one => one.name === 'Sunset');
  assert.deepEqual([tile?.isUnfinished, tile?.isOn, me.wears()], [true, isWorn, isWorn ? tile?.id : 'gold']);
  await isKept(t, me, since);
  me.bystanders();
}, { hosts: isOn && isWorn ? HOSTS : ['app'] });

each('Somebody left while “Use it” was saving: it’s kept and worn all the same, no page opens and the keyboard stays where it is', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset');
  const made = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  me.panel.choose(GHOST); await settle();
  assert.ok(!me.isOpen());
  me.find('skins:make').focus();
  save.go();
  await until(() => keptIn(me, 'Sunset'), 'it’s kept'); await passes(300);
  assert.deepEqual([me.isOpen(), me.focus(), me.words(), me.names()], [false, 'skins:make', [], ['Mist']]);
  await me.page(whose);
  assert.equal(me.tiles().find(one => one.isOn)?.name, 'Sunset');
  await isKept(t, me, made);
  me.bystanders();
});

each('Somebody left while “Use it” was saving, and it couldn’t be: that is said with the skin’s name, and what was colored is unfinished', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset');
  const made = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  me.w.refuse.add('made.save');
  await me.back();
  save.go();
  await until(() => me.words().length, 'it’s said');
  isSaid(me, 'Sunset');
  assert.deepEqual([me.isOpen(), me.wears()], [false, 'original']);
  me.w.refuse.clear();
  await isKept(t, me, made);
  me.bystanders();
});

each('There are as many skins as there can be by the time of “Use it”: that is said, the work stays, and with one less it can be used', async (t, kind) => {
  const me = await begin(t, kind, { whose: ID, isBare: true });
  const ids = [];
  for (let n = 1; n < 12; n++) ids.push(await has(me.window, ID, `No ${n}`, STARTER[n % STARTER.length]));
  await settle();
  await me.make(); await me.dot(1); await me.call('Sunset');
  const made = me.now(), before = me.wears();
  await has(me.window, ID, 'The twelfth', '#101010');
  me.window.runtime.setCompanion(ID, { skin: before }); await settle();
  await me.used();
  assert.ok(me.isOpen());
  isSaid(me, words('made.skin.no.too-many', { name: 'Pebble', n: 12 }));
  await me.back();
  assert.ok(me.key('continue', 'Sunset'), 'it’s there as an unfinished one');
  assert.equal(filesOf(me.w, ID).length, 12);
  await me.wear('No 3'); await me.does('delete', 'No 3');
  await me.goOn('Sunset');
  assert.deepEqual(me.now(), made);
  await me.used();
  assert.equal(me.tiles().find(one => one.isOn)?.name, 'Sunset');
  await isKept(t, me, made);
}, { of: [ID] });

// ---------- 2. each step, and what can become of it ----------
each('“Draft kept” is said once it’s on the disk, and not before', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make();
  const save = holds(me, 'drafts.save');
  await me.dot(1);
  await until(() => save.asked, 'it’s being saved');
  assert.notEqual(me.bar(), words('editor.kept'));
  save.go();
  await until(() => me.bar() === words('editor.kept'), '“Draft kept”');
  const [draft] = draftsOf(me.w, whose);
  same(lookOf(me.given.design, draft.source.skin), me.now().look, 'the draft');
});

each('A step can’t be saved: it’s said, also after somebody left, with the name; and once it can, it’s kept without any doing', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
  const old = me.now();
  me.w.refuse.add('drafts.save');
  await me.dot(2); await me.sent();
  const made = me.now();
  assert.ok(made.look !== old.look);
  assert.notEqual(me.bar(), words('editor.kept'));
  isSaid(me, 'couldn’t be saved');
  await me.back();
  isSaid(me, 'Sunset');
  await me.page(GHOST);
  isSaid(me, 'Sunset', 'on another page, too');
  me.w.refuse.clear();
  await passes(6000);
  assert.deepEqual(me.words(), []);
  await me.page(whose);
  await isKept(t, me, made);
  me.bystanders();
});

each('A step can’t be saved and somebody goes on coloring: “Draft kept” comes back only with all of it kept', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); me.w.refuse.add('drafts.save');
  await me.dot(1); await me.sent();
  assert.notEqual(me.bar(), words('editor.kept'));
  me.w.refuse.clear();
  await me.dot(2); await me.call('Sunset');
  await until(() => me.bar() === words('editor.kept'), '“Draft kept”');
  const made = me.now(), [draft] = draftsOf(me.w, whose);
  same(lookOf(me.given.design, draft.source.skin), made.look, 'the draft');
  assert.deepEqual(me.words(), []);
  await me.back();
  await isKept(t, me, made);
}, { hosts: ['app'] });

each('Another window has changed the same unfinished work: it’s said once, one’s own goes on, and both are there', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
  const other = await me.w.open(), id = me.given.id;
  await over(other.skins.open(whose, { skin: id }));
  await begun(other, whose, 'Theirs', '#101010', id);
  const theirs = draftsOf(me.w, whose).find(one => one.name === 'Theirs').source.skin;
  await settle();
  await me.dot(2); await me.sent(); await me.dot(3); await me.sent();
  const made = me.now();
  assert.equal(me.words().length, 1, JSON.stringify(me.words()));
  assert.ok(me.isOpen());
  await me.back();
  assert.deepEqual(me.lines().filter(one => /Sunset|Theirs/.test(one.text)).length, 2, JSON.stringify(me.lines()));
  same(lookOf(baseOf(me), draftsOf(me.w, whose).find(one => one.name === 'Theirs').source.skin), lookOf(baseOf(me), theirs), 'the other window’s');
  await isKept(t, me, made);
  me.bystanders();
});

each('Another window has thrown the unfinished work away, or used it: what is colored after that is kept', async (t, kind, whose) => {
  for (const how of ['discarded', 'used']) {
    const me = await begin(t, kind, { whose });
    await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
    const other = await me.w.open(), { id } = me.given, { editor } = await over(other.skins.open(whose, { skin: id }));
    const answer = await over(how === 'used' ? other.skins.use(whose, id, { skin: editor.skin, name: editor.name || 'Sunset' }) : other.skins.discard(whose, id));
    assert.equal(answer.refused, undefined, JSON.stringify(answer.refused));
    await settle();
    await me.dot(2); await me.sent();
    const made = me.now();
    await me.back();
    const next = await again(t, me), found = [];
    for (const { name } of [...next.tiles(), ...next.lines().filter(({ keys }) => keys.some(key => key.startsWith('skin:continue'))).map(() => ({ name: 'Sunset' }))].filter(one => one.name === 'Sunset')) { await next.goOn(name); found.push(next.now().look); await next.back(); }
    assert.ok(found.includes(made.look), `${how}: what was colored since is there`);
    me.bystanders();
  }
});

each('Another window has given the skin another name: it goes on as the same one, with that name', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), id = await has(me.window, whose, 'Sunset', STARTER[7]), other = await me.w.open();
  await settle();
  await me.change('Sunset'); await me.dot(1); await me.sent();
  const answer = await over(other.skins.rename(whose, id, 'Dawn'));
  assert.equal(answer.refused, undefined, JSON.stringify(answer.refused));
  await settle();
  await me.dot(2);
  const { look } = me.now();
  await me.used();
  const mine = me.tiles().filter(one => one.id === id || one.isOn);
  assert.equal(me.tiles().find(one => one.isOn)?.id, id, 'the same skin');
  assert.deepEqual(mine.map(one => one.name), ['Dawn']);
  await isKept(t, me, { look, name: 'Dawn' });
});

each('The companion is drawn anew in another window while somebody colors: what they colored is there, and what was there before, too', async (t, kind, whose) => {
  const TALL = ['.AAAAAAAAAA.', 'AAAAAAAAAAAA', 'AADAAAAAADAA', 'AADAAAAAADAA', 'AAAACCCCAAAA', 'AAAACCCCAAAA', 'AAAAAAAAAAAA', 'AAAAAAAAAAAA', '..BB....BB..', '..BB....BB..', '..BB....BB..', '..BB....BB..'];
  for (const [how, isUsed] of [['a little', true], ['a little', false], ['into another one', true], ['into another one', false]]) {
    const me = await begin(t, kind, { whose }), other = await me.w.open(), color = STARTER[5], dotted = STARTER[8];
    await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
    const kept = JSON.stringify(filesOf(me.w, whose).find(one => one.name === 'Sunset').colors);
    await me.make(); await me.part(color); await me.call('Mine'); await me.sent();
    const { skins } = structuredClone(JSON.parse(me.w.made().get(whose)).source);
    const source = how === 'a little' ? { ...twoColoredEyes(), skins } : { ...small(inLetters(TALL), { legs: marked([2, 8, 3, 11], [8, 8, 9, 11]), eyes: marked([2, 2, 2, 3], [9, 2, 9, 3]) }), skins };
    assert.equal((await over(other.drafts.use(whose, { design: designOf(source), source, name: 'Pebble' }))).refused, undefined);
    await settle();
    await me.dot(1, dotted);
    if (isUsed) await me.used(); else { await me.back(); await me.sent(); }
    const there = [...filesOf(me.w, whose), ...draftsOf(me.w, whose).map(({ name, source: { skin } }) => ({ ...skin, name: name ?? skin.name }))];
    const mine = there.filter(one => one.name === 'Mine').map(one => JSON.stringify(one));
    assert.ok(mine.some(one => one.includes(color) && one.includes(dotted)), `${how}, ${isUsed ? 'used' : 'left'}: what was colored is there, among ${JSON.stringify([there.map(one => one.name), me.words(), me.bar()])}`);
    assert.equal(JSON.stringify(filesOf(me.w, whose).find(one => one.name === 'Sunset')?.colors), kept, `${how}: the one from before`);
    const next = await again(t, me);
    assert.ok(next.names().includes('Mine') || next.line('Mine'), `${how}: it’s on the page after the next start`);
    await next.goOn('Mine');
    assert.ok(JSON.stringify(next.editor.now().skin).includes(color), `${how}: and opened it has that color`);
    await next.back();
    me.bystanders();
  }
}, { of: [ID] });

each('Everything is undone: a new one leaves nothing behind, and one that is kept has no unfinished changes', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), first = await has(me.window, whose, 'Sunset', STARTER[7]), look = keptIn(me, 'Sunset');
  await settle();
  const rests = () => me.lines().filter(({ keys }) => keys.some(key => /continue|discard/.test(key))).length;
  for (const isNew of [true, false]) {
    if (isNew) await me.make(); else await me.change('Sunset');
    await me.dot(1); await me.sent();
    assert.equal(draftsOf(me.w, whose).length, 1);
    for (let i = 0; i < 5 && !me.isOff('undo'); i++) { await me.press('undo'); await passes(100); }
    await me.back(); await me.sent();
    assert.deepEqual([me.words(), rests()], [[], 0]);
    if (isNew) assert.equal(draftsOf(me.w, whose).length, 0);
  }
  same(keptIn(me, 'Sunset'), look, 'the kept one');
  assert.equal(me.tiles().find(one => one.id === first)?.isUnfinished, false);
  const next = await isKept(t, me, { look, name: 'Sunset' });
  assert.equal(draftsOf(next.w, whose).length, 0, 'and nothing of it is left after the next start');
  me.bystanders();
});

// ---------- 3. every way out ----------
const hide = async () => { document.hidden = true; send(document, 'visibilitychange'); document.hidden = false; await settle(); };
// What somebody does. stays: the editor is still there afterwards. held: the button of the mouse can still be down then (Escape takes back what isn't finished).
const WAYS = {
  'Back': { go: me => me.press('back'), held: true },
  'Escape': { async go(me) { press(me.find('grid'), 'Escape'); await settle(); } },
  'another companion is chosen': { async go(me) { me.panel.choose(GHOST); await settle(); }, held: true },
  'the page about the app': { async go(me) { me.panel.openApp(); await settle(); }, held: true },
  'the page “Make your own”': { async go(me) { me.panel.openMake(); await settle(); }, held: true },
  'the menu is put away': { async go(me) { me.panel.hide(); await settle(); }, held: true },
  'the page is hidden, and that was the last of it': { go: hide, stays: true, held: true },
  'the window closes': { async go(me) { assert.equal(await me.finish(), null, 'nothing is lost'); }, stays: true, held: true },
};
for (const [way, { go, stays = false, held = false }] of Object.entries(WAYS)) {
  each(`Left with something colored — ${way}: a new one, changes to one that is there, and only a name are kept with their colors and names, and one can go on`, async (t, kind, whose) => {
    const me = await begin(t, kind, { whose }), first = await has(me.window, whose, 'Dusk', STARTER[7]), was = filesOf(me.w, whose).find(one => one.id === first);
    await settle();
    // Each of them right before leaving, so nothing has been sent by itself yet.
    const work = {
      async new() { await me.make(); await me.part(STARTER[9]); await me.call('Sunset'); await me.dot(1); if (held) { await me.dot(2, '#ffffff', { isHeld: true }); } },
      async changes() { await me.change('Dusk'); await me.dot(3); await me.dot(4); },
      async name() { await me.make(); await me.call('Only a name'); },
    };
    let now = me;
    for (const [what, does] of Object.entries(work)) {
      await does();
      await go(now);
      assert.equal(now.isOpen(), stays, what);
      assert.deepEqual(now.words(), [], `${what}: nothing is said`);
      // What was on the grid, with the stroke that was still held.
      const { skin, name } = now.told.at(-1), made = { look: lookOf(now.given.design, skin), name };
      if (what === 'new' && held) assert.ok(skin && JSON.stringify(skin).toLowerCase().includes('#ffffff'), 'the held stroke is in it');
      now = await isKept(t, now, made, what);
      Object.assign(me, now);
    }
    assert.deepEqual(filesOf(now.w, whose).find(one => one.id === first), was, 'the kept skin is as it was until “Use it”');
    now.bystanders();
  });
  each(`Left while nothing can be saved — ${way}: it’s said, with the name, and it’s kept as soon as it can be`, async (t, kind, whose) => {
    const me = await begin(t, kind, { whose });
    await me.make(); await me.dot(1); await me.call('Sunset');
    me.w.refuse.add('drafts.save');
    const made = me.now();
    let closing = null;
    if (way === 'the window closes') closing = await me.finish(); else await go(me);
    await passes(1000);
    assert.ok([...me.words(), closing ?? ''].some(one => one.includes('Sunset')) || (stays && me.words().length > 0), `it’s said: ${JSON.stringify([me.words(), closing])}`);
    assert.ok(me.window.skins.unsent().some(one => one.name === 'Sunset'), 'whoever closes the window can name it');
    me.w.refuse.clear();
    await passes(6000);
    assert.deepEqual(me.words(), []);
    if (me.isOpen()) await me.back();
    await isKept(t, me, made);
    me.bystanders();
  }, { hosts: ['app'] });
  each(`The last step couldn’t be saved, but it can be when somebody leaves — ${way}: it’s kept then, not only at the next try`, async (t, kind, whose) => {
    const me = await begin(t, kind, { whose });
    await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
    me.w.refuse.add('drafts.save');
    await me.dot(2); await me.sent();
    assert.notEqual(me.bar(), words('editor.kept'));
    me.w.refuse.clear();
    const made = me.now();
    await go(me);
    await passes(100);
    const [draft] = draftsOf(me.w, whose);
    same(lookOf(me.given.design, draft.source.skin), made.look, 'right after leaving');
    assert.deepEqual(me.words(), [], 'and nothing is said any more');
    await isKept(t, me, made);
    me.bystanders();
  });
}

each('The window closes while “Use it” is saving: it waits, and the skin is kept, with what was colored since beside it', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset');
  const made = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  await me.dot(2);
  const since = me.now();
  let isOver = false;
  const closing = me.panel.finish().then(value => { isOver = true; return value; });
  await passes(300);
  assert.ok(!isOver, 'the window waits');
  save.go();
  assert.equal(await over(closing), null);
  same(keptIn(me, 'Sunset'), made.look, 'what was used');
  await isKept(t, me, since);
  me.bystanders();
});

each('One after the other, a skin of this companion and one of another: each goes to its own', async (t, kind) => {
  const me = await begin(t, kind, { on: [BIT, GHOST] }), made = {};
  for (const [id, n] of [[BIT, 1], [GHOST, 2]]) { await me.page(id); await me.make(); await me.dot(n); await me.call(`For ${id}`); made[id] = me.now(); await me.back(); }
  let now = me;
  for (const id of [BIT, GHOST]) { await now.page(id); assert.deepEqual(now.lines().map(one => one.text.includes(`For ${id}`)), [true]); now = await isKept(t, now, made[id]); }
  me.bystanders();
}, { of: [BIT], hosts: ['app'] });

// ---------- 4. more colors than a skin can have ----------
// A skin with as many colors as there can be, on Bit: one more square in another color is too many.
const full = (it, design) => {
  for (const [i, [col, row]] of createFigures(design, 'my-000000000000').at('front', it.worn()).squares.filter(one => one.key === 'front').map(one => [one.col, one.row]).entries()) {
    it.paint('front', [[col, row]], `#${(0x200000 + i * 0x010203).toString(16)}`);
    if (it.result().problem === 'colors') { it.undo(); return; }
  }
  throw new Error('there is no end to its colors');
};
let mosaic = null;
async function overfull(me) {
  const { id, editor } = await over(me.window.skins.open(me.whose));
  if (!mosaic) { const it = openColoring(editor.design, { id, name: 'Mosaic' }); full(it, editor.design); mosaic = it.result(); }
  assert.equal((await over(me.window.skins.use(me.whose, id, { skin: { ...structuredClone(mosaic), id }, name: 'Mosaic' }))).refused, undefined);
  await settle();
  await me.change('Mosaic');
  const before = me.now();
  assert.ok(before.look);
  // Squares at the other end, in colors it doesn't have yet.
  for (let n = 1; me.now().look !== null; n++) { assert.ok(n < 9, 'at some time it’s too many'); await me.dot(squaresOf(me.given.design).length - n, STARTER[4 + n]); }
  return before;
}
each('With 64 colors a skin is kept and used; with one more the editor says that it isn’t kept, and what was kept before stays', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), before = await overfull(me);
  await me.sent();
  assert.equal(me.told.at(-1).why, 'colors');
  assert.notEqual(me.bar(), words('editor.kept'));
  assert.ok(me.isOff('use'));
  while (me.now().look === null) await me.press('undo');
  const now = me.now();
  await me.sent();
  assert.equal(me.bar(), '', 'as it was used, so nothing is unfinished');
  await me.back();
  assert.deepEqual(me.words(), [], 'nothing is lost, so nothing is said');
  await isKept(t, me, now);
  assert.ok(before.look);
  me.bystanders();
}, { of: [BIT] });
for (const [way, { go }] of Object.entries(WAYS)) each(`More than 64 colors — ${way}: the skin stays open until it can be kept`, async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await overfull(me);
  while (me.now().look === null) await me.press('undo');
  const kept = me.now();
  await me.sent();
  await me.press('redo'); await passes(100);
  assert.equal(me.now().look, null);
  if (way !== 'the window closes') await go(me);
  if (way === 'the menu is put away') me.panel.show();
  assert.ok(me.isOpen(), 'still open with the extra color');
  assert.equal(await me.finish(), words('made.skin.lostColors', { skin: 'Mosaic' }));
  assert.equal(me.find('use').getAttribute('title'), words('editor.skin.no.colors'));
  await me.press('use');
  assert.ok(me.isOpen() && !me.now().look);
  await me.press('undo');
  same(me.now().look, kept.look, 'Undo reaches the last skin that fits');
  await me.back();
  assert.equal(await me.finish(), null);
  await isKept(t, me, kept);
  me.bystanders();
}, { of: [BIT], hosts: ['app'] });

// ---------- 5. the companion goes ----------
const goes = async (me, other) => { const answer = await over(other.drafts.remove(ID)); assert.equal(answer.refused, undefined, JSON.stringify(answer.refused)); await settle(); return answer; };
each('The companion is deleted in another window while somebody colors a skin for it: the last stroke comes back with the companion', async (t, kind, whose) => {
  for (const [way, { go }] of Object.entries(WAYS)) {
    const me = await begin(t, kind, { whose }), other = await me.w.open();
    await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
    const [draft] = me.w.drafts().keys();
    const gone = await goes(me, other);
    assert.ok(me.isOpen(), 'the editor stays');
    await me.dot(2); await me.sent();
    const kept = me.now();
    assert.equal(me.bar(), words('editor.kept'));
    await go(me); await passes(300);
    assert.deepEqual(me.words(), [], way);
    if (way === 'the window closes') { me.up(); me.window.close(); }
    assert.equal((await over(other.drafts.restore(ID, gone.rev))).refused, undefined);
    await settle();
    assert.deepEqual([...me.w.drafts().keys()], [draft], way);
    await isKept(t, me, kept, way);
    me.bystanders();
  }
}, { of: [ID] });

each('The companion is deleted in another window and is back before somebody leaves: all of it is kept, and nothing is said', async (t, kind, whose) => {
  for (const [way, { go }] of Object.entries(WAYS)) {
    const me = await begin(t, kind, { whose }), other = await me.w.open();
    await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
    const gone = await goes(me, other);
    await me.dot(2); await me.sent();
    const made = me.now();
    assert.equal((await over(other.drafts.restore(ID, gone.rev))).refused, undefined);
    await settle();
    await go(me); await passes(500);
    assert.deepEqual(me.words(), [], way);
    await isKept(t, me, made, way);
    me.bystanders();
  }
}, { of: [ID] });

each('The companion is deleted in another window while “Use it” is saving: nothing goes without a word', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), other = await me.w.open();
  await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
  const kept = me.now(), save = holds(me, 'made.save');
  await me.use();
  await until(() => save.asked, 'it’s being saved');
  const gone = await goes(me, other);
  save.go();
  await passes(1000);
  assert.ok(me.words().length, 'it’s said');
  if (me.isOpen()) await me.press('back');
  assert.equal((await over(other.drafts.restore(ID, gone.rev))).refused, undefined);
  await settle();
  await isKept(t, me, kept);
  me.bystanders();
}, { of: [ID] });

// ---------- 6. answers in another order, twice, or too late ----------
// The skins of a window whose answers can be held: held.use = [] holds those of "use" from then on, and each stands in there as a function that gives it.
const slowly = held => skins => Object.assign(Object.create(skins), Object.fromEntries(['open', 'keep', 'use', 'wear', 'remove', 'restore', 'discard', 'undoDiscard'].map(name => [name, async (...args) => {
  const answer = await skins[name](...args);
  if (held[name]) await new Promise(give => held[name].push(give));
  return answer;
}])));
each('Two are opened one right after the other, and the first one’s answer comes last: the second one is open, and it stays open', async (t, kind, whose) => {
  const held = {}, me = await begin(t, kind, { whose, skins: slowly(held) });
  await has(me.window, whose, 'Dusk', STARTER[7]); await settle();
  await me.wear('Dusk');
  held.open = [];
  await me.press('skins:make');
  await me.does('change', 'Dusk');
  assert.equal(held.open.length, 2, 'both are asked for');
  held.open[1](); await settle(); await me.laid();
  await me.dot(1);
  held.open[0](); await settle();
  assert.equal(me.all('.companion-maker').length, 1);
  const made = me.now();
  assert.equal(made.name, 'Dusk');
  await me.back();
  await isKept(t, me, made);
  me.bystanders();
}, { hosts: ['app'] });

each('The editor comes late, and somebody has gone to another page: it doesn’t open there any more', async (t, kind, whose) => {
  const held = { open: [] }, me = await begin(t, kind, { whose, skins: slowly(held) });
  await me.press('skins:make');
  await me.page(GHOST);
  held.open[0](); await passes(200);
  assert.equal(me.isOpen(), false);
  assert.deepEqual(me.words(), []);
}, { hosts: ['app'] });

each('The answers to two steps come in the other order: the newest is what is kept, and what is said of it is true', async (t, kind, whose) => {
  const held = { keep: [] }, me = await begin(t, kind, { whose, skins: slowly(held) });
  await me.make(); await me.dot(1); await me.sent(); await me.dot(2); await me.call('Sunset'); await me.sent();
  assert.ok(held.keep.length >= 2);
  const made = me.now();
  for (const give of held.keep.splice(0).reverse()) { give(); await settle(); }
  held.keep = null;
  await me.sent();
  assert.equal(me.bar(), words('editor.kept'));
  await me.back();
  assert.deepEqual(me.words(), []);
  await isKept(t, me, made);
}, { hosts: ['app'] });

each('An older step is confirmed after a newer one was refused: “Draft kept” isn’t said', async (t, kind, whose) => {
  const held = { keep: [] }, me = await begin(t, kind, { whose, skins: slowly(held) });
  await me.make(); await me.dot(1); await me.sent();
  const [first] = held.keep.splice(0);
  held.keep = null;
  me.w.refuse.add('drafts.save');
  await me.dot(2); await me.call('Sunset'); await me.sent();
  const made = me.now();
  assert.notEqual(me.bar(), words('editor.kept'));
  first(); await passes(300);
  assert.notEqual(me.bar(), words('editor.kept'));
  assert.ok(me.words().length);
  await me.back();
  isSaid(me, 'Sunset');
  me.w.refuse.clear(); await passes(6000);
  await isKept(t, me, made);
}, { hosts: ['app'] });

each('“Use it” is pressed twice, and its answer comes after somebody left, or after the menu is gone: there is one skin, with these colors, worn', async (t, kind, whose) => {
  for (const leaves of [async () => {}, me => me.press('back'), async me => { me.panel.destroy(); await settle(); }]) {
    const held = { use: [] }, me = await begin(t, kind, { whose, skins: slowly(held) });
    await me.make(); await me.dot(1); await me.call('Sunset');
    const made = me.now();
    await me.ready();
    me.find('use').click(); me.find('use').click(); await settle();
    await until(() => held.use.length, 'it’s used');
    await leaves(me);
    for (const give of held.use.splice(0)) give();
    await passes(300);
    assert.equal(filesOf(me.w, whose).filter(one => one.name === 'Sunset').length, 1);
    assert.equal(me.wears(), filesOf(me.w, whose).find(one => one.name === 'Sunset').id);
    await isKept(t, me, made);
    me.bystanders();
  }
}, { hosts: ['app'] });

each('Everything is told twice: it’s said once, and there is one of each', async (t, kind, whose) => {
  const twice = skins => Object.assign(Object.create(skins), { on: fn => skins.on((...args) => { fn(...args); fn(...args); }) });
  const me = await begin(t, kind, { whose, skins: twice });
  await me.make(); await me.dot(1); await me.call('Sunset'); await me.sent();
  const other = await me.w.open();
  await begun(other, whose, 'Theirs', '#101010', me.given.id);
  await settle();
  await me.dot(2); await me.sent();
  const made = me.now();
  assert.equal(me.words().length, 1, JSON.stringify(me.words()));
  await me.used();
  assert.equal(me.tiles().filter(one => one.name === 'Sunset').length, 1);
  assert.equal(me.lines().filter(one => one.text.includes('Theirs')).length, 1);
  await isKept(t, me, made);
}, { hosts: ['app'] });

// ---------- 7. deleted, discarded, and back ----------
for (const by of ['mouse', 'keys']) each(`Deleted, and Undo (with the ${by}): it’s worn again, with its colors, its name and its unfinished changes`, async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.change('Sunset'); await me.dot(1); const changed = me.now(); await me.back();
  const id = me.wears();
  await me.does('delete', 'Sunset', { by });
  await passes(200);
  assert.deepEqual([me.names().includes('Sunset'), filesOf(me.w, whose).some(one => one.id === id), draftsOf(me.w, whose).length], [false, false, 0]);
  assert.ok(me.line('Sunset')?.text.includes(words('made.deleted', { name: 'Sunset' })), JSON.stringify(me.lines()));
  if (by === 'keys') assert.equal(me.focus(), me.key('undo', 'Sunset'), 'the keyboard is on Undo');
  await me.does('undo', 'Sunset', { by });
  await passes(200);
  const tile = me.tiles().find(one => one.name === 'Sunset');
  assert.deepEqual([tile?.id, tile?.isOn, tile?.isUnfinished, me.wears()], [id, true, true, id]);
  same(keptIn(me, 'Sunset'), look, 'the skin');
  await isKept(t, me, changed);
  me.bystanders();
});

each('Deleted, another one is put on, and Undo: it’s back, and the other one stays on', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Other', STARTER[8]); await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.does('delete', 'Sunset'); await passes(100);
  await me.wear('Other');
  // (The Undo may be over by then. It's under “Recently deleted” in any case.)
  if (me.key('undo', 'Sunset')) await me.does('undo', 'Sunset'); else await (await me.bin('Sunset'))[0].back();
  await passes(200);
  await me.page(whose);
  assert.deepEqual(me.tiles().filter(one => ['Other', 'Sunset'].includes(one.name)).map(one => [one.name, one.isOn]).sort(), [['Other', true], ['Sunset', false]]);
  await isKept(t, me, { look, name: 'Sunset' });
  me.bystanders();
});

each('Deleted, another one is put on, and it’s brought back after the next start: the other one stays on', async (t, kind, whose) => {
  let me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Other', STARTER[8]); await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  await me.does('delete', 'Sunset'); await passes(100);
  await me.wear('Other');
  me = await again(t, me);
  await (await me.bin('Sunset'))[0].back();
  await me.page(whose);
  assert.deepEqual(me.tiles().filter(one => ['Other', 'Sunset'].includes(one.name)).map(one => [one.name, one.isOn]).sort(), [['Other', true], ['Sunset', false]]);
  me.bystanders();
});

each('Deleted, and the ten seconds are over, also after the next start: it’s under “Recently deleted” with its name and its companion, and comes back from there with its changes', async (t, kind, whose) => {
  for (const isLater of [false, true]) {
    let me = await begin(t, kind, { whose });
    await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
    const look = keptIn(me, 'Sunset');
    await me.change('Sunset'); await me.dot(1); const changed = me.now(); await me.back();
    await me.does('delete', 'Sunset');
    await passes(11000);
    assert.equal(me.key('undo', 'Sunset'), null, 'its Undo is over');
    if (isLater) me = await again(t, me);
    const rows = await me.bin('Sunset');
    assert.equal(rows.length, 1, JSON.stringify(rows.map(one => one.text)));
    assert.ok(rows[0].text.includes(words('editor.skin.title', { name: NAMES[whose] })), rows[0].text);
    await rows[0].back();
    await me.page(whose);
    const tile = me.tiles().find(one => one.name === 'Sunset');
    assert.deepEqual([!!tile, tile?.isUnfinished], [true, true]);
    assert.equal(tile.isOn, true, 'it was still the chosen one');
    same(keptIn(me, 'Sunset'), look, 'the skin');
    await isKept(t, me, changed);
    assert.deepEqual((await me.bin('Sunset')).length, 0);
    me.bystanders();
  }
});

for (const isThere of [true, false]) each(isThere ? '“Bring back”, and somebody waits for it: its companion’s page opens, and the skin is there' : '“Bring back”, and somebody has gone to another page before it’s done: they stay where they are, and it’s said that it’s back', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose, on: [whose, GHOST] });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.does('delete', 'Sunset'); await passes(11000);
  const [row] = await me.bin('Sunset'), save = holds(me, /\.(save|restore)$/);
  await row.back();
  assert.ok(save.asked && !keptIn(me, 'Sunset'), 'it’s under way');
  if (!isThere) { await me.page(GHOST); me.find('skins:make').focus(); }
  save.go(); await passes(500);
  assert.ok(filesOf(me.w, whose).some(one => one.name === 'Sunset'), 'it’s back');
  if (isThere) assert.ok(me.names().includes('Sunset') && !me.names().includes('Mist'), JSON.stringify([me.names(), me.words()]));
  else { assert.deepEqual([me.names(), me.focus()], [['Mist'], 'skins:make']); isSaid(me, 'Sunset'); }
  me.whose = whose;
  await isKept(t, me, { look, name: 'Sunset' });
  me.bystanders();
});

each('Changed and deleted again after it was brought back: what comes back is what was deleted last', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  await me.does('delete', 'Sunset'); await me.does('undo', 'Sunset'); await passes(200);
  await me.change('Sunset'); await me.dot(1); const made = me.now(); await me.used();
  await me.does('delete', 'Sunset'); await passes(11000);
  const [row] = await me.bin('Sunset');
  await row.back();
  await isKept(t, me, made);
  me.bystanders();
});

each('Delete can’t be done: the row says so and nothing has changed, and later it works', async (t, kind, whose) => {
  for (const what of whose === ID ? ['made.save', 'drafts.remove'] : ['made.remove', 'drafts.remove']) {
    const me = await begin(t, kind, { whose });
    await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
    const look = keptIn(me, 'Sunset');
    await me.change('Sunset'); await me.dot(1); const made = me.now(); await me.back();
    me.w.refuse.add(what);
    await me.does('delete', 'Sunset'); await passes(200);
    const tile = me.tiles().find(one => one.name === 'Sunset');
    assert.deepEqual([tile?.isOn, tile?.isUnfinished], [true, true], `${what}: it’s still there and worn, with its changes: ${JSON.stringify([me.tiles(), me.lines(), me.words()])}`);
    assert.ok(/couldn’t|no room/.test(me.line('Sunset').text), me.line('Sunset').text);
    same(keptIn(me, 'Sunset'), look, what);
    me.w.refuse.clear();
    if (me.key('cancel', 'Sunset')) await me.does('cancel', 'Sunset');
    await me.does('delete', 'Sunset'); await passes(200);
    assert.equal(me.names().includes('Sunset'), false);
    await me.does('undo', 'Sunset'); await passes(200);
    await isKept(t, me, made);
    me.bystanders();
  }
});

each('Undo can’t be done: it’s offered again, and then it works', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.does('delete', 'Sunset'); await passes(100);
  for (const one of ['made.restore', 'made.save']) me.w.refuse.add(one);
  await me.does('undo', 'Sunset'); await passes(200);
  assert.equal(me.names().includes('Sunset'), false);
  assert.ok(me.key('undo'), `it’s offered again: ${JSON.stringify([me.lines(), me.words()])}`);
  assert.ok(/couldn’t/.test(me.lines().map(one => one.text).join()), 'and it says why');
  me.w.refuse.clear();
  await me.does('undo'); await passes(200);
  await isKept(t, me, { look, name: 'Sunset' });
  me.bystanders();
});

each('Delete goes wrong halfway, and the unfinished changes can’t be put back either: that is said, and with “Try again” they are there', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  await me.change('Sunset'); await me.dot(1); const made = me.now(); await me.back();
  const { hook } = me.window;
  let isOut = false;
  // The unfinished changes go first; from then on this window can write nothing.
  me.window.hook = (go, name, ...more) => { if (isOut && /\.(save|restore|remove)$/.test(name)) throw refusal('write-failed'); if (name === 'drafts.remove') isOut = true; return hook(go, name, ...more); };
  await me.does('delete', 'Sunset'); await passes(500);
  me.window.hook = hook;
  const row = me.line('Sunset');
  assert.ok(row && /couldn’t/.test(row.text), JSON.stringify([me.lines(), me.tiles(), me.words()]));
  if (draftsOf(me.w, whose).length === 0 && filesOf(me.w, whose).some(one => one.name === 'Sunset')) {
    const again = me.all('.page .draft button').find(el => el.textContent.includes('Try again'));
    assert.ok(again, `there is “Try again” among: ${JSON.stringify(me.lines())}`);
    again.click(); await passes(500);
  }
  await isKept(t, me, made);
  me.bystanders();
});

each('Twelve skins, one is deleted, another window makes one more, and Undo: that is said, nothing is lost, and with one less it comes back', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  for (let n = 1; n < 12; n++) await has(me.window, whose, `Skin ${n}.`, STARTER[n]);
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset'), other = await me.w.open();
  await me.does('delete', 'Sunset'); await passes(100);
  await has(other, whose, 'Another', STARTER[3]); await settle();
  await me.does('undo', 'Sunset'); await passes(300);
  assert.equal(filesOf(me.w, whose).length, 12);
  assert.ok(me.lines().some(({ text }) => text.includes(words('made.skin.no.too-many', { name: 'Pebble', n: 12 }))), JSON.stringify([me.lines(), me.words()]));
  await me.wear('Skin 1.');
  await me.does('delete', 'Skin 1.'); await passes(11000);
  const [row] = await me.bin('Sunset');
  assert.ok(row, 'it’s under “Recently deleted”');
  await row.back();
  await isKept(t, me, { look, name: 'Sunset' });
}, { of: [ID] });

each('There is no room to keep a deleted one: it asks, Cancel leaves everything, and for good it goes, alone', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Other', STARTER[8]); await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset'), others = keptIn(me, 'Other');
  const { hook } = me.window;
  me.window.hook = (go, name, [id], ...more) => { if (name === 'made.save' && id !== ID) throw refusal('too-many'); return hook(go, name, [id], ...more); };
  await me.does('delete', 'Sunset'); await passes(200);
  assert.ok(me.line('Sunset').text.includes(words('made.skin.forGood.ask', { name: 'Sunset' })), JSON.stringify(me.lines()));
  same(keptIn(me, 'Sunset'), look, 'nothing is gone yet');
  await me.does('cancel', 'Sunset'); await passes(100);
  assert.equal(me.tiles().find(one => one.name === 'Sunset')?.isOn, true);
  same(keptIn(me, 'Sunset'), look, 'nothing is gone after Cancel');
  await me.does('delete', 'Sunset'); await passes(200);
  await me.does('forgood', 'Sunset'); await passes(200);
  assert.deepEqual([me.names(), me.key('undo', 'Sunset')], [['Other'], null]);
  same(keptIn(me, 'Other'), others, 'the other one');
  assert.equal((await me.bin('Sunset')).length, 0);
  await isKept(t, me, { look: others, name: 'Other' });
  me.bystanders();
}, { of: [ID] });

each('An unfinished one is discarded: Undo brings it back, and so does “Recently deleted” when the ten seconds are over', async (t, kind, whose) => {
  let me = await begin(t, kind, { whose });
  await me.make(); await me.dot(1); await me.call('Sunset');
  const made = me.now();
  await me.back();
  await me.does('discard', 'Sunset'); await passes(100);
  assert.deepEqual([me.key('continue', 'Sunset'), draftsOf(me.w, whose).length], [null, 0]);
  await me.does('undo', 'Sunset'); await passes(200);
  me = await isKept(t, me, made, 'after Undo');
  await me.does('discard', 'Sunset'); await passes(11000);
  assert.equal(me.key('undo', 'Sunset'), null);
  const [row] = await me.bin('Sunset');
  assert.ok(row?.text.includes(words('made.unfinished')), row?.text);
  await row.back();
  await me.page(whose);
  await isKept(t, me, made, 'from “Recently deleted”');
  me.bystanders();
});

each('Unfinished changes are discarded: the skin stays as it is and worn, and Undo brings the changes back', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.change('Sunset'); await me.dot(1);
  const made = me.now();
  await me.back();
  await me.does('discard', 'Sunset'); await passes(100);
  const tile = me.tiles().find(one => one.name === 'Sunset');
  assert.deepEqual([tile?.isOn, tile?.isUnfinished], [true, false]);
  same(keptIn(me, 'Sunset'), look, 'the skin');
  await me.does('undo'); await passes(200);
  assert.equal(me.tiles().find(one => one.name === 'Sunset')?.isUnfinished, true);
  same(keptIn(me, 'Sunset'), look, 'the skin');
  await isKept(t, me, made);
  me.bystanders();
});

each('Discard can’t be done, or another window has changed it since: it’s said in its row, and nothing is taken away', async (t, kind, whose) => {
  for (const why of ['refused', 'changed']) {
    const me = await begin(t, kind, { whose });
    await me.make(); await me.dot(1); await me.call('Sunset');
    let made = me.now();
    const { id } = me.given;
    await me.back();
    if (why === 'refused') me.w.refuse.add('drafts.remove');
    else { const other = await me.w.open(); await begun(other, whose, 'Sunset', '#101010', id); await settle(); made = { look: lookOf(baseOf(me), draftsOf(me.w, whose)[0].source.skin), name: 'Sunset' }; }
    await me.does('discard', 'Sunset'); await passes(200);
    if (draftsOf(me.w, whose).length) assert.ok(/couldn’t|changed/.test(me.line('Sunset').text), me.line('Sunset').text);
    else { assert.equal(why, 'changed'); await me.does('undo', 'Sunset'); await passes(200); }   // (it was shown with those changes: then it’s those that go, and come back)
    me.w.refuse.clear();
    await isKept(t, me, made, why);
    me.bystanders();
  }
});

each('Delete, Discard and Undo are pressed twice: once is what is done', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  await me.change('Sunset'); await me.dot(1); const made = me.now(); await me.back();
  const twice = async what => { const el = me.find(me.key(what, 'Sunset') ?? me.key(what)); el.click(); el.click(); await passes(200); };
  await twice('delete'); assert.equal(me.names().includes('Sunset'), false);
  await twice('undo'); assert.equal(me.tiles().filter(one => one.name === 'Sunset').length, 1);
  await twice('discard'); assert.equal(me.tiles().find(one => one.name === 'Sunset')?.isUnfinished, false);
  await twice('undo');
  assert.deepEqual([me.tiles().filter(one => one.name === 'Sunset').length, me.lines().length], [1, 1], JSON.stringify(me.lines()));
  await isKept(t, me, made);
  me.bystanders();
});

each('A companion somebody made is deleted itself: its deleted skins wait for it without a button meanwhile, and can be brought back when it’s back', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  await has(me.window, whose, 'Sunset', STARTER[7]); await settle();
  const look = keptIn(me, 'Sunset');
  await me.make(); await me.dot(1); await me.call('Half'); const half = me.now(); await me.back();
  await me.does('discard', 'Half'); await passes(100);
  await me.does('delete', 'Sunset'); await passes(11000);
  const gone = await goes(me, me.window);
  const waiting = await me.bin(words('editor.skin.title', { name: 'Pebble' }));
  assert.deepEqual(waiting.map(({ name, text, canBeBack }) => [name, text.includes(words('made.bin.first', { name: 'Pebble' })), canBeBack]).sort(), [['Half', true, false], ['Sunset', true, false]]);
  assert.equal((await over(me.window.drafts.restore(ID, gone.rev))).refused, undefined); await settle();
  for (const name of ['Sunset', 'Half']) { const [row] = await me.bin(name); assert.ok(row, name); await row.back(); }
  await me.page(whose);
  const next = await isKept(t, me, { look, name: 'Sunset' });
  await isKept(t, next, half);
}, { of: [ID] });

// ---------- 8. as many as there can be ----------
// Skins for Bit's neighbor, or for this companion, up to that many in all.
async function filled(me, many) {
  const from = filesOf(me.w, GHOST)[0];
  for (let n = me.w.made().size; n < many; n++) { const id = `my-${String(5000 + n).padStart(12, '0')}`; await me.window.host.save(id, JSON.stringify({ format: 'companion-skin', version: 1, for: GHOST, skin: { ...from, id } }), 0); }
  await settle();
}
each('There are as many skins as there can be: the button is off and says why, no press opens anything, and with one less it’s on again', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose });
  if (whose === ID) for (let n = 0; n < 11; n++) await has(me.window, ID, `No ${n}`, STARTER[n % STARTER.length]);
  else await filled(me, 99);
  await me.page(GHOST); await me.page(whose);
  assert.equal(me.isOff('skins:make'), false, 'one more has its place');
  await me.make(); await me.dot(1); await me.call('Sunset'); const made = me.now(); await me.used();
  const reason = whose === ID ? words('made.skin.no.too-many', { name: 'Pebble', n: 12 }) : words('made.take.no.too-many-skins');
  assert.ok(me.isOff('skins:make'));
  assert.equal(me.find('skins:make').getAttribute('title'), reason);
  for (const by of ['mouse', 'keys']) { await me.press('skins:make', { by }); await passes(100); assert.equal(me.isOpen(), false); }
  // One that is there can be changed all the same.
  await me.change('Sunset'); await me.dot(2); const changed = me.now(); await me.used();
  same(keptIn(me, 'Sunset'), changed.look, 'changed');
  assert.ok(made.look !== changed.look);
  await me.does('delete', 'Sunset'); await passes(200);
  assert.equal(me.isOff('skins:make'), false);
  me.bystanders();
});

each('50 unfinished ones: the 50th is kept, of the 51st it’s said that it isn’t, with its name, and when another one goes it’s kept', async (t, kind, whose) => {
  const me = await begin(t, kind, { whose }), [mist] = filesOf(me.w, GHOST);
  for (let n = 0; n < 49; n++) { const id = `my-${String(7000 + n).padStart(12, '0')}`; await me.window.host.drafts.save(id, JSON.stringify({ format: 'companion-draft', version: 1, name: `Half ${n}`, was: null, source: { plan: 'skin', by: 1, for: GHOST, id, skin: { ...mist, id, name: `Half ${n}` } } }), 0); }
  await settle();
  assert.equal(draftsOf(me.w, GHOST).length, 49);
  await me.make(); await me.dot(1); await me.call('The fiftieth'); await me.sent();
  assert.deepEqual([me.words(), me.bar()], [[], words('editor.kept')]);
  const first = me.now();
  await me.back();
  await me.make(); await me.dot(2); await me.call('One more'); await me.sent();
  const made = me.now();
  assert.notEqual(me.bar(), words('editor.kept'));
  isSaid(me, words('made.draft.no.too-many'));
  await me.back();
  isSaid(me, 'One more');
  await me.does('discard', 'The fiftieth');
  await passes(6000);
  assert.deepEqual(me.words(), []);
  const next = await isKept(t, me, made);
  const [row] = await next.bin('The fiftieth');
  assert.ok(row && first.look, 'and the discarded one can still be brought back');
  me.bystanders();
}, { hosts: ['preview'] });

each('A companion from a newer version of the app: its skins can be put on, and the button is off and says why', async (t, kind) => {
  const w = world(kind), first = await w.open();
  await put(first, small());
  await has(first, ID, 'Sunset', STARTER[7]); await settle();
  const text = JSON.stringify({ ...JSON.parse(w.made().get(ID)), later: { more: 1 } });
  w.made().set(ID, text);
  const window = await w.restart(), me = await sit(t, w, window, { whose: ID });
  assert.deepEqual(me.names(), ['Sunset']);
  assert.equal(me.isOff('skins:make'), true);
  assert.equal(me.find('skins:make').getAttribute('title'), words('made.no.newer'));
  await me.press('skins:make'); await passes(300);
  assert.equal(me.isOpen(), false);
  await me.wear('Sunset');
  assert.equal(me.tiles()[0].isOn, true);
  assert.deepEqual(['change', 'delete'].map(what => me.key(what)), [null, null]);
  assert.equal(w.made().get(ID), text, 'its file is as it was');
}, { of: [ID], hosts: ['app'] });

// ---------- 9. steps by chance ----------
// Somebody does whatever there is to do, a few hundred times. What has to be there is written down in the simplest way: for each of their
// skins its colors and its name, kept, unfinished or thrown away. After every step all of it has to be found, with these colors.
const RUNS = Number(process.env.WAY_RUNS) || 12, SEED = Number(process.env.WAY_SEED) || 0, STEPS = 40;
async function byChance(t, seed) {
  const random = randomFrom(seedOf(`skins way ${seed}`)), one = list => list[Math.floor(random() * list.length)], chance = p => random() < p;
  const kind = HOSTS[seed % 2], whose = [BIT, ID][Math.floor(seed / 2) % 2], trail = [];
  let me = await begin(t, kind, { whose }), worn = null, names = 0;
  const kept = new Map(), halves = new Map(), thrown = [], dropped = new Map();      // name -> look, what was thrown away: { name, look, half }, and changes that were discarded: name -> looks
  const fails = (what, error) => { throw new Error(`run ${seed} (${kind}, ${whose === ID ? 'one somebody made' : 'one of ours'}): ${what}\n  ${trail.join('\n  ')}${error ? `\n${error.stack}` : ''}`); };
  // (Changes discarded less than a minute before their skin was deleted can come back with it: maker/README.md, known limits. No minute goes by here.)
  const alsoBack = name => { const half = looks().halves.get(name); if (!halves.has(name) && dropped.get(name)?.includes(half)) halves.set(name, half); };
  const nameOf = n => `Skin ${String(n).padStart(2, '0')}`;     // (none is in another one's)
  const looks = () => { const base = baseOf(me), of = skin => lookOf(base, skin); return { kept: new Map(filesOf(me.w, whose).filter(one => !['Fern'].includes(one.name)).map(one => [one.name, of(one)])), halves: new Map(draftsOf(me.w, whose).map(({ name, source }) => [name ?? source.skin.name, of(source.skin)])) }; };
  // All that must be there now. open: the one that is being colored.
  async function holdsTrue() {
    const now = looks();
    for (const [name, look] of kept) if (now.kept.get(name) !== look) fails(`${name} is ${now.kept.has(name) ? 'another one' : 'gone'}`);
    for (const [name, look] of halves) if (now.halves.get(name) !== look) fails(`what is unfinished of ${name} is ${now.halves.has(name) ? 'something else' : 'gone'}`);
    for (const name of now.kept.keys()) if (!kept.has(name)) fails(`${name} is there again`);
    for (const [name, look] of now.halves) if (!halves.has(name) && look !== kept.get(name)) fails(`something unfinished of ${name} is there again`);   // (One that looks like the kept one can still be there: nobody loses anything by it.)
    me.bystanders();
    if (me.words().length) fails(`it says ${JSON.stringify(me.words())}`);
    if (me.isOpen()) return;
    const on = me.tiles().filter(tile => tile.isOn).map(tile => tile.name);
    if (me.whose === whose && (on[0] ?? null) !== (kept.has(worn) ? worn : null)) fails(`${on[0] ?? 'nothing of one’s own'} is on, and not ${worn}`);
    if (me.whose === whose) for (const tile of me.tiles()) if (tile.name !== 'Fern' && tile.isUnfinished !== halves.has(tile.name) && now.halves.get(tile.name) !== kept.get(tile.name)) fails(`the page says ${tile.name} has ${tile.isUnfinished ? '' : 'no '}unfinished changes`);
  }
  const color = async () => { for (let n = 1 + Math.floor(random() * 3); n; n--) if (chance(0.8)) await me.dot(Math.floor(random() * 40), one(STARTER)).catch(() => {}); else await me.part(one(STARTER)).catch(() => {}); };
  async function visit(name, isNew) {
    if (isNew) await me.make(); else await me.goOn(name);
    if (!isNew) { if (kept.has(name)) worn = name; const was = halves.get(name) ?? kept.get(name), now = me.now(); if (now.look !== was || now.name !== name) fails(`${name} opens as something else`); }
    if (isNew) await me.call(name);
    // Now and then nothing can be saved for a moment: while somebody colors, or at “Use it”.
    const start = me.now(), isRough = chance(0.2);
    if (isRough) me.w.refuse.add('drafts.save');
    await color();
    if (isRough) { await passes(1000); me.w.refuse.clear(); }
    const made = me.now(), isUsed = chance(0.45), way = one(Object.keys(WAYS)), no = isUsed && chance(0.25) ? one(['made.save', 'drafts.save', 'settings.save']) : null;
    trail.push(`${isNew ? 'a new one' : 'on with'} ${name}${isRough ? ' (drafts.save refused meanwhile)' : ''}, ${isUsed ? `used${no ? ` (${no} refused at first)` : ''}` : `left: ${way}`}`);
    if (isUsed) {
      if (no) { me.w.refuse.add(no); await me.used(); me.w.refuse.clear(); }
      if (!no || me.isOpen()) await me.used();
      if (me.isOpen()) fails(`${name} couldn’t be used`);
      kept.set(name, made.look); halves.delete(name); worn = name;
      return;
    }
    await WAYS[way].go(me);
    if (made.look !== start.look || isNew) halves.set(name, made.look);
    if (halves.get(name) === kept.get(name)) halves.delete(name);
    if (WAYS[way].stays) await start_again(); else if (me.isOpen()) fails('the editor is still open');
    me.panel.show?.();
    if (!WAYS[way].stays) await me.page(whose);
  }
  async function start_again() { me = await again(t, me); }
  const steps = {
    new: () => visit(nameOf(++names), true),
    on: async () => { const all = [...new Set([...kept.keys(), ...halves.keys()])]; if (all.length) await visit(one(all), false); },
    wear: async () => { const all = [...kept.keys()]; if (all.length) { worn = one(all); trail.push(`${worn} is put on`); await me.wear(worn); } },
    delete: async () => {
      if (!kept.has(worn)) return;
      const name = worn, was = { name, look: kept.get(name), half: halves.get(name) };
      await me.does('delete', name); await passes(100);
      kept.delete(name); halves.delete(name);
      trail.push(`${name} is deleted`);
      if (chance(0.4)) { await me.does('undo', name); await passes(200); kept.set(name, was.look); if (was.half) halves.set(name, was.half); alsoBack(name); trail.push('and Undo'); } else { thrown.push(was); await passes(11000); }
    },
    discard: async () => {
      const all = [...halves.keys()].filter(name => !kept.has(name) || name === worn);
      if (!all.length) return;
      const name = one(all), half = halves.get(name);
      await me.does('discard', name); await passes(100);
      halves.delete(name);
      trail.push(`the unfinished ${name} is discarded`);
      if (chance(0.4)) { const key = me.key('undo', name) ?? me.key('undo'); await me.press(key); await passes(200); halves.set(name, half); trail.push('and Undo'); } else { if (kept.has(name)) dropped.set(name, [...dropped.get(name) ?? [], half]); else thrown.push({ name, half }); await passes(11000); }
    },
    back: async () => {
      const all = thrown.filter(({ name }) => !kept.has(name) && !halves.has(name) && thrown.findLast(other => other.name === name));
      if (!all.length) return;
      const { name } = one(all), was = thrown.findLast(other => other.name === name), rows = await me.bin(name), row = rows.find(other => other.name === name);
      if (!row) fails(`${name} isn’t under “Recently deleted”`);
      await row.back(); await passes(200);
      thrown.splice(thrown.indexOf(was), 1);
      if (was.look) kept.set(name, was.look);
      if (was.half) halves.set(name, was.half);
      alsoBack(name);
      trail.push(`${name} is brought back`);
      await me.page(whose);
    },
    // Another window, where somebody begins one or makes one.
    other: async () => {
      if (kept.size + halves.size > 7) return;
      const name = nameOf(++names), window = await me.w.open(), isUsed = chance(0.5);
      trail.push(`${name} is ${isUsed ? 'made' : 'begun'} in another window`);
      if (isUsed) await has(window, whose, name, one(STARTER)); else await begun(window, whose, name, one(STARTER));
      await settle(); window.close(); await passes(100);
      const now = looks();
      if (isUsed) { kept.set(name, now.kept.get(name)); if (kind === 'preview') worn = name; } else halves.set(name, now.halves.get(name));
    },
    window: async () => { trail.push('the window closes and opens'); if (await me.finish() !== null) fails('it says that something is lost'); await start_again(); },
  };
  for (let i = 0; i < STEPS; i++) {
    const step = one(['new', 'on', 'on', 'on', 'wear', 'delete', 'discard', 'back', 'other', 'window']);
    if (step === 'new' && kept.size + halves.size > 7) continue;
    try { await steps[step](); } catch (error) { if (error.message.startsWith('run ')) throw error; fails(`“${step}” went wrong: ${error.message}`, error); }
    await holdsTrue();
  }
  // At the end each of those that were thrown away can still be brought back.
  const rows = (await me.bin()).map(row => row.name);
  for (const { name } of thrown) if (!kept.has(name) && !halves.has(name) && !rows.includes(name)) fails(`${name} can’t be brought back any more`);
}
test(`${RUNS} times somebody does what comes to mind, from number ${SEED}: everything they made is there after each step, with its colors and its name`, async t => {
  for (let seed = SEED; seed < SEED + RUNS; seed++) await byChance(t, seed);
}, { timeout: 600000 });
