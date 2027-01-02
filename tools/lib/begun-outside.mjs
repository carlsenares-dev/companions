// Somebody at the menu with one of its editors open, for what counts as begun: an animation of one of ours, one inside a companion of one's own,
// and a hat, in the preview and in the app. What is done is told with the menu's buttons, and what is kept is read from the disk. How any of it is
// built stands nowhere in here, and nothing here knows how large the paper is.
import { on, openPage, press, send, type } from './pretend-page.mjs';   // (first: it sets up a page without a browser)
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { quietly, world } from './skin-hosts.mjs';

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

const { loadAbilities } = await import('../../engine/abilities.js'), { actionsFor, attackMoves } = await import('../../engine/catalog.js'), { makeCompanion } = await import('../../engine/companion.js'), { applySettings } = await import('../../engine/settings.js');
const { readDraft, readKept, writeDraft } = await import('../../engine/made-file.js'), { STRINGS } = await import('../../ui/strings.js');
const { createDrawingMenu } = await import('../../ui/drawing.js'), { createHatsMenu } = await import('../../ui/hats-menu.js'), { createOwnMoves } = await import('../../ui/menu/own-moves.js'), { createUndo } = await import('../../ui/undo.js');
const { createChanges } = await import('../../ui/menu/changes.js'), { createHistory } = await import('../../ui/menu/history.js'), { createPlace } = await import('../../ui/menu/place.js'), { draw, h } = await import('../../ui/menu/tree.js');
const { looks } = await import('../../ui/menu/pages/looks.js'), { moves } = await import('../../ui/menu/pages/moves.js');
const { createEditor } = await import('../../maker/editor/editor.js'), { createHatEditor } = await import('../../maker/editor/hat-editor.js'), { createPlayEditor } = await import('../../maker/editor/play-editor.js');
const { checkDesign } = await import('../../maker/stage-check.js'), { build } = await import('../../maker/plans/free.js');
const { allNamed, drawing, marked } = await import('./drawn-sources.mjs');

export const words = (name, vars = {}) => { const all = STRINGS[`editor.${name}`]; return (typeof all === 'object' ? all[vars.n === 1 ? 'one' : 'other'] : all).replace(/\{(\w+)\}/g, (_, at) => vars[at]); };
export const PINK = '#ff8fb8', GREEN = '#2f9e5b', TEAL = '#27b8a9', BROWN = '#8b5a2b';     // (all of them in the row of colors, and in no template)

// The clock goes only when somebody waits, and then at once.
mock.timers.enable({ apis: ['setTimeout'] });
const turn = () => new Promise(done => setImmediate(done));
export async function pause(ms = 40) { const step = ms < 500 ? 10 : 50; for (let gone = 0; gone < ms; gone += step) { await turn(); mock.timers.tick(step); } await turn(); await turn(); }
// (`most` is by the test's clock. On a slow machine that runs ahead of what really takes time, so it also has real seconds.)
export async function until(done, what, most = 6000) { const began = performance.now(); for (let gone = 0; gone < most || performance.now() - began < 5000; gone += 10) { if (done()) return; await turn(); mock.timers.tick(10); } throw new Error(`never: ${typeof what === 'function' ? what() : what}`); }
async function finished(promise, what) { let over = false, value, threw; promise.then(one => { over = true; value = one; }, error => { over = true; threw = error; }); await until(() => over, what); if (threw) throw threw; return value; }

// ---------- a window with the menu in it ----------
export const OURS = 'bit', MINE = 'my-000000000001';                  // (one of our companions, and one somebody made)
const ROWS = ['..BBBBBB..', '.BBBBBBBB.', '.BKBBBBKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BBBBBB..', '..DD..DD..', '..DD..DD..'];
export const SOURCE = allNamed(drawing(ROWS, { kind: 'legs', eyes: marked([2, 2, 2, 2], [7, 2, 7, 2]), legs: marked([2, 6, 3, 7], [6, 6, 7, 7]) }));

export async function menuIn(window, { page = openPage(), tab = 'moves', free = [] } = {}) {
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
    free: () => free.map(spot => squareOf(me.size(), spot)),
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

// ---------- where something is ----------
// The paper has room around the picture, and as much of it as it likes: a picture lies there with its middle over the paper's and its feet at the
// bottom. What is kept is as large as what is drawn needs it. So a square is told by how far it is from the middle (-1 is the one left of it) and
// from the feet (0 is the lowest row), and is the same one on any paper and in any file.
export const squareOf = ([w, h], [across, up]) => [Math.floor(w / 2) + across, h - 1 - up];
export const colorAt = (art, spot) => { const rows = art.map(row => row.split(' ')), [c, r] = squareOf([rows[0].length, rows.length], spot); return rows[r]?.[c] ?? '.'; };
export const spots = art => art.flatMap((row, r) => row.split(' ').flatMap((color, c, { length }) => (color === '.' ? [] : [[c - Math.floor(length / 2), art.length - 1 - r]])));
export const inPlace = art => spots(art).map(spot => `${spot} ${colorAt(art, spot)}`);
// The first square something is on, half way up.
export const drawnAt = (art, size) => squareOf(size, spots(art).find(([, up]) => up === art.length - 1 - Math.floor(art.length / 2)));

// ---------- the three things somebody makes ----------
// Each: how somebody comes to a new one, to one that is there, and out again; its templates; and what is in its files, without letters.
const inColors = (colors, art) => art.map(row => [...row].map(ch => (ch === '.' ? '.' : colors[ch]?.toLowerCase() ?? '?')).join(' '));
const playOf = (play, colors) => ({ ...play, pictures: play.pictures.map(({ art, ...one }) => ({ ...one, art: inColors(colors, art) })) });
// (A hat's rows begin at the brim, as wide and as high as they have to be: here they lie as on its grid, which is 16 wide and 12 high.)
const onGrid = rows => { const side = Math.floor((16 - rows[0].split(' ').length) / 2), one = row => [...Array(side).fill('.'), ...row.split(' '), ...Array(16).fill('.')].slice(0, 16).join(' '); return [...Array(12 - rows.length).fill(Array(16).fill('.').join(' ')), ...rows.toReversed().map(one)]; };
const backOut = async (me, isOut, does) => { for (let i = 0; i < 4 && !isOut(); i++) { does(); await pause(); } if (!isOut()) throw new Error(`there is no way out: ${me.says()}`); };
const chooses = async (me, moment) => { await until(() => me.find('when:change') || me.find(`when:${moment}`), 'its first question'); if (!me.find(`when:${moment}`)) me.click('when:change'); me.click(`when:${moment}`); await pause(); };
// Squares nothing is on in the first picture of every template here: some within its own frame, some in the room around it. The last
// one is never colored.
const BESIDE_BIT = [[-8, 11], [7, 11], [-7, 12], [6, 12], [-7, 0], [6, 0], [-7, 1], [6, 1], [-8, 5]], BESIDE_MINE = [[-5, 8], [4, 8], [-4, 7], [3, 7], [-4, 0], [3, 0], [-5, 3], [4, 3], [-5, 1]], BESIDE_HATS = [[-8, 11], [7, 11], [-8, 10], [7, 10], [-7, 11], [6, 11], [-8, 0], [7, 0], [-7, 10]];
const PLAY_WAYS = ['begin:hop', 'begin:breathe', 'begin:still'];
export const KINDS = {
  'an animation of one of ours': {
    tab: 'moves', free: BESIDE_BIT, templates: PLAY_WAYS, isPlay: true, id: null,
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
    tab: 'moves', free: BESIDE_MINE, templates: PLAY_WAYS, isPlay: true, id: MINE, isInside: true,
    async open(me) { await finished(me.menu.openDraft(MINE), 'the companion’s editor'); await me.laid(); me.click('tab:moves'); await until(() => me.find('own:make'), 'the way to one of its own'); },
    // (The way on top asks nobody what it's for. One for another moment begins in that one's row.)
    async new(me, moment = 'idle') {
      const from = moment === 'idle' ? 'own:make' : `own:make:${moment}`;
      if (!me.find(from)) { me.click(`moment:${moment}`); await until(() => me.find(from), 'the row of its moment'); }
      me.click(from); await until(() => me.find('begin:still'), 'its first question'); await pause();
    },
    async old(me, id) { if (!me.find(`own:change:${id}`)) me.click('moment:idle'); await until(() => me.find(`own:change:${id}`), 'its row'); me.click(`own:change:${id}`); await until(() => me.find('row:add'), 'its pictures'); await me.laid(); },
    isOut: me => !me.find('row:add') && !me.keys().some(key => key.startsWith('begin:')) && !!me.find('tab:moves'),
    onDisk(w) {
      const read = readDraft(w.drafts().get(MINE)), play = read.source.plays?.[0] ?? null;
      return { id: play?.id ?? null, name: play?.name ?? null, unfinished: play ? playOf(play, read.source.colors) : null, kept: null };
    },
  },
  'a hat': {
    tab: 'hat', free: BESIDE_HATS, templates: ['start:cap', 'start:duck', 'start:wizard'], id: null,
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
export const HOSTS = ['preview', 'app'];

// A disk, and somebody at it. older: what they have made of it before, in visits of their own (the same files lie there from then on).
const laid = new Map();
export async function start(kind, host, { older } = {}) {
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
export const takes = async (me, how, key = how.templates[0]) => { me.click(key); await me.laid(); await until(() => (how.isPlay ? me.find('row:add') : me.find('tool:pencil') && !me.off('use')), `${key}: it’s there`); await pause(); };
export const paints = (me, color = PINK, at = me.free()[0]) => { me.click('tool:pencil'); me.color(color); me.stroke(at); };
// Looking, whatever way: none of it changes anything.
export const LOOKS = {
  'another picture': me => { const all = me.keys().filter(key => key.startsWith('picture:')); if (all.length > 1) { me.click(all[1]); me.click(all[0]); } },
  'every tool, how wide it is, a color': me => { for (const key of ['tool:eraser', 'tool:fill', 'tool:picker', 'tool:select', 'tool:pencil', 'tip:2', 'tip:1']) if (me.find(key)) me.click(key); me.color(GREEN); },
  'both sides at once': me => { if (me.find('tool:mirror')) { me.click('tool:mirror'); me.click('tool:mirror'); } },
  'playing it, the background': me => { for (const key of ['play:stop', 'play:play', 'play:walk', 'play:sleep', 'ground:dark', 'ground:light']) if (me.find(key) && !me.off(key)) me.click(key); },
  'a color taken up': me => { me.click('tool:picker'); const [w, h] = me.size(); me.stroke([Math.floor(w / 2), h - 2]); },
  'a stroke that Escape takes back': me => { me.click('tool:pencil'); me.color(PINK); me.down(me.free()[0], me.free()[4]); me.key('Escape'); me.pointer('up', me.free()[4]); },
  'the eraser where nothing is': me => { me.click('tool:eraser'); me.stroke(me.free().at(-1)); },
  'the outline of the picture before': me => { if (me.find('do:before') && !me.off('do:before')) { me.click('do:before'); me.click('do:before'); } },
};
export const looksAt = async (me, how) => { for (const [what, does] of Object.entries(LOOKS)) { try { does(me); } catch (error) { throw new Error(`${what}: ${error.message}`); } await pause(); } };

// ---------- the ways out ----------
const hide = () => { document.hidden = true; send(document, 'visibilitychange'); document.hidden = false; };
// Each leaves the disk as it is once the window is gone.
export const OUT = {
  Back: async (me, how) => { await backOut(me, () => how.isOut(me), () => me.click('back')); await finished(me.window.drafts.flush(), 'it’s written'); },
  'the key Escape': async (me, how) => { await backOut(me, () => how.isOut(me), () => { (me.find('grid') ?? me.find('back')).focus(); press(on(), 'Escape'); }); await finished(me.window.drafts.flush(), 'it’s written'); },
  'the window that closes': async me => { await finished(me.menu.finish(), 'the window may close'); },
  'another page of the menu': async me => { me.menu.leave(); await finished(me.window.drafts.flush(), 'it’s written'); },
  'a page that is hidden, and goes': async me => { hide(); await finished(me.window.drafts.flush(), 'it’s written'); },
};
export const ALL_OUT = { ...OUT, 'the app that quits, a while later': async () => { await pause(4000); } };
// (What was there before, times the ways out, is a lot: each host has every second pair, so that both have every way and everything that was there.)
export const isOne = (host, ...its) => process.env.BEGUN_ALL === '1' || (its.reduce((sum, i) => sum + Number(i), 0) + HOSTS.indexOf(host)) % 2 === 0;
export const each = (name, run, { kinds = Object.keys(KINDS), hosts = HOSTS } = {}) => { for (const kind of kinds) for (const host of hosts) test(`${name}: ${kind} (${host})`, async t => { const all = []; t.after(() => { for (const one of all) one.end(); }); await quietly(() => run({ t, kind, host, how: KINDS[kind], begin: async more => { const one = await start(kind, host, more); all.push(one); return one; } })); }); };

// ---------- used, undone, and what was there before ----------
export const uses = async (me, how) => { await until(() => !me.off('use'), () => `“Use it” can be pressed: ${me.says().slice(0, 400)}`); me.click('use'); await until(() => how.isOut(me), '“Use it” is through'); await finished(me.window.drafts.flush(), 'it’s written'); };
// What a template is when nobody has changed it: somebody used it like that, elsewhere.
const plain = new Map();
export async function untouched(kind, template = KINDS[kind].templates[0], moment = 'idle') {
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
export const arts = play => play.pictures.map(({ art }) => art), times = play => play.pictures.map(({ ms }) => ms), all = value => (value.rows ?? arts(value).flat()).join(' ');
// The next request of that kind waits until goes(). (What comes after it waits behind it, as with a slow disk.)
export function held(window, name) {
  const before = window.hook, gate = Promise.withResolvers(), its = { asked: 0, goes() { window.hook = before; gate.resolve(); } };
  window.hook = async (go, what, ...more) => { if (what === name) { its.asked++; await gate.promise; } return before ? before(go, what, ...more) : go(); };
  return its;
}
export const OLDER = {
  'nothing older': null,
  'an unfinished one from before': async (me, how) => { await how.new(me); await takes(me, how); paints(me, TEAL, me.free()[2]); await OUT.Back(me, how); },
  'a kept one': async (me, how) => { await how.new(me); await takes(me, how); paints(me, TEAL, me.free()[2]); await uses(me, how); },
  'a kept one with unfinished changes': async (me, how, its) => { await OLDER['a kept one'](me, how); await pause(200); await how.old(me, how.onDisk(its.w).id); paints(me, BROWN, me.free()[3]); await OUT.Back(me, how); },
};
export const comesIn = async (its, name) => { if (OLDER[name]) await its.how.old(its.me, its.how.onDisk(its.w).id); else { await its.how.new(its.me); await takes(its.me, its.how); } };
export const undoAll = async me => { for (let i = 0; i < 40 && !me.off('undo'); i++) { me.click('undo'); await pause(10); } assert.ok(me.off('undo')); };
// Back to the beginnings, and another one is taken.
export const over = async (me, how, template = how.templates[1]) => { if (!me.find(template)) me.click(me.find('play:anew') ? 'play:anew' : 'back'); await until(() => me.find(template), template); await takes(me, how, template); };
// More room around it is the paper's. false: there is no more to have.
export const moreRoom = async (me, where) => { if (!me.named(words(where))) { me.click('do:more'); await pause(); } const el = me.named(words(where)); if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return false; me.press(el, where); await pause(); return true; };
