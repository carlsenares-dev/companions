// A companion's tab Moves with a person's own animations on it (ui/menu/own-moves.js, pages/moves-own.js), on a page without a browser: the
// page itself, drawn as the menu draws it, the menu's one visit to an editor (ui/drawing.js), Undo and Redo, an editor that does what it's
// told, and focus that goes where the menu sends it.
//
//   const page = await movesPage(t, window);                 // of a window (own-hosts-outside.mjs, animation-windows.mjs)
//   await page.make('walk');                           page.editor.draws(drawn(1, …), 'My walk');      await page.editor.use();
//   page.tiles('walk')      what stands in a group: ['Wobbles', '(My walk)', …], the ones that count in brackets, with their words behind them
//   page.lines()            what is said over the groups, and above the menu: page.words()
//   page.menu(id)           what its small menu has.    await page.choose(id, 'Delete')      one of those
//   await page.back()       Undo, and page.again() Redo: what they say was done
//   scene, asWorn: what an editor gets to show how a companion does it by itself (createOwnMoves). Without them it gets nothing for that
//   page.focus()            the key of what has the keyboard.    page.played      what the picture was asked to play: { key, how, design }
import { click, openPage, press, send } from './pretend-page.mjs';  // (first: it sets up a page without a browser)
import { settle } from './animation-windows.mjs';
import { loadAbilities } from '../../engine/abilities.js';
import { actionsFor, attackMoves } from '../../engine/catalog.js';
import { makeCompanion } from '../../engine/companion.js';
import { applySettings } from '../../engine/settings.js';
import { createDrawingMenu } from '../../ui/drawing.js';
import { createChanges } from '../../ui/menu/changes.js';
import { createHistory } from '../../ui/menu/history.js';
import { createOwnMoves } from '../../ui/menu/own-moves.js';
import { moves } from '../../ui/menu/pages/moves.js';
import { createPlace } from '../../ui/menu/place.js';
import { draw, h } from '../../ui/menu/tree.js';
import { createUndo } from '../../ui/undo.js';

// An editor: what is on its grid, with a stroke that can still be held. (What "Use it" is about is an object of its own, as in play-editor.js.)
function editorOf(el, given, log) {
  const { play, colors, follows, on } = given;
  let now = { out: play ? { play, colors, follows, on } : null, name: given.name }, held = null, using = null;
  const put = (out, name = now.name, why = null) => { now = { out, name }; return given.onChange(out, name, why, true); };
  const end = () => { if (held) { const stroke = held; held = null; put(...stroke); } };
  return {
    given, now() { end(); log.push('now'); return now; }, using: () => using, kept: value => log.push(`bar ${value}`), focus() { log.push('grid'); el.focus(); }, destroy: () => log.push('destroy'),
    draws: put, hold(...stroke) { held = stroke; }, goBack: () => given.onBack(), use() { end(); return given.onDone({ ...now.out, name: now.name }); },
  };
}

export async function movesPage(t, window, { chosen = 'bit', ways = 'tiles', lives = true, brings = true, scene = null, asWorn = null } = {}) {
  const { runtime, made, drafts, animations } = window, { body } = openPage(), log = [], container = document.createElement('div'), tree = document.createElement('div'), editing = document.createElement('div');
  body.append(container); container.append(tree, editing);
  let isLost = false, instead = [], wanted = null, queued = false, isOver = false, laid = [];
  // Who is there, wearing and doing what was chosen for it.
  const bodies = new Map(), all = new Proxy(runtime.inspect.all, { get(from, id) {
    if (!from[id]) return undefined;
    const { design } = from[id], had = bodies.get(id), me = had?.design === design ? had : makeCompanion(design, 1);
    bodies.set(id, me);
    applySettings(me, runtime.getCompanion(id));
    return me;
  } });
  await loadAbilities(Object.values(runtime.inspect.all).map(({ design }) => design));      // (what they're called)
  const keys = ({ design }) => ['near', 'nap', 'pests:bug', ...[...actionsFor(design), ...attackMoves(design)].map(({ id }) => id)];
  const seen = { ...runtime, inspect: { ...runtime.inspect, all }, isReady: id => !!runtime.inspect.all[id], showMe: { list: id => keys(all[id]).map(key => ({ key })) }, getOptions: () => ({ companions: [chosen], events: {}, activity: 'normal' }) };
  const its = { chosen, log, editor: null, played: [], said: [], downloads: [], answer: { played: true, reason: null, inPicture: true }, redraws: 0, did: () => log.splice(0) };
  const find = key => container.querySelectorAll(`[data-focus="${key}"]`)[0] ?? null;
  function queue() {
    its.redraws++;
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (!isOver) render(); });
  }
  const undo = createUndo({ container, redraw: queue }), history = createHistory(), place = createPlace(), around = { ownMoves: null, onScreen: () => ({ on: true }) };
  const say = text => { its.said.push(text); };
  const does = { place, runtime: seen, around, host: { rows: () => [] }, look: { moves: ways }, get lives() { return its.lives; }, redraw: queue, say, lay: one => laid.push(one), reveal() {},
    lost: (...to) => { instead = to; queue(); }, goTo: key => { wanted = key; queue(); }, fold(key, open) { place.fold(key, open); queue(); },
    pop(key) { place.pop = key; render(); if (key) container.querySelector('.pop button')?.focus(); },
    cannotShow: () => false, isPlaying: (id, key, how = {}) => JSON.stringify(its.playing ?? null) === JSON.stringify([id, key, how]),
    async play(id, key, how = {}, design = null) { its.played.push({ key, how, design }); return its.answer; } };
  Object.assign(does, createChanges({ runtime: seen, around, everyone: null, history, say, redraw: queue }));
  its.lives = lives;
  function render() {
    const at = document.activeElement, focusKey = container.contains(at) ? at.dataset.focus : null, had = tree.contains(at) || isLost;
    laid = [];
    if (visits.isOpen) return;
    if (all[place.id]) { const page = moves(place, does); draw(tree, [h('div', { key: 'page' }, page), laid], { facts: [], isHeld: () => false, isTypedIn: node => at?.tag === 'input' && node.contains(at), isInUse: node => node.contains(at) }); } else draw(tree, []);
    const next = find(wanted) ?? (container.contains(at) ? find(focusKey) : null) ?? (had ? instead.map(find).find(Boolean) : null);
    if (next && next !== document.activeElement) next.focus();
    if (next && next.tag === 'input') send(next, 'focus');
    isLost = had && !next;
    instead = []; wanted = null;
  }
  const show = id => { log.push(`moves of ${id}`); place.go('one', { id, tab: 'moves' }); queue(); };
  const shared = { made, runtime: seen, undo, redraw: queue, focus: does.lost, deletedChanged: () => log.push('deleted ones') };
  const drawing = createDrawingMenu({ ...shared, drafts, show, settled: async () => {}, tellScreen() {}, isOurs: () => true, open() { throw new Error('a companion’s editor'); }, check() {}, build: () => ({}),
    opened(el) { undo.clear(); around.ownMoves?.left(); isLost = tree.contains(document.activeElement); editing.append(el); log.push('opened'); },
    closed(el, hadFocus) { el.remove(); isLost ||= hadFocus || document.activeElement === document.body; log.push('closed'); render(); } });
  const { visits } = drawing;
  if (brings) around.ownMoves = createOwnMoves({ ...shared, animations, visits, check() {}, scene, asWorn, show, sees: id => its.isSeen !== false && place.page === 'one' && place.id === id && !visits.isOpen, did: change => does.did(change), download: (text, file) => its.downloads.push({ text, file }),
    open(el, given) { if (its.broken) throw new Error('no editor'); its.place = el; return (its.editor = editorOf(el, given, log)); } });
  place.go('one', { id: chosen, tab: 'moves' });
  render();
  t.after(() => { isOver = true; drawing.destroy(); around.ownMoves?.destroy(); undo.destroy(); });

  const text = one => one?.textContent.trim() ?? '', part = key => { const names = { walk: 'Movement', sleep: 'Sleep', travel: 'Travel', free: 'Free time', dances: 'Dances', attacks: 'Attacks', basics: 'Basics' }; return tree.querySelectorAll('section').find(one => one.getAttribute('data-part') === names[key]) ?? null; };
  const button = key => { const el = find(key); if (!el) throw new Error(`There is no ${key}: ${container.querySelectorAll('[data-focus]').map(one => one.dataset.focus).filter(one => /my-|^moves:/.test(one)).join(', ')}`); return el; };
  const rowOf = one => {
    const name = one.querySelector('.name'), small = text(one.querySelector('small')), check = one.querySelector('.check'), says = small ? `: ${small}` : '', isOn = check?.getAttribute('aria-checked') === 'true';
    const called = one.querySelector('input') ? `[${one.querySelector('input').value}]` : text(name).slice(0, small && name.querySelector('small') ? -small.length : undefined);   // (with a picture, the words stand on that)
    return `${isOn ? `(${called})` : called}${says}`;
  };
  return Object.assign(its, {
    drawing, visits, undo, own: around.ownMoves, place, does, all, find, container, history, settle, render, redraw: queue, isOpen: () => visits.isOpen, part,
    tiles: key => (part(key)?.querySelectorAll('.movetile, .move, .yours') ?? []).map(one => (one.classList.contains('was') || one.classList.contains('yours') ? `* ${text(one.tag === 'p' ? one : one.querySelector('p'))}` : one.classList.contains('add') ? '+' : rowOf(one))),
    theirs(key) { return its.tiles(key).filter((_, i) => { const one = part(key).querySelectorAll('.movetile, .move, .yours')[i]; return one.classList.contains('was') || one.classList.contains('yours') || !!one.querySelector('.dots'); }); },
    groups: () => tree.querySelectorAll('section').map(one => one.getAttribute('data-part')),
    lines: () => tree.querySelectorAll('.note').map(one => ({ text: text(one.querySelector('p')), buttons: one.querySelectorAll('button').map(text) })),
    words: () => visits.notices().map(one => one.text), heard: () => text(container.querySelector('.said')), focus: () => document.activeElement.dataset?.focus ?? null,
    isOn: key => button(key).getAttribute('aria-checked') === 'true', why: key => (button(key).hasAttribute('aria-disabled') ? button(key).getAttribute('title') : null),
    // A click, or the same button with the keyboard; and all that comes of it at once.
    async click(key) { click(button(key)); await settle(); },
    async key(key) { const el = button(key); el.focus(); send(el, 'click', { detail: 0 }); await settle(); },
    async make(group, moment) {
      await its.click(`moves:new:${group}`);
      if (place.pop) {
        const choices = container.querySelectorAll('.pop button');
        const pick = moment ? choices.find(one => text(one) === moment) : choices[0];
        if (!pick) throw new Error(`No ${moment} in ${group}`);
        click(pick);
        await settle();
      }
    },
    async menu(id) { if (place.pop !== `own:more:${id}`) await its.click(`own:more:${id}`); const list = container.querySelectorAll('.pop button').map(one => (one.hasAttribute('aria-disabled') ? `${text(one)} (${one.getAttribute('title')})` : text(one))); return list; },
    async choose(id, what, { byKey = false } = {}) {
      await its.menu(id);
      const one = container.querySelectorAll('.pop button').find(item => text(item.querySelector('b')) === what);
      if (!one) throw new Error(`There is no ${what} in its menu`);
      if (byKey) { one.focus(); send(one, 'click', { detail: 0 }); } else click(one);
      await settle();
    },
    async types(id, name, how = 'Enter') {
      await its.choose(id, 'Rename');
      const field = button(`own:name:${id}`);
      field.value = name;
      if (how === 'blur') send(field, 'blur'); else press(field, how);
      await settle();
    },
    async back() { const what = await history.undo(); await settle(); return what; },
    async again() { const what = await history.redo(); await settle(); return what; },
    async escape() { press(its.place, 'Escape'); await settle(); },
  });
}
