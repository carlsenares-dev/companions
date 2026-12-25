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
import { nextSize } from './size.js';
import { h, icon, note, seg, balance } from './dom.js';
import { readLook, saveLook, applyTheme } from './theme.js';
import { whenLost } from './lost.js';
import { sprite, picture } from './portrait.js';
import { createRoster } from './roster.js';
import { companionPage } from './companion-page.js';
import { appLine, appPage } from './app-page.js';
import { createUndo } from './undo.js';
import { createMadeMenu } from './made.js';
import { takeDrops } from './files.js';

// root: where it goes (an element or a ShadowRoot); runtime: the companions' runtime.
// nonce: for a <style> element under a Content-Security-Policy (a ShadowRoot doesn't need one).
// putOnScreen(id, on): puts one of the app's own companions on screen or takes it off (a promise); by default the
//   runtime does, for hosts whose companions live in the same page.
// showMe(id, key, { with }): plays a Show me (a promise of whether it played, true or false, or of
//   { played, reason }); by default the runtime's own, for hosts whose companions live in the same page.
// switches: the host's switches on each companion's page, [{ label, get(id), set(id, on), title(on, name) }].
// appSections: the host's parts of App settings, [{ key, icon, title, build() → elements }].
// rows(me): the host's own rows among a companion's actions, [{ group, label, sub, buttons: [{ label, title, run() }] }].
// brand: the app's name and face in the top bar; pause: the Alive/Pause control there.
// made: the person's own companions (maker/companions.js: createMade). With it the menu can make them from a
//   player skin's file, or take them in from somebody: a page for that, files dropped anywhere on dropOn (the menu
//   itself, unless the host names an element around it), and on the page of each one what changes it. Without it none
//   of that is there.
// drawing: { menu (drawing.js: createDrawingMenu, which only the host loads), drafts (maker/drafts.js), open(root, options)
//   (maker/editor/editor.js: createEditor), check (maker/stage-check.js: checkDesign), build (maker/plans/free.js),
//   copy (of: maker/copy.js: copyOf, offered: maker/editor/from-companion.js: canCopy; without it nothing of ours is offered as a copy on its page) },
//   beside `made`: with it a person can color companions here. The editor stands over the list and the page; without it
//   there is no trace of it. With `skins` in it, { menu (skins-menu.js: createSkinsMenu), skins (maker/own-skins.js: createSkins),
//   open (maker/editor/skin-editor.js: createSkinEditor) }, a person can color skins of their own, too, on a companion's page.
//   animations: { animations (maker/own-animations.js: createAnimations), open (maker/editor/play-editor.js: createPlayEditor) } is there for
//   a page of a person's animations, and nothing here uses it.
// apps: the apps installed on this computer, beside `made`: { list() → [{ id, name, category }], picture(id, size) → { width, height, data }:
//   its icon at that many pixels, named(fileName) → the app a dropped file stands for, or null }, promises all (desktop/app/installed.js).
// appIcons: { menu (app-icons.js: createIconsMenu), read (maker/app-icon/reader.js: readIcon) }, which only the host loads. With both of
//   these a person can have a companion made of an app's icon; without them there is no trace of it.
// notices(): what the host has to say about the whole menu, [{ text, close() }], above the page until it's closed
//   (without close: for as long as the host lists it).
// openSource(): opens the page where the code is (ui/source-code.js), for a host in which a link can't.
// themeRoot: the host's element around the panel that takes the same theme (the sheet, the window).
// It lists the companions whose designs are here: a host that loads them when needed brings every
// design first (runtime.ready(ids, { moves: false })).
export function mountSettings({ root, runtime, nonce, showMe, putOnScreen, notices = () => [], switches = [], appSections = [], openSource = null, rows = () => [], brand = true, pause = true, themeRoot = null, made = null, drawing = null, apps = null, appIcons = null, dropOn = null }) {
  const { all, cast } = runtime.inspect;
  const companions = inListOrder(Object.values(all));   // (read again when some come or go: reread)
  const look = readLook(runtime), hasApps = !!(made && apps && appIcons);
  // It opens on the first companion of the list that is on screen (a host can choose another).
  // (view 'maker': the editor is over the page, which is still the one of `behind`. 'apps': the page that belongs to "Make your own".)
  const state = { view: 'companion', behind: null, chosen: companions.find(me => cast.includes(me)) || companions[0], query: '', pop: null, more: false,
    recolor: { id: null, open: false, at: -1 } };   // (recolor.js: of the companion with this id)
  const play = showMe || ((id, key, options) => runtime.showMe?.play?.(id, key, options) ?? false);

  const container = h('div', { class: 'companion-settings', 'data-pane': 'list' });
  const top = h('header', { class: 'top' });
  const back = h('button', { type: 'button', class: 'back', onclick: showList }, icon('back'), h('span'));
  const said = h('div', { class: 'notices', role: 'status' });
  const page = h('div', { class: 'page' });
  const main = h('main', { class: 'main' }, back, page);
  const roster = createRoster({
    runtime, companions, state, look,
    appTitle: () => (appSections.length ? t('appSettings') : t('lookAndLanguage')),
    appSub: () => appLine(appSections),
    everyone: () => everyoneControls('card'),
    pick: me => choose(me.design.id),
    openApp: () => openApp(),
    openMake: made && makeAnew,
    onScreen, toggleOnScreen,
    deletedRows: () => mine?.deletedRows() ?? [],
    unfinished: () => maker?.list() ?? { fresh: [], changed: new Set() },
    openDraft: id => maker.openDraft(id),
    draftPicture: (one, size) => maker.pictureOf(one, size),
    makeSub: () => t(`made.entrySub${maker ? 'Both' : ''}${hasApps ? 'Apps' : ''}`),
    setFilter: v => setLook('filter', v),
    setList: v => setLook('list', v),
  });
  const body = h('div', { class: 'body' }, roster.el, main);
  container.append(top, said, body);
  const undo = createUndo({ container, redraw: queue });
  const mine = made && createMadeMenu({ made, runtime, container, undo, redraw: queue, hold, focus: focusLost, goTo,
    show: id => choose(id), skins: () => ownSkins, sees, tell: text => (maker ? maker.visits.tell(text) : undo.say(text)),
    openApps: hasApps ? openApps : null,
    named: hasApps ? file => apps.named(file) : null,
    showMake: () => { openMake(); container.scrollIntoView({ block: 'nearest' }); },
    leavePage: id => {
      if (isNarrow()) showList();
      queueMicrotask(() => roster.list.querySelector(`[data-focus="undo:${id}"]`)?.closest('.deleted').scrollIntoView({ block: 'nearest' }));
    } });
  const maker = made && drawing && drawing.menu({ ...drawing, made, runtime, undo, redraw: queue, focus: focusLost,
    show: id => choose(id),
    settled: () => mine.finish(),
    tellScreen: mine.tellScreen,
    deletedChanged: mine.loadDeleted,
    isOurs: target => container.contains(target) || isFree(),
    opened: el => {
      undo.clear();
      wentOn();
      Object.assign(state, { behind: state.view, view: 'maker', pop: null });
      body.toggleAttribute('data-maker', true);
      body.append(el);
      render();
    },
    closed: (el, hadFocus) => {
      lost ||= hadFocus;
      body.toggleAttribute('data-maker', false);
      el.remove();
      Object.assign(state, { view: state.behind, behind: null });
      if (state.view === 'make') mine.loadDeleted();
    } });
  const icons = hasApps ? appIcons.menu({ apps, read: appIcons.read, made, main, say: undo.say, redraw: queue, focus: focusLost, goTo,
    back: () => { openMake(); goTo('made:app'); },
    addMade: (what, isHere) => mine.addMade(what, () => state.view === 'apps' && !isCovered() && isHere()),
    change: maker && (what => maker.openNew(what, 'apps:change', openMake)),
    usePicture: maker && (file => maker.openPicture(file, 'apps:picture', openMake)) }) : null;
  const ownSkins = (maker && drawing.skins?.menu({ skins: drawing.skins.skins, open: drawing.skins.open, check: drawing.check, visits: maker.visits, made, runtime, undo, redraw: queue, focus: focusLost,
    show: id => choose(id), sees, deletedChanged: mine.loadDeleted })) || null;
  // Another page is open now: what was said on the last one is over.
  function wentOn() { mine?.left(); ownSkins?.left(); }
  // The editor's place isn't the menu's to draw, to measure or to look for something in.
  const inMaker = node => !!node?.closest?.('.companion-maker');
  const ours = selector => [...container.querySelectorAll(selector)].filter(node => !inMaker(node));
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
      onclick: end ? null : () => runtime.setOptions({ size: nextSize(opts.size, by, globalThis.devicePixelRatio) }) }, sign);
    return [
      h('div', { class: 'field' }, h('span', { class: 'flabel' }, t('size')),
        h('div', { class: 'stepper', title: t('sizeHint') },
          step('smaller', '−', -1, opts.size <= env.MIN_S),
          h('span', { class: 'num', 'aria-live': 'polite' }, opts.size.toLocaleString(language())),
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

  // The host's notices. Drawn again only when they change, so that a screen reader reads each once.
  let drawn = '';
  function renderNotices() {
    const theirs = notices(), list = [...theirs, ...maker?.notices(theirs) ?? [], ...mine?.notices(theirs) ?? []], now = JSON.stringify([language(), ...list.map(n => [n.text, !!n.close])]);
    if (now === drawn) return;
    drawn = now;
    said.replaceChildren(...list.map(({ text, close }, i) => h('div', { class: 'notice' }, h('p', {}, text),
      close ? h('button', { type: 'button', class: 'btn', 'data-focus': `notice:${i}`, onclick: () => { close(); queue(); } }, t('ok')) : null)));
  }

  // ---------- the page ----------
  // Those an error took off the screen (runtime/README.md: When one fails). Nobody switched them off, so the
  // switch stays as it was saved, and the words beside it say what is really so. The runtime says it, or the host
  // when its companions live in other pages. id -> { last: it stays off until the next start, elsewhere }
  const stopped = new Map();
  function savedOn(id) {
    try { return JSON.parse(runtime.getPreference('onScreen', 'null'))?.includes(id) ?? false; } catch { return false; }
  }
  function onScreen(me) {
    const { id } = me.design, here = cast.includes(me), stop = stopped.get(id);
    const waits = !!stop && (stop.elsewhere ? here : !here && savedOn(id));
    return { on: here || waits, text: waits ? t('stoppedNow') : here ? t('onScreen') : t('notOnScreen') };
  }
  function toggleOnScreen(me, on = !onScreen(me).on) {
    const { id } = me.design;
    stopped.delete(id);
    const result = (mine?.isMade(id) ? mine.putOnScreen : putOnScreen ?? runtime.setOnScreen)(id, on);
    result?.catch?.(e => console.error(e));
    queue();                                 // (one that was off already says nothing when it's switched off)
  }
  function underSwitch(me) {
    const { id } = me.design;
    if (!stopped.has(id)) return mine?.underSwitch(me) ?? null;
    const isMine = mine?.isMade(id), { last } = stopped.get(id);
    const help = last ? t(isMine ? 'stoppedLastHelp' : 'stoppedLast') : isMine ? t('stoppedHelp') : '';
    return note(`${t('stopped')} ${help}`.trim(), ...last ? [] : [h('button', { type: 'button', class: 'btn', 'data-focus': 'tryAgain', onclick: () => { toggleOnScreen(me, true); focusLost('hero:onScreen'); } }, icon('play'), t('tryAgain'))]);
  }
  // A change of one of its settings (key) that is put back as a whole.
  function undoable(from, what, key, change) {
    const id = state.chosen.design.id, before = runtime.getCompanion(id)[key], saved = () => runtime.getPreference(`companion.${id}`);
    change();
    const left = saved();
    undo.offer(from, what, () => {
      if (saved() !== left) return false;
      runtime.setCompanion(id, { [key]: before });
      return true;
    });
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
    setMany: (from, what, edit) => undoable(from, what, 'does', () => pageCtx.setDoes(edit)),
    undo: undo.beside,
    looks: {
      get recolor() {
        const { id } = state.chosen.design;
        if (state.recolor.id !== id) state.recolor = { id, open: false, at: -1 };
        return state.recolor;
      },
      // How wide a row of the page's cards is.
      get room() { return main.clientWidth ? main.clientWidth - (isNarrow() ? 48 : 84) : Infinity; },
      undoable: (from, what, partial) => undoable(from, what, Object.keys(partial)[0], () => runtime.setCompanion(state.chosen.design.id, partial)),
      say: undo.say, hold,
      ownSkins: me => ownSkins?.row(me) ?? null,
    },
    onScreen, underSwitch,
    toggleOnScreen: me => toggleOnScreen(me),
    changeCard: me => (mine?.isMade(me.design.id) ? mine.card(me, maker) : null),
    editButton: me => maker?.editButton(me) ?? null,
    unfinishedNote: me => maker?.unfinishedNote(me) ?? null,
    copyButton: me => maker?.copyButton(me) ?? null,
    extraRows: me => rows(me) || [],
    jump,
    rerender: () => queue(),
  };
  function renderPage() {
    back.lastChild.textContent = t('allCompanions');
    const now = state.view === 'app' ? appPage({ runtime, sections: appSections, look, setLook, hasApp: appSections.length > 0, jump, openSource })
      : state.view === 'make' ? mine.page(maker) : state.view === 'apps' ? icons.page() : companionPage(pageCtx, state.chosen);
    // (That one's elements are the same each time, and stay where they are.)
    if (state.view !== 'apps' || now.some((node, i) => node !== page.childNodes[i])) page.replaceChildren(...now);
    fitAbout();
  }
  // More stands under a description only when some of it is cut off.
  function fitAbout() {
    const more = page.querySelector('.about + .link'), text = more?.previousElementSibling;
    if (more && !state.more) more.hidden = text.scrollHeight <= text.clientHeight + 1;
  }

  // ---------- drawing it ----------
  // Every change redraws the visible parts once (a few changes at once draw once), keeping the
  // keyboard's focus on the same control; from a popover's that is gone it goes to the popover's opener, and from
  // one that is only there for a while to the one that is named around it (data-else).
  // While something on the page is being dragged (hold) the redraw waits: it would be gone from under the pointer.
  let queued = false, alive = true, held = false, waiting = false;
  function hold(on) {
    held = on;
    if (!on && waiting) queue();
  }
  function queue() {
    if (held) { waiting = true; return; }
    if (queued || !alive) return;
    waiting = false;
    queued = true;
    queueMicrotask(() => { queued = false; if (alive) render(); });
  }
  // The phone's layout: the menu below 700 pixels wide (ui/css.js). While it isn't shown (no width
  // yet) the wide one.
  const NARROW = 700;
  let narrow = false;
  const isNarrow = () => container.clientWidth > 0 && container.clientWidth < NARROW;
  function render() {
    const now = focused(), at = inMaker(now) ? null : now, focusKey = at?.closest?.('[data-focus]')?.dataset.focus, opener = at?.closest?.('.pop')?.dataset.opener ?? at?.closest?.('[data-else]')?.dataset.else;
    const caret = at?.matches?.('input[type="text"]') ? [at.selectionStart, at.selectionEnd] : null;
    const had = container.contains(at) || (lost && isFree());
    held = waiting = false;
    const putBack = scrolled();
    narrow = isNarrow();
    container.lang = language();
    theme();
    renderTop();
    renderNotices();
    roster.render();
    settleIcons();
    if (state.view !== 'maker') renderPage();   // (behind the editor it waits)
    putBack();
    // (On a phone the list and a page hide one another. An entry of the list can be hidden by a search.)
    const other = () => instead.map(control).find(Boolean) ?? (instead.some(key => key.startsWith('roster:')) ? roster.landing() : null);
    const asked = had || isFree() ? control(wanted) : null, kept = asked ?? control(focusKey), next = kept ?? control(opener) ?? (had ? other() : null);
    next?.focus({ preventScroll: true });
    if (asked) reveal(asked.closest('.answer') ?? asked); else if (next && !kept) reveal(next);   // (the page may have been scrolled past it)
    if (caret && next === at) at.setSelectionRange(...caret);
    lost = had && !container.contains(focused());
    if (!container.inert) { instead = []; wanted = null; }     // (while it's locked nothing takes the focus: lock)
    requestAnimationFrame(fit);
  }
  // The page with the apps is over when another one is open, and nothing on it moves while it can't be seen.
  function settleIcons() {
    if ((state.behind ?? state.view) !== 'apps') icons?.left(); else icons.rest(state.view === 'maker' || isCovered());
  }
  // Scrolls something back into view, on the page also from under the section buttons at its top.
  function reveal(node) {
    node.scrollIntoView({ block: 'nearest' });
    const bar = page.querySelector('.index');
    if (!bar || !page.contains(node) || !(bar.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) || bar.contains(node)) return;
    main.scrollTop -= Math.max(0, bar.getBoundingClientRect().bottom - node.getBoundingClientRect().top);
  }
  const focused = () => (root.getRootNode?.() ?? document).activeElement;
  // Where the keyboard's focus goes when the control it was on is gone. When it is elsewhere on the host's page
  // by then, it stays there.
  let lost = false, instead = [], wanted = null, lockedAt = null;   // lockedAt: { node, key, inMaker }
  const control = key => (key ? ours(`[data-focus="${CSS.escape(key)}"]`).find(node => node.getClientRects().length) ?? null : null);
  const isFree = () => [null, document.body, container.getRootNode().host].includes(document.activeElement);
  function focusLost(...keys) { instead = keys; queue(); }   // (the first of them that is there to be seen)
  // Something needs an answer: the focus goes there from wherever it is in the menu.
  function goTo(key) { wanted = key; queue(); }
  // Remembers how far the list, the page, the page's rows and a popover's names are scrolled; the
  // function it returns puts them back after a redraw. The rows are new elements then, WebKit (the
  // Mac app, Safari) starts the list and the page over when their content is replaced inside a size
  // container (css.js: `container`), and Chrome moves the list to follow the row that had the focus.
  // Another page starts at its top, but for the list of apps: that one says where it was.
  const shownPage = (view = state.behind ?? state.view) => (view === 'companion' ? state.chosen.design.id : view === 'apps' && icons.step === 'one' ? 'apps:one' : view);
  const rowsOf = () => [...page.querySelectorAll('.strip, .index-in, .away')];
  // Whether somebody sees this page now: not behind the editor, and not behind the list on a phone.
  function sees(which) { return state.view !== 'maker' && shownPage() === which && !isCovered(); }
  let drawnPage = null;
  function scrolled() {
    const listTop = roster.list.scrollTop, pageTop = main.scrollTop, rows = rowsOf().map(row => [row.scrollLeft, row.scrollTop]);
    return () => {
      const same = drawnPage === shownPage();
      drawnPage = shownPage();
      if (!same) jumped = null;
      roster.list.scrollTop = listTop;
      main.scrollTop = same ? pageTop : state.view === 'apps' ? icons.top : 0;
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
    for (const strip of ours('.strip')) strip.classList.toggle('overflow', strip.scrollWidth > strip.clientWidth + 1);
    container.toggleAttribute('data-crowded', [top, top.querySelector('.everyone')].some(n => n.scrollWidth > n.clientWidth + 1));
    for (const row of ours('.seg')) if (!row.closest('.top')) balance(row);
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
  // (Also when scroll bars that take room come or go beside the list or the page: with what is in there, or with a mouse.)
  const resized = new ResizeObserver(() => requestAnimationFrame(fit));
  for (const node of [container, roster.el, main]) resized.observe(node);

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
    if (['companion', 'onScreen', 'options', 'designs'].includes(change.type)) undo.clear();
    if (change.type === 'failed') stopped.set(change.id, { last: !!change.last });
    else if ((change.type === 'onScreen' && change.on) || change.type === 'designs') stopped.delete(change.id);
    if (change.type === 'designs') reread();
    queue();
  });
  // Companions came, changed or went: the list's, and the open page's (a changed one is a new object). When that
  // one is gone, the page of the one that is in its place in the list.
  function reread() {
    const at = companions.indexOf(state.chosen), now = inListOrder(Object.values(all)), gone = companions.map(me => me.design.id).filter(id => !all[id]);
    companions.splice(0, companions.length, ...(mine?.inOrder(now) ?? now));
    const same = all[state.chosen.design.id];
    if (!same) { state.pop = null; state.more = false; if (state.view === 'companion') mine?.left(); }
    state.chosen = same ?? companions[at] ?? companions.at(-1) ?? state.chosen;
    // The keyboard's focus can have been on the row or the page of one that is gone. (A Delete here has its Undo.)
    if (gone.some(id => !mine?.removes(id))) focusLost(isNarrow() && container.dataset.pane === 'page' ? 'hero:onScreen' : `roster:${state.chosen.design.id}`);
  }

  // Files dropped on the menu, or on what the host names around it.
  const dropHere = h('div', { class: 'drop-here', hidden: true, 'aria-hidden': 'true' }, h('div', {}, icon('file'), h('b'), h('span')));
  if (mine) container.append(dropHere);
  const offDrops = mine && takeDrops(dropOn ?? container, {
    over(on) {
      dropHere.querySelector('b').textContent = t('made.dropNow');
      dropHere.querySelector('b + span').textContent = t(hasApps ? 'made.dropNowSubApps' : 'made.dropNowSub');
      dropHere.hidden = !on;
      dropOn?.toggleAttribute('data-dropping', on);
    },
    // (With the editor's first question on the screen a picture is to begin with. Everything else may be a player skin.)
    take(files) {
      const asSkins = () => { if (!container.inert) mine.takeFiles(files); };
      if (container.inert || !maker?.takeFiles(files, asSkins)) asSkins();
    },
  });

  // On a phone one pane covers the other, and the keyboard's focus goes along: into the page when it
  // opens (its first button, Back), and from there back to its entry in the list.
  const leaves = pane => isNarrow() && pane.contains(focused()), isCovered = () => isNarrow() && container.dataset.pane === 'list';
  function showPage() {
    const follow = leaves(roster.el);
    container.dataset.pane = 'page';
    render();
    if (follow && !page.contains(focused())) back.focus();
  }
  function showList() {
    const follow = leaves(main);
    container.dataset.pane = 'list';
    settleIcons();
    if (follow) roster.focusChosen();
  }

  // The host shows one companion's page (the desktop: the one that was clicked). False for an id
  // it doesn't know.
  function choose(id) {
    if (!Object.hasOwn(all, id)) return false;
    maker?.leave();
    const changed = state.chosen !== all[id] || state.view !== 'companion';
    if (changed) { undo.clear(); wentOn(); }
    Object.assign(state, { chosen: all[id], view: 'companion', pop: null, more: changed ? false : state.more });
    showPage();
    roster.scrollTo(all[id]);
    return true;
  }
  // App settings, at one of its parts (a key of appSections, or 'language', 'appearance'): returns
  // that part's element, scrolled into view.
  function openApp(section) {
    maker?.leave();
    undo.clear();
    wentOn();
    Object.assign(state, { view: 'app', pop: null });
    showPage();
    main.scrollTop = 0;
    if (section) jump(section);
    return section ? page.querySelector(`[data-section="${section}"]`) : null;
  }

  // The page that makes a companion of the person's own.
  function openMake() {
    maker?.leave();
    if (state.view !== 'make') { undo.clear(); wentOn(); }
    Object.assign(state, { view: 'make', pop: null });
    mine.loadDeleted();
    showPage();
  }
  // The page on which somebody picks one of the apps on this computer. app: one that is picked already.
  function openApps(app = null) {
    maker?.leave();
    if (state.view !== 'apps') { undo.clear(); wentOn(); }
    Object.assign(state, { view: 'apps', pop: null });
    icons.open(app);
    showPage();
  }
  // The same for somebody who asks for it, in the list or through the host: what came of earlier files is over.
  // draw: on into the editor, if there is one.
  function makeAnew({ draw = false } = {}) {
    if (!made) return;
    mine.startOver();
    openMake();
    if (draw) maker?.draw();
  }

  function destroy() {
    if (!alive) return;
    maker?.destroy();
    icons?.left();
    ownSkins?.destroy();
    alive = false;
    off(); offDestroy(); offDrops?.(); unheard(); mine?.destroy();
    undo.destroy();
    resized.disconnect();
    removeStyles();
    container.remove();
  }
  const offDestroy = runtime.on('destroy', destroy), unheard = whenLost(queue);
  render();
  return {
    show: () => { container.hidden = false; requestAnimationFrame(fit); },
    // (Shown again, it's the menu, and in the place of the page with the apps the one that leads there.)
    hide: () => {
      const wasOpen = maker?.leave(), wasApps = state.view === 'apps';
      if (wasApps) { state.view = 'make'; mine.loadDeleted(); }
      if (wasOpen || wasApps) render();
      container.hidden = true;
    },
    destroy, choose, openApp, openMake: makeAnew,
    refresh: queue,     // the host's parts changed (the desktop's list of apps)
    // One of them stopped in another page of the host (last: it stays off until the next start).
    stopped: (id, { last = false } = {}) => { stopped.set(id, { last, elsewhere: true }); queue(); },
    // While it's locked nothing can be changed. Afterwards the keyboard's focus is where it was, or where it goes when
    // that is gone or not seen any more ("Use it" was through meanwhile, and the editor closed).
    lock(on) {
      if (on === container.inert) return;
      const at = focused();
      if (on) lockedAt = container.contains(at) ? { node: at, key: at.closest('[data-focus]')?.dataset.focus, inMaker: inMaker(at) } : null;
      container.inert = on;
      if (on || !lockedAt) return;
      const was = lockedAt.node.isConnected && lockedAt.node.getClientRects().length ? lockedAt.node : lockedAt.inMaker ? null : control(lockedAt.key);
      if (was) was.focus({ preventScroll: true });
      else if (lockedAt.inMaker && maker.isOpen) maker.focus();
      else { lost = true; if (!instead.length) instead = [`roster:${state.chosen.design.id}`]; queue(); }
    },
    takeFiles: files => mine?.takeFiles(files),   // files that were dropped before the menu was there
    // Before the host closes it: takes over what is typed or picked but not kept yet, and resolves once nothing is
    // under way any more (files still opening, changes on their way to the host): to words for what somebody colored and would lose
    // now (visits.js), or to null. Never rejects.
    finish: async () => (await Promise.all([maker?.finish(), mine?.finish()]))[0] ?? null,
    unsaved: () => (mine?.unsaved() || maker?.unsaved()) ?? false,      // whether finish() would have something to take over or to wait for
  };
}
