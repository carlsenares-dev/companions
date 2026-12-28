// The small pictures of Add companions, standing alone: a grid to choose companions from, for a host that has no room for the menu. It fills
// its root, which needs a height of its own, and scrolls in it. No title and no way to close it: those are the host's.
//
//   const picker = mountPicker({ root, runtime, chosen: () => ids, pick: (id, on) => { … } });
//   picker.refresh(); picker.destroy();
//
// Who is chosen is the host's to know. A press only asks (pick), and what is seen is what chosen() says afterwards: one more can send
// another one home, or nothing changes. Nothing is saved here. None of the menu's pages comes along (tools/menu-picker.test.mjs).
import { language } from '../../engine/i18n.js';
import { companionName } from '../content.js';
import { createFocus, scrolls } from '../focus.js';
import { whenLost } from '../lost.js';
import { afterTyping, foundWords } from '../search.js';
import { addStyles } from '../styles.js';
import { t } from '../strings.js';
import { readLook } from '../theme.js';
import { wear } from './css/look.js';
import { css } from './css/picker.js';
import { calm, hop, kindsAmong, kindsRow, partsOf, pickOf, shownAmong } from './everybody.js';
import { along, edges, reveal } from './lists.js';
import { btn, icon, nobody, search } from './parts.js';
import { EVEN } from './pics.js';
import { draw, h, remove } from './tree.js';

const START = { kind: 'all', query: '', isSearching: false };
// (A long word can be parted in its middle, with a hyphen, where its tile is too narrow for it: never before its last letter.)
const parted = name => name.replace(/[^\s\u00AD-]{10,}/gu, word => { const letters = [...word], half = Math.ceil(letters.length / 2); return `${letters.slice(0, half).join('')}\u00AD${letters.slice(half).join('')}`; });

// root, runtime, nonce, themeRoot: as for mountSettings (menu.js). Those to choose from are the runtime's whose designs are here.
// look: { theme, color } (LOOK in ../theme.js), read again at every drawing. What it doesn't say is as it was chosen in the menu.
// chosen(): the ids of those that are there. pick(id, on): somebody wants this one there, or away. It may be a promise.
export function mountPicker({ root, runtime, nonce, themeRoot = null, look = {}, chosen, pick }) {
  const { all } = runtime.inspect, at = { ...START };
  const el = (name, ...inside) => { const node = Object.assign(document.createElement('div'), { className: name }); node.append(...inside); return node; };
  const tree = el('tree picker companions-drawn'), said = el('said'), container = el('companions-menu companions-picker', el('menu', tree), said);
  said.setAttribute('role', 'status');
  let queued = false, isGone = false;

  const focus = createFocus({ root, container, redraw: queue, reveal: show });
  const does = {
    goTo: focus.goTo,
    typing: afterTyping(text => said.replaceChildren(text)),
    along(event) { along(event, false, show); if (event.currentTarget.matches('.kinds')) showKind(); },
    turn(more) { Object.assign(at, more); begin(); },
  };
  // Another kind or another search begins at the top.
  function begin() {
    render();
    scrollBox().scrollTop = 0;
    showKind();
    fade();
  }
  // The search takes the place of the kinds. (Drawn at once: a phone shows its keyboard only for a field that has the focus before the press
  // is over.)
  function openSearch() { at.isSearching = true; focus.goTo('find'); begin(); }
  function endSearch(more = {}) { Object.assign(at, more, { query: '', isSearching: false }); focus.goTo('search'); begin(); }

  async function ask(id, on) {
    try { await pick(id, on); } catch (error) { console.error(error); }
    queue();
  }
  function tile(id, i, isOn) {
    const me = all[id], name = parted(companionName(me.design));
    return pickOf(me, EVEN.pick, { key: id, 'data-focus': `pick:${id}`, class: isOn ? 'tile-pick on' : 'tile-pick', 'aria-pressed': String(isOn), tabindex: i ? '-1' : null, onclick: () => ask(id, !isOn),
      // (A finger doesn't rest on anything: it presses.)
      onpointerenter: event => { if (event.pointerType !== 'touch') hop(event, me); } },
    h('span', { class: name.includes('\u00AD') ? 'name long' : 'name' }, name), isOn ? icon('check') : null);
  }
  const bar = (kinds, now, count) => h('div', { class: 'bar', key: 'bar' }, at.isSearching
    ? search(does, { value: at.query, count, find: query => does.turn({ query }), end: () => endSearch(), go: firstResult })
    : [btn(icon('search'), openSearch, { focus: 'search', kind: 'find', 'aria-label': t('frame.search'), title: t('frame.search') }), kindsRow(does, kinds, now)]);

  function queue() {
    if (queued || isGone) return;
    queued = true;
    queueMicrotask(() => { if (queued) render(); });
  }
  function render() {
    if (isGone) return;
    queued = false;
    const after = focus.before(), putBack = scrolls([scrollBox(), tree.querySelector('.kinds')].filter(Boolean)), now = focus.focused(), its = { ...readLook(runtime), ...look };
    for (const node of [container, themeRoot]) if (node) wear(node, its);
    container.lang = language();
    const on = new Set(chosen()), { kinds, chosen: kind, parts } = shownAmong(all, kindsAmong(all), at);
    const count = parts.reduce((n, { ids }) => n + ids.length, 0);
    if (!at.isSearching) does.typing.show('', () => foundWords(count));
    draw(tree, [bar(kinds, kind, count), h('div', { class: 'body scroll pictures', key: 'body' }, count ? partsOf(does, parts, kind?.key === 'all', (id, i) => tile(id, i, on.has(id)))
      : nobody({ goTo() {}, turn: endSearch }, { kind: 'all' }))], { isTypedIn: node => node === now, isInUse: node => node.contains(now) || node.matches(':hover') });
    putBack(); after(); fade();
  }

  // ---------- what scrolls ----------
  // A low host can make the bar scroll with the pictures.
  function scrollBox() {
    return /^(auto|scroll)$/.test(getComputedStyle(tree).overflowY) ? tree : tree.querySelector('.body');
  }
  function show(node) {
    const box = scrollBox();
    if (box?.contains(node)) reveal(node, box);
  }
  function firstResult() {
    const tile = tree.querySelector('.tile-pick');
    if (!tile) return;
    tile.focus({ preventScroll: true });
    show(tile);
  }
  // The kinds are one line that goes on at its side: what is chosen there, or has the focus, is brought into view, with a little of the next.
  const NEXT = 28;
  function showKind() {
    const row = tree.querySelector('.kinds'), now = focus.focused(), node = row && (row.contains(now) ? now : row.querySelector('.on'));
    if (!node) return;
    const one = node.getBoundingClientRect(), its = row.getBoundingClientRect();
    if (one.left < its.left + NEXT) row.scrollLeft += one.left - its.left - NEXT; else if (one.right > its.right - NEXT) row.scrollLeft += one.right - its.right + NEXT;
  }
  function fade() {
    edges(tree.querySelectorAll('.scroll'));
    const row = tree.querySelector('.kinds');
    if (!row) return;
    const gone = Math.abs(row.scrollLeft);       // (from right to left it's counted below zero)
    row.toggleAttribute('data-before', gone > 2);
    row.toggleAttribute('data-after', row.scrollWidth - row.clientWidth - gone > 2);
  }

  // Whoever types writes into the search, as in the menu: its field is there, with the focus, before the letter comes. (The space bar presses.)
  container.addEventListener('keydown', event => {
    if (at.isSearching && event.target.matches('input')) return;
    if (at.isSearching && event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation();
      endSearch();
      return;
    }
    if (event.defaultPrevented || event.key === ' ' || [...event.key].length !== 1 || event.metaKey || event.ctrlKey || event.altKey) return;
    openSearch();
  });
  tree.addEventListener('scroll', fade, true);

  const sizes = new ResizeObserver(fade), off = [runtime.on('change', queue), runtime.on('destroy', destroy), whenLost(queue)];
  function destroy() {
    if (isGone) return;
    isGone = true;
    does.typing.end();
    calm(container);
    for (const end of off) end();
    sizes.disconnect();
    removeStyles();
    remove(container);
  }
  const removeStyles = addStyles(root, css, { nonce });
  root.append(container);
  render();
  sizes.observe(container);
  return { refresh: queue, destroy };
}
