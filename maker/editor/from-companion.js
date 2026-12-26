// The page on which somebody picks one of our companions to begin with a copy of it (start.js puts it in the place of the
// first question): a search field and all that can be copied on the left, and beside it the one that's picked with its copy,
// both large. Working out a copy (../copy.js) takes up to a tenth of a second, so it's done for the one that is picked, once
// what the page says about it was painted.
import { loadEveryone } from '../../engine/designs.js';
import { makeCompanion } from '../../engine/companion.js';
import { companionName, groupName, groupOf, inListOrder } from '../../ui/content.js';
import { afterPaint, nextIn } from '../../ui/dom.js';
import { fitScale, lazyPicture, picture, sprites } from '../../ui/portrait.js';
import { search } from '../../ui/search.js';
import { t as menuText } from '../../ui/strings.js';
import { copyOf } from '../copy.js';
import { build } from '../plans/free.js';
import { h, icon } from './kit.js';

// Those copyOf gives nothing for, so nobody is offered them. (Finding out takes seconds for all; tools/copies.test.mjs does.)
export const NOT_COPIED = ['almost', 'hermit-crab', 'goldfish', 'apollo', 'frankenstein', 'nota-bot', 'white-rabbit'];
export const canCopy = id => !NOT_COPIED.includes(id);

const SMALL = { w: 44, h: 40 }, LARGE = 168;
const lookOf = design => makeCompanion(design, 1).look;

// What a person would call what stays with the companion, for the codes of copyOf's `lost`. (Its drawings for a move are part
// of that move for whoever looks at it.)
const WORDS = { moves: 'moves', poses: 'moves', skins: 'skins', seeThrough: 'seeThrough', moving: 'moving', held: 'held', blink: 'blink' };
export function lostWords(t, lost, name) {
  const [a, b, ...more] = [...new Set(lost.map(code => WORDS[code]))].map(word => t(`lost.${word}`));
  return a ? t(more.length ? 'lost.more' : b ? 'lost.two' : 'lost.one', { a, b, name }) : null;
}

// t: the editor's texts; onStart(source, { name }): it begins with that copy. state: what state() gave when it was left before. copy: how
// one is made (tests give their own).
export function createFromCompanion({ t, onStart, state = null, copy: copied = copyOf }) {
  let query = state?.query ?? '', chosen = state?.chosen ?? null, everyone = [], goes = null, call = null, gone = false;
  const copies = state?.copies ?? new Map();                   // id -> { source, lost, design } or null; what isn't in it wasn't tried
  const nameOf = id => companionName(everyone.find(one => one.design.id === id).design);

  const find = h('input', { type: 'text', 'data-focus': 'ours:find', placeholder: menuText('find'), 'aria-label': menuText('find'), autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: () => { query = find.value; list.scrollTop = 0; draw(); tell(); } });
  find.value = query;
  const list = h('div', { class: 'list grid', role: 'listbox', 'aria-label': t('ours.which') }), nobody = h('div', { class: 'empty', hidden: true }, h('p'));
  const beside = h('div', { class: 'ed-picked' }), said = h('div', { class: 'said', role: 'status' });
  const element = h('div', { class: 'ed-ours' }, h('div', { class: 'ed-ours-list' }, h('label', { class: 'search' }, icon('search'), find), list, nobody), beside, said);
  const picks = () => [...list.querySelectorAll('.tile-pick')], pickOf = id => picks().find(one => one.dataset.id === id);
  const say = text => said.replaceChildren(h('span', {}, text));   // (a new element, so the same words are read again)

  // ---------- the list ----------
  const entry = ({ design }) => h('div', { class: 'tile', role: 'presentation' }, h('button', { type: 'button', role: 'option', class: 'tile-pick', 'data-id': design.id, 'data-focus': `ours:${design.id}`, title: companionName(design), onclick: () => pick(design.id), ondblclick: () => begin(design.id) },
    h('span', { class: 'tile-pic' }, lazyPicture(() => [design, lookOf(design)], SMALL)), h('span', { class: 'tile-name' }, companionName(design))));
  const section = (title, members) => (members.length ? h('section', { class: 'group', role: 'group', 'aria-label': title }, h('h3', { 'aria-hidden': 'true' }, title), h('div', { class: 'tiles', role: 'presentation' }, members.map(entry))) : null);
  let found = 0;
  function draw() {
    const { named, described } = search(everyone, query);
    found = named.length + described.length;
    list.replaceChildren(...[...new Set(named.map(one => groupOf(one.design)))].map(group => section(groupName(group), named.filter(one => groupOf(one.design) === group))), ...[section(menuText('foundInAbout'), described)].filter(Boolean));
    list.hidden = !found; nobody.hidden = !!found || !everyone.length;
    nobody.firstChild.textContent = menuText('findNone', { q: query.trim() });
    mark();
  }
  // The Tab key lands on the one that is picked, or on the first.
  function mark() {
    const all = picks(), on = pickOf(chosen);
    for (const one of all) { const isOn = one === on; one.parentNode.classList.toggle('chosen', isOn); one.setAttribute('aria-selected', String(isOn)); one.tabIndex = one === (on ?? all[0]) ? 0 : -1; }
  }
  // (Once somebody stops typing.)
  let pause = 0;
  function tell() { clearTimeout(pause); pause = setTimeout(() => say(found ? t('ours.found', { n: found }) : nobody.textContent), 600); }

  // ---------- the one that is picked ----------
  function pick(id) {
    if (id === chosen && (copies.has(id) || call)) return;
    chosen = id;
    mark();
    look();
    copyLater(id);
  }
  function copyLater(id) {
    call?.(); call = null;
    if (copies.has(id)) return settled(id);
    call = afterPaint(() => {
      call = null;
      const { design } = everyone.find(one => one.design.id === id);
      let copy = null;
      try {
        const got = copied(design);
        copy = got && { ...got, design: build(got.source, { name: 'copy' }).design };
      } catch (error) { console.error(error); }
      copies.set(id, copy?.design ? copy : null);
      look();
      settled(id);
    });
  }
  function settled(id) {
    const copy = copies.get(id);
    if (copy && goes === id) { onStart(copy.source, { name: t('myCopy', { name: nameOf(id) }) }); return; }
    goes = null;
    clearTimeout(pause);
    say(copy ? [nameOf(id), t('ours.yours'), lostWords(t, copy.lost, nameOf(id))].filter(Boolean).join('. ') : t('ours.cant'));
  }
  // Picks it and begins, as soon as its copy is there.
  function begin(id) { goes = id; if (chosen === id && copies.has(id)) settled(id); else pick(id); }

  function look() {
    const one = everyone.find(({ design }) => design.id === chosen), had = beside.contains(beside.getRootNode().activeElement);
    if (!one) { beside.replaceChildren(h('p', { class: 'ed-none' }, everyone.length ? t('ours.pick') : null)); return; }
    const { design } = one, copy = copies.get(chosen), name = companionName(design), both = sprites([[design, lookOf(design)], ...copy ? [[copy.design, lookOf(copy.design)]] : []]), k = fitScale(both, LARGE, LARGE, 8);
    const shows = (what, words, cls) => h('figure', { class: `ed-shows ${cls}` }, h('span', { class: 'ed-shows-pic' }, what), h('figcaption', {}, words));
    const lost = copy && lostWords(t, copy.lost, name);
    beside.replaceChildren(
      h('div', { class: 'ed-pair' }, shows(picture(both[0], k), name, 'ed-its'), icon('becomes', 'ed-becomes'), shows(copy ? picture(both[1], k) : copies.has(chosen) ? null : h('span', { class: 'ed-hint' }, t('ours.copying')), t('ours.yours'), 'ed-mine')),
      copies.has(chosen) && !copy ? h('p', { class: 'ed-lost ed-cant' }, t('ours.cant')) : h('p', { class: 'ed-lost' }, lost),
      copies.has(chosen) && !copy ? '' : h('button', { type: 'button', class: 'btn primary', 'data-focus': 'ours:start', onclick: () => begin(chosen) }, t('ours.start')));
    if (had) beside.querySelector('[data-focus="ours:start"]')?.focus();
    // (Where it stands under the list it can be out of sight.)
    if (!gone && element.isConnected) beside.scrollIntoView?.({ block: 'nearest' });
  }

  // ---------- keys ----------
  // An arrow key goes to another one and picks it, so that it can be seen; Enter begins with it. From the field the way
  // down leads into the list, and Enter to the first that was found.
  function goTo(one) { one.focus(); pick(one.dataset.id); one.scrollIntoView?.({ block: 'nearest' }); }
  find.addEventListener('keydown', e => {
    if (e.isComposing || (e.key !== 'ArrowDown' && !(e.key === 'Enter' && query.trim()))) return;
    e.preventDefault();
    const to = e.key === 'Enter' ? picks()[0] : pickOf(chosen) ?? picks()[0];
    if (to) goTo(to);
  });
  list.addEventListener('keydown', e => {
    const from = e.target.closest?.('.tile-pick');
    if (!from || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) begin(from.dataset.id); return; }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const isLeft = getComputedStyle(list).direction === 'rtl' ? { ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' }[e.key] ?? e.key : e.key, to = nextIn(picks(), from, isLeft, { grid: true });
    if (to) goTo(to); else if (e.key === 'ArrowUp') find.focus();
  });

  look();
  loadEveryone({ abilities: false }).then(designs => {
    if (gone) return;
    everyone = inListOrder(Object.values(designs).filter(({ id }) => canCopy(id)).map(design => ({ design })));
    if (!everyone.length) throw new Error('None of our companions is there');
    draw(); look();
    if (chosen && !copies.has(chosen)) copyLater(chosen);      // (the page was left before its copy was there)
    pickOf(chosen)?.scrollIntoView?.({ block: 'nearest' });
  }).catch(error => { console.error(error); if (!gone) { beside.replaceChildren(h('p', { class: 'ed-none' }, t('ours.failed'))); say(t('ours.failed')); } });

  return {
    element, focus: () => find.focus(),
    state: () => ({ query, chosen, copies }),
    destroy() { gone = true; call?.(); clearTimeout(pause); },
  };
}
