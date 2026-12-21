// The companion list, the menu's darker pane: everyone's controls on a phone (or when the top bar
// is too full for a language), a search, On screen or All, rows or pictures, App settings as the
// first entry, then every companion by group, each with a switch that puts it on screen or takes
// it off. The pictures are drawn as they come into view.
import { settingsOf } from '../engine/settings.js';
import { keepsStill } from '../engine/activity.js';
import { t } from './strings.js';
import { GROUP_ORDER, companionName, groupName } from './content.js';
import { h, icon, seg, switchButton } from './dom.js';
import { smallPicture, LIST_BOX } from './portrait.js';

// The list is one stop for the Tab key: it lands on the chosen companion, and the arrow keys
// (Home, End) move between companions; Enter or Space opens one's page. The switches beside them
// are left to the mouse and to screen readers: a companion's page has the same switch.
//
// ctx: { runtime, companions, state, look, appTitle, appSub, everyone() → elements,
//   pick(me), openApp(), toggleOnScreen(me), setFilter(v), setList(v) }.
export function createRoster(ctx) {
  const search = h('input', { type: 'search', placeholder: t('find'), 'aria-label': t('find'), autocomplete: 'off', spellcheck: 'false' });
  const count = h('span', { class: 'count', 'aria-hidden': 'true' });
  const searchBox = h('label', { class: 'search' }, icon('search'), search, count);
  const everyone = h('section', { class: 'card everyone-card', 'aria-label': t('everyone') });
  const tools = h('div', { class: 'side-tools' });
  const app = h('div');
  const list = h('div', { class: 'list' });
  const el = h('aside', { class: 'side', 'aria-label': t('companions') }, everyone, searchBox, tools, app, list);
  search.addEventListener('input', () => { ctx.state.query = search.value; render(); list.scrollTop = 0; });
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

  // Pictures, kept per look so a redraw of the list doesn't draw them again.
  const thumbs = new Map();
  function thumb(me, size) {
    const s = settingsOf(me), key = `${me.design.id}|${me.look.key}|${s.outfit.head}|${s.outfit.body}|${size.w}x${size.h}`;
    if (!thumbs.has(key)) thumbs.set(key, smallPicture(me, size));
    return thumbs.get(key);
  }

  function matches(me) {
    const q = ctx.state.query.trim().toLowerCase();
    if (ctx.state.filter === 'on' && !ctx.runtime.inspect.cast.includes(me)) return false;
    if (!q) return true;
    const name = companionName(me.design).replace(/­/g, '').toLowerCase();   // without soft hyphens
    return name.includes(q) || me.design.name.toLowerCase().includes(q) || me.design.id.includes(q) || groupName(me.design.group || '').toLowerCase().includes(q);
  }

  function entry(me) {
    const { cast } = ctx.runtime.inspect, on = cast.includes(me), name = companionName(me.design);
    const chosen = ctx.state.view === 'companion' && ctx.state.chosen === me;
    const toggle = { on, label: on ? t('takeOff', { name }) : t('putOn', { name }), focus: `onscreen:${me.design.id}`, onToggle: () => ctx.toggleOnScreen(me) };
    const still = keepsStill(me) ? h('span', { class: 'stillmark', title: t('stillMark') }, icon('still')) : null;
    const pick = () => ctx.pick(me);
    if (ctx.look.list === 'grid') {
      const size = ctx.look.density === 'compact' ? { w: 34, h: 30 } : { w: 44, h: 40 };
      return h('div', { class: 'tile' + (chosen ? ' chosen' : '') + (on ? ' live' : '') },
        h('button', { type: 'button', class: 'tile-pick', title: name, 'aria-current': chosen ? 'page' : null, 'data-focus': `roster:${me.design.id}`, onclick: pick },
          h('span', { class: 'tile-pic' }, thumb(me, size)), h('span', { class: 'tile-name' }, name), still),
        h('button', { type: 'button', role: 'switch', 'aria-checked': String(on), class: 'dot' + (on ? ' on' : ''), 'aria-label': toggle.label, title: toggle.label,
          tabindex: '-1', 'data-focus': toggle.focus, onclick: e => { e.stopPropagation(); toggle.onToggle(); } }));
    }
    const size = LIST_BOX[ctx.look.density] || LIST_BOX.comfortable;
    return h('div', { class: 'row' + (chosen ? ' chosen' : '') + (on ? ' live' : '') },
      h('button', { type: 'button', class: 'pick', title: name, 'aria-current': chosen ? 'page' : null, 'data-focus': `roster:${me.design.id}`, onclick: pick },
        h('span', { class: 'thumb' }, thumb(me, size)), h('span', { class: 'name' }, name), still),
      switchButton({ ...toggle, title: toggle.label, small: true, tabindex: '-1' }));
  }

  function render() {
    const { cast } = ctx.runtime.inspect, shown = ctx.companions.filter(matches);
    everyone.replaceChildren(h('div', { class: 'ctitle' }, t('everyone')), ...ctx.everyone());
    search.placeholder = t('find');
    search.setAttribute('aria-label', t('find'));
    count.textContent = String(shown.length);
    tools.replaceChildren(
      seg({ options: [['on', `${t('onScreenFilter')} · ${cast.length}`], ['all', `${t('all')} · ${ctx.companions.length}`]], value: ctx.state.filter,
        label: t('companions'), cls: 'filter', focus: 'filter', onPick: ctx.setFilter }),
      seg({ options: [['list', iconText('rows', t('listAsRows'))], ['grid', iconText('grid', t('listAsPictures'))]], value: ctx.look.list,
        label: t('listAs'), cls: 'icons', focus: 'list', onPick: ctx.setList }));
    app.replaceChildren(h('button', { type: 'button', class: 'appentry' + (ctx.state.view === 'app' ? ' chosen' : ''), 'aria-current': ctx.state.view === 'app' ? 'page' : null,
      'data-focus': 'appentry', onclick: ctx.openApp }, icon('gear'), h('span', {}, h('b', {}, ctx.appTitle()), h('small', {}, ctx.appSub()))));
    const groups = [...new Set(ctx.companions.map(me => me.design.group || 'Others'))]
      .sort((a, b) => (GROUP_ORDER.indexOf(a) + 1 || 99) - (GROUP_ORDER.indexOf(b) + 1 || 99));
    list.className = 'list' + (ctx.look.list === 'grid' ? ' grid' : '');
    list.replaceChildren(...groups.map(group => {
      const members = shown.filter(me => (me.design.group || 'Others') === group);
      if (!members.length) return null;
      const everyoneIn = ctx.companions.filter(me => (me.design.group || 'Others') === group), live = everyoneIn.filter(me => cast.includes(me)).length;
      return h('section', { class: 'group', 'aria-label': groupName(group) },
        h('h3', {}, h('span', {}, groupName(group)),
          h('span', { class: 'count' + (live ? ' live' : ''), title: t('groupCountTitle', { n: live, m: everyoneIn.length }) }, t('groupCount', { n: live, m: everyoneIn.length }))),
        h('div', { class: ctx.look.list === 'grid' ? 'tiles' : 'rows' }, members.map(entry)));
    }).filter(Boolean), shown.length ? '' : h('p', { class: 'empty' }, t('findNone', { q: ctx.state.query.trim() })));
    const picks = [...list.querySelectorAll('.pick, .tile-pick')];
    const stop = picks.find(b => b.getAttribute('aria-current') === 'page') || picks[0];
    for (const b of picks) b.tabIndex = b === stop ? 0 : -1;
  }
  // (panel.js keeps the list's scroll position across redraws.)
  return { el, list, render, scrollTo(me) { list.querySelector(`[data-focus="roster:${me.design.id}"]`)?.scrollIntoView({ block: 'nearest' }); } };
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
