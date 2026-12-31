// The tab "Animations": a row for each moment (moves.js) that says what the companion does then, one of them open, with a tile for
// each move it can have: its picture (films.js) and its name. A tile stays the same element while its row is open, so the
// pointer and the keyboard keep their place on it whatever is picked. The ones somebody drew for it are in there, too, and the
// ways to draw one: own-rows.js.
//   const list = createAnimations(el, { t, on: { moment(as), animate(as, id), needs(part), own } })     own: see own-rows.js
//   list.show({ rows, own, colors, why, open, message, design, off })     rows: momentsOf(...), null while nobody can see them. own,
//                      colors, why: see own-rows.js. design: what the pictures are of. off: its switch for playing with the
//                      pointer is off, so it does none of that by itself
//   list.focusOwn(id)  the keyboard's focus to one somebody drew. Gives whether it's there
//   list.wait(on)      somebody is drawing         list.destroy()
import { ability, importMoves } from '../../engine/abilities.js';
import { forAll } from '../../engine/activity.js';
import { ACTIONS } from '../../engine/catalog.js';
import { MADE_MOVES } from '../../engine/made-moves.js';
import { isSwitched } from '../../engine/play-moments.js';
import { actionName, attackName, hopName, sleepName, walkName } from '../../ui/content.js';
import { sentences, t as menu } from '../../ui/strings.js';
import { GENERAL, STAND } from '../film-moves.js';
import { createFilms } from './films.js';
import { h, icon } from './kit.js';
import { UP } from './moves.js';
import { createOwnRows } from './own-rows.js';

const POINTED = 150;                                           // ms the pointer or the keyboard is on a tile until it moves
const SWITCH = ACTIONS.find(({ id }) => id === 'pointer');     // for playing with the pointer, on the companion's page

export function createAnimations(el, { t, on }) {
  let blind = false;                                           // there are no pictures in this browser
  const films = createFilms({ unable() { blind = true; el.classList.add('ed-names'); } }), rows = new Map(), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const owns = createOwnRows({ t, on: on.own });
  let last = null, named = false, naming = null, gone = false;
  el.classList.add('ed-moves');

  // ---------- names ----------
  // A move has its name in its own module.
  function name(as, id) {
    if (id === GENERAL) return t('general');
    if (as === 'pointer' && id === null) return t('jumpsAtIt');
    if (as === 'fly') return t('fliesItself');
    if (!named) return '';
    if (as === 'hop') return id === null ? walkName({ moves: { walk: 'hop' } }) : hopName({ moves: { hop: id } });
    if (as === 'walk') return walkName({ moves: { walk: id } });
    if (as === 'sleep') return sleepName({ moves: { sleep: id } });
    if (as === 'attack') return attackName({ moves: { attack: id } });
    return actionName({ own: true, id, label: ability(id)?.label ?? id });
  }
  function loadNames() {
    naming ??= importMoves(Object.entries(MADE_MOVES).flatMap(([id, { as }]) => as.map(one => ({ moves: { [one]: isSwitched(one) ? [id] : id } })))).catch(console.error).then(() => { named = true; if (!gone && last?.rows) show(last); });
  }
  // (Theirs first. Those have their names already. off: its switch for playing with the pointer, as in show().)
  function doesNow({ as, on: ids }, { rows: all }, off) {
    if (as === 'pointer' && off) return t('noMoves');
    const played = (all[as] ?? []).filter(one => one.plays), n = played.length + ids.length;
    if (!n) return t(['dance', 'fight', 'win', 'lose'].includes(as) ? 'fliesItself' : 'noMoves');    // (it dances the ready ones: those are switches of its settings, and no tiles)
    const move = played[0]?.play.name ?? (named || ids[0] === GENERAL || as === 'fly' ? name(as, ids[0]) : '');
    return n === 1 || !move ? move : t('andMore', { move, n: n - 1 });
  }
  // Under the head: there are too many already, its switch is off, or something was picked that doesn't fit now.
  function words(row, { open, message, off }) {
    if (open === row.as && message?.at === 'moves') return t(message.key);
    if (open === row.as && row.as === 'pointer' && forAll.events.pointer === false) return menu('moves.offForAll');
    if (open === row.as && row.as === 'pointer' && off) return t('pointerOff', { action: actionName(SWITCH), group: menu('moves.free') });
    if (!row.waits.length || !named) return '';
    const [{ id, needs }] = row.waits;
    return sentences(t(`waits.${needs}`, { move: name(row.as, id) }), !(row.several && row.on.length > 1) && t('untilThen', { move: name(row.as, row.on[0]) }));
  }

  // ---------- a row ----------
  function create(as) {
    const now = h('small', {}), says = h('p', { class: 'ed-words', role: 'status', hidden: true });
    const head = h('button', { type: 'button', class: 'ed-known-head', 'data-focus': `moment:${as}`, onclick: () => on.moment(as) }, h('span', {}, t(`when.${as}`)), now, icon('down'));
    return { as, now, says, head, el: h('div', { class: 'ed-known', 'data-part': as }, head, says), tiles: null };
  }
  const domId = id => id ?? 'plain';
  function createTiles(row) {
    const box = h('div', { class: 'ed-tiles', role: row.several ? 'group' : 'radiogroup', 'aria-label': t(`when.${row.as}`), onkeydown: arrows,
      onpointerover: e => { if (e.pointerType !== 'touch') point(e.target.closest('.ed-tile')); }, onpointerleave: () => point(null), onfocusin: e => { rove(e.target); if (e.target.matches(':focus-visible')) point(e.target.closest('.ed-tile')); }, onfocusout: () => point(null) });
    return { box, all: new Map(), more: false, list: '' };
  }
  function createTile(row, { id }) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), called = h('b', {}), says = h('small', {}), key = `${row.as}:${domId(id)}`;
    const tile = h('button', { type: 'button', class: 'ed-tile', role: row.several ? null : 'radio', 'data-focus': `move:${key}`, tabindex: '-1', onclick: () => press(row.as, id) },
      h('span', { class: 'ed-film' }, canvas), h('span', { class: 'ed-called' }, called, says), row.several && h('i', { 'aria-hidden': 'true' }, icon('check')));
    return { id, key, el: tile, canvas, called, says };
  }
  function press(as, id) {
    const tile = last.rows.find(one => one.as === as).tiles.find(one => one.id === id);
    if (tile.needs) on.needs(tile.part); else on.animate(as, id);
  }
  const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function drawTiles(mine, row) {
    const tiles = mine.tiles, behind = row.tiles.some(one => one.more);
    tiles.more ||= row.opens;
    const shown = row.tiles.filter(one => !one.more || tiles.more), list = shown.map(({ id }) => domId(id)).join(' ');
    for (const one of shown) {
      if (!tiles.all.has(one.id)) tiles.all.set(one.id, createTile(row, one));
      const { el: tile, called, says } = tiles.all.get(one.id), text = one.needs ? t(`lacks.${one.needs}`) : one.stays ? t('stays') : '';
      tile.className = `ed-tile${one.on ? ' on' : ''}${one.needs ? ' ed-gray' : ''}${one.waits ? ' ed-waits' : ''}${one.stays ? ' ed-stays' : ''}`;
      tile.setAttribute(row.several ? 'aria-pressed' : 'aria-checked', String(one.on));
      put(called, name(row.as, one.id)); put(says, text);
      says.hidden = !text;
    }
    if (list !== tiles.list) {
      const added = tiles.list && shown.length > tiles.list.split(' ').length && shown.find(one => one.more), held = el.getRootNode().activeElement;
      tiles.list = list;
      // Behind "More" the moods have a head each. In front of it they only follow one another.
      let mood = null;
      tiles.box.replaceChildren(...shown.flatMap(one => {
        const head = one.more && one.mood && one.mood !== mood ? [h('p', { class: 'ed-mood' }, t(`mood.${one.mood}`))] : [];
        if (one.more) mood = one.mood;
        return [...head, tiles.all.get(one.id).el];
      }), ...(behind && !tiles.more ? [h('button', { type: 'button', class: 'btn ed-more', 'data-focus': `more:${row.as}`, onclick: () => { tiles.more = true; show(last); reveal(mine.el); el.getRootNode().activeElement?.scrollIntoView({ block: 'nearest' }); } }, t('moreMoves'))] : []));
      if (added) tiles.all.get(added.id).el.focus({ preventScroll: true }); else if (held?.isConnected && tiles.box.contains(held)) held.focus({ preventScroll: true });
    }
    // One of them is where the keyboard comes in: the one it was on last, else the first that is on.
    const all = shown.map(({ id }) => tiles.all.get(id).el);
    if (all.length && !all.some(one => one.tabIndex === 0)) (all[shown.findIndex(one => one.on)] ?? all[0]).tabIndex = 0;
    return shown;
  }

  // ---------- keyboard and pointer ----------
  function rove(target) {
    const tile = target.closest?.('.ed-tile');
    if (tile) for (const one of tile.parentElement.querySelectorAll('.ed-tile')) one.tabIndex = one === tile ? 0 : -1;
  }
  function arrows(e) {
    if (e.metaKey || e.ctrlKey || e.altKey || !e.target.matches('.ed-tile')) return;
    const all = [...e.currentTarget.querySelectorAll('.ed-tile')], at = all.indexOf(e.target), here = e.target.getBoundingClientRect(), ahead = getComputedStyle(el).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    // Up and down: the nearest one in the next line of tiles that way.
    const inLine = way => { const lines = all.map(one => [one, one.getBoundingClientRect()]).filter(([, box]) => way * (box.top - here.top) > 4), near = Math.min(...lines.map(([, box]) => way * box.top));
      return lines.filter(([, box]) => way * box.top < near + 4).sort((a, b) => Math.abs(a[1].left - here.left) - Math.abs(b[1].left - here.left))[0]?.[0]; };
    const to = e.key === 'Home' ? all[0] : e.key === 'End' ? all.at(-1) : e.key === 'ArrowUp' ? inLine(-1) : e.key === 'ArrowDown' ? inLine(1) : e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? all[at + (e.key === ahead ? 1 : -1)] : null;
    if (to === null) return;
    e.preventDefault();
    to?.focus();
  }
  let pointed = null, soon = 0;
  function point(tile) {
    if (tile === pointed) return;
    clearTimeout(soon);
    pointed = tile;
    films.point(null);
    if (!tile || calm.matches) return;
    soon = setTimeout(() => { const mine = [...rows.values()].flatMap(one => [...one.tiles?.all.values() ?? []]).find(one => one.el === tile); if (mine && !tile.classList.contains('ed-gray')) films.point(mine.key); }, POINTED);
  }

  // ---------- all of it ----------
  function show(next) {
    const was = last;
    last = next;
    if (!next.rows) { if (was?.rows) { point(null); films.tiles([]); } return; }
    loadNames();
    films.drawing(next.design);
    el.classList.toggle('ed-names', blind || !next.design);
    const held = el.getRootNode().activeElement, all = next.rows.map(({ as }) => { if (!rows.has(as)) rows.set(as, create(as)); return rows.get(as); }), there = [owns.top, ...all.map(mine => mine.el), owns.gone];
    if (there.some((one, i) => el.children[i] !== one) || el.children.length !== there.length) el.replaceChildren(...there);
    const off = next.off || forAll.events.pointer === false;
    owns.show({ ...next, off });
    let tiles = [], opened = null;
    for (const [i, row] of next.rows.entries()) {
      const mine = all[i], open = next.open === row.as, text = words(row, next);
      put(mine.now, doesNow(row, next.own, off)); put(mine.says, text);
      mine.says.hidden = !text;
      mine.head.setAttribute('aria-expanded', String(open));
      mine.el.classList.toggle('open', open);
      const its = next.own.rows[row.as] ? [owns.row(row.as)] : [];
      if (!open) { if (mine.tiles) { const parts = [...its, mine.tiles.box]; if (parts.some(one => one.contains(held))) mine.head.focus({ preventScroll: true }); for (const one of parts) one.remove(); mine.tiles = null; } continue; }
      if (!mine.tiles) { mine.tiles = createTiles(row); mine.el.append(...its, ...(row.tiles.length ? [mine.tiles.box] : [])); opened = mine; }
      tiles = drawTiles(mine, row).map(one => { const { key, canvas } = mine.tiles.all.get(one.id); return one.needs ? { key: 'stand', move: STAND, canvas } : { key, move: moveOf(row.as, one.id), canvas }; });
    }
    const list = tiles.map(one => one.key).join(' ');
    if (list !== shownTiles || opened || !was?.rows) { shownTiles = list; if (opened) point(null); films.tiles(tiles); }
    if (opened) reveal(opened.el);
  }
  // (How it flies by itself is the way it goes far by itself.)
  const moveOf = (as, id) => (as === 'fly' ? { as: 'travel', id: UP } : { as, id });
  let shownTiles = '';
  // As much of the row that was opened as there is room for, its head at the top at most.
  function reveal(row) {
    const box = el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'visible' ? el : el.closest('.ed-body'), here = row.getBoundingClientRect(), room = box.getBoundingClientRect(), over = parseFloat(getComputedStyle(box).scrollPaddingTop) || 0;
    const below = here.bottom + 8 - room.bottom, above = here.top - 4 - room.top - over;
    if (above < 0) box.scrollTop += above; else if (below > 0) box.scrollTop += Math.min(below, above);
  }

  return {
    show, focusOwn: owns.focus,
    wait: films.wait,
    destroy() { gone = true; clearTimeout(soon); films.destroy(); owns.destroy(); },
  };
}
