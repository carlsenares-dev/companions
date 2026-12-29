// What counts as begun: somebody opens an editor, takes a template, looks at it and goes away again, and nothing is left of that. From the
// first thing they change on, everything is kept, whichever way they leave, until they have taken it back themselves. The same for an animation of
// one of ours, for one inside a companion of one's own, and for a hat. Told from the buttons of the menu and what lies on the disk
// afterwards, on both hosts. How it's built stands nowhere in here.
//   node --test tools/editor-begun-outside.test.mjs                      BEGUN_RUNS=600 BEGUN_SEED=0: so many visits by chance, from this one on
//                                                                       BEGUN_ALL=1: every way out on both hosts, not each second one on each
import { on, openPage, press, send, type } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { isDeepStrictEqual as alike } from 'node:util';
import { quietly, world } from './lib/skin-hosts.mjs';

// ---------- a page on which the menu and its editors can be opened ----------
class Watcher { observe() {} unobserve() {} disconnect() {} }
const PLACE = { width: 800, height: 600 };                    // (where the grid is laid out: it asks for the room it has)
class SizeWatcher extends Watcher {
  constructor(does) { super(); this.does = does; }
  observe(target) { setTimeout(() => this.does?.([{ target, contentRect: { left: 0, top: 0, ...PLACE } }], this)); }
  disconnect() { this.does = null; }
}
const { prototype } = document.createElement('div').constructor, { focus, getBoundingClientRect, querySelectorAll } = prototype;
Object.defineProperties(prototype, Object.getOwnPropertyDescriptors({ clientWidth: PLACE.width, clientHeight: PLACE.height, offsetWidth: PLACE.width, offsetHeight: PLACE.height,
  get disabled() { return this.hasAttribute('disabled'); }, set disabled(is) { if (is) this.setAttribute('disabled', ''); else this.removeAttribute('disabled'); },
  querySelectorAll(selector) { return selector === '*' ? [...this.inside()] : querySelectorAll.call(this, selector); },
  getBoundingClientRect() {
    const [left, top, width, height] = ['left', 'top', 'width', 'height'].map(side => parseFloat(this.style[side]));
    return width ? { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top } : getBoundingClientRect.call(this);
  },
  // (Who goes on to something else has left what they were at, as in a browser: a field says that what is in it has changed.)
  focus() {
    const was = document.activeElement;
    if (was === this || !this.isConnected) return;
    if (was?.isConnected && was !== document.body) { if (was.value !== undefined && was.typedIn !== undefined && was.typedIn !== was.value) send(was, 'change'); was.typedIn = undefined; send(was, 'blur', { bubbles: false }); send(was, 'focusout', { relatedTarget: this }); }
    focus.call(this);
    if (this.value !== undefined) this.typedIn = this.value;
  } }));
Object.assign(globalThis, { IntersectionObserver: Watcher, ResizeObserver: SizeWatcher, location: { origin: 'https://app.test' }, cancelAnimationFrame: id => clearTimeout(id),
  getComputedStyle: () => ({ direction: 'ltr', colorScheme: 'light', getPropertyValue: () => '' }),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener() {}, removeEventListener() {} });

const { loadAbilities } = await import('../engine/abilities.js'), { actionsFor, attackMoves } = await import('../engine/catalog.js'), { makeCompanion } = await import('../engine/companion.js'), { applySettings } = await import('../engine/settings.js');
const { readDraft, readKept, writeDraft, writeMade } = await import('../engine/made-file.js'), { STRINGS } = await import('../ui/strings.js');
const { createDrawingMenu } = await import('../ui/drawing.js'), { createHatsMenu } = await import('../ui/hats-menu.js'), { createOwnMoves } = await import('../ui/menu/own-moves.js'), { createUndo } = await import('../ui/undo.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js'), { createPlace } = await import('../ui/menu/place.js'), { draw, h } = await import('../ui/menu/tree.js');
const { looks } = await import('../ui/menu/pages/looks.js'), { moves } = await import('../ui/menu/pages/moves.js');
const { createEditor } = await import('../maker/editor/editor.js'), { createHatEditor } = await import('../maker/editor/hat-editor.js'), { createPlayEditor } = await import('../maker/editor/play-editor.js');
const { checkDesign } = await import('../maker/stage-check.js'), { build } = await import('../maker/plans/free.js');
const { allNamed, drawing, marked } = await import('./lib/drawn-sources.mjs'), { randomFrom, seedOf } = await import('../preview/gallery/random.js');

const words = (name, vars = {}) => { const all = STRINGS[`editor.${name}`]; return (typeof all === 'object' ? all[vars.n === 1 ? 'one' : 'other'] : all).replace(/\{(\w+)\}/g, (_, at) => vars[at]); };
const PINK = '#ff8fb8', GREEN = '#2f9e5b', TEAL = '#27b8a9', BROWN = '#8b5a2b';     // (all of them in the row of colors, and in no template)

// The clock goes only when somebody waits, and then at once.
mock.timers.enable({ apis: ['setTimeout'] });
const turn = () => new Promise(done => setImmediate(done));
async function pause(ms = 40) { const step = ms < 500 ? 10 : 50; for (let gone = 0; gone < ms; gone += step) { await turn(); mock.timers.tick(step); } await turn(); await turn(); }
async function until(done, what, most = 6000) { for (let gone = 0; gone < most; gone += 10) { if (done()) return; await turn(); mock.timers.tick(10); } throw new Error(`never: ${typeof what === 'function' ? what() : what}`); }
async function finished(promise, what) { let over = false, value, threw; promise.then(one => { over = true; value = one; }, error => { over = true; threw = error; }); await until(() => over, what); if (threw) throw threw; return value; }

// ---------- a window with the menu in it ----------
const OURS = 'bit', MINE = 'my-000000000001';                  // (one of our companions, and one somebody made)
const ROWS = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BBBBBB..', '..DD..DD..', '..DD..DD..'];
const SOURCE = allNamed(drawing(ROWS, { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]) }));

async function menuIn(window, { page = openPage(), tab = 'moves' } = {}) {
  const { runtime, made, drafts, animations, hats } = window, container = document.createElement('div'), tree = document.createElement('div'), editing = document.createElement('div'), told = [], used = [];
  await finished(Promise.all([animations.ready, hats.ready]), 'what is kept is there');
  page.body.append(container); container.append(tree, editing);
  let isOver = false, isQueued = false, laid = [], editor = null;
  const bodies = new Map(), all = new Proxy(runtime.inspect.all, { get(from, id) {
    if (!from[id]) return undefined;
    const { design } = from[id], had = bodies.get(id), me = had?.design === design ? had : makeCompanion(design, 1);
    bodies.set(id, me);
    applySettings(me, runtime.getCompanion(id));
    return me;
  } });
  await finished(loadAbilities(Object.values(runtime.inspect.all).map(({ design }) => design)), 'what they can do');
  const keysOf = ({ design }) => ['near', 'nap', 'pests:bug', ...[...actionsFor(design), ...attackMoves(design)].map(({ id }) => id)];
  const seen = { ...runtime, inspect: { ...runtime.inspect, all }, isReady: id => !!runtime.inspect.all[id], showMe: { list: id => keysOf(all[id]).map(key => ({ key })) }, getOptions: () => ({ companions: [OURS], events: {}, activity: 'normal' }) };
  const queue = () => { if (!isQueued) { isQueued = true; queueMicrotask(() => { isQueued = false; if (!isOver) render(); }); } };
  const undo = createUndo({ container, redraw: queue }), history = createHistory(), place = createPlace(), around = { ownMoves: null, ownHats: null, onScreen: () => ({ on: true }) };
  const does = { place, runtime: seen, around, host: { rows: () => [] }, has: {}, look: { moves: 'tiles', dots: 'dots' }, lives: true, redraw: queue, say() {}, lay: one => laid.push(one), reveal() {}, lost: queue, goTo: queue, along() {}, tryOn() {}, tryColor() {},
    fold(key, open) { place.fold(key, open); queue(); }, pop(key) { place.pop = key; render(); }, cannotShow: () => false, isPlaying: () => false, play: async () => ({ played: true, reason: null, inPicture: true }), room: () => Infinity, isWide: () => true, canUndoOf: () => false,
    set(id, partial) { runtime.setCompanion(id, partial); queue(); } };
  Object.assign(does, createChanges({ runtime: seen, around, everyone: null, history, say() {}, redraw: queue }));
  function render() {
    laid = [];
    if (visits.isOpen || !all[place.id]) return;
    draw(tree, [h('div', { key: 'page' }, tab === 'moves' ? moves(place, does) : looks(place, does)), laid], { facts: [], isHeld: () => false, isTypedIn: () => false, isInUse: () => false });
  }
  const show = id => { place.go('one', { id, ...(tab === 'moves' ? { tab } : { looks: tab }) }); queue(); };
  const shared = { made, runtime: seen, undo, redraw: queue, focus: queue, deletedChanged() {}, did: change => (tab === 'moves' ? does.did(change) : history.add(change)) };
  const opens = create => (el, given) => (editor = create(el, { ...given, onChange(...its) { told.push(its); return given.onChange(...its); }, onDone(...its) { used.push(its); return given.onDone(...its); } }));
  const menu = createDrawingMenu({ ...shared, drafts, show, settled: async () => {}, tellScreen() {}, isOurs: () => true, check: checkDesign, build, open: opens(createEditor),
    opened(el) { undo.clear(); around.ownMoves.left(); editing.append(el); }, closed(el) { el.remove(); render(); } }), { visits } = menu;
  around.ownMoves = createOwnMoves({ ...shared, animations, visits, check: checkDesign, show, sees: id => place.id === id && !visits.isOpen, download() {}, open: opens(createPlayEditor) });
  around.ownHats = createHatsMenu({ ...shared, hats, show, visits, check: checkDesign, sees: () => !visits.isOpen, open: opens(createHatEditor) });
  show(OURS); render();
  const isSeen = el => { for (let up = el; up?.nodeType === 1; up = up.parentNode) if (up.hidden || up.style.display === 'none') return false; return true; };
  const buttons = () => container.querySelectorAll('button').filter(isSeen), named = () => [...container.inside()].filter(el => el.dataset?.focus), find = key => named().findLast(el => el.dataset.focus === key && isSeen(el)) ?? null;   // (what an editor has comes after the page behind it)
  const me = {
    draws: () => { if (!isOver) render(); },
    window, page, menu, visits, history, told, used, find, isOpen: () => visits.isOpen, get editor() { return editor; },
    keys: () => named().filter(isSeen).map(el => el.dataset.focus),
    off: key => !find(key) || find(key).disabled === true || find(key).getAttribute('aria-disabled') === 'true',
    press(el, what) {
      if (!el) throw new Error(`There is no ${what} among: ${[...me.keys().filter(key => !/^(show|does|color):/.test(key)), ...buttons().filter(el => !el.dataset.focus).map(el => `“${el.textContent.trim() || el.getAttribute('aria-label')}”`)].join(' ')}`);
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') throw new Error(`${what} can’t be pressed: ${el.title ?? ''} ${el.getAttribute('title') ?? ''}`);
      send(el, 'pointerdown', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }); el.focus(); send(el, 'pointerup', { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 0 });
      el.click();
    },
    click(key) { me.press(find(key), key); },
    // A button by what stands on it, or by what a screen reader says.
    named: text => buttons().findLast(el => [el.textContent.trim(), el.querySelector('b')?.textContent.trim(), el.getAttribute('aria-label'), el.getAttribute('title'), el.title].includes(text)) ?? null,
    clickOn(text) { me.press(me.named(text), `“${text}”`); },
    says: () => { const out = []; (function read(el) { if (!isSeen(el) || el.tag === 'style') return; for (const one of el.childNodes) if (one.nodeType === 3) out.push(one.textContent); else read(one); })(editing); return out.join('\n'); },
    size: () => find('grid').getAttribute('aria-label').match(/\d+/g).slice(-2).map(Number),
    async laid() { await until(() => find('grid')?.style['--sq'], 'the grid is laid out'); },
    pointer(kind, [c, r]) {
      const grid = find('grid'), box = grid.getBoundingClientRect(), sq = parseFloat(grid.style['--sq']);
      return send(grid, `pointer${kind}`, { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: kind === 'move' ? -1 : 0, buttons: kind === 'up' ? 0 : 1, clientX: box.left + (c + 0.5) * sq, clientY: box.top + (r + 0.5) * sq });
    },
    // (One that something has already stands there by its letter.)
    color(hex) { const el = me.keys().includes(`color:${hex}`) ? find(`color:${hex}`) : null; if (!el) { const one = named().filter(el => el.dataset.focus.startsWith('color:') && isSeen(el)).find(el => JSON.stringify(el.style).toLowerCase().includes(hex)); me.press(one, `the color ${hex}`); } else me.press(el, hex); },
    down(...squares) { me.pointer('down', squares[0]); for (const one of squares.slice(1)) me.pointer('move', one); },
    stroke(...squares) { me.down(...squares); me.pointer('up', squares.at(-1)); },
    key(key, more = {}) { find('grid').focus(); return press(on(), key, more); },
    names(text) { find('name').focus(); type(find('name'), text); },
    gone() { isOver = true; menu.destroy(); around.ownMoves.destroy(); around.ownHats.destroy(); undo.destroy(); container.remove(); },
  };
  return me;
}

// ---------- the three things somebody makes ----------
// Each: how somebody comes to a new one, to one that is there, and out again; its templates; and what is in its files, without letters.
const inColors = (colors, art) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : colors[ch]?.toLowerCase() ?? '?')).join(' '));
const playOf = (play, colors) => ({ ...play, pictures: play.pictures.map(({ art, ...one }) => ({ ...one, art: inColors(colors, art) })) });
// (A hat's rows begin at the brim, as wide and as high as they have to be: here they lie as on its grid, which is 16 wide and 12 high.)
const onGrid = rows => { const side = Math.floor((16 - rows[0].split(' ').length) / 2), one = row => [...Array(side).fill('.'), ...row.split(' '), ...Array(16).fill('.')].slice(0, 16).join(' '); return [...Array(12 - rows.length).fill(Array(16).fill('.').join(' ')), ...rows.toReversed().map(one)]; };
const backOut = async (me, isOut, does) => { for (let i = 0; i < 4 && !isOut(); i++) { does(); await pause(); } if (!isOut()) throw new Error(`there is no way out: ${me.says()}`); };
const chooses = async (me, moment) => { await until(() => me.find('when:change') || me.find(`when:${moment}`), 'its first question'); if (!me.find(`when:${moment}`)) me.click('when:change'); me.click(`when:${moment}`); await pause(); };
const PLAY_WAYS = ['begin:hop', 'begin:breathe', 'begin:still'];
const KINDS = {
  'an animation of one of ours': {
    tab: 'moves', templates: PLAY_WAYS, isPlay: true, id: null,
    async new(me, moment = 'idle') {
      me.click('moves:new:free'); await pause();
      if (!me.isOpen()) { me.clickOn(words('when.idle')); await pause(); }
      await until(() => me.find('when:change') || me.find('when:idle'), 'its first question');
      if (moment !== 'idle') await chooses(me, moment);
    },
    async old(me, id) { me.click(`own:more:${id}`); await pause(); me.press(me.named('Continue') ?? me.named('Change'), 'Continue or Change'); await until(() => me.find('row:add'), 'its pictures'); await me.laid(); },
    isOut: me => !me.isOpen(),
    // What is on the disk of it: { id, name, unfinished, kept }, each as it's drawn or null.
    onDisk(w) {
      const drafts = [...w.drafts().values()].map(text => readDraft(text)).filter(({ source }) => source?.plan === 'animation'), made = [...w.made().values()].map(text => readKept(text)).filter(({ play }) => play);
      assert.ok(drafts.length < 2 && made.length < 2, `there is one at most: ${drafts.length} unfinished and ${made.length} kept`);
      const draft = drafts[0], its = made[0];
      return { id: draft?.source.id ?? its?.play.id ?? null, name: draft?.name ?? its?.play.name ?? null, unfinished: draft ? playOf(draft.source.play, draft.source.colors) : null, kept: its ? playOf(its.play, its.colors) : null };
    },
  },
  'one inside a companion': {
    tab: 'moves', templates: PLAY_WAYS, isPlay: true, id: MINE, isInside: true,
    async open(me) { await finished(me.menu.openDraft(MINE), 'the companion’s editor'); await me.laid(); me.click('tab:moves'); await until(() => me.find('own:make'), 'the way to one of its own'); },
    async new(me, moment = 'idle') { me.click('own:make'); await until(() => me.find('when:idle'), 'its first question'); me.click(`when:${moment}`); await pause(); },
    async old(me, id) { if (!me.find(`own:change:${id}`)) me.click('moment:idle'); await until(() => me.find(`own:change:${id}`), 'its row'); me.click(`own:change:${id}`); await until(() => me.find('row:add'), 'its pictures'); await me.laid(); },
    isOut: me => !me.find('row:add') && !me.keys().some(key => key.startsWith('begin:')) && !!me.find('tab:moves'),
    onDisk(w) {
      const read = readDraft(w.drafts().get(MINE)), play = read.source.plays?.[0] ?? null;
      return { id: play?.id ?? null, name: play?.name ?? null, unfinished: play ? playOf(play, read.source.colors) : null, kept: null };
    },
  },
  'a hat': {
    tab: 'hat', templates: ['start:cap', 'start:duck', 'start:wizard'], id: null,
    async new(me) { me.click('hats:make'); await until(() => me.keys().some(key => key.startsWith('start:')), 'hats to begin with'); },
    // (One that is kept is changed by whoever wears it. This app forgets what they wear at each start.)
    async old(me, id) {
      const { runtime } = me.window;
      if (!me.find(`hats:continue:${id}`) && runtime.getCompanion(OURS).outfit?.head !== id) runtime.setCompanion(OURS, { outfit: { head: id } });
      await until(() => { me.draws(); return me.find(`hats:continue:${id}`) || me.find(`hats:change:${id}`); }, `the way to the hat ${id}`);
      me.click(me.find(`hats:continue:${id}`) ? `hats:continue:${id}` : `hats:change:${id}`); await until(() => me.find('grid')?.style['--sq'], 'its grid');
    },
    isOut: me => !me.isOpen(),
    onDisk(w) {
      const drafts = [...w.drafts().values()].map(text => readDraft(text)).filter(({ source }) => source?.plan === 'hat'), made = [...w.made().values()].map(text => readKept(text)).filter(({ hat }) => hat);
      assert.ok(drafts.length < 2 && made.length < 2, `there is one at most: ${drafts.length} unfinished and ${made.length} kept`);
      const draft = drafts[0], its = made[0], of = ({ colors, rows, id }) => ({ id, rows: onGrid(inColors(colors, rows)) });
      return { id: draft?.source.id ?? its?.hat.id ?? null, name: draft?.name ?? its?.hat.name ?? null, unfinished: draft ? of(draft.source.hat) : null, kept: its ? of(its.hat) : null };
    },
  },
};
const HOSTS = ['preview', 'app'];

// A disk, and somebody at it. older: what they have made of it before, in visits of their own (the same files lie there from then on).
const laid = new Map();
async function start(kind, host, { older } = {}) {
  const how = KINDS[kind], w = world(host);
  const was = laid.get(older)?.get(`${kind} ${host}`);
  if (was) await lays(w, was); else if (how.isInside) await lays(w, { drafts: [[MINE, writeDraft({ source: SOURCE, name: 'Pebble', was: null })]], made: [] });
  const its = { w, how, me: null, window: null,
    async sit() { its.window = w.windows[0] ?? await w.open(); its.me = await menuIn(its.window, how); if (how.open) await how.open(its.me); return its.me; },
    // Everything that lies there: each file as it is, and what was deleted.
    async disk() { const { made, drafts } = await w.gone(); return { drafts: Object.fromEntries(w.drafts()), made: Object.fromEntries(w.made()), gone: [made.length, drafts.length] }; },
    // The app starts anew: what isn't on the disk by now is gone.
    async restart() { its.me?.gone(); its.me = null; await w.restart(); return its.sit(); },
    end() { its.me?.gone(); for (const window of [...w.windows]) window.close(); w.app?.restart(); },
  };
  await its.sit();
  if (older && !was) {
    await older(its.me, how, its); await its.restart();
    if (!laid.has(older)) laid.set(older, new Map());
    laid.get(older).set(`${kind} ${host}`, { drafts: [...w.drafts()], made: [...w.made()] });
  }
  return its;
}
// Files that lie there before anybody opens the app.
async function lays(w, { drafts, made }) {
  if (w.app) { for (const [id, text] of drafts) w.app.drafts.files.set(id, text); for (const [id, text] of made) w.app.made.files.set(id, text); return; }
  const window = await w.open();
  for (const [id, text] of drafts) await window.host.drafts.save(id, text, 0);
  for (const [id, text] of made) await window.host.save(id, text, 0);
  window.close();
}

// ---------- what somebody does in there ----------
const takes = async (me, how, key = how.templates[0]) => { me.click(key); await me.laid(); await until(() => (how.isPlay ? me.find('row:add') : me.find('tool:pencil') && !me.off('use')), `${key}: it’s there`); await pause(); };
const free = me => { const [w, h] = me.size(); return [[0, 0], [w - 1, 0], [0, 1], [w - 1, 1], [1, 0], [w - 2, 0], [0, h - 1], [w - 1, h - 1]]; };   // (squares nothing is on, in every template here)
const paints = (me, color = PINK, at = free(me)[0]) => { me.click('tool:pencil'); me.color(color); me.stroke(at); };
// Looking, whatever way: none of it changes anything.
const LOOKS = {
  'another picture': me => { const all = me.keys().filter(key => key.startsWith('picture:')); if (all.length > 1) { me.click(all[1]); me.click(all[0]); } },
  'every tool, how wide it is, a color': me => { for (const key of ['tool:eraser', 'tool:fill', 'tool:picker', 'tool:select', 'tool:pencil', 'tip:2', 'tip:1']) if (me.find(key)) me.click(key); me.color(GREEN); },
  'both sides at once': me => { if (me.find('tool:mirror')) { me.click('tool:mirror'); me.click('tool:mirror'); } },
  'playing it, the background': me => { for (const key of ['play:stop', 'play:play', 'play:walk', 'play:sleep', 'ground:dark', 'ground:light']) if (me.find(key) && !me.off(key)) me.click(key); },
  'a color taken up': me => { me.click('tool:picker'); const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 2]); },
  'a stroke that Escape takes back': me => { me.click('tool:pencil'); me.color(PINK); me.down(free(me)[0], free(me)[4]); me.key('Escape'); me.pointer('up', free(me)[4]); },
  'the eraser where nothing is': me => { me.click('tool:eraser'); me.stroke(free(me)[0]); },
  'the outline of the picture before': me => { if (me.find('do:before') && !me.off('do:before')) { me.click('do:before'); me.click('do:before'); } },
};
const looksAt = async (me, how) => { for (const [what, does] of Object.entries(LOOKS)) { try { does(me); } catch (error) { throw new Error(`${what}: ${error.message}`); } await pause(); } };

// ---------- the ways out ----------
const hide = () => { document.hidden = true; send(document, 'visibilitychange'); document.hidden = false; };
// Each leaves the disk as it is once the window is gone.
const OUT = {
  Back: async (me, how) => { await backOut(me, () => how.isOut(me), () => me.click('back')); await finished(me.window.drafts.flush(), 'it’s written'); },
  'the key Escape': async (me, how) => { await backOut(me, () => how.isOut(me), () => { (me.find('grid') ?? me.find('back')).focus(); press(on(), 'Escape'); }); await finished(me.window.drafts.flush(), 'it’s written'); },
  'the window that closes': async me => { await finished(me.menu.finish(), 'the window may close'); },
  'another page of the menu': async me => { me.menu.leave(); await finished(me.window.drafts.flush(), 'it’s written'); },
  'a page that is hidden, and goes': async me => { hide(); await finished(me.window.drafts.flush(), 'it’s written'); },
};
const ALL_OUT = { ...OUT, 'the app that quits, a while later': async () => { await pause(4000); } };
// (What was there before, times the ways out, is a lot: each host has every second pair, so that both have every way and everything that was there.)
const isOne = (host, ...its) => process.env.BEGUN_ALL === '1' || (its.reduce((sum, i) => sum + Number(i), 0) + HOSTS.indexOf(host)) % 2 === 0;
const each = (name, run, { kinds = Object.keys(KINDS), hosts = HOSTS } = {}) => { for (const kind of kinds) for (const host of hosts) test(`${name}: ${kind} (${host})`, async t => { const all = []; t.after(() => { for (const one of all) one.end(); }); await quietly(() => run({ t, kind, host, how: KINDS[kind], begin: async more => { const one = await start(kind, host, more); all.push(one); return one; } })); }); };

// ---------- nothing is left of what nobody changed ----------
each('in, a template, looked at, and out again leaves nothing', async ({ how, begin }) => {
  for (const [way, leave] of Object.entries(ALL_OUT)) {
    const its = await begin(), before = await its.disk(), { me } = its;
    await how.new(me);
    await takes(me, how);
    await looksAt(me, how);
    await leave(me, how);
    if (how.isInside && way === 'Back') assert.ok(me.off('undo'), 'the companion has no new step');
    assert.deepEqual(await its.disk(), before, way);
    if (!how.isInside) assert.equal(me.history?.undo ? await me.history.undo() : null, null, `${way}: there is nothing to undo in the menu`);
    await its.restart();
    await pause(3000);
    assert.deepEqual(await its.disk(), before, `${way}, and after the next start`);
    its.end();
  }
});

// ---------- everything somebody changed is kept ----------
const uses = async (me, how) => { await until(() => !me.off('use'), () => `“Use it” can be pressed: ${me.says().slice(0, 400)}`); me.click('use'); await until(() => how.isOut(me), '“Use it” is through'); await finished(me.window.drafts.flush(), 'it’s written'); };
// What a template is when nobody has changed it: somebody used it like that, elsewhere.
const plain = new Map();
async function untouched(kind, template = KINDS[kind].templates[0], moment = 'idle') {
  const key = `${kind} ${template} ${moment}`;
  if (!plain.has(key)) {
    const its = await start(kind, 'preview'), { how, me } = its;
    await how.new(me, moment); await takes(me, how, template); await uses(me, how);
    const { unfinished, kept } = how.onDisk(its.w);
    its.end();
    plain.set(key, (how.isInside ? unfinished : kept) ?? (() => { throw new Error(`${key}: a template can be used as it is`); })());
  }
  return structuredClone(plain.get(key));
}
const arts = play => play.pictures.map(({ art }) => art), times = play => play.pictures.map(({ ms }) => ms), all = value => (value.rows ?? arts(value).flat()).join(' ');
const drawnAt = art => { const rows = art.map(row => row.split(' ')), r = Math.floor(rows.length / 2); return [rows[r].findIndex(color => color !== '.'), r]; };   // (a square something is on)
// does(me, was): what a person does. is(now, was): what has to be in the file then. was: the template as nobody changed it.
const CHANGES = {
  'a square': { does: me => paints(me), is: now => all(now).includes(PINK), hat: true },
  'a square erased': { does(me, was) { me.click('tool:eraser'); if (was.pictures) me.stroke(drawnAt(arts(was)[0])); else { const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 1]); } }, is: (now, was) => all(now).split(' ').filter(color => color !== '.').length === all(was).split(' ').filter(color => color !== '.').length - 1, hat: true },
  'an area filled': { does(me, was) { me.click('tool:fill'); me.color(PINK); if (was.pictures) me.stroke(drawnAt(arts(was)[0])); else { const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 1]); } }, is: now => all(now).includes(PINK), hat: true },
  'a color for all of it': { async does(me) {
    const mine = me.keys().filter(key => /^(color|hue):/.test(key) && key !== 'color:+').sort().sort((a, b) => b.startsWith('hue') - a.startsWith('hue'))[0];
    me.click(mine); await pause(); if (!me.find('code')) me.click(mine);
    await until(() => me.find('code'), 'a field for a color’s code'); me.find('code').focus(); type(me.find('code'), '#123456'); me.click('chooser:done'); }, is: now => all(now).includes('#123456'), hat: true },
  'a name': { does: me => me.names('Waves'), is: (now, was, name) => name === 'Waves', hat: true },
  // (One that isn't put down yet is held, like a stroke: it's put down as somebody leaves, and an app that is gone without a word has none of it.)
  'a selection moved': { floats: true, does(me, was) { const [c, r] = drawnAt(arts(was)[0]); me.click('tool:select'); me.stroke([c, r], [c + 2, r]); me.key('ArrowLeft'); me.key('ArrowLeft'); }, is: (now, was) => arts(now)[0].join() !== arts(was)[0].join() },
  'one picture more': { does: me => me.click('row:add'), is: (now, was) => now.pictures.length === was.pictures.length + 1 },
  'one picture less': { does: me => me.click('row:trash'), is: (now, was) => now.pictures.length === was.pictures.length - 1 },
  'a picture elsewhere': { does: me => me.click('row:right'), is: (now, was) => arts(now).join('|') !== arts(was).join('|') && now.pictures.length === was.pictures.length },
  'how long one shows': { does: me => me.click(me.find('pace:slow').getAttribute('aria-pressed') === 'true' ? 'pace:quick' : 'pace:slow'), is: (now, was) => times(now)[0] !== times(was)[0] && times(now).slice(1).join() === times(was).slice(1).join() },
  'how fast all of it is': { does: me => { me.click('fast:slow'); me.click('fast:quick'); }, is: (now, was) => times(now).join() !== times(was).join() },
  'there and back': { does: me => me.click('play:back'), is: (now, was) => !!now.back !== !!was.back },
  'how often': { does: me => me.clickOn(words('play.oftener')), is: (now, was) => now.times === was.times + 1 },
  'which picture hits': { moment: 'attack', async does(me, was) { const next = was.hit === was.pictures.length - 1 ? 0 : was.pictures.length - 1; me.click(me.keys().filter(key => key.startsWith('picture:'))[next]); await pause(); me.clickOn(words('play.hits')); }, is: (now, was) => now.hit !== was.hit },
  'more room': { async does(me) { me.click('do:more'); await pause(); me.clickOn(words('play.moreTop')); }, is: (now, was) => arts(now)[0].length === arts(was)[0].length + 1 },
  'when it plays': { does: async me => { me.click('when:change'); await pause(); me.click('when:dance'); }, is: now => now.as === 'dance' },
  'where its hat sits': { async does(me) { me.click('hat'); await until(() => me.keys().some(key => /head/.test(key)), () => `the line its hat sits on: ${me.keys().filter(key => !/^(show|does|color)/.test(key))}`); me.find(me.keys().find(key => /head/.test(key))).focus(); press(on(), 'ArrowDown'); press(on(), 'Enter'); }, is: (now, was) => JSON.stringify(now.pictures.map(({ head }) => head ?? null)) !== JSON.stringify(was.pictures.map(({ head }) => head ?? null)) },
};
const changesOf = how => Object.entries(CHANGES).filter(([, one]) => how.isPlay || one.hat);
// Begins one and changes it like that.
async function begun(its, what, { template } = {}) {
  const { how, me } = its, { does, moment = 'idle' } = CHANGES[what], was = await untouched(Object.keys(KINDS).find(kind => KINDS[kind] === how), template ?? how.templates[0], moment);
  await how.new(me, moment); await takes(me, how, template);
  await does(me, was);
  return was;
}
function isThere(its, what, was, says = what) {
  const { unfinished, name } = its.how.onDisk(its.w);
  assert.ok(unfinished, `${says}: it’s there`);
  assert.ok(CHANGES[what].is(unfinished, was, name), `${says}: just that is there, ${JSON.stringify(unfinished).slice(0, 600)}`);
}
for (const [offset, host] of HOSTS.entries()) each('whatever was changed is kept', async ({ how, begin }) => {
  const wrong = [], ways = Object.entries(ALL_OUT);
  for (const [i, [what]] of changesOf(how).entries()) {
    const [way, leave] = ways[(i + offset * 3 + Number(!!CHANGES[what].floats && (i + offset * 3) % ways.length === ways.length - 1)) % ways.length], its = await begin();
    try {
      const was = await begun(its, what);
      await leave(its.me, how);
      isThere(its, what, was);
      await its.restart(); await pause(2000);
      isThere(its, what, was, `${what}, after the next start`);
    } catch (error) { wrong.push(`${what}, ${way}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
}, { hosts: [host] });

each('a square is kept whichever way somebody leaves right after it, also in the middle of the stroke and in the middle of a save', async ({ how, begin }) => {
  const wrong = [];
  for (const [way, leave] of Object.entries(ALL_OUT)) for (const when of ['right after it', 'while it’s held', 'while the one before is being saved']) {
    if (when === 'while it’s held' && ['the key Escape', 'the app that quits, a while later'].includes(way)) continue;   // (one takes back what is held, and nobody has let go before the other)
    const its = await begin(), { me } = its;
    try {
      await how.new(me); await takes(me, how);
      const [one, two] = free(me);
      let left;
      if (when === 'right after it') { paints(me, PINK, one); left = leave(me, how); } else if (when === 'while it’s held') { me.click('tool:pencil'); me.color(PINK); me.down(one); left = leave(me, how); } else {
        const save = held(its.window, 'drafts.save');
        paints(me, GREEN, two);
        await until(() => save.asked, 'the first is on its way');
        paints(me, PINK, one);
        left = leave(me, how); left.catch(() => {});
        await pause(60);
        save.goes();
      }
      await left; await pause(when === 'while the one before is being saved' ? 200 : 0);
      if (when === 'while the one before is being saved') assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(GREEN), 'the first one');
      assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'the last one');
      await its.restart(); await pause(2000);
      assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'after the next start');
    } catch (error) { wrong.push(`${way}, ${when}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});
// The next request of that kind waits until goes(). (What comes after it waits behind it, as with a slow disk.)
function held(window, name) {
  const before = window.hook, gate = Promise.withResolvers(), its = { asked: 0, goes() { window.hook = before; gate.resolve(); } };
  window.hook = async (go, what, ...more) => { if (what === name) { its.asked++; await gate.promise; } return before ? before(go, what, ...more) : go(); };
  return its;
}

each('a name typed before there was a picture counts from the first picture on, and one typed alone doesn’t', async ({ how, begin }) => {
  for (const [way, leave] of Object.entries(OUT)) {
    const its = await begin(), before = await its.disk(), { me } = its;
    await how.new(me); me.names('Waves');
    await leave(me, how);
    assert.deepEqual(await its.disk(), before, `${way}: a name alone`);
    await its.restart();
    await how.new(its.me); its.me.names('Waves'); await takes(its.me, how);
    await leave(its.me, how);
    const { name, unfinished } = how.onDisk(its.w);
    assert.deepEqual([!!unfinished, name], [true, 'Waves'], `${way}: with a template`);
    its.end();
  }
}, { kinds: ['an animation of one of ours', 'one inside a companion'] });

// ---------- undone ----------
const OLDER = {
  'nothing older': null,
  'an unfinished one from before': async (me, how) => { await how.new(me); await takes(me, how); paints(me, TEAL, free(me)[2]); await OUT.Back(me, how); },
  'a kept one': async (me, how) => { await how.new(me); await takes(me, how); paints(me, TEAL, free(me)[2]); await uses(me, how); },
  'a kept one with unfinished changes': async (me, how, its) => { await OLDER['a kept one'](me, how); await pause(200); await how.old(me, how.onDisk(its.w).id); paints(me, BROWN, free(me)[3]); await OUT.Back(me, how); },
};
const comesIn = async (its, name) => { if (OLDER[name]) await its.how.old(its.me, its.how.onDisk(its.w).id); else { await its.how.new(its.me); await takes(its.me, its.how); } };
const undoAll = async me => { for (let i = 0; i < 40 && !me.off('undo'); i++) { me.click('undo'); await pause(10); } assert.ok(me.off('undo')); };
each('undone to where somebody came in, everything lies there as before', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its;
      await comesIn(its, older);
      paints(me, PINK); await pause(i % 2 ? 0 : 3000);
      if (i % 2 === 0) assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK), 'it was on the disk meanwhile');
      if (how.isPlay) { me.click('row:add'); await pause(); } else paints(me, GREEN, free(me)[1]);
      for (let n = 0; n < 2; n++) { me.click('undo'); await pause(10); }
      if (i % 3 === 0) await pause(3000);
      await leave(me, how);
      assert.deepEqual(await its.disk(), before);
      await its.restart(); await pause(2000);
      assert.deepEqual(await its.disk(), before, 'after the next start');
    } catch (error) { wrong.push(`${older}, ${way}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('undone, done again, and gone at once: the change is there; also when the save was still on its way', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) for (const last of ['undo', 'redo']) {
    if ((last === 'undo' && i % 2) || !isOne(host, o, i >> 1, last === 'undo')) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its, save = i % 2 ? null : held(its.window, 'drafts.save');
      await comesIn(its, older);
      paints(me, PINK);
      if (save) await until(() => save.asked, 'it’s being saved'); else await pause(3000);
      me.click('undo'); if (i % 3) await pause(10);
      if (last === 'redo') me.click('redo');
      const left = leave(me, how); left.catch(() => {});
      await pause(60); save?.goes(); await left; await pause(200);
      if (last === 'undo') assert.deepEqual(await its.disk(), before, 'as before');
      else assert.ok(all(how.onDisk(its.w).unfinished ?? { rows: [] }).includes(PINK), 'the change is there');
    } catch (error) { wrong.push(`${older}, ${way}, ${last}${i % 2 ? '' : ', the save on its way'}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

// ---------- a template over what somebody has worked on ----------
// Back to the beginnings, and another one is taken.
const over = async (me, how, template = how.templates[1]) => { if (!me.find(template)) me.click(me.find('play:anew') ? 'play:anew' : 'back'); await until(() => me.find(template), template); await takes(me, how, template); };
each('another template over it: what was worked on stays the one that’s kept until that template is changed', async ({ kind, how, host, begin }) => {
  const wrong = [], [, second] = how.templates, other = await untouched(kind, second);
  for (const [o, older] of Object.keys(OLDER).entries()) for (const [i, [way, leave]] of Object.entries(ALL_OUT).entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its, isMine = older === 'nothing older' || i % 4 > 1;      // (each host has both, for each that was there)
      await comesIn(its, older);
      if (isMine) paints(me, PINK);                             // (else it's the one from before, as it was)
      await over(me, how, second);
      await looksAt(me, how);
      if (i % 2) await pause(3000);
      await leave(me, how);
      if (isMine) {
        const { unfinished } = how.onDisk(its.w);
        assert.ok(unfinished && all(unfinished).includes(PINK), 'what was worked on is there');
        assert.equal(all(unfinished).includes(TEAL), older !== 'nothing older', 'all of it');
      } else assert.deepEqual(await its.disk(), before, 'the one from before, byte for byte');
      // Changed, that template is the one.
      if (way !== 'the app that quits, a while later') continue;
      paints(me, GREEN); await OUT.Back(me, how);
      const { unfinished } = how.onDisk(its.w);
      assert.ok(all(unfinished).includes(GREEN) && !all(unfinished).includes(PINK) && !all(unfinished).includes(TEAL), 'changed, it takes that one’s place');
      if (how.isPlay) assert.equal(unfinished.pictures.length, other.pictures.length);
    } catch (error) { wrong.push(`${older}, ${way}: ${error.message}`); } finally { its.end(); }
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('another template over it, and Undo: what was worked on is on the grid again, and one Undo more takes that back, too', async ({ how, begin }) => {
  for (const older of Object.keys(OLDER)) {
    const its = await begin({ older: OLDER[older] }), before = await its.disk(), { me } = its;
    await comesIn(its, older);
    paints(me, PINK); await over(me, how); await pause(3000);
    me.click('undo'); await pause(3000);
    assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK), older);
    me.click('undo'); await OUT.Back(me, how);
    assert.deepEqual(await its.disk(), before, `${older}: nothing of this visit`);
    its.end();
  }
});

each('a template that is used as it is, is what it does then: at once, and over what was worked on', async ({ kind, how, begin }) => {
  const wrong = [], [, second] = how.templates, other = await untouched(kind, second);
  for (const older of Object.keys(OLDER)) for (const isWorkedOn of [false, true]) {
    const its = await begin({ older: OLDER[older] }), before = await its.disk();
    try {
      const { me } = its;
      if (older === 'nothing older' && !isWorkedOn) { await how.new(me); await takes(me, how, second); } else { await comesIn(its, older); if (isWorkedOn) { paints(me, PINK); await pause(3000); } await over(me, how, second); }
      await uses(me, how); await pause(200);
      const { id, unfinished, kept } = how.onDisk(its.w), is = how.isInside ? unfinished : kept;
      if (!how.isInside) assert.equal(unfinished, null, 'no unfinished one is left beside it');
      assert.ok(is, 'it’s there');
      assert.deepEqual(how.isPlay ? [arts(is), times(is), is.as] : is.rows, how.isPlay ? [arts(other), times(other), other.as] : other.rows, 'just that template');
      if (how.isInside) assert.ok(JSON.stringify(readDraft(its.w.drafts().get(MINE)).source.picks).includes(id), 'and it’s picked');
      assert.deepEqual((await its.disk()).gone[1], before.gone[1], 'no unfinished one under Recently deleted');
    } catch (error) { wrong.push(`${older}${isWorkedOn ? ', worked on' : ''}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

const asItIs = async (me, how) => { await how.new(me); await takes(me, how); await uses(me, how); };
each('the template that is in use already, taken again over a change, and used: it’s that one, without the change', async ({ kind, how, begin }) => {
  const wrong = [], template = await untouched(kind);
  for (const wait of [0, 3000]) {
    const its = await begin({ older: asItIs });
    try {
      const { me } = its;
      await how.old(me, how.onDisk(its.w).id);
      paints(me, PINK); await pause(wait); await over(me, how, how.templates[0]);
      assert.ok(!all(template).includes(PINK));
      await uses(me, how); await pause(200);
      const { unfinished, kept } = how.onDisk(its.w), is = how.isInside ? unfinished : kept;
      assert.ok(is && !all(is).includes(PINK), 'what is used is what was on the grid');
      assert.deepEqual(how.isPlay ? arts(is) : is.rows, how.isPlay ? arts(template) : template.rows);
      if (!how.isInside) assert.equal(unfinished, null, 'and no unfinished one is left beside it');
    } catch (error) { wrong.push(`${wait} ms after the change: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

each('back at the beginnings it says how many pictures go, and there is a way back to them', async ({ kind, how, begin }) => {
  const its = await begin(), { me } = its, { pictures: { length: n } } = await untouched(kind);
  await how.new(me); await takes(me, how); paints(me, PINK);
  me.click('back'); await until(() => me.find('begin:stay'), 'the beginnings');
  assert.ok(me.says().includes(words('play.goes', { n })), me.says());
  me.click('begin:stay'); await pause();
  assert.ok(me.find('row:add') && !me.find('begin:stay'));
  await OUT['the window that closes'](me, how);
  assert.ok(all(how.onDisk(its.w).unfinished).includes(PINK));
}, { kinds: ['an animation of one of ours', 'one inside a companion'] });

each('what another window has made of it meanwhile is never thrown away', async ({ how, host, begin }) => {
  const wrong = [];
  for (const [o, older] of ['an unfinished one from before', 'a kept one', 'a kept one with unfinished changes'].entries()) for (const [i, then] of ['undone', 'a template over it', 'undone while it’s there still'].entries()) {
    if (!isOne(host, o, i)) continue;
    const its = await begin({ older: OLDER[older] });
    try {
      const { me, w } = its, { id } = how.onDisk(w), window = await w.open(), other = await menuIn(window, { ...how, page: me.page });
      if (how.open) await how.open(other);
      await how.old(me, id); paints(me, PINK); await pause(3000);
      await how.old(other, id); paints(other, GREEN); await pause(3000);
      if (then === 'a template over it') await over(me, how); else await undoAll(me);
      if (then !== 'undone while it’s there still') { await OUT.Back(other, how); await pause(200); }
      await OUT.Back(me, how); await pause(3000);
      const there = [...w.drafts().values()].map(text => JSON.stringify(readDraft(text).source).toLowerCase());
      assert.ok(there.some(text => text.includes(GREEN)), `the other one’s is there: ${there.length} on the disk`);
      other.gone();
    } catch (error) { wrong.push(`${older}, ${then}: ${error.message}`); }
    its.end();
  }
  assert.equal(wrong.length, 0, wrong.join('\n\n'));
});

test('a companion that is kept, and nobody works on it: in, a template, and out again makes no unfinished one of it', async t => {
  for (const host of HOSTS) for (const [way, leave] of Object.entries(ALL_OUT)) {
    const w = world(host), how = KINDS['one inside a companion'], window = await w.open();
    await window.host.save(MINE, writeMade({ design: { ...build(SOURCE, { name: 'Pebble' }).design, id: MINE, name: 'Pebble', group: 'Yours' }, source: SOURCE, built: true }), 0); await pause(200);
    const me = await menuIn(window, how);
    t.after(() => { me.gone(); for (const one of [...w.windows]) one.close(); w.app?.restart(); });
    const before = { drafts: Object.fromEntries(w.drafts()), made: Object.fromEntries(w.made()) };
    assert.deepEqual([Object.keys(before.drafts), Object.keys(before.made)], [[], [MINE]]);
    me.menu.edit(window.runtime.inspect.all[MINE]).does(); await me.laid(); me.click('tab:moves'); await until(() => me.find('own:make'), 'the way to one of its own');
    await how.new(me); await takes(me, how); await looksAt(me, how); await leave(me, how);
    assert.deepEqual({ drafts: Object.fromEntries(w.drafts()), made: Object.fromEntries(w.made()) }, before, `${host}, ${way}`);
    // And changed there is one.
    if (way !== 'Back') continue;
    await how.new(me); await takes(me, how); paints(me); await leave(me, how);
    assert.deepEqual([...w.drafts().keys()], [MINE]);
  }
});

// ---------- any visits, one after another ----------
// Steps by chance, against a small model of what has to lie on the disk. A step that isn't possible just now is left out, so that any part of a
// list of steps is one, too: what went wrong is cut down to the few steps it needs.
const RUNS = Number(process.env.BEGUN_RUNS ?? 180), SEED = Number(process.env.BEGUN_SEED ?? 0), COLORS = [PINK, GREEN, TEAL, BROWN];
const freeIn = art => { const w = art[0].split(' ').length, h = art.length; return [[0, 0], [w - 1, 0], [0, 1], [w - 1, 1], [1, 0], [w - 2, 0], [0, h - 1], [w - 1, h - 1]]; };
// What the model knows of one: from which template it is, what was colored in its first picture, how many pictures, and there and back.
async function known(kind, value) {
  if (!value) return null;
  const first = one => (one.rows ?? arts(one)[0]), bare = art => { const rows = art.map(row => row.split(' ')); for (const [c, r] of freeIn(art)) rows[r][c] = '.'; return rows.map(row => row.join(' ')).join('|'); };
  let from = null;
  for (const template of KINDS[kind].templates.slice(0, 2)) if (bare(first(await untouched(kind, template))) === bare(first(value))) from = template;
  return { from, marks: freeIn(first(value)).map(([c, r]) => first(value)[r].split(' ')[c]).map(color => (color === '.' ? '-' : COLORS.indexOf(color))).join(''), n: value.pictures?.length ?? 1, back: !!value.back };
}
const stepsOf = random => {
  const one = list => list[Math.floor(random() * list.length)];
  const kinds = ['template 0', 'template 1', 'template 1', 'color', 'color', 'color', 'color', 'more', 'back', 'look', 'undo', 'undo', 'undo', 'undo', 'redo', 'redo', 'wait', 'hold', 'goes', 'leave', 'leave', 'leave', 'use', 'use'];
  return Array.from({ length: 5 + Math.floor(random() * 14) }, () => { const what = one(kinds); return what === 'color' ? `color ${Math.floor(random() * 8)} ${Math.floor(random() * 4)}` : what === 'look' ? `look ${Math.floor(random() * Object.keys(LOOKS).length)}` : what === 'wait' ? `wait ${one([10, 300, 3000])}` : what === 'leave' ? `leave ${Math.floor(random() * Object.keys(ALL_OUT).length)}${random() < 0.4 ? ' anew' : ''}` : what; });
};
async function live(kind, host, steps, met = {}) {
  const how = KINDS[kind], its = await start(kind, host), templates = how.templates.slice(0, 2);
  const read = async () => { const { id, unfinished, kept } = how.onDisk(its.w); return { id, unfinished: await known(kind, unfinished), kept: await known(kind, kept) }; };
  let visit = null, save = null, older = { bytes: await its.disk(), ...await read() };
  // One visit: all it has been through, and where in that it is. isOwn: somebody has changed it.
  const present = () => visit.been[visit.at], add = (value, isOwn) => { visit.been.splice(visit.at + 1, Infinity, { value, isOwn }); visit.at++; };
  const wanted = () => { const been = visit.been.slice(0, visit.at + 1).findLast(({ isOwn }) => isOwn); return been ? { unfinished: been.value } : null; };
  const comesBack = async () => { await its.restart(); };
  async function comes() {
    if (visit) return;
    if (older.unfinished ?? older.kept) { await how.old(its.me, older.id); visit = { been: [{ value: older.unfinished ?? older.kept, isOwn: false }], at: 0 }; } else visit = { been: [], at: -1 };
  }
  async function isOver() {
    const want = wanted(), now = { bytes: await its.disk(), ...await read() };
    if (want) { assert.deepEqual(now.unfinished, want.unfinished, 'what was changed last is kept'); if (!how.isInside) assert.deepEqual([now.kept, now.bytes.made], [older.kept, older.bytes.made], 'and the one that is used is as it was'); } else assert.deepEqual(now.bytes, older.bytes, 'everything lies there as before the visit');
    assert.deepEqual(now.bytes.gone, older.bytes.gone, 'nothing under Recently deleted');
    met[want ? 'kept' : 'as before'] = (met[want ? 'kept' : 'as before'] ?? 0) + 1;
    older = now; visit = null;
  }
  async function leaves(way, isAnew) {
    if (!visit) return;
    if (visit.at < 0 && !its.how.isPlay && !its.me.isOpen()) return;
    const left = Object.values(ALL_OUT)[way](its.me, how); left.catch(() => {});
    await pause(30); save?.goes(); save = null; await left; await pause(100);
    const isOut = how.isOut(its.me);
    if (isAnew || !isOut || way) { await isOver(); await comesBack(); await pause(1000); assert.deepEqual(await its.disk(), older.bytes, 'and after the next start'); } else await isOver();
  }
  try {
    for (const step of [...steps, 'leave 0 anew']) {
      const [what, a, b] = step.split(' '), { me } = its;
      if (what === 'template') {
        await comes();
        const value = await known(kind, await untouched(kind, templates[a]));
        if (visit.at >= 0 && alike(present().value, value)) continue;   // (the same again, as it is)
        if (visit.at < 0) { await how.new(me); await takes(me, how, templates[a]); } else await over(me, how, templates[a]);
        add(value, false);
      } else if (what === 'leave') await leaves(Number(a), b === 'anew');
      else if (what === 'wait') await pause(Number(a));
      else if (what === 'hold') { if (!save && its.window) save = held(its.window, 'drafts.save'); } else if (what === 'goes') { save?.goes(); save = null; await pause(20); } else {
        if (!visit && (older.unfinished ?? older.kept)) await comes();
        if (!visit || visit.at < 0) continue;
        const { value } = present();
        if (how.isPlay && ['color', 'look'].includes(what)) { me.click(me.keys().find(key => key.startsWith('picture:'))); await pause(10); }
        if (what === 'color') {
          if (value.marks[a] === b) continue;
          paints(me, COLORS[b], free(me)[a]); add({ ...value, marks: [...value.marks].with(Number(a), b).join('') }, true);
        } else if (what === 'look') Object.values(LOOKS)[a](me); else if (what === 'more') { if (!how.isPlay || value.n > 7) continue; me.click('row:add'); add({ ...value, n: value.n + 1 }, true); } else if (what === 'back') { if (!how.isPlay || value.n < 2) continue; me.click('play:back'); add({ ...value, back: !value.back }, true); } else if (what === 'undo') { if (visit.at < 1) continue; assert.ok(!me.off('undo'), 'there is something to undo'); me.click('undo'); visit.at--; } else if (what === 'redo') { if (visit.at === visit.been.length - 1) { assert.ok(me.off('redo'), 'there is nothing to do again'); continue; } me.click('redo'); visit.at++; } else if (what === 'use') {
          if (me.off('use')) { if (older.kept && !visit.been.slice(0, visit.at + 1).some(({ isOwn }) => isOwn)) continue; await until(() => !me.off('use'), '“Use it” can be pressed'); }
          save?.goes(); save = null;
          await uses(me, how); await pause(200);
          const now = { bytes: await its.disk(), ...await read() };
          assert.deepEqual(how.isInside ? now.unfinished : now.kept, value, 'what is used is what was there');
          if (!how.isInside) assert.equal(now.unfinished, null, 'and no unfinished one beside it');
          assert.deepEqual(now.bytes.gone, older.bytes.gone, 'nothing under Recently deleted');
          met.used = (met.used ?? 0) + 1;
          older = now; visit = null;
        }
        await pause(10);
      }
    }
  } finally { save?.goes(); its.end(); }
}
async function fewest(kind, host, steps, first) {
  let error = first;
  for (let i = 0; i < steps.length;) { const fewer = steps.toSpliced(i, 1), threw = await live(kind, host, fewer).then(() => null, one => one); if (threw) { steps = fewer; error = threw; } else i++; }
  return `${steps.join(', ')}: ${error.message}`;
}
for (const [i, kind] of Object.keys(KINDS).entries()) test(`any steps, visit after visit: ${kind} (${RUNS / 3} by chance, from ${SEED})`, async t => {
  const wrong = [], met = {};
  await quietly(async () => {
    for (let run = SEED; run < SEED + RUNS / 3 && wrong.length < 3; run++) {
      const host = HOSTS[run % 2], steps = stepsOf(randomFrom(seedOf(`begun ${i} ${run}`)));
      const threw = await live(kind, host, steps, met).then(() => null, error => error);
      if (threw) wrong.push(`run ${run} (${host}), ${await fewest(kind, host, steps, threw)}`);
    }
  });
  t.diagnostic(JSON.stringify(met));
  assert.equal(wrong.length, 0, `these steps go wrong:\n${wrong.join('\n\n')}`);
  if (RUNS >= 180) for (const what of ['kept', 'as before', 'used']) assert.ok(met[what] > 10, `${what}: ${JSON.stringify(met)}`);
});
