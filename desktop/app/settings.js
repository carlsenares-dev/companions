// The settings window (src-tauri/src/panel.rs). The shared settings menu (ui/panel.js) fills it,
// for a runtime of its own that knows every companion and never runs: nothing is drawn here, the
// companions live on the overlays. Its membership is the app's cast: turning a companion on or off
// asks the app (set_on_screen), which brings it onto the primary monitor or takes it away and says
// who is on screen now. Every other change is a setting in the app's one store (store.js), which
// every overlay applies at once. A Show me plays on the overlay that has the companion (show_me).
// The desktop's own parts of the menu: on each companion's page "Clicking it opens the settings"
// (a click on a companion opens this window showing its page); in App settings where companions go
// (desktop icons, the taskbar's search box, inside apps and each app companions have been in, with
// its icon; an app that shows web content with its page's switch, off until switched on, and what
// reading it costs; on macOS also the row for the Accessibility permission, access.js, alone until
// it is given, which a companion's offer opens the window at), start with the system, and (where
// the app has it) "Show over full-screen apps", a setting the app itself follows; and Licenses, a
// row that shows LICENSES.txt.
import { createRuntime } from '../runtime/index.js';
import { loadDesigns } from '../engine/designs.js';
import { languages } from './languages.js';
import { mountSettings } from '../ui/panel.js';
import { h, labeledSwitch, hint } from '../ui/dom.js';
import { t } from '../ui/strings.js';
import { createStore, KEYS, appKey, PLACES, APPS_OFF, APPS_PAGES, APPS_SEEN } from './store.js';
import { mountAccess, PART as ACCESS } from './access.js';

const { invoke, Channel } = window.__TAURI__.core;

// Changes can come while the page is still starting: they wait, in order.
let onEvent = null;
const early = [];
const events = new Channel();
events.onmessage = event => (onEvent ? onEvent(event) : early.push(event));
const config = await invoke('settings_attach', { events });
const debug = config.debug ? entry => invoke('debug_log', { entry }).catch(() => {}) : null;
const report = error => (debug ? debug({ kind: 'error', message: String(error?.stack || error) }) : console.error(error));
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
  clickOpensByDefault: config.clickOpensByDefault, overFullScreenDefault: config.overFullScreenDefault ?? false });
const designs = await loadDesigns();
const runtime = await createRuntime({
  // Never shown and never drawn on: the runtime is never started.
  canvas: document.createElement('canvas'),
  world: { snapshot: () => ({ viewport: { width: 320, height: 200, dpr: 1 }, surfaces: [], occluders: [] }) },
  designs,
  storage: store.storage,
  languages,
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
// answers whether it played.
const showMe = (id, key, options = {}) => invoke('show_me', { id, key, with: options.with ?? runtime.showMe.partner(id, key) })
  .then(played => played !== false, e => { report(e); return false; });

// ---------- where companions go ----------
// Saved like every setting (store.js); the app turns them into the rules its finder follows, at
// once on every monitor. The list of apps is the app's: it comes with the store and changes while
// this window is open.
const PLACE = {
  icons: { text: () => t('placeIcons') },
  taskbar: { text: () => t(config.dock ? 'placeDock' : 'placeTaskbar') },   // on a Mac the taskbar is the Dock
  apps: { text: () => t('placeApps') },
};
const placeRow = which => {
  const on = store.placeOn(which);
  return h('div', { class: 'place' }, labeledSwitch({ on, text: PLACE[which].text(), title: t(on ? 'placeOn' : 'placeOff'), focus: `place:${which}`,
    onToggle: v => { store.setPlace(which, v); panel.refresh(); } }));
};

// Each app's own icon, drawn at the screen's pixels once; the name's first letter until then, or if
// it has none.
const ICON_SIZE = 18; // CSS pixels (settings.css .appicon)
const icons = new Map(); // app key -> canvas
function appIcon(app, name) {
  const key = appKey(app);
  if (icons.has(key)) return icons.get(key);
  const letter = h('span', { class: 'appicon letter', 'aria-hidden': 'true' }, [...name.trim()][0]?.toUpperCase() || '?');
  icons.set(key, letter);
  const size = Math.min(64, Math.max(16, Math.round(ICON_SIZE * devicePixelRatio)));
  invoke('app_icon', { app, size }).then(raw => {
    const bytes = new Uint8ClampedArray(raw);
    if (bytes.length !== size * size * 4) return;
    const canvas = h('canvas', { class: 'appicon', 'aria-hidden': 'true', width: size, height: size });
    canvas.getContext('2d').putImageData(new ImageData(bytes, size, size), 0, 0);
    icons.set(key, canvas);
    panel.refresh();
  }, () => { /* no icon known: the letter stays */ });
  return letter;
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

// macOS: every place here is found through the Accessibility permission (null elsewhere: none
// needed). Without it the section is only its row ("Allow…"), since the switches would find
// nothing; once it is given the switches and apps show, and the row stays below them, saying On.
const accessRoot = h('div', { class: 'access' });
let accessGiven = config.accessibility;
const access = config.accessibility == null ? null : mountAccess(accessRoot, {
  given: config.accessibility,
  state: () => invoke('accessibility_state'),
  ask: open => invoke('ask_accessibility', { open }),
  text: key => t('access.' + key),
  changed: given => { if (accessGiven !== given) { accessGiven = given; panel?.refresh(); } },
  report,
});

function places() {
  if (access && !accessGiven) return [accessRoot];
  const inside = store.placeOn('apps'), list = store.apps();
  return [
    placeRow('icons'), placeRow('taskbar'), placeRow('apps'),
    hint(list.length ? t('appsHint') : t('appsNone'), 'apps-hint'),
    list.length ? h('div', { class: 'apps' + (inside ? '' : ' dim') }, list.map(a => appRow(a, inside))) : null,
    access ? accessRoot : null,
  ];
}

// ---------- starting with the system, and over full-screen apps ----------
let startOn = config.startWithWindows, startBusy = false;
function startRow() {
  return h('div', { class: 'place' }, labeledSwitch({ on: startOn, text: t(config.dock ? 'startMac' : 'startWindows'), title: t(startOn ? 'startOn' : 'startOff'), focus: 'start',
    onToggle: wanted => {
      if (startBusy) return;
      startBusy = true;
      inOrder('startWithWindows', async () => {
        try { startOn = await invoke('set_start_with_windows', { on: wanted }); } finally { startBusy = false; panel.refresh(); }
      });
    } }));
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

const sections = [
  ...(config.places ? [{ key: 'places', icon: 'places', title: () => t('placesTitle'), build: places }] : []),
  { key: 'system', icon: 'system', title: () => t('systemTitle'), build: () => [startRow(), fullScreenRow()] },
  { key: 'licenses', icon: 'rows', title: () => t('licenses'), build: licensesRow },
];
const panel = mountSettings({ root: document.getElementById('panel'), runtime, showMe, switches: [clickOpens], appSections: sections,
  themeRoot: document.documentElement });
// The companion that was clicked to open this window.
if (config.show) panel.choose(config.show);
// Tests read the page through the DevTools protocol (COMPANIONS_DEBUG=log only).
if (debug) window.__companions = { runtime, store, config, panel };

// The access row draws its own texts: again when the language changes.
runtime.on('change', change => { if (change.type === 'options') access?.retext(); });

// Who is on screen: the menu's choices go to the app, and the app's list comes back.
let following = false;
runtime.on('change', change => {
  if (change.type !== 'onScreen' || following) return;
  inOrder('onScreen:' + change.id, () => invoke('set_on_screen', { id: change.id, on: change.on }));
});
function follow(companions) {
  following = true;
  try { runtime.setOptions({ companions }); } finally { following = false; }
}

// A click on a companion's offer opened this window: App settings at that part, pointed out.
function reveal(part) {
  if (part !== ACCESS || !access) return;
  panel.openApp('places');
  requestAnimationFrame(() => access.reveal());
}

const PLACE_KEYS = new Set([...Object.values(PLACES), APPS_OFF, APPS_PAGES, APPS_SEEN, KEYS.overFullScreen]);
onEvent = event => {
  try {
    if (event.type === 'stored') {
      store.apply(event.key, event.value);
      if (PLACE_KEYS.has(event.key)) panel.refresh();
    } else if (event.type === 'cast') follow(event.companions);
    else if (event.type === 'startWithWindows') { startOn = event.on; panel.refresh(); }
    else if (event.type === 'show') panel.choose(event.id);
    else if (event.type === 'reveal') reveal(event.part);
    // Tests only (src-tauri/src/test_commands.rs): what a companion's Show me button does.
    else if (event.type === 'tryShowMe') showMe(event.id, event.key).then(played => debug?.({ kind: 'settings_shown', id: event.id, key: event.key, played }));
  } catch (e) { report(e); }
};
for (const event of early.splice(0)) onEvent(event);
if (config.reveal) reveal(config.reveal);
debug?.({ kind: 'started', companions: config.cast, designs: Object.keys(designs).length });

// ---------- a probe, not part of the app ----------
// With the debug log on: a page of the app's own in a frame (probe-frame.html). What it reports goes
// into the log as { kind: 'probe', step }: loaded, runtime, png and answer are what should come; policy
// and error are what shouldn't; 'done' lists which of the four came within 15 seconds.
if (debug) {
  const came = new Set(), frame = document.createElement('iframe');
  addEventListener('message', e => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow || e.data?.probe !== 'frame') return;
    const { probe, ...result } = e.data;
    came.add(result.step);
    debug({ kind: 'probe', ...result });
    if (result.step === 'loaded') frame.contentWindow.postMessage({ probe: 'ping', text: 'hello' }, location.origin);
  });
  addEventListener('securitypolicyviolation', e => debug({ kind: 'probe', step: 'policy', where: 'window', directive: e.effectiveDirective, blocked: e.blockedURI }));
  frame.src = 'probe-frame.html';
  frame.width = 320; frame.height = 200;
  document.body.append(frame);
  setTimeout(() => debug({ kind: 'probe', step: 'done', came: [...came].sort(), all: ['loaded', 'runtime', 'png', 'answer'].every(step => came.has(step)) }), 15000);
}
