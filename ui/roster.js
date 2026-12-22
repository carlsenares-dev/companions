// The companion list, the menu's darker pane: everyone's controls on a phone (or when the top bar
// is too full for a language), a search, On screen or All, rows or pictures, App settings as the
// first entry (and, where a person can, Make your own), then every companion by group, each with a switch that puts it on screen or takes
// it off. The pictures are drawn as they come into view.
import { settingsOf } from '../engine/settings.js';
import { keepsStill } from '../engine/activity.js';
import { t } from './strings.js';
import { companionName, groupName, groupOf } from './content.js';
import { isIn, search } from './search.js';
import { h, icon, seg, switchButton } from './dom.js';
import { smallPicture, LIST_BOX } from './portrait.js';

// The list is one stop for the Tab key: it lands on the chosen companion, and the arrow keys
// (Home, End) move between companions; Enter or Space opens one's page. The switches beside them
// are left to the mouse and to screen readers: a companion's page has the same switch.
//
// ctx: { runtime, companions (in the list's order), state, look, appTitle, appSub, everyone() → elements,
//   pick(me), openApp(), openMake() or null, onScreen(me) → { on, … }, toggleOnScreen(me), deletedRows() → [{ name, button,
//   failed, before(me) }] in their order, unfinished() → { fresh: the new ones that aren't companions yet, [{ id, name,
//   locked, … }], changed: the ids of companions with something unfinished }, openDraft(id), draftPicture(one, size) (the same
//   element as long as it shows the same, or null),
//   makeSub(), setFilter(v), setList(v) }.
export function createRoster(ctx) {
  const find = h('input', { type: 'search', placeholder: t('find'), 'aria-label': t('find'), autocomplete: 'off', spellcheck: 'false' });
  const count = h('span', { class: 'count', 'aria-hidden': 'true' });
  const searchBox = h('label', { class: 'search' }, icon('search'), find, count);
  const everyone = h('section', { class: 'card everyone-card', 'aria-label': t('everyone') });
  const tools = h('div', { class: 'side-tools' });
  const app = h('div', { class: 'entries' });
  const list = h('div', { class: 'list' });
  const el = h('aside', { class: 'side', 'aria-label': t('companions') }, everyone, searchBox, tools, app, list);
  find.addEventListener('input', () => { ctx.state.query = find.value; render(); list.scrollTop = 0; });
  list.addEventListener('keydown', e => {
    const from = e.target.closest?.('.pick, .tile-pick'), to = from && step(from, e.key);
    if (!to) return;
    e.preventDefault();
    for (const b of list.querySelectorAll('.pick, .tile-pick')) b.tabIndex = b === to ? 0 : -1;
    to.focus();
  });

  // The companion an arrow key goes to from `from`: in rows the one before or after; in pictures
  // left and right go along, up and down to the nearest one in the row above or below.
  function step(from, key) {
    const picks = [...list.querySelectorAll('.pick, .tile-pick')], i = picks.indexOf(from);
    const grid = ctx.look.list === 'grid';
    if (key === 'Home') return picks[0];
    if (key === 'End') return picks.at(-1);
    if (key === 'ArrowLeft' || (key === 'ArrowUp' && !grid)) return picks[i - 1];
    if (key === 'ArrowRight' || (key === 'ArrowDown' && !grid)) return picks[i + 1];
    if (key !== 'ArrowUp' && key !== 'ArrowDown') return null;
    const r = from.getBoundingClientRect(), down = key === 'ArrowDown', mid = q => q.left + q.width / 2;
    const beyond = picks.map(p => [p, p.getBoundingClientRect()]).filter(([, q]) => (down ? q.top >= r.bottom - 1 : q.bottom <= r.top + 1));
    if (!beyond.length) return null;
    const edge = down ? Math.min(...beyond.map(([, q]) => q.top)) : Math.max(...beyond.map(([, q]) => q.top));
    const row = beyond.filter(([, q]) => Math.abs(q.top - edge) < 2);
    return row.reduce((a, b) => (Math.abs(mid(a[1]) - mid(r)) <= Math.abs(mid(b[1]) - mid(r)) ? a : b))[0];
  }

  // Pictures, kept per companion and look so a redraw of the list doesn't draw them again, the newest few of each.
  // (One a person changed is another object then.)
  const thumbs = new WeakMap(), KEEP = 12;
  function thumb(me, size) {
    const s = settingsOf(me), key = `${me.look.id}|${s.outfit.head}|${s.outfit.body}|${size.w}x${size.h}`;
    if (!thumbs.has(me)) thumbs.set(me, new Map());
    const its = thumbs.get(me);
    if (!its.has(key)) its.set(key, smallPicture(me, size));
    if (its.size > KEEP) its.delete(its.keys().next().value);
    return its.get(key);
  }

  const pictureSize = () => (ctx.look.list === 'grid' ? ctx.look.density === 'compact' ? { w: 34, h: 30 } : { w: 44, h: 40 } : LIST_BOX[ctx.look.density] || LIST_BOX.comfortable);

  // What an entry shows, and an entry made of nothing else (which one is chosen is marked afterwards: mark).
  // changed: the ids of the companions with something unfinished, which have a pencil.
  function entryOf(me, changed) {
    const { on } = ctx.onScreen(me), name = companionName(me.design);
    return { me, on, name, label: on ? t('takeOff', { name }) : t('putOn', { name }), still: keepsStill(me) ? t('stillMark') : null,
      change: changed.has(me.design.id) ? t('made.unfinishedChanges') : null, picture: thumb(me, pictureSize()) };
  }
  function entry({ me, on, name, label, still, change, picture }, grid) {
    const toggle = { on, label, focus: `onscreen:${me.design.id}`, onToggle: () => ctx.toggleOnScreen(me) };
    const sign = still === null ? null : h('span', { class: 'stillmark', title: still }, icon('still'));
    const pencil = change === null ? null : h('span', { class: 'stillmark', role: 'img', 'aria-label': change, title: change }, icon('change'));
    const pick = () => ctx.pick(me);
    if (grid) {
      return h('div', { class: 'tile' + (on ? ' live' : '') },
        h('button', { type: 'button', class: 'tile-pick', title: name, 'data-focus': `roster:${me.design.id}`, onclick: pick },
          h('span', { class: 'tile-pic' }, picture), h('span', { class: 'tile-name' }, name), pencil ?? sign),   // (a picture has room for one)
        h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), class: 'tile-on' + (on ? ' on' : ''), 'aria-label': toggle.label, title: toggle.label,
          tabindex: '-1', 'data-focus': toggle.focus, onclick: e => { e.stopPropagation(); toggle.onToggle(); } }, icon(on ? 'check' : 'plus')));
    }
    return h('div', { class: 'row' + (on ? ' live' : '') },
      h('button', { type: 'button', class: 'pick', title: name, 'data-focus': `roster:${me.design.id}`, onclick: pick },
        h('span', { class: 'thumb' }, picture), h('span', { class: 'name' }, name), pencil, sign),
      switchButton({ ...toggle, title: toggle.label, small: true, tabindex: '-1' }));
  }

  // One somebody still colors: no companion yet, so where the others have their switch it says so. A click goes on with it.
  function draftOf(one) {
    const { id, name, locked } = one;
    return { draft: id, name, locked, title: locked ? t('made.draft.no.locked') : name, words: t(locked ? 'made.newerDraft' : 'made.unfinished'), picture: ctx.draftPicture(one, pictureSize()) };
  }
  const draftEntry = ({ draft, name, locked, title, words, picture }, grid) => h('div', { class: (grid ? 'tile' : 'row') + ' unready' + (locked ? ' locked' : '') },
    h('button', { type: 'button', class: grid ? 'tile-pick' : 'pick', title, 'aria-disabled': locked ? 'true' : null, 'data-focus': `roster:${draft}`, onclick: locked ? null : () => ctx.openDraft(draft) },
      h('span', { class: grid ? 'tile-pic' : 'thumb' }, picture), h('span', { class: grid ? 'tile-name' : 'name', dir: 'auto' }, name), h('small', {}, words)));

  // In the place of one that was just deleted: that it was, and Undo; or that it couldn't be brought back.
  const deletedEntry = ({ name, button, failed }) => h('div', { class: 'row deleted' }, h('span', { class: 'name' }, failed ?? t('made.deleted', { name })), button);

  // What the list says when it is empty: the filter may hide those a person is looking for.
  // (Show all has the All choice's key, so the keyboard's focus goes on to that.)
  function nobody(onlyOn, query) {
    const hidden = onlyOn && Object.values(search(ctx.companions, query)).some(found => found.length);
    return h('div', { class: 'empty' }, h('p', {}, !hidden ? t('findNone', { q: query }) : query ? t('nobodyMatches', { q: query }) : t('nobodyOnScreen')),
      hidden ? h('button', { type: 'button', class: 'btn', 'data-focus': 'filter:all', onclick: () => ctx.setFilter('all') }, t('showAll')) : null);
  }

  function render() {
    const { cast } = ctx.runtime.inspect;
    const onlyOn = ctx.look.filter === 'on', query = ctx.state.query.trim();
    const { named, described } = search(onlyOn ? ctx.companions.filter(me => cast.includes(me)) : ctx.companions, query);
    const { fresh: begun, changed } = ctx.unfinished(), fresh = onlyOn ? [] : begun.filter(({ name }) => isIn(name, query));
    everyone.replaceChildren(h('div', { class: 'ctitle' }, t('everyone')), ...ctx.everyone());
    find.placeholder = t('find');
    find.setAttribute('aria-label', t('find'));
    everyone.setAttribute('aria-label', t('everyone'));
    el.setAttribute('aria-label', t('companions'));
    count.textContent = String(named.length + described.length);
    tools.replaceChildren(
      seg({ options: [['on', `${t('onScreenFilter')} · ${cast.length}`], ['all', `${t('all')} · ${ctx.companions.length}`]], value: ctx.look.filter,
        label: t('companions'), cls: 'filter', focus: 'filter', onPick: ctx.setFilter }),
      seg({ options: [['list', iconText('rows', t('listAsRows'))], ['grid', iconText('grid', t('listAsPictures'))]], value: ctx.look.list,
        label: t('listAs'), cls: 'icons', focus: 'list', onPick: ctx.setList }));
    const pageEntry = (view, key, sign, title, sub, open) => h('button', { type: 'button', class: 'appentry' + (ctx.state.view === view ? ' chosen' : ''), 'aria-current': ctx.state.view === view ? 'page' : null,
      'data-focus': key, onclick: open }, icon(sign), h('span', {}, h('b', {}, title), h('small', {}, sub)));
    app.replaceChildren(pageEntry('app', 'appentry', 'gear', ctx.appTitle(), ctx.appSub(), ctx.openApp),
      ctx.openMake ? pageEntry('make', 'makeentry', 'plus', t('made.entry'), ctx.makeSub(), ctx.openMake) : '');
    const gone = [...ctx.deletedRows()];
    const goneBefore = me => {               // the deleted ones that stood before it (null: the rest)
      const at = me ? gone.findIndex(one => !one.before(me)) : -1;
      return gone.splice(0, at < 0 ? gone.length : at);
    };
    const groups = [...new Set([...(gone.length || fresh.length ? ['Yours'] : []), ...ctx.companions.map(me => groupOf(me.design))])];
    const sections = groups.map(group => {
      const members = named.filter(me => groupOf(me.design) === group)
        .flatMap(me => [...group === 'Yours' ? goneBefore(me) : [], entryOf(me, changed)]);
      if (group === 'Yours') members.push(...goneBefore(null), ...fresh.map(draftOf));
      const everyoneIn = ctx.companions.filter(me => groupOf(me.design) === group), live = everyoneIn.filter(me => cast.includes(me)).length;
      return { key: `group:${group}`, title: groupName(group), live, count: everyoneIn.length === 0 ? null : t('groupCount', { n: live, m: everyoneIn.length }),
        countTitle: t('groupCountTitle', { n: live, m: everyoneIn.length }), members };
    });
    sections.push({ key: 'found', title: t('foundInAbout'), live: 0, count: null, countTitle: null, members: described.map(me => entryOf(me, changed)) });
    list.className = 'list' + (ctx.look.list === 'grid' ? ' grid' : '');
    draw(sections.filter(({ members }) => members.length), named.length + described.length + fresh.length ? null : nobody(onlyOn, query));
    mark();
  }

  // Puts the sections into the list. One that shows the same as before stays the element it is: with a hundred
  // companions, making all of them anew was half the work of every change. So whatever a section shows
  // has to be among its facts. (The row of a deleted one has a new button every time, and is made anew.)
  let drawn = new Map();                     // a section's key -> { facts, node }
  function draw(sections, nobodyThere) {
    const grid = ctx.look.list === 'grid', before = drawn;
    drawn = new Map(sections.map(({ members, ...head }) => {
      const facts = [grid, ...Object.values(head), ...members.flatMap(Object.values)], old = before.get(head.key);
      const same = old?.facts.length === facts.length && facts.every((fact, i) => fact === old.facts[i]);
      return [head.key, same ? old : { facts, node: section(head, members, grid) }];
    }));
    const nodes = [...drawn.values()].map(({ node }) => node);
    if (nobodyThere) nodes.push(nobodyThere);
    nodes.forEach((node, i) => {
      const there = list.childNodes[i];
      if (!there) list.append(node); else if (there !== node) there.replaceWith(node);
    });
    while (list.childNodes.length > nodes.length) list.lastChild.remove();
  }
  const section = ({ title, live, count, countTitle }, members, grid) => h('section', { class: 'group', 'aria-label': title },
    h('h3', {}, h('span', {}, title), count === null ? null : h('span', { class: 'count' + (live ? ' live' : ''), title: countTitle }, count)),
    h('div', { class: grid ? 'tiles' : 'rows' }, members.map(one => (one.me ? entry(one, grid) : one.draft ? draftEntry(one, grid) : deletedEntry(one)))));

  // Marks the entry of the page that is open. It is where the Tab key lands, or the first one is.
  function mark() {
    const picks = [...list.querySelectorAll('.pick, .tile-pick')], chosen = ctx.state.view === 'companion' ? pickOf(ctx.state.chosen) : null;
    for (const b of picks) {
      b.parentNode.classList.toggle('chosen', b === chosen);
      if (b === chosen) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      b.tabIndex = b === (chosen ?? picks[0]) ? 0 : -1;
    }
  }
  // (panel.js keeps the list's scroll position across redraws.)
  const pickOf = me => list.querySelector(`[data-focus="${CSS.escape(`roster:${me.design.id}`)}"]`);
  // The entry of the page that is open, or where the Tab key lands when the list doesn't have it now (On screen, and
  // it was taken off there; a search that doesn't find it).
  function landing() {
    const inList = pickOf(ctx.state.chosen) ?? list.querySelector('[tabindex="0"], .empty button');
    return { app: app.firstElementChild, make: app.lastElementChild }[ctx.state.view] ?? inList ?? app.firstElementChild;
  }
  return {
    el, list, render, landing,
    scrollTo(me) { pickOf(me)?.scrollIntoView({ block: 'nearest' }); },
    // Puts the keyboard's focus there.
    focusChosen() {
      const entry = landing();
      entry.scrollIntoView({ block: 'nearest' });
      entry.focus({ preventScroll: true });
    },
    // Brings it to the middle of the list, without moving the page around the menu.
    center(me) {
      const pick = pickOf(me);
      if (!pick) return;
      const { top, height } = pick.getBoundingClientRect(), view = list.getBoundingClientRect();
      const heading = pick.closest('.group').querySelector('h3').offsetHeight;   // (it stays at the list's top)
      list.scrollTop += top + height / 2 - (view.top + heading + view.bottom) / 2;
    },
  };
}

// A choice shown as an icon, with its text for screen readers and as a tooltip.
function iconText(name, text) {
  const node = icon(name);
  node.removeAttribute('aria-hidden');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', text);
  node.title = text;
  return node;
}
