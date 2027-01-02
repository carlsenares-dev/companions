// The settings menu, mounted in a host's root or ShadowRoot: the side bar (side.js), and beside it one page at a time (pages/). Below 700
// pixels the side bar is the first page and every other lies over it, with Back. README.md says how a page is made and what each host has.
//
// Everything is drawn from what is so now (tree.js), once after whatever changed, and only what differs is touched. Where somebody is
// stands in place.js; what they set, in the runtime and at the host.
import { language } from '../../engine/i18n.js';
import { createAround } from '../around.js';
import { companionName } from '../content.js';
import { drawIcons } from '../dom.js';
import { createFocus, scrolls } from '../focus.js';
import { whenLost } from '../lost.js';
import { afterTyping } from '../search.js';
import { addStyles } from '../styles.js';
import { t } from '../strings.js';
import { readLook } from '../theme.js';
import { createUndo } from '../undo.js';
import { createAsk } from './ask.js';
import { menuModes } from './modes.js';
import { createChanges } from './changes.js';
import { css } from './css/index.js';
import { wear } from './css/look.js';
import { calm } from './everybody.js';
import { hasOf } from './has.js';
import { createHistory, isSame } from './history.js';
import { inView } from './host-rows.js';
import { ICONS } from './icons.js';
import { createKnown } from './known.js';
import { SCROLLS, along, edges as fade, reveal, scrolled } from './lists.js';
import { failed, strip } from './page.js';
import { icon } from './parts.js';
import { createPicture } from './picture.js';
import { createPlace } from './place.js';
import { side } from './side.js';
import { attempt, draw, h, kept, remove } from './tree.js';
import { add } from './pages/add.js';
import { clicks } from './pages/clicks.js';
import { everyone as everyonePage } from './pages/everyone.js';
import { make } from './pages/make.js';
import { kindOf, kindsOf, openKind } from './pages/looks.js';
import { one } from './pages/one.js';
import { settings as settingsPage } from './pages/settings.js';

// (page-frame.js puts one of its own in here for a while.)
export const PAGES = { everyone: everyonePage, add, one, make, settings: settingsPage, clicks };
const NARROW = 700;                          // (the same in css/frame.js)
const WIDE = 64;                             // from so many times the size of its letters on there is room for a list beside what is open on a page
const SAID = 3200;                           // ms a few words stay
const TRY = 140, TRY_NEXT = 60, TRY_OVER = 160;      // ms until something is tried on: the first, the next one, and until that is over
const EDGE = 8;                              // how far a small menu keeps from the edges
let menus = 0;
// What somebody writes in: any field but those that are pressed, pulled or picked from.
const WRITTEN = 'input:not([type="range"], [type="checkbox"], [type="radio"], [type="button"], [type="color"], [type="file"]), textarea, [contenteditable]';

// root: where it goes (an element or a ShadowRoot); runtime: the companions' runtime. What a host doesn't give isn't in the menu
// (has.js); the companions are those whose designs are here.
// nonce: for a <style> element under a Content-Security-Policy (a ShadowRoot doesn't need one).
// themeRoot: the host's element around the menu, which gets the same look (css/look.js).
// keysFrom: where a key is heard that somebody presses for the menu while nothing in it has the focus. By default the document. (A dialog
// has the focus itself after a click beside everything in it.)
// notices(): what the host has to say about the whole menu, [{ text, close() }] (without close: for as long as it's listed).
// showMe(id, key, { with, ended }), putOnScreen(id, on): for a host whose companions live in other pages; by default the runtime's own.
// playsHere: true when what showMe plays is on this page's own screen all the same: then the menu can end it, as it does the runtime's own.
// confirm(command): runs it at once, resolving to false if the host refused what it wrote.
// everyone: { hidden(), hide(on) }: everyone goes for a while, and whether they are gone. hide may be a promise.
// modes: the screen mode and each companion's own, including changes made outside the menu (README.md).
// opens: { of(id), set(id, on), all(on), saved(), restore(saved) }: which companions open this menu when they're clicked.
// settings: { app, computer, walk, about, size }: the host's rows in Settings and under Size, each a function that gives them as plain data (README.md).
// scene: createScene (maker/scene-link.js): the big picture lives. Without it a still one is there.
// snow(): whether snow is something to set, for a host where it has to have snowed once. rows(me): the host's own rows for one of them.
// together: false for a host that says itself how often they get together (the runtime's `gatherings`): then nobody can set it here.
// storesAtOnce: whom the menu has known is written at the first drawing and not only with the first change (known.js).
export function mountSettings({ root, runtime, nonce, themeRoot = null, keysFrom = null, notices = () => [], showMe = null, playsHere = !showMe, putOnScreen = null, everyone = null, modes = null, opens = null, settings = {}, scene = null, snow = null, together = true, storesAtOnce = false, rows = () => [],
  made = null, drawing = null, apps = null, appIcons = null, dropOn = null, openSource = null, confirm }) {
  const { all } = runtime.inspect, host = { everyone, opens, settings, rows, openSource, made, drawing, apps, appIcons, showMe, notices };
  const idPrefix = `companions-${++menus}-`;
  const place = createPlace(), known = createKnown(runtime, { atOnce: storesAtOnce }), history = createHistory({ changed: known.keep, went: toKind, confirm }), inPlace = id => Object.hasOwn(all, id);
  const el = (name, ...inside) => { const node = Object.assign(document.createElement('div'), { className: name }); node.append(...inside); return node; };
  const tree = el('tree companions-drawn'), editing = el('editing'), asking = el('asking companions-drawn'), over = el('over companions-drawn'), menu = el('menu', tree, editing, asking, over), container = el('companions-menu', menu);
  // What scrolls on the page with the apps (fillApps): app-list.js has to know it from the start.
  const appsPlace = el('body scroll apps');
  editing.hidden = true;

  let editor = null;                         // the place of an open editor. The pages stay as they are behind it
  let has = null, look = null, isNarrow = false, isWide = true, unfinished = null, wants = null, laid = [];     // of the drawing that is made now
  let bar = null, appsStep = null;           // as they were drawn last: the side bar, and whether the page with the apps has its list or one of them
  let isGone = false, lost = 0, picture = null;

  const undo = createUndo({ container, redraw: queue });
  const focus = createFocus({ root, container, redraw: queue, reveal, leaveOut: node => !!node?.closest?.('.companion-maker'),
    otherwise: () => stopgap = focus.control('back') ?? tree.querySelector('.list [aria-current]') ?? focus.control('everyone') });
  const ask = createAsk({ layer: asking, behind: () => [...menu.children].filter(node => node !== asking && node !== over), focus });
  // What stands around the pages says who has the focus only when the page is there already (an editor goes, its page comes, and then it's
  // the skin that was made in it). Until then the way back has it, or the list, and gives it on.
  let stopgap = null;
  function lostAround(...keys) {
    if (stopgap && focus.focused() === stopgap) {
      // Straight to the first of them: blurring first would leave the keyboard nowhere until the next drawing. (When that one is still to be
      // drawn, an Undo, none of the others may have it before.)
      const next = focus.control(keys[0]);
      if (next) { next.focus({ preventScroll: true }); reveal(next); }
      else { stopgap.blur(); focus.wasIn(); }
    }
    focus.lost(...keys);
  }
  drawIcons(ICONS);                          // (what the older parts draw has them, too)
  const around = createAround({ runtime, container, main: appsPlace, undo, focus: { ...focus, lost: lostAround }, redraw: queue, hold, scene, asWorn, putOnScreen, made, drawing, apps, appIcons, did: change => does.did(change), frame: {
    show: (id, looks) => showOne(id, { tab: 'looks', ...(looks && { looks }) }),
    sees: page => !editor && !isCovered() && place.isAt(page),
    seesSkins: id => !editor && !isCovered() && openLooks(id)?.key === 'skin',
    seesColors: () => !editor && !isCovered() && openLooks(place.id)?.key === 'skin',
    seesBlocks: () => !editor && !isCovered() && openLooks(place.id)?.key === 'blocks',
    seesHats: () => !editor && !isCovered() && openLooks(place.id)?.key === 'hat',
    seesCard: id => !editor && !isCovered() && openLooks(id)?.key === 'made',
    seesApps: () => !editor && !isCovered() && place.step?.name === 'apps',
    openMake, openApps, leaveApps: goBack,
    showMake: () => { openMake(); container.scrollIntoView({ block: 'nearest' }); },
    showMoves: id => showOne(id, { tab: 'moves' }),
    seesMoves: id => !editor && !isCovered() && place.page === 'one' && place.id === id && place.tab === 'moves',
    leavePage: id => { if (place.page === 'one' && place.id === id) goBack(); },
    opened, closed } });

  // ---------- what a page may do ----------
  const does = {
    place, runtime, around, host, appsPlace, idPrefix,
    known,                                   // who is new, and who was ever on the screen: known.js
    get modes() { return modes?.now().mode == null ? null : choices; },
    get has() { return has; },               // what there is in this host: has.js
    get look() { return look; },             // how the menu looks: LOOK in theme.js
    isNarrow: () => isNarrow,
    isWide: () => isWide,                    // whether a page has room for a list beside what is open on it
    pageVisible: () => !page.hidden && !container.hidden && !isCovered() && !editor,
    isHidden: () => !!everyone?.hidden(),
    // Who is on the screen, also one that has stopped there: ids, in their order. (A host can know of some whose designs aren't here yet.)
    onScreen() {
      const ids = runtime.getOptions().companions.filter(inPlace);
      return [...ids, ...Object.keys(all).filter(id => !ids.includes(id) && around.onScreen(all[id]).waits)];
    },
    unfinished: () => unfinished ??= new Set(around.maker?.list().changed),
    notices: () => attempt(() => around.notices(notices()), () => []),
    redraw: queue,
    say,
    get typing() { return place.here('search', () => afterTyping(undo.say, place.query)); },
    // For what a page has from elsewhere in ui/ (part in tree.js). hold(on): something is being dragged, drawing waits. lost(key, …): the
    // control in use is about to go, the first of these that is there has the focus then. goTo(key): something needs an answer there.
    hold, lost: focus.lost, goTo: focus.goTo,
    room: () => bodyOf()?.clientWidth || Infinity,           // how wide it can be, in pixels

    // ---------- pages ----------
    // To a page from its start. into: to one that belongs to this one, and Back leads here again. more: { id, tab, looks, step, kind, query }.
    go(page, more) { leaving(); place.go(page, more); arrive(); },
    into: (page, more) => into(page, more),
    // From something on a page to a companion's: Back leads there again. looks: the kind that is open there then.
    companion(id, looks) { const to = { id, ...(looks && { looks }) }; if (place.page === 'one') does.go('one', to); else does.into('one', to); },
    // The first page of Make your own, as somebody asks for it: what came of earlier files is over.
    openMake: () => makeAnew(),
    // The page with the apps, a step of Make your own: this is the only way to it.
    openApps: () => openApps(),
    back: goBack,
    tab(tab) { if (tab !== place.tab) { leavePart(); stopPlaying(); stopTrying(); place.turn({ tab, mode: null }); render(); } },
    // Another kind, another part of the looks or another search: the page begins at its top again. (In a low window the list of the looks can be
    // longer than there is room: the kind that is open now stays in view, since the keyboard's focus is on it.)
    turn(more) {
      stopTrying(); place.turn(more); render();
      const body = bodyOf(), chosen = body?.querySelector('.of-looks [aria-selected="true"]');
      if (body) body.scrollTop = 0;
      if (chosen) reveal(chosen);
      edges();
    },
    fold(key, open) { place.fold(key, open); render(); },
    reveal,                                  // brings something that has just opened into view in the page

    // ---------- small menus ----------
    // key: of the button it belongs to; null closes it. lay(tree): what lies over everything (parts.js does this for the menus).
    pop(key) {
      place.pop = key;
      render();
      const at = key && (tree.querySelector('.pop .on') ?? tree.querySelector('.pop button'));
      if (at) { at.focus({ preventScroll: true }); reveal(at); }
    },
    lay(one) { laid.push(one); },

    // ---------- the big picture ----------
    // What is to be seen, as scene.show takes it (maker/scene-link.js), but `cast` can be just ids: they are seen as they are set, with
    // what is tried on. page() asks for it (page.js: picture). pick: a click on one leads to its page.
    shows(what) { wants = what; },
    // Tries something on, for as long as the pointer or the focus is on it: { id, skin }, { id, outfit: { head } }, { id, parachute }.
    // null: that is over. Nothing is saved. event: what the control it is on has heard. When that goes, whatever has taken it away, it's over,
    // too. The pointer and the focus can each be on another one: what one of them has left is not over for the other.
    tryColor() {
      stopTrying();
      if (playing?.isLive) stopPlaying();
      attempt(putPicture);
    },
    tryOn(what, event = null) {
      if (around.ownColors?.element) return;
      const by = event && (event.type.startsWith('pointer') ? 'pointer' : 'focus');
      if (!what && triedOn && by && by !== triedOn.by) return;
      clearTimeout(tryAt);
      triedOn = what && by ? { at: event.currentTarget, by } : null;
      if (isSame(what ?? null, place.trying)) return;
      tryAt = setTimeout(() => { place.trying = what ?? null; queue(); }, what ? (place.trying ? TRY_NEXT : TRY) : TRY_OVER);
    },
    // Plays one of its moves in the big picture, or on the screen where that can't show it. The one that plays already is ended.
    // Resolves to { played, reason, inPicture } once it's over: runtime/showme.js has the reasons ('replaced' for one that was ended
    // here), inPicture says which of the two it was. isPlaying(id, key, how): whether that one is on. cannotShow(id, key): one of the
    // few the living picture has no room for. design: another one that companion has in the picture for as long as it plays. seen: what the
    // picture shows meanwhile, in the place of what the page asked for (shows), where a move has no room among all of them.
    async play(id, key, how = {}, design = null, seen = null) {
      const isAgain = does.isPlaying(id, key, how), isLive = picture.lives && picture.shows(id, key);
      if (playing && !playing.isLive && (isAgain || playing.id !== id)) endOnScreen(playing.id);
      stopPlaying();
      if (isAgain) { queue(); return { played: true, reason: null }; }
      // (What is tried on is over before, not a moment later: a parachute hangs in the air for it, and the way down from there ends every move.)
      if (stopTrying()) render();
      const mine = playing = { id, key, how, isLive, design, seen };
      attempt(putPicture);                   // (its design goes there before the move does)
      queue();
      let answer;
      try { answer = isLive ? await picture.play(id, key, how) : await onTheScreen(id, key, { ...how, ended: () => playing !== mine }); } catch (error) { console.error(error); answer = { played: false, reason: 'failed' }; }
      if (playing !== mine) return { played: false, reason: 'replaced', inPicture: isLive };
      playing = null;
      queue();
      return { ...answer, inPicture: isLive };
    },
    isPlaying: (id, key, how = {}) => !!playing && isSame([playing.id, playing.key, playing.how], [id, key, how]),
    cannotShow: (id, key) => !!scene && !picture.shows(id, key),
    stop() { stopPlaying(); queue(); },
    get lives() { return picture.lives; },   // whether a move can be shown in it now
    snow(on) { picture.snow(on); },

    along: event => along(event, isNarrow),
  };
  const choices = modes && menuModes(modes, does);
  Object.assign(does, createChanges({ runtime, around, everyone, history, say, redraw: queue }));

  // ---------- going somewhere ----------
  // triedOn: { at, by }, the control of what is tried on, and whether the pointer or the focus is on it. pressed: the key of what was clicked
  // last. shownKind: { id, key }, the kind of whose looks was open when the page was drawn last.
  let tryAt = 0, triedOn = null, playing = null, pressed = null, shownKind = null;
  const bodyOf = () => tree.querySelector('.page > .body');
  const isCovered = () => isNarrow && place.isList;
  function stopPlaying() { if (playing) { playing = null; picture.halt(); } }
  // At once, without its short wait. Gives whether there was something.
  function stopTrying() { const was = place.trying; clearTimeout(tryAt); triedOn = place.trying = null; return !!was; }
  // Another tab of the same page, or another kind of its looks: an editor that is still on its way from the last one doesn't come any more.
  function leavePart() { around.mine?.moved(); if (!editor) around.maker?.leave(); }
  // ended(): whether it was ended here before it began, while something still loaded for it.
  async function onTheScreen(id, key, asked) {
    const answer = await (showMe ? showMe(id, key, asked) : runtime.showMe?.play?.(id, key, asked));
    return typeof answer === 'object' && answer ? answer : { played: !!answer, reason: answer ? null : 'failed' };
  }
  // One that plays on this page's own screen ends, and that companion goes on with its life. (Those of a host's other pages play to
  // their end: there is no way to call them off. And so do all of them when only the page in the menu is left, to be seen on the screen.)
  function endOnScreen(id) { if (playsHere && runtime.inspect.cast.includes(all[id])) runtime.commands.run(all[id], async () => {}); }
  // Another page comes: what belonged to the last one is over.
  function leaving() {
    around.maker?.leave();
    stopPlaying(); calm(container); stopTrying();
    undo.clear();
    around.wentOn();
  }
  // begin(): what has to be there before that page is drawn.
  function into(page, more, begin = () => {}) {
    const from = { top: bodyOf()?.scrollTop ?? 0, focus: pressed };
    leaving();
    place.into(page, more, from);
    begin();
    arrive();
  }
  // It's drawn at once, so that whoever asked finds it. (In a narrow window the keyboard goes from the side bar to its Back, until somebody
  // says where it belongs: stopgap.)
  function arrive(top = 0) {
    lostAround();                            // (also from the Back of the page before: that one was no more than that)
    render();
    const body = bodyOf();
    if (body) body.scrollTop = top;
    const lit = tree.querySelector('.them .lit');
    if (lit) reveal(lit);
    edges();
  }
  // One screen back. (The apps and the one that was picked are two of them on one page.)
  function goBack() {
    if (place.step?.name === 'apps' && around.icons.back()) return;
    const { page, id } = place;
    leaving();
    const was = place.back(inPlace), entry = { one: `roster:${id}`, make: 'makeentry', settings: 'appentry', clicks: 'appentry' }[page] ?? page;
    if (was?.focus) focus.goTo(was.focus); else if (!was) { if (isNarrow) focus.goTo(entry); else place.go('everyone'); }
    render();
    const body = bodyOf();
    if (body && was) body.scrollTop = was.top ?? 0;
    edges();
  }
  // The page of one that is gone is open: on to Everyone. In a narrow window to the side bar, where its Undo stands.
  function leaveGone() {
    if (place.page !== 'one' || inPlace(place.id)) return false;
    stopPlaying(); stopTrying();
    around.mine?.moved();
    if (!editor) around.maker?.leave();
    place.go('everyone');
    place.isList = isNarrow;
    return true;
  }
  // The host shows one companion's page (the desktop: the one that was clicked). looks: which kind is open there. False for an id it doesn't know.
  function choose(id, looks = null) {
    if (!inPlace(id)) return false;
    does.go('one', { id, ...(looks && { looks }) });
    return true;
  }
  // What was done with a companion of theirs is to be seen on its page. When that is where they came from, it stays the same page, with its way back.
  function showOne(id, more) {
    if (!inPlace(id)) return;
    if (place.page !== 'one' || place.id !== id) { does.go('one', { id, ...more }); return; }
    leaving();
    place.turn({ ...more, isList: false });
    arrive();
  }
  // What is open of a companion's looks (pages/looks.js) while its page is there, else null.
  function openLooks(id) {
    if (place.page !== 'one' || place.tab !== 'looks' || place.id !== id || !inPlace(id)) return null;
    return openKind(place, kindsOf(place, does));
  }
  // Another kind of the same companion's looks is there than before, whoever has opened it: also when the one that was open has gone, or is
  // back, because something was switched elsewhere.
  function settleKind() {
    const was = shownKind, { key } = openLooks(place.id) ?? {};
    shownKind = key ? { id: place.id, key } : null;
    if (key && was?.id === place.id && was.key !== key) leavePart();
  }
  // An Undo or a Redo has changed something of the companion whose looks are there: that is to be seen, so its kind opens.
  function toKind(change) {
    const { id, kind } = kindOf(change) ?? {}, open = kind ? openLooks(id) : null;
    if (!open || open.key === kind || !kindsOf(place, does).some(({ key }) => key === kind)) return;
    stopTrying();
    place.turn({ looks: kind });
    settleKind();
    // (Whoever is in the list is on the kind that is open there. From anywhere else the focus only comes when its control has gone.)
    if (focus.focused()?.closest?.('.of-looks')) focus.goTo(`kind:${kind}`); else focus.lost(`kind:${kind}`);
  }
  // Settings, at one of its groups or at one of the host's rows, by its key: it's in view, open if it opens, and the focus is on it. Gives
  // its element.
  function openApp(section) {
    if (section) place.fold(section, true);
    does.go('settings');
    const part = section ? tree.querySelector(`[data-section="${CSS.escape(section)}"]`) : null, control = 'button, input, a[href]';
    if (!part) return null;
    inView(part, reveal);
    (part.matches(control) ? part : part.querySelector(control))?.focus({ preventScroll: true });
    return part;
  }
  function openMake() { does.go('make'); around.mine.loadDeleted(); }
  // The page on which somebody picks one of the apps on this computer. app: one that is picked already.
  function openApps(app = null) {
    const { icons } = around;
    around.maker?.leave();
    if (place.page !== 'make') openMake();
    if (place.step?.name !== 'apps') into('make', { step: { name: 'apps' } }, () => icons.open());
    icons.open(app);                         // (not before the page is drawn: its pictures are as large as there is room)
    queue();
  }
  // draw: on into the editor, if there is one.
  function makeAnew({ draw: isStraight = false } = {}) {
    if (!made) return;
    around.mine.startOver();
    openMake();
    if (!isStraight || !around.maker) return;
    into('make', { step: { name: 'new' } });
    around.maker.draw();
  }

  // ---------- an editor ----------
  // It stands over the side bar and the page, which stay as they are, with their scrolling, and are drawn again when it goes.
  function opened(node) {
    stopPlaying(); calm(container); stopTrying();
    place.pop = null;
    editor = node;
    wear(editor, look);
    render();
  }
  function closed(node) {
    if (editor !== node) return;
    editor = null;
    node.remove();
    if (place.page === 'make') around.mine.loadDeleted();
    render();
  }

  // ---------- drawing ----------
  // Every change draws once (a few at once draw once). While a finger or the mouse is down on something, that waits: a list that moves
  // then would take the click away, or give it to somebody else. (A slider that is pulled is drawn: it keeps what the hand does.)
  // So does it while the keyboard's focus is on its way from one to the next, which would be gone when it gets there.
  let queued = false, waits = false, held = false, moves = false, down = null;
  const isDownOnButton = () => !!down && !down.matches('input');
  function hold(on) { held = on; if (!on && waits) queue(); }
  function queue() {
    if (held || moves || isDownOnButton()) { waits = true; return; }
    if (queued || isGone) return;
    queued = true;
    queueMicrotask(() => { if (queued) render(); });
  }
  const hands = () => {
    const at = focus.focused(), isField = !!at?.matches?.('input:not([type="range"]), textarea, select');
    return { idPrefix, facts: [language(), lost], isHeld: node => !!down && node.contains(down), isTypedIn: node => isField && node.contains(at), isInUse: node => node.contains(at) || node.matches(':hover') };
  };
  // [isNarrow, isWide]: one thing at a time, and whether a page has room for a list beside what is open on it. (Hidden it has no width.)
  function widths() {
    const { clientWidth: width } = container;
    return [width > 0 && width < NARROW, !width || width >= WIDE * (parseFloat(getComputedStyle(container).fontSize) || 14)];
  }
  function render() {
    if (isGone) return;
    history.observe();
    queued = waits = held = false;
    const after = focus.before(), putBack = scrolls([...tree.querySelectorAll(SCROLLS)]), now = hands();
    [isNarrow, isWide] = widths();
    container.lang = language();
    dress();
    has = hasOf({ runtime, made, drawing, apps, appIcons, everyone, opens, settings, scene, snow, together });
    unfinished = wants = null;
    laid = [];
    container.toggleAttribute('data-editing', !!editor);
    editing.hidden = !editor;
    if (editor) {
      waits = draw(editing, [h('div', { class: 'above-editor companions-drawn', key: 'above' }, strip(does)), kept('editor', editor)], now);
      settleApps();
    } else {
      draw(editing, []);
      leaveGone();
      attempt(settleKind);
      if (place.step?.name === 'apps') attempt(fillApps);
      container.dataset.pane = place.isList ? 'list' : 'page';
      known.note(does.onScreen(), place.page === 'one' ? place.id : null);
      // (One that fails leaves the others: another page stands there then, or the side bar as it was. The next drawing tries again.)
      const page = attempt(() => PAGES[place.page](place, does), () => { laid = []; wants = null; return failed(place, does); });
      bar = attempt(() => side(place, does), () => bar);
      waits = draw(tree, [bar, page, laid], now);
      settleApps();
    }
    waits = ask.draw(attempt(around.asked), (...what) => draw(...what, now)) || waits;
    waits = draw(over, [dropHere(), h('div', { class: 'told', key: 'told', role: 'status' }, told)], now) || waits;
    putBack();
    if (!editor) scrollApps();
    after();
    ask.settle(pressed);
    if (triedOn && !tree.contains(triedOn.at)) { stopTrying(); queue(); }      // (switched off or taken away elsewhere)
    around.ownColors?.mount();
    putPop(); edges(); attempt(putPicture);
  }
  // The page with the apps: what is on it is made once and stays where it is, or the search would be gone from under whoever types in it.
  function fillApps() {
    const all = around.icons.page();
    if (all.some((node, i) => node !== appsPlace.childNodes[i])) appsPlace.replaceChildren(...all);
  }
  // Its list is where it was when somebody comes back from an app, and an app begins at its top.
  function scrollApps() {
    const step = place.step?.name === 'apps' ? around.icons.step : null;
    if (step && step !== appsStep) appsPlace.scrollTop = around.icons.top;
    appsStep = step;
  }
  // (It's over when another one is open, and nothing on it moves while it can't be seen.)
  function settleApps() {
    if (!around.icons) return;
    if (place.step?.name !== 'apps') around.icons.left(); else around.icons.rest(!!editor || isCovered());
  }
  // The look, for the menu and for the host's own frame around it.
  function dress() {
    const next = readLook(runtime);
    if (isSame(look, next)) return;
    look = next;
    for (const node of [container, themeRoot]) if (node) wear(node, look);
    if (editor) wear(editor, look);
    picture?.dress();
  }
  // As it is set, with what is tried on.
  function settingsOf(id) {
    const own = runtime.getCompanion(id), { id: whose, ...on } = place.trying ?? {};
    return whose !== id ? own : { ...own, ...on, outfit: { ...own.outfit, ...on.outfit }, parachute: { ...own.parachute, ...on.parachute } };
  }
  // What the picture needs to know of them: also the hats, colors and blocks somebody made that they have on.
  function inPicture(cast) {
    const blocks = around.ownBlocks?.all() ?? [];
    const colors = around.ownColors?.prepare(cast) ?? [];
    const hats = [...new Set(cast.map(({ settings: { outfit } }) => outfit?.head))].map(id => around.ownHats?.hatOf(id)).filter(Boolean);
    return { size: runtime.getOptions().size, front: null, cast, hats, colors, blocks };
  }
  // One of them alone, as it is set but with none of the animations somebody chose for it, for an editor with a picture of its own.
  function asWorn(id, design) { return { scene: 'close', hidden: false, ...inPicture([{ id, design, settings: { ...runtime.getCompanion(id), plays: {} } }]) }; }
  function putPicture() {
    const spot = editor || isCovered() ? null : tree.querySelector('.little-place');
    const what = playing?.isLive && playing.seen ? playing.seen : wants, cast = (what?.cast ?? []).map(one => (typeof one === 'string' ? { id: one } : one)).filter(({ id }) => inPlace(id));
    const those = spot ? cast.map(({ id, settings: its }) => ({ id, design: (playing?.id === id && playing.design) || all[id].design, settings: its ?? settingsOf(id) })) : [];
    picture.put(spot, those.length ? { hidden: does.isHidden(), ...inPicture(those), ...what, cast: those } : null);
    picture.rest(!spot || !!container.hidden);
  }
  // An open small menu: right under its button, or over it where there is no room below.
  let popFrom = 0;                                             // how far down its button was then
  function putPop() {
    if (!place.pop) return;
    const node = tree.querySelector('.pop'), from = node?.dataset.opener === place.pop && focus.control(place.pop);
    if (!from) { place.pop = null; if (node) queue(); return; }
    const base = tree.getBoundingClientRect(), at = from.getBoundingClientRect(), below = at.bottom - base.top + 5, above = at.top - base.top - node.offsetHeight - 5, isRight = getComputedStyle(from).direction === 'rtl';
    const left = isRight ? at.left - base.left : at.right - base.left - node.offsetWidth;
    node.style.left = `${Math.max(EDGE, Math.min(left, base.width - node.offsetWidth - EDGE))}px`;
    popFrom = at.top - base.top;
    // A resize can move the opener below the visible part of a long group.
    const bottom = base.height - node.offsetHeight - EDGE;
    const top = below > bottom && above > 4 ? above : below;
    node.style.top = `${Math.max(EDGE, Math.min(top, bottom))}px`;
  }
  const hasLeft = () => { const from = focus.control(place.pop); return !from || Math.abs(from.getBoundingClientRect().top - tree.getBoundingClientRect().top - popFrom) > 1; };
  const edges = () => fade(tree.querySelectorAll(SCROLLS));

  // ---------- a few words ----------
  let told = null, toldAt = 0;
  function say(text) {
    clearTimeout(toldAt);
    told = text;
    toldAt = setTimeout(() => { told = null; queue(); }, SAID);
    queue();
  }

  // ---------- files ----------
  // Held over the menu, or over what the host names around it, they can be dropped anywhere.
  let isOver = false;
  function dropHere() {
    if (!isOver) return null;
    const [large, small] = around.dropWords(), isPicture = around.maker?.takesPicture();       // (the editor's first question is open: a picture to begin with)
    return h('div', { class: 'drop-here', key: 'drop', 'aria-hidden': 'true' }, h('div', {}, icon('file'), h('b', {}, large), h('span', {}, isPicture ? t('editor.picture.kinds') : small)));
  }
  const offDrops = around.drops(dropOn ?? container, on => { isOver = on; dropOn?.toggleAttribute('data-dropping', on); render(); });

  // ---------- the pointer and the keyboard ----------
  const ends = new AbortController(), page = container.ownerDocument, on = (target, type, fn, capture = false) => target.addEventListener(type, fn, { signal: ends.signal, capture });
  let isHere = false;                        // the last press was in the menu
  on(page, 'pointerdown', event => {
    const path = event.composedPath();
    isHere = path.includes(container);
    if (isHere && event.button === 0 && !path.includes(editing)) down = path[0].closest('button, input') ?? null;
    if (place.pop && !path.some(node => node.matches?.('.pop') || node.dataset?.focus === place.pop)) { place.pop = null; queue(); }
  }, true);
  // (What waited comes after the click, which comes right after this. Where a menu of the browser's opens, nobody hears of the end.)
  const letGo = () => { if (!down) return; down = null; history.settle(); if (waits) setTimeout(queue); };
  for (const type of ['pointerup', 'pointercancel', 'dragend', 'contextmenu']) on(page, type, letGo, true);
  on(page.defaultView, 'blur', () => { letGo(); if (place.pop) { place.pop = null; queue(); } });
  on(page, 'visibilitychange', () => { if (page.hidden) calm(container); if (modes) queue(); });
  on(container, 'keyup', () => history.settle());
  on(container, 'focusout', () => { moves = true; setTimeout(() => { moves = false; if (waits) queue(); }); });
  on(container, 'click', event => {
    // (In a small menu it's the button that opened it: the menu is gone by the time somebody comes back.)
    pressed = event.target.closest('.pop')?.dataset.opener ?? event.target.closest('[data-focus]')?.dataset.focus ?? null;
    // What is locked says why when it's clicked, not only while the pointer rests on it.
    const why = editor ? null : event.target.closest('[aria-disabled="true"]')?.title;
    if (why) say(why);
  }, true);
  on(tree, 'scroll', event => {
    const { target } = event;
    if (target.matches(SCROLLS)) scrolled(target);
    if (target.matches('.page')) attempt(putPicture);         // (it lies over its place, and goes along with that)
    // (A browser can tell of a scroll only after a small menu has opened: its button stands where it stood then, and the menu stays.)
    if (place.pop && target.matches('.scroll, .page') && hasLeft()) { place.pop = null; queue(); }
  }, true);

  on(container, 'keydown', event => {
    if (!place.pop) return;
    const list = event.target.closest('.pop');
    if (event.key === 'Escape' || event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); does.pop(null); return; }
    if (!list) return;
    const items = [...list.querySelectorAll('button')], at = items.indexOf(event.target), to = { ArrowDown: at + 1, ArrowUp: at - 1 + items.length, Home: 0, End: items.length - 1 }[event.key];
    if (to !== undefined) { event.preventDefault(); items[to % items.length].focus(); }
  });
  // A key that is meant for the page: while the menu is what somebody works in, but not in a text field or in an editor.
  function isForPage(event) {
    const at = event.composedPath()[0];
    return !event.defaultPrevented && !editor && !ask.isOpen && !container.inert && container.getClientRects().length > 0 && (container.contains(at) || (isHere && (focus.isFree() || at === keysFrom))) && !at.matches?.(WRITTEN);
  }
  // On a page with a search whatever is typed goes into it: its field has the focus before the letter comes. (The space bar presses.)
  const keys = keysFrom ?? page;
  on(keys, 'keydown', event => {
    if (event.key === ' ' || [...event.key].length !== 1 || event.metaKey || event.ctrlKey || event.altKey || place.pop || !isForPage(event)) return;
    const field = tree.querySelector('.page .search input');
    if (field?.getClientRects().length) field.focus({ preventScroll: true });
  });
  // Undo and Redo. (A text field has an Undo of its own.)
  on(keys, 'keydown', event => {
    const key = event.key.toLowerCase(), isRedo = key === 'y' || event.shiftKey;
    if (event.altKey || !(key === 'z' ? event.metaKey || event.ctrlKey : key === 'y' && event.ctrlKey) || !isForPage(event)) return;
    event.preventDefault();
    stopTrying();                            // (what was taken back is to be seen)
    place.pop = null;
    if (isRedo) does.redo(); else does.undo();
  });

  // ---------- what changes elsewhere ----------
  on(page.defaultView.matchMedia('(min-resolution: 2dppx)'), 'change', queue);   // half sizes on Everyone
  const off = [
    ...(choices ? [choices.on(queue)] : []),
    runtime.on('change', change => {
      around.heard(change);
      // The keyboard's focus can have been on the row or the page of one that is gone. (A Delete here has its Undo.)
      if (change.type === 'designs' && leaveGone()) focus.lost('everyone');
      queue();
    }),
    runtime.on('destroy', destroy),
    whenLost(() => { lost++; queue(); }),
  ];
  const sizes = new ResizeObserver(() => {
    if (container.hidden) return;
    if (!container.clientWidth) {             // (what it stands in was closed: the pointer needn't have left anything)
      calm(container);
      if (stopTrying()) queue();
    }
    if (isSame(widths(), [isNarrow, isWide])) { putPop(); edges(); } else render();
  });
  sizes.observe(container);

  function destroy() {
    if (isGone) return;
    stopPlaying();
    around.destroy();
    isGone = true;
    place.end();
    clearTimeout(tryAt); clearTimeout(toldAt);
    calm(container);
    for (const end of off) end();
    offDrops?.();
    ends.abort();
    undo.destroy();
    picture.destroy();
    sizes.disconnect();
    removeStyles();
    drawIcons(null);
    remove(container);
  }

  const removeStyles = addStyles(root, css, { nonce });
  root.append(container);
  dress();
  // (It takes its colors from where it is, so everything else is there first.)
  picture = createPicture(menu, { scene, label: t('companions'), pick: id => does.companion(id), nameOf: id => (inPlace(id) ? companionName(all[id].design) : id) });
  render();
  return {
    show: () => { container.hidden = false; render(); },
    // (Shown again, it's the menu, and in the place of the page with the apps the one that leads there.)
    hide: () => {
      calm(container);
      around.mine?.moved();
      place.end();
      around.maker?.leave();
      stopTrying();
      if (place.step?.name === 'apps') openMake();
      stopPlaying();
      around.ownColors?.left();
      container.hidden = true;
      picture.rest(true);
    },
    destroy, choose: id => choose(id), openApp, openMake: makeAnew,
    refresh: queue,                          // the host's parts changed (its rows, its notices)
    stopped: around.stopped,
    lock: on => focus.lock(on, { home: 'everyone', inLeftOut: () => !!around.maker?.isOpen && (around.maker.focus(), true) }),
    takeFiles: around.takeFiles,             // files that were dropped before the menu was there
    // (What waits for its turn hasn't asked the host for anything yet.)
    finish: async () => (await Promise.all([around.finish(), history.settled()]))[0], unsaved: () => around.unsaved() || history.isBusy(), unopened: around.unopened,   // before the host closes it
  };
}
