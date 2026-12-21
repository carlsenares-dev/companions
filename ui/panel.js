// The settings menu, mounted in a host's root or ShadowRoot: the companion list on the left (the
// darker pane), the chosen companion's page beside it, everyone's size, behavior and pause in the
// top bar, App settings as the list's first entry. Below 700 pixels it is the phone's: the list
// first and a companion's page over it (css.js). runtime/README.md documents the host's options.
import { env } from '../engine/core.js';
import { language } from '../engine/i18n.js';
import { addStyles } from './styles.js';
import { css } from './css.js';
import { t } from './strings.js';
import { levelName, SCREEN_LEVELS, inListOrder } from './content.js';
import { h, icon, seg, balance } from './dom.js';
import { readLook, saveLook, applyTheme } from './theme.js';
import { sprite, picture } from './portrait.js';
import { createRoster } from './roster.js';
import { companionPage } from './companion-page.js';
import { appPage } from './app-page.js';
import { createUndo } from './undo.js';

// root: where it goes (an element or a ShadowRoot); runtime: the companions' runtime.
// nonce: for a <style> element under a Content-Security-Policy (a ShadowRoot doesn't need one).
// showMe(id, key, { with }): plays a Show me (a promise of whether it played, true or false, or of
//   { played, reason }); by default the runtime's own, for hosts whose companions live in the same page.
// switches: the host's switches on each companion's page, [{ label, get(id), set(id, on), title(on, name) }].
// appSections: the host's parts of App settings, [{ key, icon, title, build() → elements }].
// rows(me): the host's own rows among a companion's actions, [{ group, label, sub, buttons: [{ label, title, run() }] }].
// brand: the app's name and face in the top bar; pause: the Alive/Pause control there.
// themeRoot: the host's element around the panel that takes the same theme (the sheet, the window).
// It lists the companions whose designs are here: a host that loads them when needed brings every
// design first (runtime.ready(ids, { moves: false })).
export function mountSettings({ root, runtime, nonce, showMe, switches = [], appSections = [], rows = () => [], brand = true, pause = true, themeRoot = null }) {
  const { all, cast } = runtime.inspect;
  const companions = inListOrder(Object.values(all));
  const look = readLook(runtime);
  // It opens on the first companion of the list that is on screen (a host can choose another).
  const state = { view: 'companion', chosen: companions.find(me => cast.includes(me)) || companions[0], query: '', pop: null, more: false };
  const play = showMe || ((id, key, options) => runtime.showMe?.play?.(id, key, options) ?? false);

  const container = h('div', { class: 'companion-settings', 'data-pane': 'list' });
  const top = h('header', { class: 'top' });
  const back = h('button', { type: 'button', class: 'back', onclick: showList }, icon('back'), h('span'));
  const page = h('div', { class: 'page' });
  const main = h('main', { class: 'main' }, back, page);
  const roster = createRoster({
    runtime, companions, state, look,
    appTitle: () => (appSections.length ? t('appSettings') : t('lookAndLanguage')),
    appSub: () => (appSections.length ? t('appSettingsSub') : t('lookAndLanguageSub')),
    everyone: () => everyoneControls('card'),
    pick: me => choose(me.design.id),
    openApp: () => openApp(),
    toggleOnScreen,
    setFilter: v => setLook('filter', v),
    setList: v => setLook('list', v),
  });
  container.append(top, h('div', { class: 'body' }, roster.el, main));
  const undo = createUndo({ container, redraw: queue });
  const removeStyles = addStyles(root, css, { nonce });
  root.append(container);

  function setLook(key, value) {
    saveLook(runtime, key, value);
    look[key] = readLook(runtime)[key];
    theme();
    queue();
  }
  function theme() {
    applyTheme(container, look);
    if (themeRoot) applyTheme(themeRoot, look);
  }

  // ---------- everyone's controls ----------
  function everyoneControls(where) {
    const opts = runtime.getOptions();
    // At its end a button is grey and does nothing (it keeps the keyboard's focus, so not `disabled`).
    const step = (key, sign, by, end) => h('button', { type: 'button', 'aria-label': t(key), 'aria-disabled': end ? 'true' : null, 'data-focus': `${where}:${key}`,
      onclick: end ? null : () => runtime.setOptions({ size: opts.size + by }) }, sign);
    return [
      h('div', { class: 'field' }, h('span', { class: 'flabel' }, t('size')),
        h('div', { class: 'stepper', title: t('sizeHint') },
          step('smaller', '−', -1, opts.size <= env.MIN_S),
          h('span', { class: 'num', 'aria-live': 'polite' }, String(opts.size)),
          step('bigger', '+', 1, opts.size >= env.MAX_S))),
      h('div', { class: 'field grow' }, h('span', { class: 'flabel', title: t('behaviorHint') }, t('behavior')),
        seg({ options: SCREEN_LEVELS.map(k => [k, levelName(k)]), value: opts.activity, label: t('behavior'), focus: `${where}:level`,
          onPick: v => runtime.setOptions({ activity: v }) })),
    ];
  }
  function renderTop() {
    const opts = runtime.getOptions(), face = all.bit;
    // (Without the brand or the pause control, the parts that are there.)
    top.replaceChildren(...[
      brand ? h('div', { class: 'brand' }, face ? picture(sprite(face.design, face.look), 2) : null, h('span', {}, t('appName'))) : null,
      h('div', { class: 'everyone' }, h('span', { class: 'flabel strong' }, t('everyone')), ...everyoneControls('top')),
      pause ? h('div', { class: 'pause' + (opts.alive ? '' : ' paused') },
        h('span', { class: 'state' }, h('i'), opts.alive ? t('alive') : t('paused')),
        h('button', { type: 'button', class: 'btn', title: t('pauseHint'), 'data-focus': 'pause', onclick: () => runtime.setOptions({ alive: !runtime.getOptions().alive }) },
          icon(opts.alive ? 'pause' : 'play'), opts.alive ? t('pause') : t('resume'))) : null,
    ].filter(Boolean));
  }

  // ---------- the page ----------
  function toggleOnScreen(me) {
    const result = runtime.setOnScreen(me.design.id, !cast.includes(me));
    result?.catch?.(e => console.error(e));
  }
  const pageCtx = {
    runtime, switches, play,
    get pop() { return state.pop; },
    setPop: key => { state.pop = key; queue(); },
    get columns() { return look.columns === '1' ? 1 : 2; },
    get density() { return look.density; },
    get more() { return state.more; },
    setMore: v => { state.more = v; queue(); },
    get screenLevel() { return runtime.getOptions().activity; },
    // The phone's layout and the compact one have a smaller picture at the top of its page.
    get smallPortrait() { return narrow || look.density === 'compact'; },
    setCompanion: partial => runtime.setCompanion(state.chosen.design.id, partial),
    // Changes its switches (edit gets the overrides to change), or with null puts them back to its defaults.
    setDoes: edit => {
      const id = state.chosen.design.id;
      if (!edit) { runtime.setCompanion(id, { does: {} }); return; }
      const does = { ...runtime.getCompanion(id).does };
      edit(does);
      runtime.setCompanion(id, { does });
    },
    // Many switches at once, with an Undo beside the button that did it (undo.js). The Undo writes
    // nothing when the saved settings aren't the ones it left: another tab of the site changed them.
    setMany: (from, what, edit) => {
      const id = state.chosen.design.id, { does } = runtime.getCompanion(id);
      const saved = () => runtime.getPreference(`companion.${id}`);
      pageCtx.setDoes(edit);
      const left = saved();
      undo.offer(from, what, () => {
        if (saved() !== left) return false;
        runtime.setCompanion(id, { does });
        return true;
      });
    },
    undo: undo.beside,
    toggleOnScreen,
    extraRows: me => rows(me) || [],
    jump,
    rerender: () => queue(),
  };
  function renderPage() {
    back.lastChild.textContent = t('allCompanions');
    page.replaceChildren(...(state.view === 'app'
      ? appPage({ runtime, sections: appSections, look, setLook, hasApp: appSections.length > 0, jump })
      : companionPage(pageCtx, state.chosen)));
    fitAbout();
  }
  // More stands under a description only when some of it is cut off.
  function fitAbout() {
    const text = page.querySelector('.about');
    if (text && !state.more) text.nextElementSibling.hidden = text.scrollHeight <= text.clientHeight + 1;
  }

  // ---------- drawing it ----------
  // Every change redraws the visible parts once (a few changes at once draw once), keeping the
  // keyboard's focus on the same control; from a popover's that is gone it goes to the popover's opener.
  let queued = false, alive = true;
  function queue() {
    if (queued || !alive) return;
    queued = true;
    queueMicrotask(() => { queued = false; if (alive) render(); });
  }
  // The phone's layout: the menu below 700 pixels wide (ui/css.js). While it isn't shown (no width
  // yet) the wide one.
  const NARROW = 700;
  let narrow = false;
  const isNarrow = () => container.clientWidth > 0 && container.clientWidth < NARROW;
  function render() {
    const at = focused(), focusKey = at?.closest?.('[data-focus]')?.dataset.focus, opener = at?.closest?.('.pop')?.dataset.opener;
    const putBack = scrolled();
    narrow = isNarrow();
    container.lang = language();
    theme();
    renderTop();
    roster.render();
    renderPage();
    putBack();
    const control = key => (key ? container.querySelector(`[data-focus="${CSS.escape(key)}"]`) : null);
    const kept = control(focusKey), next = kept ?? control(opener);
    next?.focus({ preventScroll: true });
    if (next && !kept) reveal(next);   // (the page may have been scrolled past it)
    requestAnimationFrame(fit);
  }
  // Scrolls something back into view, on the page also from under the section buttons at its top.
  function reveal(node) {
    node.scrollIntoView({ block: 'nearest' });
    const bar = page.querySelector('.index');
    if (!bar || !page.contains(node) || !(bar.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) || bar.contains(node)) return;
    main.scrollTop -= Math.max(0, bar.getBoundingClientRect().bottom - node.getBoundingClientRect().top);
  }
  const focused = () => (root.getRootNode?.() ?? document).activeElement;
  // Remembers how far the list, the page, the page's rows and a popover's names are scrolled; the
  // function it returns puts them back after a redraw. The rows are new elements then, WebKit (the
  // Mac app, Safari) starts the list and the page over when their content is replaced inside a size
  // container (css.js: `container`), and Chrome moves the list to follow the row that had the focus.
  // Another page starts at its top.
  const shownPage = () => (state.view === 'app' ? 'app' : state.chosen.design.id);
  const rowsOf = () => [...page.querySelectorAll('.strip, .index-in, .away')];
  let drawnPage = null;
  function scrolled() {
    const listTop = roster.list.scrollTop, pageTop = main.scrollTop, rows = rowsOf().map(row => [row.scrollLeft, row.scrollTop]);
    return () => {
      const same = drawnPage === shownPage();
      drawnPage = shownPage();
      if (!same) jumped = null;
      roster.list.scrollTop = listTop;
      main.scrollTop = same ? pageTop : 0;
      if (same) rowsOf().forEach((row, i) => { if (rows[i]) [row.scrollLeft, row.scrollTop] = rows[i]; });
    };
  }
  // After layout: the list starts at the companion the menu opened on, rows of choices that wrap do
  // so evenly, rows that scroll sideways fade at their edge, the top bar hands everyone's controls to
  // the list when a language's words don't fit it, and the index marks where you are.
  let placed = false;
  function fit() {
    if (!alive) return;
    if (isNarrow() !== narrow) { queue(); return; }
    for (const strip of container.querySelectorAll('.strip')) strip.classList.toggle('overflow', strip.scrollWidth > strip.clientWidth + 1);
    container.toggleAttribute('data-crowded', [top, top.querySelector('.everyone')].some(n => n.scrollWidth > n.clientWidth + 1));
    for (const row of container.querySelectorAll('.seg')) if (!row.closest('.top')) balance(row);
    fitAbout();
    if (!placed && container.clientWidth > 0) { placed = true; roster.center(state.chosen); }
    spy();
  }
  // The section buttons mark the one being read: the last that starts above a line just under the
  // buttons. Over the last stretch of the page the line moves down to its bottom edge, so the short
  // sections at the end, which never come up to the top, get their turn. A section whose button was
  // pressed stays marked until the page is scrolled.
  let jumped = null;   // { key, top }: the section, and where the page went for it
  let marked = null;
  function spy() {
    const bar = page.querySelector('.index');
    if (!bar) return;
    if (jumped && Math.abs(main.scrollTop - jumped.top) > 1) jumped = null;
    const view = main.getBoundingClientRect(), under = view.top + bar.offsetHeight + 24;
    const end = main.scrollHeight - main.clientHeight, stretch = Math.min(view.bottom - under, end), left = end - main.scrollTop;
    const line = under + (left < stretch ? (1 - left / stretch) * (view.bottom - under) : 0);
    const buttons = [...bar.querySelectorAll('button[data-key]')];
    let active = buttons[0]?.dataset.key;
    for (const section of page.querySelectorAll('[data-section]')) if (section.getBoundingClientRect().top <= line) active = section.dataset.section;
    if (jumped) active = jumped.key;
    for (const button of buttons) button.classList.toggle('active', button.dataset.key === active);
    if (active === marked) return;
    marked = active;
    // Where the buttons are one line that scrolls sideways (a phone), the marked one comes into view.
    const row = bar.firstElementChild, button = buttons.find(b => b.dataset.key === active);
    if (button && row.scrollWidth > row.clientWidth) row.scrollLeft = button.offsetLeft - row.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
  }
  function jump(key) {
    const target = page.querySelector(`[data-section="${key}"]`), bar = page.querySelector('.index');
    if (!target) return;
    main.scrollTo({ top: main.scrollTop + target.getBoundingClientRect().top - main.getBoundingClientRect().top - (bar?.offsetHeight || 0) - 10 });
    jumped = { key, top: main.scrollTop };
    spy();
  }
  main.addEventListener('scroll', spy, { passive: true });
  const resized = new ResizeObserver(() => requestAnimationFrame(fit));
  resized.observe(container);

  // A popover (who could be a duel's partner) closes with Escape or a click beside it.
  container.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !state.pop) return;
    e.preventDefault();
    e.stopPropagation();
    state.pop = null;
    render();
  });
  container.addEventListener('click', e => { if (state.pop && !e.target.closest('.pop')) { state.pop = null; queue(); } });

  const off = runtime.on('change', change => {
    if (change.type === 'loaded' && !change.ids?.includes(state.chosen.design.id)) return;
    if (['companion', 'onScreen', 'options'].includes(change.type)) undo.clear();
    queue();
  });

  // On a phone one pane covers the other, and the keyboard's focus goes along: into the page when it
  // opens (its first button, Back), and from there back to its entry in the list.
  const leaves = pane => isNarrow() && pane.contains(focused());
  function showPage() {
    const follow = leaves(roster.el);
    container.dataset.pane = 'page';
    render();
    if (follow) back.focus();
  }
  function showList() {
    const follow = leaves(main);
    container.dataset.pane = 'list';
    if (follow) roster.focusChosen();
  }

  // The host shows one companion's page (the desktop: the one that was clicked). False for an id
  // it doesn't know.
  function choose(id) {
    if (!Object.hasOwn(all, id)) return false;
    const changed = state.chosen !== all[id] || state.view !== 'companion';
    if (changed) undo.clear();
    Object.assign(state, { chosen: all[id], view: 'companion', pop: null, more: changed ? false : state.more });
    showPage();
    roster.scrollTo(all[id]);
    return true;
  }
  // App settings, at one of its parts (a key of appSections, or 'language', 'appearance'): returns
  // that part's element, scrolled into view.
  function openApp(section) {
    undo.clear();
    Object.assign(state, { view: 'app', pop: null });
    showPage();
    main.scrollTop = 0;
    if (section) jump(section);
    return section ? page.querySelector(`[data-section="${section}"]`) : null;
  }

  function destroy() {
    if (!alive) return;
    alive = false;
    off(); offDestroy();
    undo.destroy();
    resized.disconnect();
    removeStyles();
    container.remove();
  }
  const offDestroy = runtime.on('destroy', destroy);
  render();
  return {
    show: () => { container.hidden = false; requestAnimationFrame(fit); },
    hide: () => { container.hidden = true; },
    destroy, choose, openApp,
    refresh: queue,     // the host's parts changed (the desktop's list of apps)
  };
}
