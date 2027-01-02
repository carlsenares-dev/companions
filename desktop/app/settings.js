// The settings window (src-tauri/src/panel.rs). The shared settings menu (ui/menu/) fills it, for a
// runtime of its own that knows every companion and never runs: nothing is drawn here, the
// companions live on the overlays (and in the menu's big picture, a frame with a runtime of its own:
// maker/scene-link.js). Turning a companion on or off asks the app (set_on_screen) to save the choice.
// The menu shows who is on an answering overlay, even if another monitor is still starting.
// Every other change is a setting in the app's one store (store.js), which
// every overlay applies at once. A Show me plays on the overlay that has the companion (show_me).
// The desktop's own parts of the menu, as plain data (menu-rows.js; ui/menu/README.md, What a host has): whose click opens this
// window, for each and for all at once; hiding everyone; the modes (modes.js); and what only the app can set: where companions go
// ("Also in full screen", where the app has it, a setting the app itself follows; desktop icons, the taskbar's search box,
// windows and the inside of apps, and one choice for each app, with its icon; on macOS also the row for the Accessibility
// permission, access.js, which a companion's offer opens the window at), "Extra sharp" (while a screen has the
// pixels for it), starting with the system; the version, with a look for a newer one, whether the app does that by itself, and
// Licenses, which shows LICENSES.txt.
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
import { isMadeId, KINDS, readKept, THING } from '../engine/made-file.js';
import { keeps } from '../engine/lost.js';
import { readIcon } from '../maker/app-icon/reader.js';
import { choicesOf } from '../maker/choices.js';
import { createMade } from '../maker/companions.js';
import { createDrafts } from '../maker/drafts.js';
import { createAnimations } from '../maker/own-animations.js';
import { createBlocks } from '../maker/own-blocks.js';
import { createColors } from '../maker/own-colors.js';
import { createHats } from '../maker/own-hats.js';
import { createObjects } from '../maker/own-objects.js';
import { createScenes } from '../maker/own-scenes.js';
import { createSkins } from '../maker/own-skins.js';
import { copyOf } from '../maker/copy.js';
import { createEditor } from '../maker/editor/editor.js';
import { canCopy } from '../maker/editor/from-companion.js';
import { createHatEditor } from '../maker/editor/hat-editor.js';
import { createPlayEditor } from '../maker/editor/play-editor.js';
import { createSkinEditor } from '../maker/editor/skin-editor.js';
import { build } from '../maker/plans/free.js';
import { createScene } from '../maker/scene-link.js';
import { checkDesign } from '../maker/stage-check.js';
import { languages } from './languages.js';
import { createIconsMenu } from '../ui/app-icons.js';
import { createDrawingMenu } from '../ui/drawing.js';
import { createOwnMoves } from '../ui/menu/own-moves.js';
import { chooseColor } from '../maker/editor/chooser.js';
import { createBlocksMenu } from '../ui/blocks-menu.js';
import { createColorsMenu } from '../ui/colors-menu.js';
import { createHatsMenu } from '../ui/hats-menu.js';
import { createSkinsMenu } from '../ui/skins-menu.js';
import { versionRow } from '../ui/menu/host-rows.js';
import { ICONS } from '../ui/menu/icons.js';
import { h } from '../ui/dom.js';
import { wordsFor } from '../ui/made-words.js';
import { sentences, t } from '../ui/strings.js';
import { byHand } from './by-hand.js';
import { createClosing } from './closing.js';
import { TRIALS } from './has-trials.js';
import { createInstalled } from './installed.js';
import { createMadeHost, followScreen } from './made-host.js';
import { hiding, menuRows } from './menu-rows.js';
import { createModes } from './modes.js';
import { createStore, KEYS, appKey, PLACES, WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN } from './store.js';
import { mountAccess, PART as ACCESS } from './access.js';
import { mountPictures } from './pictures.js';
import { tracked } from './tracked.js';
import { mountSettings, groundsOf } from '../ui/menu.js';
import { followLook } from './window-look.js';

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
  pagesOn: config.pagesOn, savedModes: config.savedModes });
const designs = await loadEveryone();
const runtime = await createRuntime({
  // Never shown and never drawn on: the runtime is never started. (No dpr: the menu's own pictures go by the screen's.)
  canvas: document.createElement('canvas'),
  world: { snapshot: () => ({ viewport: { width: 320, height: 200 }, surfaces: [], occluders: [] }) },
  designs,
  storage: store.storage,
  languages,
  weather: () => import('../engine/weather/index.js'),       // (never loaded here, since it never runs: the menu sees that there is weather)
  options: { companions: config.cast, mode: config.mode?.mode, modeChosen: config.mode?.chosen, snowByMode: true, looks: store.looks(), ...store.saved() },
});
store.bind(runtime);
const modes = createModes({ mode: config.mode, store, runtime, invoke, report, track: (...about) => closing.track(...about) });
// A Show me plays where the companion lives: on its overlay, or on the first monitor that isn't paused for one
// that isn't on screen (a visit). The partner is chosen here, where every monitor's cast is known,
// so a friend an own thing needs (the elf's Santa) comes along from another monitor. The app
// answers whether it played, and if not why ({ played, reason }), which the menu says.
const showMe = (id, key, options = {}) => invoke('show_me', { id, key, with: options.with ?? runtime.showMe.partner(id, key), what: options.what ?? null })
  .catch(e => { report(e); return false; });

// ---------- a person's own companions, and who is on screen ----------
const follow = followScreen(runtime, config.cast);
const host = createMadeHost({ made: config.made, madeProblems: config.madeProblems, drafts: config.drafts, draftProblems: config.draftProblems, invoke, screen: follow, savesList: config.savesSettings !== false });
const making = createMade({ runtime, host }), kept = bindMade(runtime, host);   // (the binding it uses)
const drawing = createDrafts({ host, made: making });
const made = { ...making,
  addSkin: (bytes, file, how) => closing.track(file, making.addSkin(bytes, file, how)),
  addDrawn: (id, what) => closing.track(what.name ?? t('made.myDrawing'), making.addDrawn(id, what)),
  takeIn: (text, how) => closing.track(nameIn(text) ?? how?.file ?? t('made.myDrawing'), making.takeIn(text, how)),
  removeFile: row => closing.track(row.name ?? t(wordsFor(row.kind).unnamed), drawing.removeFile(row), `${row.for} ${row.id}`),
  deleted: () => drawing.deleted(),
  restoreDeleted: row => closing.track(row.name ?? t(wordsFor(row.kind).unnamed), drawing.restoreDeleted(row), row.for ? `${row.for} ${row.id}` : row.id) };
// What a file from somebody is called: by the name in it, else by what is in it. Null for one that can't be read.
function nameIn(text) {
  const { kind, problem, ...file } = readKept(text);
  return problem ? null : file[THING[kind]].name || t(wordsFor(kind).unnamed);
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
// The same for skins, animations, hats and what is a file of its own for animations with things in them, by the name of each.
const own = { runtime, made: making, drafts: drawing, host }, words = { track: (...about) => closing.track(...about), text: t };
const choices = choicesOf(runtime);        // (the ones they use, both)
const its = (things, kind) => tracked(things, { kind, list: KINDS[kind].list, unnamed: wordsFor(kind).unnamed }, words);
const skins = its(createSkins(own), 'companion-skin'), animations = its(createAnimations(own), 'companion-animation'), hats = its(createHats(own), 'companion-hat'), blocks = its(createBlocks(own), 'companion-block'), colors = its(createColors(own), 'companion-color'),
  scenes = its(createScenes(own), 'companion-scene'), objects = its(createObjects(own), 'companion-object');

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
if (config.savesSettings === false) notices.set('saving', { text: () => t(config.newerSettings ? 'newerSettings' : 'notSaving') });
if (config.settingsKeptAside) notices.set('recovery', { text: () => t('settingsKeptAside', { name: config.settingsKeptAside }) });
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
function say(about, notice) {
  if (notice) notices.set(about, notice); else if (!notices.delete(about)) return;
  panel.refresh();
}

// ---------- where companions go ----------
// Saved like every setting (store.js); the app turns them into the rules its finder follows, at
// once on every monitor. The list of apps is the app's: it comes with the store and changes while
// this window is open.
//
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

// macOS: the places inside apps, the desktop's icons and the Dock's are found through the Accessibility
// permission (null elsewhere: none needed), the desktop's widgets and ordinary windows without it.
// The permission row stays below the switches when it is given, saying so.
const accessRoot = h('div', { class: 'access' });
let accessGiven = config.accessibility;
const access = config.accessibility == null ? null : mountAccess(accessRoot, {
  given: config.accessibility,
  before: config.store['desktop.axGiven'] === 'true',
  state: () => invoke('accessibility_state'),
  ask: open => invoke('ask_accessibility', { open }),
  text: key => t('access.' + key), sign: ICONS.check,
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
  text: key => t((['on', 'off', 'allow', 'open', 'change'].includes(key) ? 'access.' : 'pictures.') + key), sign: ICONS.check,
  showing: () => picturesRoot.isConnected && !document.hidden,
  report,
});

// ---------- starting with the system ----------
let startOn = config.startWithWindows, startBlocked = config.startBlocked, startBusy = false;
function setStart(wanted) {
  startBusy = true;
  return inOrder('startWithWindows', async () => {
    try { startOn = await invoke('set_start_with_windows', { on: wanted }); } finally { startBusy = false; panel.refresh(); }
  });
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

// ---------- trying things, in a test version only ----------
const trials = TRIALS ? (await import('./trials/part.js')).createTrials({ nameOf,
  designs: () => Object.fromEntries(Object.entries(runtime.inspect.all).map(([id, me]) => [id, me.design])),
  isOn: id => runtime.inspect.cast.some(me => me.design.id === id),
  ask: (id, key, how) => invoke('show_me', { id, key, with: how.with, what: how.what }) }).row : null;

// ---------- what the menu has from here ----------
// How sharp everybody is drawn can be set while there is a screen that has the pixels for it (one can be plugged in at any time).
let fineScreen = config.fineScreen;
const hosts = { text: t, store, dock: config.dock, places: config.places, noInside: config.noInside, overFullScreen: config.overFullScreenDefault != null, isFine: () => fineScreen,
  start: { on: () => startOn, blocked: () => startBlocked, set: setStart, isBusy: () => startBusy }, access: access && { given: () => accessGiven, element: accessRoot }, pictures: pictures && picturesRoot, icon: appIcon,
  version: () => versionRow({ version: config.version, look: () => invoke('check_for_updates') }), licenses: showLicenses, trials };
const settings = menuRows(hosts);
const everyone = hiding({ isNow: config.paused, ask: on => invoke('set_hidden', { on }) });
function screensChanged(on) {
  if (on === fineScreen) return;
  fineScreen = on;
  panel.refresh();
}
const panel = mountSettings({ root: document.getElementById('panel'), runtime, showMe, putOnScreen, everyone, modes: modes.calls, opens: store.opens, confirm: store.confirm, settings, scene: createScene, storesAtOnce: true,
  openSource: () => { invoke('open_source').catch(report); },
  made, apps: createInstalled({ invoke }), appIcons: { menu: createIconsMenu, read: readIcon }, drawing: { menu: createDrawingMenu, drafts, open: createEditor, check: checkDesign, build, copy: { of: copyOf, offered: canCopy }, skins: { menu: createSkinsMenu, skins: skins.calls, open: createSkinEditor }, animations: { menu: createOwnMoves, animations: animations.calls, open: createPlayEditor }, blocks: { menu: createBlocksMenu, blocks: blocks.calls }, colors: { menu: createColorsMenu, colors: colors.calls, open: chooseColor }, hats: { menu: createHatsMenu, hats: hats.calls, open: createHatEditor } }, dropOn: everywhere, themeRoot: document.documentElement,
  notices: menuNotices });
followLook({ root: document.documentElement, grounds: groundsOf, tell: look => invoke('settings_look', look), report });
// Tests read the page through the DevTools protocol (COMPANIONS_DEBUG=log only).
if (debug) window.__companions = { runtime, store, config, panel, everyone, modes: modes.calls, opens: store.opens, settings, made, drafts, skins: skins.calls, animations: animations.calls, hats: hats.calls, colors: colors.calls, blocks: blocks.calls, scenes: scenes.calls, objects: objects.calls };

// These rows draw their own texts: again when the language changes.
runtime.on('change', change => { if (change.type === 'options') { access?.retext(); pictures?.retext(); } });

// Whether a setting is on its way to the app. A skin, a hat or an animation somebody chose is one, too, but that is said by its name (tracked.js).
function isSettingUnderWay() {
  const keys = store.underWay();
  for (const id of choices.saving()) { const at = keys.indexOf(`companion.${id}`); if (at >= 0) keys.splice(at, 1); }
  return keys.length > 0 || startBusy;
}
// Check the disk after the last request. While the window stays open the writer
// retries on its own schedule, even if the page checks much more often.
let checking = 0, unanswered = false;
async function settled({ closing }) {
  await Promise.all([store.allSent(), drawing.flush({ refused: false }), host.settled(), everyone.settled(), modes.settled(), ...queues.values()]);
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
    ...drawing.unsent().filter(({ kind }) => !kind).map(({ id, text }) => ({ about: draftName(id), why: text, of: id })), ...skins.notKept(), ...animations.notKept(), ...scenes.notKept(), ...objects.notKept(), ...hats.notKept(),
    ...panel.unopened().map(file => ({ about: file, why: null })),
    ...(checking || isSettingUnderWay() ? [{ why: t('closing.settings') }] : [])],
  answer: ({ ticket, stay }) => invoke('settings_sent', { ticket, stay }),
  say: words => say('closing', words && { text: () => words }), text: t, sentences });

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

// A click on a companion's offer opened this window: Settings at that row, pointed out.
function reveal(part) {
  if (part !== ACCESS || !access) return;
  panel.openApp(ACCESS);
  requestAnimationFrame(() => access.reveal());
}

const PLACE_KEYS = new Set([...Object.values(PLACES), WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF, APPS_SEEN, KEYS.overFullScreen, KEYS.extraSharp, KEYS.bigAttacksOver, KEYS.keepFree, KEYS.lessFlashing, KEYS.updatesByItself]);
onEvent = event => {
  try {
    if (event.type === 'stored') {
      store.apply(event.key, event.value);
      if (PLACE_KEYS.has(event.key)) panel.refresh();
    } else if (event.type === 'mode') modes.hear(event);
    else if (event.type === 'modes') modes.hearSaved(event);
    else if (event.type === 'settingsWrite') written(event);
    else if (['cast', 'madeSaved', 'madeRemoved', 'draftSaved', 'draftRemoved', 'fileProblems'].includes(event.type)) host.hear(event);
    else if (event.type === 'failed') panel.stopped(event.id, { last: event.last });
    else if (event.type === 'paused') { everyone.heard(event.on); panel.refresh(); }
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
