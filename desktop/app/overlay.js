// One overlay per monitor. This page runs the shared runtime in the world the native host sees on
// its monitor (windows, the taskbar), tells the host where the companions are so clicks pass
// through everywhere else, and moves companions to and from the other monitors when the host says
// so (src-tauri/src/overlay). Its settings are the app's one store (store.js): a change made in
// the settings window shows here at once. A Show me from the settings window plays here when this
// monitor has the companion (or, for one off screen, on the first monitor that isn't paused, as a visit).
// The companions a person made come from the app with their designs, never from the repository's folder;
// each comes on screen with its chosen skin and animations.
import { createRuntime } from '../runtime/index.js';
import { firstFiles } from '../runtime/first-files.js';
import { bindMade } from '../runtime/made.js';
import { createBrowserInput } from '../runtime/input.js';
import { nextStep } from '../runtime/steps.js';
import { isAway } from '../runtime/keep-free.js';
import { loadDesigns } from '../engine/designs.js';
import { loadApart } from '../engine/load-apart.js';
import { isMadeId, writeMade } from '../engine/made-file.js';
import { buildingBlock } from '../engine/building.js';
import { colorId } from '../engine/skins.js';
import { speak } from '../engine/speech.js';
import { redraws as effects } from '../engine/particles.js';
import { cutOff, unseen } from '../engine/cover.js';
import { env, isCurrent, wait } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { clockNow } from '../engine/clock.js';
import { chooseSpot } from '../engine/acts.js';
import { travelTo } from '../engine/travel.js';
import { createStore, KEYS } from './store.js';
import { startCast } from './made-host.js';
import { createMotion, createPacer, RATES, supportChanged } from './pacing.js';
import { createRunning } from './running.js';
import { createAhead } from './ahead.js';
import { createSlide } from './slide.js';
import { canvasDpr } from './sharp.js';
import { createOffer, PRESENT_MS, SAY_FOR } from './offer.js';
import { createNotice } from './notice.js';
import { motionMargins, toRegions } from './regions.js';
import { createBigSnow } from './big-snow.js';
import { createLease } from './lease.js';
import { createHand } from './hand.js';
import { createAgreement } from './agree.js';
import { languages } from './languages.js';
import { createReporter, looksOf } from './whereabouts.js';
import { createBallReporter } from './ball-log.js';
import { createTiming } from './timing.js';

const { invoke, Channel } = window.__TAURI__.core;
const canvas = document.getElementById('stage');

// The browser's own reactions never show on the desktop.
for (const type of ['contextmenu', 'selectstart', 'dragstart']) document.addEventListener(type, e => e.preventDefault());

// Host events can come while the runtime is still starting: they wait, in order.
let onHostEvent = null, receivedWorld = null;
const early = [];
const hostEvents = new Channel();
// The channel brings a plain event. On a Mac a script can outlive its page, so fromApp gets [page, event]
// (as_data in overlay/mod.rs). Check even the ones that came before attach answered, when we know our number.
function receive(message) {
  if (!onHostEvent) early.push(message);
  else if (!Array.isArray(message)) onHostEvent(message);
  else if (message[0] === config.page) onHostEvent(message[1]);
}
globalThis.fromApp = hostEvents.onmessage = receive;
const config = await invoke('attach', { events: hostEvents });
const debug = config.debug.log ? entry => invoke('debug_log', { entry }).catch(() => {}) : null;
// (When the monitors change, this page's overlay can be gone in the app before its window is, or the app has another page for it. What this
// one still says then is refused, which is no error: `no_overlay` in overlay/mod.rs.)
const gone = `${config.label} is not an overlay`;
const report = (error, message) => {
  if (error === gone) return;
  if (debug) debug({ kind: 'error', source: 'overlay', ...(message && { message }) });
  else console.error(error);
};
addEventListener('error', e => report(e.error || e.message));
addEventListener('unhandledrejection', e => report(e.reason));
// For measurements what every frame costs is timed, and nothing is logged as often as a frame comes (timing.js).
const timing = debug && config.debug.measure ? createTiming() : null;
if (config.world) timing?.startsWithWorld();
// The debug log says once a minute how much there is of what the page keeps to draw with (kept.js, only loaded for that).
const { countCanvases, oldestMarker } = debug ? await import('./kept.js') : {}, canvases = countCanvases?.(), marker = oldestMarker?.();
debug?.({ kind: 'page', width: innerWidth, height: innerHeight, dpr: devicePixelRatio, config: { unit: config.unit, debug: { fps: config.debug.fps } } });

// The host makes this page's CSS pixels the monitor's device pixels (its webview draws at scale
// 1), sends the world in them, and the runtime's sizes become whole device pixels (pixelScale:
// at 125 % size 5 is 6 device pixels). So every art pixel has the same size on every monitor.
// Where the host couldn't, the page is in logical pixels; at a fractional scale the canvas then
// draws at logical resolution and the browser enlarges it without smoothing (overlay.css): edges
// stay sharp, but art pixels alternate by one device pixel in size (6 and 7 at 125 %).
// (On a Mac the page is in points, and how many pixels of the canvas one has is a setting: sharp.js.)
const store = createStore({ values: config.store, send: (key, value) => invoke('store_set', { key, value }), report,
  frozen: config.debug.freeze, clickOpensByDefault: config.clickOpensByDefault, savedModes: config.savedModes });
const dpr = () => canvasDpr({ pixels: devicePixelRatio, halves: config.halvesCanvas, sharp: store.extraSharp(), size: (runtime?.getOptions() ?? store.saved()).size });

// ---------- the world ----------
// The host sends this monitor's world (its windows' top edges and outlines, the floor on the
// taskbar) whenever it changes; the runtime reads the latest. Without one (a system whose host
// layer reports nothing yet) it is just the screen.
// The bottoms of its windows (and of a taskbar at the top) are undersides a companion can hang
// from (a bat roosting: engine/world.js), with the room below them down to the floor.
// A window switched off still covers what is behind it, including on monitors showing only part of it.
function undersides({ occluders = [], undersides: given, floor, viewport }) {
  if (given) {
    const off = new Set(occluders.filter(o => o.walkable === false).map(o => o.id));
    return given.filter(u => !off.has(u.ownerId));
  }
  return occluders.filter(o => o.walkable !== false).map(o => ({ id: `${o.id}:under`, ownerId: o.id, x1: o.l + 4, x2: o.r - 4, y: o.b,
    room: (floor?.y ?? viewport.height - 6) - o.b }));
}
// Its windows really lie over each other: one in front of what a companion is on covers the companion, too (engine/cover.js).
// Not the strip of a taskbar or a Dock, which is wider than what can be seen of it: nobody rests under that, but it cuts nobody.
const STRIP = 'taskbar:';    // (src-tauri/src/system/mod.rs, taskbar_key)
const strips = list => (list || []).map(o => (o.id.startsWith(STRIP) ? { ...o, cuts: false } : o));
// From a big attack in a duel on, until the duel is over, those it is about are in front of all of them, unless somebody switched that off.
// And nobody stays over text and controls once somebody switched that on (engine/occupied.js).
const fit = world => ({ ...world, layered: true, attacksInFront: store.bigAttacksOver(), keepFree: store.keepFree(), viewport: { ...world.viewport, dpr: dpr() }, occluders: strips(world.occluders), undersides: undersides(world) });
let runtime = null;
let inhabited = Boolean(config.inhabited);   // somebody is on one of the monitors. (The app says so only where there are several.)
let current = fit(config.world || { viewport: { width: config.width, height: config.height }, surfaces: [], occluders: [] });
const watchers = new Set();
// A Dock on its way in or out is where it is in the picture that is drawn now, not where it was when it was looked at.
const slide = createSlide(dpr);
if (config.world) slide.told(config.world, performance.now());
const world = {
  snapshot: () => slide.at(current, performance.now()),
  subscribe(changed) { watchers.add(changed); return () => watchers.delete(changed); },
};
// A window that moves is where it will be by the time the picture is on the screen.
const ahead = createAhead(dpr);
let stands = null;   // the timer for when a window that moved stands still
function setWorld(next) {
  const { world: there, again } = ahead(next, performance.now(), runtime?.inspect.cast);
  current = fit(there);
  for (const changed of watchers) changed();
  clearTimeout(stands);
  stands = again === null ? null : setTimeout(() => {
    const was = hidesSome(), previous = current;
    setWorld(next);
    if (carried(previous) || was || hidesSome() || givesWay) pacer.boost(WORLD_BOOST, 'active');
  }, again + 1);
}

// The canvas gets other pixels, when that was switched or the size changed. The next frame gives it its new size and draws all of
// it again, at once: the world's watchers don't hear of it, since a canvas that is given a size outside of a frame is empty until one.
function sharpen() {
  if (dpr() === current.viewport.dpr) return;
  current = fit(current);
  pacer.boost(SHARPEN_BOOST);
}

// ---------- input ----------
// The browser's pointer events while the overlay accepts the mouse, and the host's: the cursor
// over other apps (pointerId 'native'), and the idle time of the whole computer. What a press grabs
// (hand.js) the host hears with its number, and who it is if it's a companion: only that can be
// handed to another monitor, a thing (runtime/things.js) stays here.
const NATIVE = 'native';
const moves = { native: 0, browser: 0 };   // counted for the debug log only
const hand = createHand({ page: config.page, tell: grab => invoke('set_capture', { page: config.page, ...grab }).catch(report) });
const feed = e => hand.feed(e);

const input = () => hand.input(createBrowserInput({ target: canvas }), {
  before(e) {
    // The webview loses the mouse whenever it lets clicks through again: the cursor is still on
    // this monitor, and the host says when it leaves (pointerOut).
    if (e.type === 'out') return false;
    if (e.type === 'down') pacer.boost(GRAB_BOOST);
    else if (e.type === 'move') cursorAt(e.x, e.y);
    else pacer.wake();
    return true;
  },
  after(e, took) {
    if (e.type === 'move') { moves.browser++; timing?.pointerCame(e.x, e.y); }
    if (debug && !timing && ['move', 'down', 'up', 'cancel'].includes(e.type)) {
      debug({ kind: 'pointer', type: e.type, x: e.x, y: e.y, pointerId: e.pointerId, hit: e.type === 'down' ? Boolean(took) : undefined });
    }
  },
});

// Where clicks are ours: the parts of everyone that take them (regions.js), for as long as this page lives (lease.js).
const lease = createLease({ page: config.page, send: list => invoke('set_hit_regions', list).catch(report) });
let parts = [], margins;
const giveParts = () => lease.give(bigSnow.free() ? [] : toRegions(parts, margins));
// (The big snowballs: while they lie on the glass, every click goes to what is below.)
const bigSnow = createBigSnow({ page: config.page, ask: question => invoke('watch_alone', question).catch(report), changed: giveParts });
let lost = false;
canvas.addEventListener('contextlost', () => { lost = true; lease.give([]); });
canvas.addEventListener('contextrestored', () => { lost = false; });

// Frames follow what is on screen (pacing.js): 60 a second while a companion is held or moves
// fast, 30 while anything moves, 3 to 5 while everyone rests; less on battery and with battery
// saver (the host says which). COMPANIONS_DEBUG_FPS caps every rate for measurements.
let drawnAt = 0;   // (drawnAt: the runtime's time of the last frame)
let running = null;   // when this page runs at all (running.js, below)
const motion = createMotion({
  inspect: { get cast() { return runtime?.inspect.cast ?? []; }, get props() { return runtime?.inspect.props ?? []; } },
  effects,
  hidden: unseen,
  weather: () => { const asked = runtime.inspect.weatherLevel(); return timing ? timing.weatherAsked(asked) : asked; },
  clock: clockNow,
  driftMs: () => 1000 / RATES[pacer.mode].drift,
  drawnAt: () => drawnAt,
  nextStep,
});
const level = timing ? timing.timed('pacing', motion) : motion;
const pacer = createPacer({ level: () => (runtime ? level() : 'active'), due: motion.due, ceiling: () => (running?.alone ? 'drift' : motion.ceiling()),
  mode: config.power, cap: config.debug.fps || Infinity, onError: error => report(error, 'pacing-failed') });
// Pointer input on a companion (a grab, a drag) gets the fast rate at once and for a moment.
const GRAB_BOOST = 800;
// ... and the next frame comes at once for a canvas with other pixels (sharpen, above).
const SHARPEN_BOOST = 50;
// ... and for this long after windows moved: at the active rate while a thing that gives way (runtime/things.js) has a box, and at
// the fast one while snow can be seen or somebody is behind a window. That lies on one window and behind another, and every frame that comes late
// shows it in front of that one.
const WORLD_BOOST = 150;
let givesWay = false;
const hidesSome = () => (runtime?.inspect.weatherCounts()?.heaps ?? 0) > 0 || !!runtime?.inspect.behind();
// Whether a window somebody stands on has moved since the last frame: the next one comes at once then, and at the fast rate, for in one that
// comes late they are beside their place on it.
const carried = previous => !!runtime?.inspect.cast.some(me => supportChanged(me, previous, current));
// The cursor coming close to a companion gets the active rate for a moment: its eyes follow the
// cursor (within 200 canvas pixels, runtime/index.js) without waiting for a resting frame.
const NEAR = 240, NEAR_BOOST = 300;
function cursorAt(x, y) {
  const near = runtime?.inspect.cast.some(me => me.bbox && !unseen(me) && x > me.bbox.l - NEAR && x < me.bbox.r + NEAR && y > me.bbox.t - NEAR && y < me.bbox.b + NEAR);
  if (near) pacer.boost(NEAR_BOOST, 'active');
}

// ---------- the runtime ----------
// The catalog lists everyone; only this monitor's companions need their drawings and moves now.
const loading = performance.now();
const catalogResponse = await fetch(new URL('../companions/catalog.json', import.meta.url));
if (!catalogResponse.ok) throw new Error(`Could not load the companion catalog (${catalogResponse.status})`);
const catalog = await catalogResponse.json();
const designs = await loadApart(loadDesigns, config.companions.filter(id => !isMadeId(id)));   // (the runtime asks again for one that fails, and says so)
const loaded = performance.now();
runtime = await createRuntime({
  canvas,
  world,
  designs,
  catalog,
  load: (ids, { moves }) => loadDesigns(ids, { abilities: moves }),
  storage: store.storage,
  input: input(),
  clock: timing ? timing.clock(pacer, () => pacer) : pacer,
  languages,
  weather: () => import('../engine/weather/with-big.js'),
  elsewhere: () => inhabited,
  saving: () => pacer.mode === 'saver',                        // (the host can change it at any time: the 'power' event)
  hinting: () => busySaying(),
  bigSnow,
  options: { companions: [], pixelScale: config.pixelScale || 1, mode: config.mode?.mode, modeChosen: config.mode?.chosen, snowByMode: true, looks: store.looks(), ...store.saved() },
});
runtime.on('frame', time => { drawnAt = time; });
// (Another hat or color is no step of anybody's: a window in which nothing moves draws again for it.)
runtime.on('change', change => { if (change.type === 'options') sharpen(); else if (['hats', 'colors', 'blocks'].includes(change.type)) pacer.wake(); });
store.bind(runtime);
// The app's side of the companions a person made (runtime/made.js): config.made is { rev, files }, and each event
// carries its number. Nothing is changed here.
const madeListeners = new Set();
const made = bindMade(runtime, {
  list: () => config.made,
  subscribe(fn) { madeListeners.add(fn); return () => madeListeners.delete(fn); },
}, { first: firstFiles(config.companions, config.made.files, store.storage) });
const tellMade = change => { for (const fn of [...madeListeners]) fn(change); };
function reportMade(files) {
  if (!config.reportMade || !files.length) return;
  invoke('made_ready', { page: config.page, files: files.map(({ id, rev }) => ({ id, rev, ready: runtime.isReady(id) })) }).catch(report);
}
// A retained page can become primary while a save is still loading, or while its first files are still read. Let the host
// queue carry on, and report only revisions that are still current when the designs settle.
function reportWhenSettled(files) {
  if (!config.reportMade) return;
  made.ready.then(() => Promise.all(files.map(({ id }) => made.settled(id)))).then(() => {
    reportMade(files.filter(({ id, rev }) => made.rev(id) === rev));
  }).catch(report);
}
made.ready.then(() => {
  for (const { id, problem, error } of made.problems()) report(new Error(`${id} can't be shown: ${problem}`, { cause: error }), 'invalid-design');
  reportMade(config.made?.files ?? []);
});
const awaited = startCast(runtime, config.companions, made, () => update());
const isHere = id => !isMadeId(id) || Boolean(runtime.inspect.all[id]);
const created = performance.now();
// Tests read the page through the DevTools protocol (COMPANIONS_DEBUG=log only).
if (debug) window.__companions = { runtime, store, config, pacer, bigSnow };

// It runs while this monitor isn't paused and someone is on it, or it snows here with somebody on another one (running.js).
let paused = config.paused, showing = 0, arriving = false;
let stretch = paused ? null : config.stretch;                // which one between two pauses it runs in
if (!paused) lease.begin(stretch);
const someone = () => runtime.inspect.cast.length > 0 || showing > 0 || arriving;
running = createRunning({
  runtime, someone,
  elsewhere: () => inhabited,
  moving: () => effects() !== null || runtime.inspect.props.size > 0,
  clear() {
    const ctx = canvas.getContext('2d');
    ctx.save(); ctx.resetTransform(); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore();
  },
  back: () => notice?.back(),
});
// `look`: the monitor looks another way than in its last picture.
function update(look = false) {
  canvas.style.visibility = paused ? 'hidden' : '';
  running.update(paused, look);
}
// With nobody here: whether it has begun to snow, or something else has changed about the snow.
function snowHere() { if (inhabited && !running.on) update(); }

// Who could say something now, where all of it can be read.
const showsHere = me => me.bbox && me.alpha > 0 && !cutOff(me);
const freeHere = () => runtime.inspect.cast.filter(c => !c.held && !c.sleeping && !c.atHome && showsHere(c));
const firstStart = (kind, shown = false) => invoke('first_start', { page: config.page, kind, shown });

const firstWords = (me, script) => runtime.commands.run(me, script, { what: 'firstWords' });
async function sayFirst(g, text, ms, shown) {
  const bubble = await speak(g, text);
  const off = runtime.on('drawn', () => {
    if (paused || lost || !isCurrent(g) || !showsHere(g.me) || !runtime.inspect.props.has(bubble)) return;
    off();
    shown();
  });
  try { await wait(ms, g); } finally { off(); }
  await bubble.close();
}

// Something one of them says once, and that is remembered: once a companion here has been on screen a few seconds.
// `words(opener)`: what it says, by whether a click on it opens the settings.
const SAY_AFTER = 3500, HINT_FOR = 7000;
const toSay = new Set();   // what is still to come or being said, by its kind
function sayOnce(kind, words, ms) {
  if (toSay.has(kind)) return;
  let since = null;
  toSay.add(kind);
  const off = runtime.on('frame', now => {
    since ??= now;
    if (now - since < SAY_AFTER) return;
    if (!freeHere().length) return;
    off();
    const done = () => { toSay.delete(kind); };
    firstStart(kind).then(wanted => {
      const free = wanted && !paused ? freeHere() : [], opener = free.find(c => store.opensSettings(c.design.id));
      const me = opener ?? free[0], text = words(!!opener);
      if (!me) { done(); return; }
      firstWords(me, async g => {
        try { await sayFirst(g, text, ms, () => firstStart(kind, true).catch(report)); } finally { done(); }
      });
      me.running.then(done, done);                             // (it may never get to say it)
      debug?.({ kind, id: me.design.id, text });
    }).catch(e => { done(); report(e); });
  });
}
// At the app's first start: how to find the settings. One whose click opens them invites the click; if no one's does, one says
// where the tray icon is (where Windows hides new ones).
const hintOnce = hint => sayOnce('hint', opener => (opener ? hint.click : hint.tray), HINT_FOR);
// Once for everybody, also who has had the app for long: that some animations flash, and what can be switched on. After the hint,
// when somebody is at the computer, and until somebody has clicked it (notice.js). What else there is to say waits for it a minute
// at most, and comes from another one then.
let notice = null, offering = false;
const busySaying = () => toSay.size > 0 || !!notice?.holds();
const isTalking = me => [...runtime.inspect.props].some(prop => prop.kind === 'speech' && prop.owner === me);
function noticeOnce(text) {
  notice ??= createNotice({ runtime, text, report,
    free: () => (paused ? [] : freeHere().filter(me => !isTalking(me))),
    waits: () => toSay.has('hint') || offering || idleMs >= PRESENT_MS,
    wanted: () => firstStart('flashing'),
    read: () => { firstStart('flashing', true).catch(report); debug?.({ kind: 'flashing', read: true }); },
    said: me => debug?.({ kind: 'flashing', id: me.design.id, text }) });
  notice.begin();
}
const freeToOffer = () => freeHere().filter(me => me !== notice?.by);

// macOS: a while after the companions appear, one offers once in a run what the settings window's part
// `part` is about (the Accessibility permission: src-tauri/src/macos/accessibility.rs), when
// offer.js says it's time and the app still wants it. A click on it opens the settings there.
let idleMs = 0;        // the whole computer's, from the host
let offer = null;      // { plan, part } once the page has one
function offerOnce({ text, afterMs, part }) {
  if (offer && offer.plan.state !== 'done') return;
  const plan = createOffer({ after: afterMs });
  offer = { plan, part };
  const off = runtime.on('frame', now => {
    if (!plan.due(now, { idleMs, busy: busySaying() || !freeToOffer().length })) return;
    off();
    firstStart('accessibility').then(wanted => {
      const me = wanted && !paused ? freeToOffer()[0] : null;
      debug?.({ kind: 'offer', wanted, id: me?.design.id ?? null, text });
      if (!me) { plan.answer(null, clockNow()); return; }
      firstWords(me, async g => {
        offering = true;
        try {
          await sayFirst(g, text, SAY_FOR, () => {
            plan.answer(me.design.id, clockNow());
            firstStart('accessibility', true).catch(report);
          });
        } finally { offering = false; }
      });
      const done = () => plan.answer(null, clockNow());       // (only while it was waiting for a bubble)
      me.running.then(done, done);
    }).catch(e => { plan.answer(null, clockNow()); report(e); });
  });
}
function firstStartMessages({ hint, notice, offer }) {
  if (hint) hintOnce(hint);
  if (notice) noticeOnce(notice);
  if (offer) offerOnce(offer);
}

// A click on a companion whose switch says so (the settings window's "Clicking it opens the
// settings") opens the settings window showing it; its usual hearts and hop play too. A drag is
// no click (the runtime tells them apart). A click on the companion making the offer opens it at
// the offer's part instead.
runtime.on('click', ({ id }) => {
  if (offer?.plan.click(id, clockNow())) {
    invoke('open_settings', { id, part: offer.part }).catch(report);
    debug?.({ kind: 'click', id, offer: offer.part });
    return;
  }
  const opens = store.opensSettings(id);
  if (opens) invoke('open_settings', { id }).catch(report);
  debug?.({ kind: 'click', id, opens });
});

// Show me (the settings window's button, src-tauri: show_me): it plays here, waking this overlay
// if nobody is on it yet; a visitor never comes from those on other monitors (`elsewhere`). The
// app hears when it's over and whether it played, or why not. Paused (the tray, full screen), it
// doesn't play; paused on its way, it answers at once (the companion goes on when it resumes).
const asked = new Set();                                   // those without an answer yet
async function showMe(event) {
  const { id, key, with: partner, what, elsewhere } = event;
  showing++; asked.add(event);
  update();
  let result;
  try {
    // (Only a test version has the part for trying things, and only that asks for one: has-trials.js.)
    result = key === 'trial' ? await (await import('./trials/play.js')).play(runtime, event) : await runtime.showMe.play(id, key, { with: partner ?? null, what: what ?? null, elsewhere });
  } catch (e) {
    report(e);
  } finally {
    showing--;
    update();
  }
  if (asked.delete(event)) shown(event, result);
}
// ... and what came of it. Without the runtime's answer something went wrong ('error').
function shown({ ticket, id, key, with: partner }, { played, reason } = { played: false, reason: 'error' }) {
  invoke('shown', { ticket, played, reason }).catch(report);
  debug?.({ kind: 'shown', id, key, with: partner ?? null, played, reason });
}
// What the page says of a companion that isn't here any more by that. Until the app has heard it, what the app says of that one is from before
// (agree.js). One that is never answered counts as lost after a while.
const ANSWER_FOR = 10000;
const words = new Map();                                     // each that waits for its answer, and whom it is about
function tells(command, args) {
  const word = invoke(command, { page: config.page, ...args }), over = () => { words.delete(word); };
  words.set(word, args.id);
  word.then(over, error => { over(); report(error); });
  setTimeout(over, ANSWER_FOR);
}
const tellFailed = ({ id, text, last }) => tells('failed', { id, text, last: Boolean(last) });
// A visitor that came for a Show me left again, or one failed and is off: maybe nobody is here now.
runtime.on('change', change => {
  if ((change.type === 'visit' && !change.on) || change.type === 'failed') update();
  // One that failed: the app remembers it for the settings window, and lets it appear again when asked. (It ends a
  // drag of it too.)
  if (change.type === 'failed') {
    hand.lost(change.id);
    tellFailed(change);
  }
  if (change.type === 'weather-failed') debug?.({ kind: 'error', source: 'weather' });
  // A new design in the hand's companion (or it's gone): the runtime let it drop, so it isn't dragged any more.
  if (change.type === 'designs') hand.lost(change.id);
});

// Asked to wander off over an edge: it goes if it's free, and the app hears whether it went, and where. `question` is the
// app's number for that. It waits for an answer to each: who is gone comes in nowhere before that. `during`: the stretch in which the
// question came. A pause calls it off, also one that is over by the time its turn comes.
const trips = new Set();                                   // the questions of those on the way out
async function wander({ id, side, question, room }, during) {
  let at = null;
  trips.add(question);
  try { if (running.on && during === stretch) at = await runtime.commands.leave(id, side, { quiet: room }); } catch (e) { report(e); }
  trips.delete(question);
  tells('wandered', { id, question, gone: Boolean(at), x: at?.x ?? 0 });
  if (debug) debug({ kind: 'wandered', id, side, gone: Boolean(at), at });
  update();
}

// Tests only (src-tauri/src/test_commands.rs): it goes to a place of its choosing on `to` now, a
// window or a surface as the world names it. The log says whether there was one.
function goTo(id, to) {
  const me = runtime.inspect.cast.find(c => c.design.id === id);
  const spot = me ? chooseSpot(me, { filter: l => l.id === to || l.ownerId === to }) : null;
  debug?.({ kind: 'go', id, to, found: Boolean(spot), on: spot?.ledge.id ?? null });
  if (spot) runtime.commands.run(me, g => travelTo(spot, g));
}

// One comes in the person's hand from another monitor. Its design may have had to load first: by now it can have been let go
// (then it drops where that was, and is never picked up late), or gone on to the next monitor.
function intoTheHand(event) {
  const at = hand.arrives(event);
  if (!at) return;
  if (at.held && !paused) {
    arriving = true; update();                                 // (with nobody else here this page was resting)
    hand.holds(event, runtime.commands.hold(event.id, { x: at.x, y: at.y, pointerId: NATIVE }));
    arriving = false;
    pacer.boost(GRAB_BOOST);
  } else runtime.commands.drop(event.id, at);
  update();
}

// The desktop as the app sees it now, and how soon a picture of that is needed.
function takeWorld(event) {
  const previous = current;
  const windows = () => JSON.stringify([current.occluders.map(({ ahead: _, look: __, ...o }) => o), current.over]), before = windows(), was = hidesSome();
  timing?.worldCame(); slide.told(event.world, performance.now()); setWorld(event.look ? { ...event.world, look: event.look } : event.world);
  // (Whoever rests on the floor where a Dock comes up gets few pictures otherwise.)
  if (slide.moves()) pacer.boost(WORLD_BOOST, 'fast');
  // Typing changes lines on every key. Only an occupied line needs a quick frame.
  const moved = carried(previous), same = windows() === before;
  if (inhabited && !someone() && (!same || slide.moves() || previous.floor?.y !== current.floor?.y)) update(true);   // (snow lies on them)
  if (!moved && same) return;
  // Until the next frame a thing that gives way takes presses where it was, and they are meant for what lies there now. And whoever
  // was behind a window, or is from now on, is drawn as it was, and whoever stands on one that moved, beside their place on it.
  // A wall or an underside can go away while the window and the surface beneath it stay put.
  const off = new Set(current.occluders.filter(o => o.walkable === false).map(o => o.id));
  const lostSupport = off.size && previous.occluders.some(o => o.walkable !== false && off.has(o.id));
  if (moved || lostSupport || was || hidesSome()) pacer.boost(WORLD_BOOST, 'fast'); else if (givesWay) pacer.boost(WORLD_BOOST, 'active');
}

// From now on it runs in that stretch between two pauses, or it is paused (null). Nobody goes away from here over that any more: the app
// has called that off. `retired`: there is another page for this monitor, or none any more, and nothing wakes this one again.
let retired = false;
function runsIn(next) {
  stretch = retired ? null : next; paused = stretch === null;
  if (paused) {
    lease.pause();
    bigSnow.forget();
    for (const e of asked) shown(e, { played: false, reason: 'paused' });
    asked.clear();
  } else lease.begin(next);
  runtime.commands.stays();
  update(!paused);
}

let modeRev = config.mode?.rev ?? 0;   // the number of the screen's mode this page has (src-tauri/src/modes.rs)
// `during`: the stretch in which it came (null: a pause). `wanted`: whether the app still wants that companion here.
async function hostEvent(event, during, wanted = () => true) {
  // A person's own companion is as the app said last before anything happens to it.
  const about = ['arrive', 'appear', 'hold', 'remove', 'vanish', 'wander', 'showMe', 'go'].includes(event.type) ? [event.id] : [];
  if (event.type === 'showMe' && event.with) about.push(event.with);
  const leaving = ['remove', 'vanish'].includes(event.type);
  if (leaving) awaited.delete(event.id);
  else if (about.length) await Promise.all(about.map(id => made.first(id) ?? (!isHere(id) && !made.now(id) ? made.ready : null)));
  await Promise.all(about.filter(isMadeId).map(made.settled));
  if (['arrive', 'appear', 'hold'].includes(event.type) && !isHere(event.id)) awaited.add(event.id);
  // Native arrivals need their moves before enter/hold. Show me checks a chosen partner's
  // design before it asks for that partner's moves, including for games and duels.
  if (['arrive', 'appear', 'hold', 'showMe'].includes(event.type)) {
    try {
      await runtime.ready(about);
    } catch (e) {
      if (event.type === 'showMe') shown(event);
      // (One whose file the app still has to send comes with that. Any other one the app has to know of: it isn't here.)
      else if (!awaited.has(event.id)) tellFailed({ id: event.id, text: String(e?.cause ?? e) });
      return report(e, 'load-failed');
    }
    if (event.type !== 'showMe' && !wanted()) return;
  }
  switch (event.type) {
    case 'pause': runsIn(null); break;
    case 'resume': runsIn(event.stretch); break;
    case 'inhabited': inhabited = event.inhabited; update(true); break;
    case 'firstStart':
      firstStartMessages(event);
      if (event.revisions) {
        config.reportMade = true;
        reportWhenSettled(Object.entries(event.revisions).map(([id, rev]) => ({ id, rev })));
      }
      break;
    case 'world':
      // Its receipt goes out once it was applied, also when that failed (the error is reported): the app sends neither the next
      // world nor the end of a pause before it. Repeated on a heartbeat if that call went missing.
      try { takeWorld(event); } finally {
        if (event.serial != null) {
          receivedWorld = event.serial;
          invoke('page_alive', { page: config.page, world: receivedWorld }).catch(report);
        }
      }
      break;
    case 'idle':
      idleMs = event.ms;
      // (At rest the runtime hears nothing, and it may be that the snow waits for somebody to be there.)
      if (running.on) feed({ type: 'idle', ms: event.ms, worked: event.worked }); else runtime.commands.idle(event.ms);
      if (event.active) feed({ type: 'key', guess: true });   // a key or a click somewhere (it may have been on a thing of ours): sleepers wake
      snowHere();
      break;
    case 'pointer': moves.native++; timing?.pointerCame(event.x, event.y); feed({ type: 'move', x: event.x, y: event.y, pointerId: NATIVE, pressed: Boolean(event.pressed) }); cursorAt(event.x, event.y); break;
    case 'pointerOut': feed({ type: 'out', pointerId: NATIVE }); break;   // the cursor went to another monitor
    case 'wander': wander(event, during).catch(report); break;
    case 'arrive': runtime.commands.enter(event.id, { side: event.side, at: event.at }); update(); break;
    case 'appear': runtime.setOnScreen(event.id, true); update(); break;
    case 'hold': intoTheHand(event); break;
    case 'remove': hand.left(event.id); if (runtime.isReady(event.id)) runtime.commands.remove(event.id); update(); break;
    case 'vanish': hand.left(event.id); if (runtime.isReady(event.id)) runtime.setOnScreen(event.id, false); update(); break;
    case 'stored':
      store.apply(event.key, event.value);
      if (event.key === KEYS.extraSharp) sharpen();
      else if (event.key === KEYS.bigAttacksOver || event.key === KEYS.keepFree) { current = fit(current); pacer.wake(); }
      snowHere();
      break;
    case 'alone': bigSnow.heard(event.alone, event.at); break;
    case 'power': pacer.setMode(event.mode); break;
    case 'mode':
      // (One on its way when this page got its first state can be older than that.)
      if (event.rev <= modeRev) break;
      modeRev = event.rev;
      runtime.commands.setMode(event.mode, { gently: event.gently, chosen: event.chosen });
      snowHere();
      break;
    case 'modes': store.hearModes(event); snowHere(); break;
    // (Paused while it waited for its turn: the app hears that now, not when the pause is over.)
    case 'showMe': if (paused) shown(event, { played: false, reason: 'paused' }); else showMe(event).catch(report); break;
    case 'madeSaved':
      tellMade({ id: event.id, rev: event.rev, text: event.text });
      reportWhenSettled([event]);
      break;
    case 'madeRemoved': tellMade({ id: event.id, rev: event.rev, text: null }); break;
    case 'go': goTo(event.id, event.to); break;
    default: break;
  }
  // Something changed between frames (a window moved, the cursor came close): the next frame
  // may be needed sooner than a calm one.
  pacer.wake();
  if (debug && event.type !== 'pointer' && event.type !== 'idle' && event.type !== 'world') debug({ kind: 'host', event: event.type, id: event.id, key: event.key });
}

if (timing) for (const [event, part] of [['draw', 'moving'], ['drawn', 'drawing'], ['hitRegions', 'areas']]) runtime.on(event, () => timing.mark(part));
const marginsFor = motionMargins(config.pixelScale);
runtime.on('drawn', () => {
  if (!lost) lease.drawn();
  margins = marginsFor(runtime.inspect.cast);
});
runtime.on('hitRegions', list => { givesWay = list.some(r => r.lets); parts = list; giveParts(); });
if (timing) runtime.on('hitRegions', () => timing.mark('regions'));
// What comes for a companion stays in order while its design loads, and only what comes for that one waits. Only loading waits here: a Show
// me or a departure runs freely so later events can interrupt it. (Where the cursor is by the time one comes into the hand, hand.js knows.)
// While one loads, it can have gone on to another monitor or off the screen: an answer to a later sign of life says that, if nothing else did.
const lines = new Map();                                     // the last event for each that has something waiting
let beats = 0, newest = { beat: 0, cast: [] };               // the signs of life, and who is here by the newest answer to one
onHostEvent = event => {
  if (hand.expect(event)) { pacer.wake(); debug?.({ kind: 'host', event: event.type, grab: event.grab }); return; }
  const during = stretch, came = beats, about = [event.id, event.with].filter(Boolean);
  if (!about.length) { hostEvent(event, during).catch(report); return; }
  const wanted = () => newest.beat <= came || newest.cast.includes(event.id);
  const done = Promise.all(about.map(id => lines.get(id))).then(() => hostEvent(event, during, wanted)).catch(report).then(() => {
    for (const id of about) if (lines.get(id) === done) lines.delete(id);
  });
  for (const id of about) lines.set(id, done);
};
// What got lost on the way between the app and this page, or came too late, is set right once a second (agree.js). Who comes or goes that
// way waits for its turn like anybody else. Who is awaited (made-host.js) comes with its file.
const agrees = createAgreement({
  here: () => ({ cast: [...runtime.getOptions().companions, ...awaited], unsure: [...lines.keys(), ...words.values()], trips: [...trips], grab: hand.brought(), stretch }),
  mend: {
    runs: runsIn,
    stays: () => runtime.commands.stays(),                   // (nobody else is on the way out anywhere)
    letsGo: grab => onHostEvent({ type: 'cancel', grab }),
    appear: id => onHostEvent({ type: 'appear', id }),
    vanish: id => onHostEvent({ type: 'vanish', id }),
  },
  said: (what, about) => debug?.({ kind: 'set_right', what, about }),
});
// The debug log says where everyone is (whereabouts.js), and what becomes of the snowball (ball-log.js).
if (debug) {
  const reporter = createReporter({ cast: () => runtime.inspect.cast, send: debug, often: config.debug.often,
    view: () => ({ width: current.viewport.width, height: current.viewport.height, paused }),
    about: ({ design, outfit, look, block }) => {
      const hat = outfit.head.split(':', 1)[0], builtWith = buildingBlock(block);
      return {
        ...(isMadeId(design.id) && { looks: looksOf(design, writeMade) }),
        ...(isMadeId(hat) && { hat }),
        ...(colorId(look.key) && look.skinColor && { skinColor: look.skinColor }),
        ...(builtWith?.id && { block: builtWith.id }),
      };
    } });
  const balls = createBallReporter({ ball: () => hooks.weather?.ball?.(), unit: () => env.S, send: debug });
  if (!timing) runtime.on('frame', () => { reporter.frame(performance.now()); balls.frame(performance.now()); });
  setInterval(() => reporter.beat(performance.now()), reporter.beatEvery);
}
// The debug log counts the cursor's moves every 2 s: the host's (while the overlay ignores the
// mouse) and the browser's own (while it accepts it); and every 10 s the frames drawn at each rate.
if (debug) setInterval(() => {
  if (moves.native || moves.browser) debug({ kind: 'moves', native: moves.native, browser: moves.browser, ms: 2000 });
  moves.native = moves.browser = 0;
}, 2000);
if (debug) {
  let seen = { ...pacer.stats.levels };
  setInterval(() => {
    const now = pacer.stats.levels, frames = Object.fromEntries(Object.keys(now).map(k => [k, now[k] - seen[k]]));
    seen = { ...now };
    if (Object.values(frames).some(n => n > 0)) debug({ kind: 'frames', mode: pacer.mode, ms: 10000, ...frames, why: motion.reasons() });
  }, 10000);
}
if (debug) {
  const tell = () => {
    const { made, there, bytes, by } = canvases();
    debug({ kind: 'kept', counts: { canvases: there, 'canvas bytes': bytes, 'canvases made': made, things: runtime.inspect.props.size }, canvases: by, marker: Math.round(marker()) });
  };
  tell();
  setInterval(tell, 60000);
}
if (timing) {
  setInterval(() => debug({ kind: 'timing', ...timing.take(), snow: runtime.inspect.weatherCounts() }), 2000);
  // Once each of those it began with has been drawn.
  const waiting = new Set(config.companions);
  const off = runtime.on('frame', () => {
    for (const me of runtime.inspect.cast) if (me.alpha > 0 && me.bbox) waiting.delete(me.design.id);
    if (!waiting.size) { off(); debug({ kind: 'everyone' }); }
  });
}
// A page can attach before even the catalog has loaded. A move into Applications
// waits for the runtime to draw a companion on this page.
if (config.reportFirstFrame) {
  const off = runtime.on('drawn', () => {
    // (Nor for a place where one can be seen, while text is kept free and windows cover them all.)
    if (paused || lost || !runtime.inspect.cast.some(me => (me.alpha > 0 && me.bbox) || isAway(me))) return;
    off();
    invoke('first_frame', { page: config.page }).catch(report);
  });
}
firstStartMessages(config);
for (const message of early.splice(0)) receive(message);
update(true);
// An empty monitor can take a handoff too. Answer independently of drawing and hit regions. (Nor does one answer that never comes keep the next
// sign of life back.)
let beating = null;
async function alive() {
  const beat = ++beats, hears = agrees();
  beating = setTimeout(alive, 1000);
  try {
    const truth = await invoke('page_alive', { page: config.page, world: receivedWorld, draws: running.on || running.alone });
    if (!truth) return;
    if (beat > newest.beat) newest = { beat, cast: truth.cast };
    hears(truth);
  } catch (error) {
    if (error !== gone) { report(error); return; }
    clearTimeout(beating);
    retired = true;
    runsIn(null);
  }
}
alive();
debug?.({ kind: 'started', companions: config.companions.length, designs: Object.keys(designs).length,
  ms: { designs: Math.round(loaded - loading), runtime: Math.round(created - loaded), page: Math.round(created) } });
