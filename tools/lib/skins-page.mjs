// The Skin section of Looks, or with { looks: 'hat' } the one of the hats, with the menu’s visits and an editor that does what it’s told.
//
//   const page = skinsPage(t, { runtime, made, drafts, skins, hats });      // of a window (skin-windows.mjs), or pretendSkins(), which has no hats
//   await page.click('skins:make');            page.editor.color(skin, 'Sunset');   await page.editor.use();
//   page.tiles()   ['Sunset', 'Fern (on)', …]    page.lines()   [{ text, buttons }]    page.words()   what stands above the menu
//   page.hats      the menu's part for hats (ui/hats-menu.js)
//   page.focus()   the key of what has the keyboard      page.log   what the editor and the page were told, in order
//   await page.back(), page.again()      the menu's own Undo and Redo (ui/menu/history.js): what each says it took back
import { click, openPage, press, send } from './pretend-page.mjs';  // (first: it sets up a page without a browser)
import { design } from '../live-runtime.mjs';
import { makeCompanion } from '../../engine/companion.js';
import { applySettings } from '../../engine/settings.js';
import { effective } from '../../runtime/own.js';
import { createDrawingMenu } from '../../ui/drawing.js';
import { looks as tab } from '../../ui/menu/pages/looks.js';
import { createBlocksMenu } from '../../ui/blocks-menu.js';
import { createColorsMenu } from '../../ui/colors-menu.js';
import { createHatsMenu } from '../../ui/hats-menu.js';
import { createSkinsMenu } from '../../ui/skins-menu.js';
import { draw } from '../../ui/menu/tree.js';
import { createPlace } from '../../ui/menu/place.js';
import { createUndo } from '../../ui/undo.js';
import { createHistory } from '../../ui/menu/history.js';

export const settle = async (turns = 14) => { while (turns--) await new Promise(done => setImmediate(done)); };

// An editor: what is on its grid, with a stroke that can still be held.
function editorOf(el, given, log, what = 'skin') {
  let now = { [what]: given[what] ?? null, name: given.name }, held = null, using = null;
  const put = (colored, name = now.name, why) => { now = { [what]: colored, name }; return given.onChange(colored, name, why); };
  const end = () => { if (held) { const stroke = held; held = null; put(...stroke); } };
  return {
    given, now() { end(); log.push('now'); return now; }, using: () => using, kept: value => log.push(`bar ${value}`), focus() { log.push('grid'); el.focus(); }, destroy: () => log.push('destroy'),
    color: put, hold(...stroke) { held = stroke; }, goBack: () => given.onBack(), use(about = now) { return given.onDone(about); },
    checking(work) { using = work.finally(() => { using = null; }); },
  };
}

export function skinsPage(t, { runtime, made, drafts, skins, hats }, { chosen = 'bit', looks: kind = 'skin', blocks, onBlock, colors, choose, dots = 'dots' } = {}) {
  const { body } = openPage(), log = [], history = createHistory(), container = document.createElement('div'), row = document.createElement('div');
  let instead = [], isLost = false, queued = false, isOver = false;
  body.append(container); container.append(row);
  const its = { chosen, log, editor: null, settled: Promise.resolve(), did: () => log.splice(0), redraws: 0 };
  // Who is there, with what was chosen for it, and its design with the skins that are kept.
  const looks = new Map(), all = new Proxy(runtime.inspect.all, { get(from, id) {
    if (!from[id]) return undefined;
    const own = runtime.own?.get(id) ?? [], base = from[id].design, had = looks.get(id);
    const me = had?.base === base && had.own === own ? had.me : makeCompanion(own.length ? effective(base, { skins: own }).design : base, 1);
    looks.set(id, { base, own, me });
    applySettings(me, runtime.getCompanion(id));
    return me;
  } });
  const seen = { ...runtime, inspect: { ...runtime.inspect, all } };
  const find = key => container.querySelectorAll(`[data-focus="${key}"]`)[0] ?? null;
  const undo = createUndo({ container, redraw: queue });
  function queue() {
    its.redraws++;
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (!isOver) render(); });
  }
  function section(ownSkins, ownHats = null) {
    const place = createPlace();
    place.go('one', { id: its.chosen, looks: kind });
    return [tab(place, { runtime: seen, around: { ownSkins, ownHats, ownColors: colorsMenu, ownBlocks: blocksMenu }, has: {}, look: { dots },
      tryColor() { its.trial = colorsMenu.trying(its.chosen); }, goTo(key) { isLost = true; goTo(key); }, room: () => Infinity, isWide: () => true,
      isPlaying: () => false, along() {}, tryOn() {}, canUndoOf: () => false, redraw: queue, set(id, partial) { runtime.setCompanion(id, partial); queue(); } })];
  }
  function render() {
    const at = document.activeElement, focusKey = row.contains(at) ? at.dataset.focus : null, had = row.contains(at) || isLost, me = all[its.chosen];
    draw(row, me ? section(menu, hatsMenu) : []);
    if (visits.isOpen) return;
    const next = find(focusKey) ?? (had ? instead.map(find).find(Boolean) : null);
    if (next) next.focus();
    isLost = had && !next;
    instead = [];
    colorsMenu?.mount();
  }
  const goTo = (...keys) => { instead = keys; queue(); }, show = id => { log.push(`page of ${id}`); its.chosen = id; queue(); };
  const shared = { made, runtime: seen, undo, redraw: queue, did: history.add, focus: goTo, show, sees: id => its.chosen === id && !visits.isOpen, settled: () => its.settled, tellScreen() {}, isOurs: () => true, deletedChanged: () => log.push('deleted ones') };
  const drawing = createDrawingMenu({ ...shared, drafts, open() { throw new Error('a companion’s editor'); }, check() {}, build: () => ({}),
    opened(el) { isLost = row.contains(document.activeElement); container.append(el); log.push('opened'); },
    closed(el, hadFocus) { el.remove(); isLost ||= hadFocus || document.activeElement === document.body; log.push('closed'); } });
  const { visits } = drawing;
  const menu = createSkinsMenu({ ...shared, skins, visits, check() {}, open(el, given) { if (its.broken) throw new Error('no editor'); its.place = el; return (its.editor = editorOf(el, given, log)); } });
  const blocksMenu = blocks ? createBlocksMenu({ ...shared, blocks, onBlock, visits, sees: () => !visits.isOpen, download: text => log.push(text) }) : null;
  const colorsMenu = colors ? createColorsMenu({ ...shared, colors, visits, open: choose, sees: () => !visits.isOpen, download: text => log.push(text) }) : null;
  const hatsMenu = hats ? createHatsMenu({ ...shared, hats, visits, check() {}, sees: () => !visits.isOpen, open(el, given) { its.place = el; return (its.editor = editorOf(el, given, log, 'hat')); } }) : null;
  render();
  t.after(() => { isOver = true; drawing.destroy(); menu.destroy(); hatsMenu?.destroy(); colorsMenu?.destroy(); blocksMenu?.destroy(); undo.destroy(); });
  const say = one => one.textContent.trim();
  return Object.assign(its, {
    menu, hats: hatsMenu, blocks: blocksMenu, colors: colorsMenu, drawing, visits, undo, all, find, row, without() { const el = document.createElement('div'); draw(el, section(null)); return el; }, container, redraw: queue, settle, isOpen: () => visits.isOpen,
    label: () => row.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label')?.split(':')[0] ?? 'Original',
    words: () => visits.notices().map(({ text }) => text), heard: () => container.querySelector('.said').textContent, focus: () => document.activeElement.dataset?.focus ?? null,
    tiles: () => row.querySelectorAll(kind === 'hat' ? '[data-focus^="hat:my-"]' : '[data-focus^="own:my-"]').map(one => `${say(one)}${one.querySelector('.stillmark') ? ' (unfinished)' : ''}${one.getAttribute('aria-pressed') === 'true' ? ' (on)' : ''}`),
    lines: () => row.querySelectorAll('.draft').map(one => ({ text: [...one.querySelector('.draft-name').childNodes].map(say).join(' | '), buttons: one.querySelectorAll('button').map(say) })),
    make: () => ({ off: find('skins:make').hasAttribute('aria-disabled'), why: find('skins:make').hasAttribute('aria-disabled') ? find('skins:make').getAttribute('title') : '' }),
    // A click, or the same button with the keyboard; and all that comes of it at once.
    async click(key) { if (!find(key)) throw new Error(`There is no ${key}: ${row.querySelectorAll('[data-focus]').map(one => one.dataset.focus).filter(one => /^(own|skin)/.test(one)).join(', ')}`); click(find(key)); await settle(); },
    async key(key) { const el = find(key); if (!el) throw new Error(`There is no ${key}`); el.focus(); send(el, 'click', { detail: 0 }); await settle(); },
    async back() { const what = await history.undo(); await settle(); return what; },
    async again() { const what = await history.redo(); await settle(); return what; },
    async escape() { press(its.place, 'Escape'); await settle(); },
  });
}

// Skins that answer what a test says. is: { skins, drafts, missing, noMore, unsent, can } of what there is; does: what a call answers,
// or a function for it; asked: the calls, in order: "remove bit my-…".
export function pretendSkins({ companions = ['bit'], designs = { bit: design('bit'), clawd: design('clawd') }, locked = [] } = {}) {
  const listeners = new Set(), asked = [], settings = new Map(), does = {}, is = { skins: [], drafts: [], missing: null, noMore: null, unsent: [], can: () => true };
  const all = Object.fromEntries(Object.entries(designs).map(([id, one]) => [id, { design: one }]));
  const runtime = { inspect: { all, cast: [] }, own: new Map(), getOptions: () => ({ companions }), getPreference: (_, otherwise) => otherwise, on: () => () => {},
    getCompanion: id => ({ skin: 'original', paint: {}, outfit: {}, parachute: { color: 'match', pattern: 'plain' }, does: {}, ...settings.get(id) }), setCompanion(id, next) { settings.set(id, { ...settings.get(id), ...next }); } };
  const call = (what, usual) => async (id, skin, ...more) => {
    asked.push(`${what} ${id}${typeof skin === 'string' ? ` ${skin}` : skin ? ` ${JSON.stringify(skin)}` : ''}${what === 'keep' || what === 'use' ? `: ${more[0]?.skin ?? more[0] ?? more[2]}` : ''}`);
    const answer = does[what];
    return (typeof answer === 'function' ? await answer(id, skin, ...more) : answer) ?? usual(id, skin, ...more);
  };
  const same = (id, skin) => ({ id: skin });
  const skins = { ready: Promise.resolve(), canHave: id => is.can(id), noMore: () => is.noMore, list: id => (id === 'bit' ? { skins: is.skins, drafts: is.drafts, missing: is.missing } : { skins: [], drafts: [], missing: null }), unsent: () => is.unsent,
    open: call('open', (id, how) => ({ id: how?.skin ?? NEW, from: how?.skin ? 'kept' : 'new', editor: { design: designs[id], id: how?.skin ?? NEW, name: how?.skin ? 'Sunset' : '' } })),
    keep: call('keep', (id, skin) => ({ id: skin, became: 'kept' })), use: call('use', (id, skin) => ({ id: skin, became: 'kept', worn: true })),
    ...Object.fromEntries(['wear', 'remove', 'removeForGood', 'restore', 'discard', 'undoDiscard'].map(what => [what, call(what, same)])),
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
  skins.asItIs = (id, skin) => { const { skins: kept, drafts: begun } = skins.list(id); return [...kept, ...begun].find(one => one.id === skin) ?? null; };
  const drafts = { all: () => [], unsent: () => [], problems: () => [], on: () => () => {}, async flush() { asked.push('flush'); return []; } };
  const made = { drawing: () => null, isMade: id => id.startsWith('my-'), get: id => (locked.includes(id) ? { locked: true } : null) };
  return { runtime, made, drafts, skins, is, does, asked, did: () => asked.splice(0), wears(id, skin) { settings.set(id, { ...settings.get(id), skin }); }, tell(id, answer) { for (const fn of [...listeners]) fn(id, answer); } };
}
export const NEW = 'my-000000000009', A = 'my-000000000001', B = 'my-000000000002', C = 'my-000000000003';
