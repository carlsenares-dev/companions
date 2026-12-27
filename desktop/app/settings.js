// The settings window (src-tauri/src/panel.rs). The shared settings menu (ui/panel.js) fills it,
// for a runtime of its own that knows every companion and never runs: nothing is drawn here, the
// companions live on the overlays. Turning a companion on or off asks the app (set_on_screen)
// to save the choice. The menu shows who is on an answering overlay, even if another monitor
// is still starting. Every other change is a setting in the app's one store (store.js), which
// every overlay applies at once. A Show me plays on the overlay that has the companion (show_me).
// The desktop's own parts of the menu: on each companion's page "Clicking it opens the settings"
// (a click on a companion opens this window showing its page); in App settings where companions go
// (desktop icons, the taskbar's search box, inside apps and each app companions have been in, with
// its icon; an app that shows web content with its page's switch and what
// reading it costs; on macOS also the row for the Accessibility permission, access.js, alone until
// it is given, which a companion's offer opens the window at), "Extra sharp" (sharp-row.js, while a screen has the
// pixels for it), start with the system, and (where
// the app has it) "Show over full-screen apps", a setting the app itself follows; and Licenses, a
// row that shows LICENSES.txt. The same as plain data, with whose click opens this window for all at once, hiding everyone
// and looking for a newer version, is what a menu gets that draws them itself (menu-rows.js; ui/menu/README.md, What a host has).
//
// A person's own companions are made and changed here (maker/companions.js) and kept by the app
// (made-host.js): files dropped anywhere on the window go to the menu (drops.js). Whoever is on screen is
// what the app says, so nothing this page's runtime does on its own is ever sent as a person's choice.
// One can be colored here too (ui/drawing.js, with the editor in maker/editor/). Drawings somebody still works on are
// kept beside the companions (maker/drafts.js); no overlay ever hears of those. And so can skins, for any companion
// (ui/skins-menu.js, maker/own-skins.js); animations for ours are here for a menu, too (ui/menu/own-moves.js, maker/own-animations.js). And one can be made of
// an app's icon (ui/app-icons.js, with what makes them in maker/app-icon/), for which the menu gets the apps installed on
// this computer (installed.js).
import { everywhere, handOver } from './drops.js';
import { createRuntime } from '../runtime/index.js';
import { bindMade } from '../runtime/made.js';
import { loadEveryone } from '../engine/designs.js';
import { language } from '../engine/i18n.js';
import { isMadeId, readKept, THING } from '../engine/made-file.js';
import { keeps } from '../engine/lost.js';
import { readIcon } from '../maker/app-icon/reader.js';
import { choicesOf } from '../maker/choices.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createAnimations } from '../maker/own-animations.js';
import { createSkins } from '../maker/own-skins.js';
import { copyOf } from '../maker/copy.js';
import { createEditor } from '../maker/editor/editor.js';
import { canCopy } from '../maker/editor/from-companion.js';
import { createPlayEditor } from '../maker/editor/play-editor.js';
import { createSkinEditor } from '../maker/editor/skin-editor.js';
import { build } from '../maker/plans/free.js';
import { checkDesign } from '../maker/stage-check.js';
import { languages } from './languages.js';
import { createIconsMenu } from '../ui/app-icons.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { createOwnMoves } from '../ui/menu/own-moves.js';
import { createSkinsMenu } from '../ui/skins-menu.js';
import { versionRow } from '../ui/menu/host-rows.js';
import { mountSettings } from '../ui/panel.js';
import { h, labeledSwitch, hint } from '../ui/dom.js';
import { weatherSection } from '../ui/weather-card.js';
import { t } from '../ui/strings.js';
import { byHand } from './by-hand.js';
import { createClosing } from './closing.js';
import { createInstalled } from './installed.js';
import { createMadeHost, followScreen } from './made-host.js';
import { hiding, menuRows } from './menu-rows.js';
import { createStore, KEYS, appKey, PLACES, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN } from './store.js';
import { mountAccess, PART as ACCESS } from './access.js';
import { mountPictures } from './pictures.js';
import { sharpRow } from './sharp-row.js';
import { tracked, unnamed } from './tracked.js';

const { invoke, Channel } = window.__TAURI__.core;

// Changes can come while the page is still starting: they wait, in order.
let onEvent = null;
const waiting = [];
const events = new Channel();
events.onmessage = event => (onEvent ? onEvent(event) : waiting.push(event));
const config = await invoke('settings_attach', { events });
const debug = config.debug ? entry => invoke('debug_log', { entry }).catch(() => {}) : null;
const report = error => {
  if (!debug) return console.error(error);
  const code = error?.code;
  const message = code === 'write-failed' || code === 'list-not-saved' ? code : 'Settings command failed';
  return debug({ kind: 'error', source: 'settings', message });
};
addEventListener('error', e => report(e.error || e.message));
addEventListener('unhandledrejection', e => report(e.reason));

// One request per key at a time, in order (requests can overtake each other on the way).
const queues = new Map();
function inOrder(key, request) {
  const next = (queues.get(key) || Promise.resolve()).then(request).catch(report);
  queues.set(key, next);
  return next;
}

// ---------- the menu and its runtime ----------
const store = createStore({ values: config.store, send: (key, value) => invoke('store_set', { key, value }), report,
  clickOpensByDefault: config.clickOpensByDefault, overFullScreenDefault: config.overFullScreenDefault ?? false,
  pagesOn: config.pagesOn });
const designs = await loadEveryone();
const runtime = await createRuntime({
  // Never shown and never drawn on: the runtime is never started. (No dpr: the menu's own pictures go by the screen's.)
  canvas: document.createElement('canvas'),
  world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) },
  designs,
  storage: store.storage,
  languages,
  weather: () => import('../engine/weather/index.js'),       // (never loaded here, since it never runs: the menu sees that there is weather)
  options: { companions: config.cast, ...store.saved() },
});
store.bind(runtime);
const clickOpens = {
  label: () => t('clickOpens'),
  get: id => store.opensSettings(id),
  set: (id, on) => store.setOpensSettings(id, on),
  title: (on, name) => t(on ? 'clickOpensOn' : 'clickOpensOff', { name }),
};
// A Show me plays where the companion lives: on its overlay, or on the primary monitor for one
// that isn't on screen (a visit). The partner is chosen here, where every monitor's cast is known,
// so a friend an own thing needs (the elf's Santa) comes along from another monitor. The app
// answers whether it played, and if not why ({ played, reason }), which the menu says.
const showMe = (id, key, options = {}) => invoke('show_me', { id, key, with: options.with ?? runtime.showMe.partner(id, key) })
  .catch(e => { report(e); return false; });

// ---------- a person's own companions, and who is on screen ----------
const follow = followScreen(runtime, config.cast);
const host = createMadeHost({ made: config.made, drafts: config.drafts, draftProblems: config.draftProblems, invoke, screen: follow, savesList: config.savesSettings !== false });
const making = createMade({ runtime, host }), kept = bindMade(runtime, host);   // (the binding it uses)
const drawing = createDrafts({ host, made: making });
const made = { ...making, problems: () => [...(config.madeProblems ?? []), ...making.problems()],
  addSkin: (bytes, file, how) => closing.track(file, making.addSkin(bytes, file, how)),
  addDrawn: (id, what) => closing.track(what.name ?? t('made.myDrawing'), making.addDrawn(id, what)),
  takeIn: (text, how) => closing.track(nameIn(text) ?? how?.file ?? t('made.myDrawing'), making.takeIn(text, how)),
  deleted: () => drawing.deleted(),
  restoreDeleted: row => closing.track(row.name ?? t(unnamed(row.kind)), drawing.restoreDeleted(row), row.for ? `${row.for} ${row.id}` : row.id) };
// What a file from somebody is called: by the name in it, else by what is in it. Null for one that can't be read.
function nameIn(text) {
  const { kind, problem, ...file } = readKept(text);
  return problem ? null : file[THING[kind]].name || t(unnamed(kind));
}
const names = new Map();                   // id -> its name, also of one that was deleted
function nameOf(id) {
  const name = runtime.inspect.all[id]?.design.name;
  if (name) names.set(id, name);
  return names.get(id) ?? t('made.mySkin');
}
for (const what of ['change', 'useFile', 'setOnScreen']) made[what] = (id, ...how) => closing.track(nameOf(id), making[what](id, ...how), id);
// (A companion's draft goes and comes back with it.)
for (const what of ['remove', 'restore']) made[what] = (id, ...how) => closing.track(nameOf(id), drawing[what](id, ...how), id);
// What isn't kept yet of a drawing is asked for when the window closes (notSaved, below): not here, or one refused
// save would be said twice.
const drafts = { ...drawing };
for (const what of ['use', 'discard', 'undoDiscard']) drafts[what] = (id, ...how) => closing.track(draftName(id), drawing[what](id, ...how), id);
const draftName = id => drawing.all().find(one => one.id === id)?.name ?? (making.drawing(id) ? nameOf(id) : t('made.myDrawing'));
// The same for skins and animations, by the name of each.
const own = { runtime, made: making, drafts: drawing, host }, words = { track: (...about) => closing.track(...about), text: t };
const choices = choicesOf(runtime);        // (the ones they use, both)
const skins = tracked(createSkins(own), 'companion-skin', words), animations = tracked(createAnimations(own), 'companion-animation', words);

await making.ready;
follow();                                  // everyone, now that all of them are known

// The menu's switch for one of the app's own companions (a person's own go through `made`). It shows the choice
// at once. When the app didn't do it, it shows the app's list again.
const putOnScreen = (id, on) => closing.track(nameOf(id), (async () => {
  runtime.setOnScreen(id, on);
  try {
    await host.setOnScreen(id, on);
    say('list', null);
    return { id };
  } catch (error) {
    report(error);
    const unsaved = error?.code === 'list-not-saved';
    if (unsaved) say('list', { text: () => t('listNotSaved') }); else follow();
    return { refused: { text: t(unsaved ? 'listNotSaved' : 'made.no.failed') } };
  }
})());

// ---------- what the window has to say ----------
const notices = new Map();                 // what it's about -> { text(), stays: until it's over, not until it's closed }
if (config.savesSettings === false) notices.set('saving', { text: () => t('notSaving') });
let write = config.settingsWrite ?? { rev: 0, failed: false };
function written(status) {
  if (status.rev <= write.rev) return;
  write = status;
  if (!write.failed) notices.delete('list');
  panel.refresh();
}
function menuNotices() {
  const rows = [...notices].map(([about, { text, stays }]) => ({ text: text(), close: stays ? null : () => notices.delete(about) }));
  const warning = t('closing.setting');
  if (write.failed && !notices.get('closing')?.text().includes(warning)) rows.push({ text: warning, close: null });
  return rows;
}
const pausedNotice = on => (on ? { text: () => t(config.dock ? 'pausedMac' : 'pausedWindows'), stays: true } : null);
if (config.paused) notices.set('paused', pausedNotice(true));
function say(about, notice) {
  if (notice) notices.set(about, notice); else if (!notices.delete(about)) return;
  panel.refresh();
}

// ---------- where companions go ----------
// Saved like every setting (store.js); the app turns them into the rules its finder follows, at
// once on every monitor. The list of apps is the app's: it comes with the store and changes while
// this window is open.
const PLACE = {
  icons: { text: () => t(config.dock ? 'placeIconsMac' : 'placeIcons') },         // (a Mac has widgets there, too)
  taskbar: { text: () => t(config.dock ? 'placeDock' : 'placeTaskbar') },   // on a Mac the taskbar is the Dock
  apps: { text: () => t('placeApps') },
  byHand: { text: () => t('placeByHand'), title: on => t(on ? 'placeByHandOn' : 'placeByHandOff') },   // nobody goes there on their own
};
const placeRow = which => {
  const on = store.placeOn(which);
  return h('div', { class: 'place' }, labeledSwitch({ on, text: PLACE[which].text(), title: PLACE[which].title?.(on) ?? t(on ? 'placeOn' : 'placeOff'), focus: `place:${which}`,
    onToggle: v => { store.setPlace(which, v); panel.refresh(); } }));
};

// Each app's own icon, drawn at the screen's pixels once; the name's first letter until then, or if
// it has none.
const ICON_SIZE = 18; // CSS pixels (settings.css .appicon)
const icons = new Map(); // app key -> canvas
const iconQueue = [];
let loadingIcons = 0;
keeps(() => icons.clear());
function appIcon(app, name) {
  const key = appKey(app);
  if (icons.has(key)) return icons.get(key);
  const letter = h('span', { class: 'appicon letter', 'aria-hidden': 'true' }, [...name.trim()][0]?.toUpperCase() || '?');
  icons.set(key, letter);
  const size = Math.min(64, Math.max(16, Math.round(ICON_SIZE * devicePixelRatio)));
  iconQueue.push({ app, size, key, letter });
  loadIcons();
  return letter;
}

function loadIcons() {
  while (loadingIcons < 4 && iconQueue.length) {
    const { app, size, key, letter } = iconQueue.shift();
    if (icons.get(key) !== letter) continue;
    loadingIcons++;
    loadIcon(app, size, key, letter).finally(() => {
      loadingIcons--;
      loadIcons();
    });
  }
}

async function loadIcon(app, size, key, letter) {
  try {
    const raw = await invoke('app_icon', { app, size });
    const bytes = new Uint8ClampedArray(raw);
    if (icons.get(key) !== letter || bytes.length !== size * size * 4) return;
    const canvas = h('canvas', { class: 'appicon', 'aria-hidden': 'true', width: size, height: size });
    canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
    icons.set(key, canvas);
    panel.refresh();
  } catch { /* no icon known: the letter stays */ }
}

// An app's row: its switch with its icon and name; an app that shows only its page has that one
// switch (turning it on lets companions into the app too); a browser keeps its own switch and gets
// a second one for its pages; either shows what reading a page costs.
function appRow(a, inside) {
  const page = a.web === 'page', on = page ? a.on && a.page : a.on;
  const label = [appIcon(a.app, a.name), h('span', {}, a.name)];
  const main = labeledSwitch({ on, text: label, title: t(on ? 'appOn' : 'appOff', { name: a.name }), focus: `app:${appKey(a.app)}`,
    onToggle: () => {
      if (page) {
        if (!on && !store.appOn(a.app)) store.setAppOn(a.app, true);
        store.setPageOn(a.app, !on);
      } else store.setAppOn(a.app, !store.appOn(a.app));
      panel.refresh();
    } });
  const pages = a.web === 'browser' ? labeledSwitch({ on: a.on && a.page, text: t('itsPages'), focus: `pages:${appKey(a.app)}`,
    title: t(a.on && a.page ? 'appOn' : 'appOff', { name: a.name }), onToggle: () => { store.setPageOn(a.app, !store.pageOn(a.app)); panel.refresh(); } }) : null;
  for (const sw of [main, pages]) if (sw) sw.querySelector('.sw').disabled = !inside || (sw === pages && !a.on);
  pages?.classList.add('pages');
  return h('div', { class: 'app' }, main, pages, a.web ? hint(t(a.web === 'browser' ? 'costBrowser' : 'costPage'), 'cost') : null);
}

// macOS: the places inside apps, the desktop's icons and the Dock's are found through the Accessibility
// permission (null elsewhere: none needed), the desktop's widgets without it. So until it is given the
// section is their switch and the permission's row ("Allow…"), since the others would find nothing; then
// all switches and the apps show, and the row stays below them, saying On.
const accessRoot = h('div', { class: 'access' });
let accessGiven = config.accessibility;
const access = config.accessibility == null ? null : mountAccess(accessRoot, {
  given: config.accessibility,
  before: config.store['desktop.axGiven'] === 'true',
  state: () => invoke('accessibility_state'),
  ask: open => invoke('ask_accessibility', { open }),
  text: key => t('access.' + key),
  changed: given => { if (accessGiven !== given) { accessGiven = given; panel?.refresh(); } },
  report,
});

// macOS: companions stand right on the pictures on the desktop once the app may open those files (pictures.js). Of use
// only where they go on the desktop's icons, so the row shows while the permission above is given and that switch is on.
const picturesRoot = h('div', { class: 'access' });
const pictures = config.desktopPictures == null ? null : mountPictures(picturesRoot, {
  access: config.desktopPictures,
  state: () => invoke('desktop_pictures_state'),
  ask: open => invoke('ask_desktop_pictures', { open }),
  text: key => t((['on', 'allow', 'open', 'change'].includes(key) ? 'access.' : 'pictures.') + key),
  showing: () => picturesRoot.isConnected && !document.hidden,
  report,
});

function places() {
  if (access && !accessGiven) return [placeRow('icons'), accessRoot];
  const inside = store.placeOn('apps'), list = store.apps();
  return [
    placeRow('icons'), placeRow('taskbar'), placeRow('apps'), placeRow('byHand'),
    hint(list.length ? t('appsHint') : t('appsNone'), 'apps-hint'),
    list.length ? h('div', { class: 'apps' + (inside ? '' : ' dim') }, list.map(a => appRow(a, inside))) : null,
    access ? accessRoot : null,
    pictures && accessGiven && store.placeOn('icons') ? picturesRoot : null,
  ];
}

// ---------- starting with the system, and over full-screen apps ----------
let startOn = config.startWithWindows, startBlocked = config.startBlocked, startBusy = false;
function setStart(wanted) {
  startBusy = true;
  return inOrder('startWithWindows', async () => {
    try { startOn = await invoke('set_start_with_windows', { on: wanted }); } finally { startBusy = false; panel.refresh(); }
  });
}
function startRow() {
  if (startBlocked) return h('div', { class: 'place' }, t('startUnavailable'));
  return h('div', { class: 'place' }, labeledSwitch({ on: startOn, text: t(config.dock ? 'startMac' : 'startWindows'), title: t(startOn ? 'startOn' : 'startOff'), focus: 'start',
    onToggle: wanted => { if (!startBusy) setStart(wanted); } }));
}
// A setting like any other: the app hears the change and shows or hides the companions where an
// app is full screen. No switch where the app has none (null default).
function fullScreenRow() {
  if (config.overFullScreenDefault == null) return null;
  const on = store.overFullScreen();
  return h('div', { class: 'place' }, labeledSwitch({ on, text: t('overFullScreen'), title: t(on ? 'overFullScreenOn' : 'overFullScreenOff'), focus: 'fullscreen',
    onToggle: v => { store.setOverFullScreen(v); panel.refresh(); } }));
}

// ---------- licenses ----------
// LICENSES.txt, which scripts/stage.mjs puts beside the pages, in a dialog over the menu (Escape
// closes it too). The same file is in the installed app's folder.
async function showLicenses() {
  const response = await fetch('../LICENSES.txt');
  if (!response.ok) throw new Error(`LICENSES.txt: ${response.status}`);
  const text = await response.text();
  if (document.querySelector('dialog')) return;          // clicked twice
  const dialog = h('dialog', { class: 'licenses', 'aria-label': t('licenses'), onclose: () => dialog.remove() },
    h('header', {}, h('h2', {}, t('licenses')), h('button', { type: 'button', onclick: () => dialog.close() }, t('close'))),
    h('pre', { lang: 'en', tabindex: '0', autofocus: true }, text));
  document.body.append(dialog);
  dialog.showModal();
}
const licensesRow = () => h('div', { class: 'licenses-row' }, hint(t('licensesHint')),
  h('button', { type: 'button', class: 'btn', 'data-focus': 'licenses', onclick: () => showLicenses().catch(report) }, t('licensesShow')));

// How sharp everybody is drawn, while there is a screen on which that can be chosen (one can be plugged in at any time).
let fineScreen = config.fineScreen;
const parts = () => [
  ...(fineScreen ? [{ key: 'sharp', icon: 'sharp', title: () => t('sharpTitle'), build: () => sharpRow({ store, changed: () => panel.refresh() }) }] : []),
  ...(config.places ? [{ key: 'places', icon: 'places', title: () => t('placesTitle'), build: places }] : []),
  { key: 'system', icon: 'system', title: () => t('systemTitle'), build: () => [startRow(), fullScreenRow()] },
  ...(runtime.hasWeather ? [weatherSection({ runtime })] : []),
  { key: 'licenses', icon: 'rows', title: () => t('licenses'), build: licensesRow },
];
const sections = parts();
function screensChanged(on) {
  if (on === fineScreen) return;
  fineScreen = on;
  sections.splice(0, sections.length, ...parts());           // (the menu has this list)
  panel.refresh();
}
// The same for a menu that draws them itself.
const everyone = hiding({ isNow: config.paused, ask: on => invoke('set_hidden', { on }) });
const opens = store.opensFor(id => Object.hasOwn(runtime.inspect.all, id));
const settings = menuRows({ text: t, language, store, dock: config.dock, places: config.places, overFullScreen: config.overFullScreenDefault != null, isFine: () => fineScreen,
  start: { on: () => startOn, blocked: () => startBlocked, set: setStart }, access: access && { given: () => accessGiven, element: accessRoot }, pictures: pictures && picturesRoot, icon: appIcon,
  version: () => versionRow({ version: config.version, look: () => invoke('check_for_updates') }), licenses: showLicenses });
const panel = mountSettings({ root: document.getElementById('panel'), runtime, showMe, putOnScreen, switches: [clickOpens], appSections: sections, everyone, opens, settings,
  openSource: () => { invoke('open_source').catch(report); },
  made, apps: createInstalled({ invoke }), appIcons: { menu: createIconsMenu, read: readIcon }, drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build, copy: { of: copyOf, offered: canCopy }, skins: { menu: createSkinsMenu, skins: skins.calls, open: createSkinEditor }, animations: { menu: createOwnMoves, animations: animations.calls, open: createPlayEditor } }, dropOn: everywhere, themeRoot: document.documentElement,
  notices: menuNotices });
// Tests read the page through the DevTools protocol (COMPANIONS_DEBUG=log only).
if (debug) window.__companions = { runtime, store, config, panel, everyone, opens, settings, made, drafts, skins: skins.calls, animations: animations.calls };

// These rows draw their own texts: again when the language changes.
runtime.on('change', change => { if (change.type === 'options') { access?.retext(); pictures?.retext(); } });

// Whether a setting is on its way to the app. A skin or an animation somebody chose is one, too, but that is said by its name (tracked.js).
function isSettingUnderWay() {
  const keys = store.underWay();
  for (const id of choices.saving()) { const at = keys.indexOf(`companion.${id}`); if (at >= 0) keys.splice(at, 1); }
  return keys.length > 0 || startBusy;
}
// Check the disk after the last request. While the window stays open the writer
// retries on its own schedule, even if the page checks much more often.
let checking = 0, unanswered = false;
async function settled({ closing }) {
  await Promise.all([store.allSent(), drawing.flush({ refused: false }), host.settled(), everyone.settled(), ...queues.values()]);
  if (config.savesSettings === false || (!closing && !unanswered)) return;
  checking++;
  try {
    written(await invoke('settings_flush'));
    unanswered = false;
  } catch (error) {
    unanswered = true;
    report(error);
  } finally { checking--; }
}
// Drawings are sent right away, also what the app has refused before.
const closing = createClosing({ menu: panel,
  sendNow: () => { drawing.flush(); },
  settled,
  notSaved: () => [...(store.refused().length || write.failed || unanswered ? [{ why: t('closing.setting') }] : []),
    ...drawing.unsent().filter(({ kind }) => !kind).map(({ id, text }) => ({ about: draftName(id), why: text, of: id })), ...skins.notKept(), ...animations.notKept(),
    ...(checking || isSettingUnderWay() ? [{ why: t('closing.settings') }] : [])],
  answer: ({ ticket, stay }) => invoke('settings_sent', { ticket, stay }),
  say: words => say('closing', words && { text: () => words }), text: t });

// A window that is hidden may be gone soon.
document.addEventListener('visibilitychange', () => { if (document.hidden) drawing.flush(); });

// Those that stopped on their overlay before this window was open.
for (const { id, last } of config.failed ?? []) panel.stopped(id, { last });
const early = handOver();
if (early.length) panel.takeFiles(early);
// The companion that was clicked to open this window.
if (config.show) panel.choose(config.show);

// A click on a companion: its page. One of a person's own may still be on its way here.
async function showOne(id) {
  if (isMadeId(id)) await kept.settled(id);
  panel.choose(id);
}

// A click on a companion's offer opened this window: App settings at that part, pointed out.
function reveal(part) {
  if (part !== ACCESS || !access) return;
  panel.openApp('places');
  requestAnimationFrame(() => access.reveal());
}

const PLACE_KEYS = new Set([...Object.values(PLACES), APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, KEYS.overFullScreen, KEYS.extraSharp, KEYS.bigAttacksOver]);
onEvent = event => {
  try {
    if (event.type === 'stored') {
      store.apply(event.key, event.value);
      if (PLACE_KEYS.has(event.key)) panel.refresh();
    } else if (event.type === 'settingsWrite') written(event);
    else if (['cast', 'madeSaved', 'madeRemoved', 'draftSaved', 'draftRemoved'].includes(event.type)) host.hear(event);
    else if (event.type === 'failed') panel.stopped(event.id, { last: event.last });
    else if (event.type === 'paused') { everyone.heard(event.on); say('paused', pausedNotice(event.on)); }
    else if (event.type === 'fineScreen') screensChanged(event.on);
    else if (event.type === 'closing') closing.close(event.ticket, event.wait).catch(report);
    else if (event.type === 'startWithWindows') { startOn = event.on; startBlocked = event.blocked; panel.refresh(); }
    else if (event.type === 'show') showOne(event.id);
    else if (event.type === 'reveal') reveal(event.part);
    // Tests only (src-tauri/src/test_commands.rs): what a companion's Show me button does.
    else if (event.type === 'tryShowMe') showMe(event.id, event.key).then(answer => debug?.({ kind: 'settings_shown', id: event.id, key: event.key, ...answer }));
    // The same: what a person does in this window.
    else if (event.type === 'byHand' && debug) byHand(event, debug);
  } catch (e) { report(e); }
};
for (const event of waiting.splice(0)) onEvent(event);
if (config.reveal) reveal(config.reveal);
// A sustained run of answers clears the renderer's failure count.
async function alive() {
  try { await invoke('page_alive', { page: config.page, world: null }); }
  catch (error) { report(error); }
  setTimeout(alive, 1000);
}
alive();
debug?.({ kind: 'started', companions: config.cast.length, designs: Object.keys(designs).length });
