// "Make your own" with all that stands around it (ui/around.js), as a menu has it: "Yours" and "Recently deleted" of a window with real files
// (own-hosts-outside.mjs, animation-windows.mjs), on a page without a browser. No editor opens here.
//
//   const page = yoursPage(t, window);
//   await page.open('yours'), page.open('bin')         as from the first page
//   page.tiles()                        what stands there: [{ name, about, sign, waits, buttons }], in order. sign: 'picture', 'file' or null
//   await page.click(key), page.key(key)               a click, or the same button with the keyboard
//   page.focus()                        the key of what has the keyboard.       page.keys()     all that can have it
//   page.number('made:bin')             what stands behind the name of a button of the first page, or null when it isn't there
import { click, openPage, send } from './pretend-page.mjs';   // (first: it sets up a page without a browser)
import { settle } from './animation-windows.mjs';
import { makeCompanion } from '../../engine/companion.js';
import { applySettings } from '../../engine/settings.js';
import { createAround } from '../../ui/around.js';
import { createDrawingMenu } from '../../ui/drawing.js';
import { createHistory } from '../../ui/menu/history.js';
import { createOwnMoves } from '../../ui/menu/own-moves.js';
import { make } from '../../ui/menu/pages/make.js';
import { createPlace } from '../../ui/menu/place.js';
import { draw, h } from '../../ui/menu/tree.js';
import { createSkinsMenu } from '../../ui/skins-menu.js';
import { createUndo } from '../../ui/undo.js';

const HAS = { make: true, editor: true, skins: true, animations: true, apps: false, copy: true };

export function yoursPage(t, window) {
  const { runtime, drafts, skins, animations } = window, { body } = openPage(), container = document.createElement('div'), tree = document.createElement('div'), place = createPlace(), history = createHistory();
  body.append(container); container.append(tree);
  const made = { ...window.made, ...Object.fromEntries(['remove', 'restore', 'deleted', 'restoreDeleted'].map(name => [name, drafts[name]])) };
  let laid = [], instead = [], isLost = false, queued = false, isOver = false;
  // Who is there, wearing and doing what was chosen for it.
  const bodies = new Map(), all = new Proxy(runtime.inspect.all, { get(from, id) {
    if (!from[id]) return undefined;
    const { design } = from[id], had = bodies.get(id), me = had?.design === design ? had : makeCompanion(design, 1);
    bodies.set(id, me);
    applySettings(me, runtime.getCompanion(id));
    return me;
  } });
  const seen = { ...runtime, inspect: { ...runtime.inspect, all }, getOptions: () => ({ companions: [], events: {}, activity: 'normal' }), getPreference: (_, otherwise) => otherwise };
  const find = key => container.querySelectorAll('[data-focus]').find(one => one.dataset.focus === key) ?? null;
  function redraw() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (!isOver) render(); });
  }
  const lost = (...keys) => { instead = keys; redraw(); }, undo = createUndo({ container, redraw });
  const no = () => { throw new Error('No editor opens here'); };
  const around = createAround({ runtime: seen, container, main: tree, undo, redraw, hold() {}, made, did: history.add, focus: { lost, goTo: lost, held: () => () => true, isFree: () => true, wasIn() {} },
    drawing: { menu: createDrawingMenu, drafts, open: no, check() {}, build: () => ({}), skins: { menu: createSkinsMenu, skins, open: no }, animations: { menu: createOwnMoves, animations, open: no } },
    frame: { show: id => { place.go('one', { id }); redraw(); }, showMoves: id => { place.go('one', { id, tab: 'moves' }); redraw(); }, sees: place.isAt, seesSkins: () => false, seesMoves: () => false, seesCard: () => false, seesApps: () => false,
      openMake: () => place.go('make'), showMake() {}, leavePage() {}, opened: no, closed() {} } });
  const does = { place, has: HAS, around, runtime: seen, host: { rows: () => [] }, onScreen: () => [], isHidden: () => false, isNarrow: () => false, notices: () => [], along() {}, redraw, say() {}, lay: one => laid.push(one), back() {}, goTo: lost, openApps() {},
    pop(key) { place.pop = key; redraw(); }, into(page, more) { place.into(page, more); redraw(); }, turn(more) { place.turn(more); redraw(); } };
  function render() {
    const at = document.activeElement, focusKey = tree.contains(at) ? at.dataset.focus : null, had = !!focusKey || isLost;
    laid = [];
    const page = place.page === 'make' ? h('div', { key: 'page' }, make(place, does)) : null;
    draw(tree, [page, laid]);
    const next = find(focusKey) ?? (had ? instead.map(find).find(Boolean) : null);
    if (next && next !== document.activeElement) next.focus();
    isLost = had && !next;
    instead = [];
  }
  place.go('make');
  render();
  t.after(() => { isOver = true; around.destroy(); undo.destroy(); });

  const text = one => one?.textContent.trim() ?? '', button = key => { const el = find(key); if (!el) throw new Error(`There is no ${key}: ${its.keys().join(', ')}`); return el; };
  const its = {
    around, place, undo, history, all, find, redraw,
    async open(name) { place.go('make'); place.into('make', { step: { name } }); redraw(); around.mine.loadDeleted(); await settle(); },
    async click(key) { click(button(key)); await settle(); },
    async key(key) { const el = button(key); el.focus(); send(el, 'click', { detail: 0 }); await settle(); },
    // What its small menu has, and one of those.
    async menu(key) { if (place.pop !== key) await its.click(key); return container.querySelectorAll('.pop button').map(text); },
    async choose(key, what) {
      await its.menu(key);
      const one = container.querySelectorAll('.pop button').find(item => text(item.querySelector('b') ?? item) === what);
      if (!one) throw new Error(`There is no ${what} in it: ${container.querySelectorAll('.pop button').map(text).join(', ')}`);
      click(one);
      await settle();
    },
    tiles: () => tree.querySelectorAll('.tile').map(one => {
      const [name, ...about] = one.querySelector('.name').childNodes.map(text), sign = one.querySelector('.sign');
      return { name, about: about.join(' | '), sign: sign.querySelector('.ic') ? 'file' : sign.childNodes.length ? 'picture' : null, waits: text(one.querySelector('.waits')) || null, buttons: one.querySelectorAll('button').map(at => at.dataset.focus) };
    }),
    keys: () => container.querySelectorAll('[data-focus]').map(one => one.dataset.focus), focus: () => document.activeElement?.dataset?.focus ?? null,
    number(key) { place.go('make'); render(); const el = find(key); return el ? text(el.querySelector('small')) : null; },
    heard: () => text(container.querySelector('.said')), settle,
  };
  return its;
}
