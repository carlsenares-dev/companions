// The animations somebody drew for their companion, where the tab "Animations" (animations.js) shows them: over all of its rows the
// button to make one, first in the open row those for that moment, and under the rows those for a moment the companion doesn't
// have any more. Each has a still picture, its name, Change and Delete. Which there are and what is on: own-moves.js.
//
//   const owns = createOwnRows({ t, on: { pick(id), remove(id), change(id, from), make(as, from) } })
//                              from: the key (data-focus) of what was pressed. as: a moment, null: they choose it there
//   owns.top, owns.gone        the elements over and under the rows
//   owns.row(as)               the one for a row. It's empty until show() has that row open
//   owns.show({ own, colors, open, why })     own: ownMoves(...). colors: shownColors(...). open: the row that is open, or null.
//                              why: why nobody can draw one now, { text, isBrief }, or null. isBrief: only for a moment, so it
//                              has no line of its own that would move everything under it
//   owns.focus(id)             the keyboard's focus to that one, if it can be seen. Gives whether it is there
//   owns.destroy()
//
// For the keyboard those of a row are one stop, like the tiles: the arrow keys go from one to the next. From the one it's on the Tab
// key goes on to its Change and its Delete.
import { isSwitched } from '../../engine/play-moments.js';
import { t as menu } from '../../ui/strings.js';
import { whenLost } from '../../ui/lost.js';
import { MOST } from '../source.js';
import { button, h, icon } from './kit.js';
import { drawPicture, seenPart } from './picture-row.js';

const ROOM = [60, 54];                                         // CSS pixels for a picture
// (The first one is mostly the companion as it stands, and so the same for all of them.)
const stillOf = ({ pictures }) => pictures[Math.floor(pictures.length / 2)].art;
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };
// A button that can't be pressed now says why, and can still be reached for that.
function closed(el, why, title) {
  if (why) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
  if (el.title !== (why?.text ?? title)) el.title = why?.text ?? title;
}

export function createOwnRows({ t, on }) {
  let noNew = null, noChange = null;                           // why there can't be one more now, and why none can be opened: { text, isBrief }

  // The way to a new one: a button and, while there can't be one, a line that says why.
  function createWay(as, text) {
    const from = as ? `own:make:${as}` : 'own:make', says = h('p', { class: 'ed-words', role: 'status', hidden: true });
    const press = button({ name: 'plus', label: text, text, focus: from, press: () => { if (!noNew) on.make(as, from); } });
    if (as) press.setAttribute('aria-label', menu('moves.own.newIn', { group: t(`when.${as}`) }));
    return { press, el: h('div', { class: 'ed-make' }, press, says), show() { closed(press, noNew, text); put(says, noNew && !noNew.isBrief ? noNew.text : ''); says.hidden = !says.textContent; } };
  }

  // ---------- one of them ----------
  function createItem(id, as) {
    const canvas = h('canvas', { 'aria-hidden': 'true' }), called = h('b', { dir: 'auto' }), says = h('small', {}), inside = [h('span', { class: 'ed-film' }, canvas), h('span', { class: 'ed-called' }, called, says)];
    // (One whose moment is gone can't be picked.)
    const face = as ? h('button', { type: 'button', 'data-focus': `own:${id}`, onclick: () => on.pick(id) }, inside, isSwitched(as) && h('i', { 'aria-hidden': 'true' }, icon('check'))) : h('div', {}, inside);
    const does = (what, press) => h('button', { type: 'button', class: 'btn', 'data-focus': `own:${what}:${id}`, onclick: press }, t(`own.${what}`));
    const change = does('change', () => { if (!noChange) on.change(id, `own:change:${id}`); }), remove = does('delete', () => on.remove(id));
    let drawn = null;                                          // what its picture was drawn from: { play, colors }
    function draw() { const art = stillOf(drawn.play); drawPicture(canvas, { art, colors: drawn.colors, part: seenPart([art]), room: ROOM }); }
    return { id, again() { canvas.width = 0; draw(); },        // (its size anew: a canvas the browser has lost has lost its settings, too)
      stops: as ? [face, change, remove] : [change, remove], el: h('div', { class: 'ed-own' }, face, h('div', { class: 'ed-does' }, change, remove)),
      show({ play, on: isOn, plays, why }, colors) {
        const { name } = play;
        put(called, name); put(says, why ? ['kind', 'hop', 'fight', 'win', 'lose'].includes(why) ? menu('moves.own.cannot') : t(`own.no.${why}`) : ''); says.hidden = !why;
        face.className = `ed-tile${plays ? ' on' : why ? ' ed-waits' : ''}`;
        if (as) face.setAttribute('aria-pressed', String(isOn));
        for (const [el, text, no] of [[change, t('own.changeOne', { name }), noChange], [remove, t('own.deleteOne', { name }), null]]) { el.setAttribute('aria-label', text); closed(el, no, text); }
        if (drawn?.play === play && drawn.colors === colors) return;
        drawn = { play, colors };
        draw();
      } };
  }

  // ---------- those of a row, or those that are gone ----------
  function createList(as, label) {
    const way = as && createWay(as, menu('moves.own.new')), items = new Map(), box = h('div', { class: 'ed-owns', role: 'group', 'aria-label': label });
    let shown = [], stop = null;                               // stop: the id of the one the Tab key gets to
    const itemOf = target => shown.find(one => one.el.contains(target)), turn = () => { for (const one of shown) for (const el of one.stops) el.tabIndex = one.id === stop ? 0 : -1; };
    box.addEventListener('focusin', e => { const item = itemOf(e.target); if (item && item.id !== stop) { stop = item.id; turn(); } });
    box.addEventListener('keydown', e => {
      const item = itemOf(e.target), at = shown.indexOf(item), ahead = getComputedStyle(box).direction === 'rtl' ? -1 : 1;
      if (!item || e.metaKey || e.ctrlKey || e.altKey) return;
      const to = { Home: 0, End: shown.length - 1, ArrowUp: at - 1, ArrowDown: at + 1, ArrowLeft: at - ahead, ArrowRight: at + ahead }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      shown[to]?.stops[item.stops.indexOf(e.target)]?.focus();
    });
    return {
      box, find: id => shown.find(one => one.id === id), again() { for (const one of items.values()) one.again(); },
      show(list, colors, canMake = true) {
        const active = box.getRootNode().activeElement, held = itemOf(active), was = shown.indexOf(held);
        for (const id of [...items.keys()]) if (!list.some(one => one.id === id)) items.delete(id);
        shown = list.map(one => { if (!items.has(one.id)) items.set(one.id, createItem(one.id, as)); items.get(one.id).show(one, colors); return items.get(one.id); });
        const add = canMake && way;
        if (add) add.show();
        const now = [...shown.map(one => one.el), ...(add ? [add.el] : [])];
        if (now.length !== box.children.length || now.some((el, i) => el !== box.children[i])) box.replaceChildren(...now);
        if (!shown.some(one => one.id === stop)) stop = (shown[was] ?? shown.at(was < 0 ? 0 : -1))?.id ?? null;
        turn();
        // The keyboard stays where it was. When that one is deleted it goes to the one that has its place now, but not to its Delete.
        if (held && shown.includes(held)) active.focus({ preventScroll: true });
        else if (held) (shown.find(one => one.id === stop)?.stops[0] ?? (add || top).press).focus({ preventScroll: true });
      },
    };
  }

  const top = createWay(null, t('own.make')), rows = new Map(), gone = createList(null, t('own.gone'));
  const row = as => { if (!rows.has(as)) rows.set(as, createList(as, t('own.list', { when: t(`when.${as}`) }))); return rows.get(as); };
  const unheard = whenLost(() => { for (const list of [...rows.values(), gone]) list.again(); });
  return {
    top: top.el, gone: gone.box, row: as => row(as).box, destroy: unheard,
    show({ own, colors, open, why, off }) {
      noChange = why; noNew = why ?? (own.isFull ? { text: t('own.most', { n: MOST.plays }), isBrief: false } : null);
      top.show();
      gone.show(own.gone, colors); gone.box.hidden = !own.gone.length;
      const list = own.rows[open];
      if (list) row(open).show(open === 'pointer' && off ? list.map(one => ({ ...one, on: false, plays: false })) : list, colors, open !== 'travel' || !own.rows.fly);
    },
    focus(id) {
      const item = [...rows.values(), gone].map(list => list.find(id)).find(one => one?.el.isConnected);
      item?.stops[0].focus({ preventScroll: true });
      item?.el.scrollIntoView({ block: 'nearest' });
      return !!item;
    },
  };
}
