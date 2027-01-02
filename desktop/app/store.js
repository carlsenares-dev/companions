// Every page's settings: the one store the app keeps (src-tauri/src/settings.rs), served to the
// runtime synchronously from the copy the page got when it started. A change made here goes to
// the app, which saves it and passes it to every other page; a change from another page arrives
// as `apply(key, value)` and reaches this page's runtime at once. Nothing is ever sent back that
// didn't change here, so pages never echo each other.
//
// Who is on screen is the app's (its cast): the runtime's own `onScreen` key is never stored.
// Only the desktop saves the size. Leave any saved pause alone.
//
// What a person changed about the modes (engine/saved-modes.js) isn't a setting like the others: the app gives all of it at once,
// with a number, and saves several of them together or none (modes.js). Here it is kept and handed to the runtime.

import { setLessFlashing } from '../engine/less-flashing.js';
import { OPENED, setOpened } from '../engine/opened.js';
import { MODES_IN_FORCE, SAVED_MODES, modesCount, modesIn } from '../engine/saved-modes.js';
import { screenSize } from '../engine/setting-values.js';

export const KEYS = { size: 'desktop.size', hinted: 'desktop.hinted', overFullScreen: 'desktop.overFullScreen', extraSharp: 'desktop.extraSharp',
  bigAttacksOver: 'desktop.bigAttacksOver', keepFree: 'desktop.places.keepFree', lessFlashing: 'desktop.lessFlashing', updatesByItself: 'desktop.updatesByItself' };
// The app's size until one is chosen (a saved size always wins).
export const DEFAULT_SIZE = 3;
const MEMBERSHIP = 'onScreen';
const OPTIONS = ['activity', 'language'];         // the runtime's own options it keeps in the store
const EVENTS = 'events';                          // ... one that is no plain word: what is switched for everyone, as JSON
const TOGETHER = 'together';                      // ... and one with another name there: how often they get together, `gatherings`
// Its weather (runtime/weather.js). These go to the app one after the other, in this order, so that no page hears of a kind
// before the time its shower began. (The first one only comes from there: src-tauri/src/snow.rs.)
const ONCE = 'weather.once';
const WEATHER = [ONCE, 'weather.started', 'weather.more', 'weather.often', 'weather.piles', 'weather.balls', 'weather.atYou', 'weather.bottom', 'weather.overFull', 'weather.calm', 'weather'];
const POINTER = 'pointer.calm';                   // whether anybody plays with the pointer in Ambient, too ('' is no choice)
// A companion's own mode, one key each: `mode.<id>`, '' for the screen's (a page can't take a key away). Any other word stays saved
// and counts as that, Wild too: only the whole screen has it. (The screen's own mode is the app's: src-tauri/src/modes.rs.)
export const OWN_MODE = 'mode.';
const OWN_MODES = ['ambient', 'relaxed', 'lively', 'still'];
// Whether a click on a companion opens the settings window. What was chosen for one of them comes first: one key
// each, `desktop.clickOpens.<id>`, 'true' or 'false' ('' is no choice: a page can't take a key away). Then what was
// chosen for all, `desktop.clickOpens`, 'all' or 'none', which holds for those who come later, too. Until somebody
// chooses, it is on for the companions of the first start (the app's default cast) and off for everyone else.
export const CLICK_RULE = 'desktop.clickOpens', CLICK_OPENS = `${CLICK_RULE}.`;
const RULES = ['all', 'none'];
// Where companions go (src-tauri/src/places.rs reads the same keys): desktop icons, the taskbar's
// search box, windows and inside apps, 'false' when switched off (and KEYS.keepFree, 'true' when they keep text free); the apps switched off on their own, a JSON list of app keys in lower case; the
// apps whose web pages are switched on, and those whose are switched off, lists like it; the apps
// with windows, most recently seen first (`{ app, name, file, web, engine }`, `web`
// 'page' or 'browser' for apps that show web content, `engine` what draws it, Chromium's if it isn't
// said; written by the app only).
export const PLACES = { icons: 'desktop.places.icons', taskbar: 'desktop.places.taskbar', windows: 'desktop.places.windows', apps: 'desktop.places.apps' };
export const WINDOWS_OFF = 'desktop.apps.windowsOff';
export const APPS_OFF = 'desktop.apps.off';
export const APPS_PAGES = 'desktop.apps.pages';
export const APPS_PAGES_OFF = 'desktop.apps.pagesOff';
export const APPS_SEEN = 'desktop.apps.seen';
const LISTS = [WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF];
const WEB = new Set(['page', 'browser']);
// Apps compare without case (an executable's name on Windows).
export const appKey = app => String(app).trim().toLowerCase();

function jsonList(text) {
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
// The apps in a list as it is saved, and the list with this one (by its key) in it, or without: the same text where it is so already.
const appsIn = text => jsonList(text).filter(a => typeof a === 'string').map(appKey).filter(Boolean);
function listWith(text, app, isIn) {
  const list = appsIn(text);
  return list.includes(app) === isIn ? text : JSON.stringify(isIn ? [...list, app] : list.filter(a => a !== app));
}

// `send(key, value)` returns a promise (the app's `store_set`). `frozen`: Alive stays off whatever
// the settings say (the COMPANIONS_DEBUG=freeze test switch). `clickOpensByDefault`: the ids whose
// click opens the settings until switched (the app's default cast). `overFullScreenDefault`:
// "Also in full screen" until switched (the app follows the saved value itself). `pagesOn`: the
// engines whose apps have their web pages switched on until somebody chooses. `savedModes`: what is saved for the modes, `{ is, rev }`;
// `modesInForce`: whether that counts at all. Snow for once belongs to it: a page where it doesn't count never has that.
export function createStore({ values = {}, send, report = console.error, frozen = false, clickOpensByDefault = [],
  overFullScreenDefault = false, pagesOn = [], savedModes = { is: {}, rev: 0 }, modesInForce = MODES_IN_FORCE }) {
  const counts = key => key !== ONCE || modesInForce;
  const cache = new Map(Object.entries(values).filter(([key]) => counts(key)));
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let runtime = null, options = null, applying = 0;
  // What the engine asks for itself. It has it before anybody comes, and at every change.
  const tells = { [KEYS.lessFlashing]: value => setLessFlashing(value === 'true'), [OPENED]: setOpened };
  const tell = key => { if (Object.hasOwn(tells, key)) tells[key](cache.get(key)); };
  Object.keys(tells).forEach(tell);

  // One change of a key at a time, in order: requests can overtake each other on the way, so the
  // next waits for the one before (only the latest of those waiting is sent). The weather's keys wait for each other, and so do
  // those about clicks, the one for all of them first.
  const sending = new Set(), waiting = new Map(), whenSent = [];
  const inLine = key => (WEATHER.includes(key) ? WEATHER : isAboutClicks(key) ? [CLICK_RULE, ...[...waiting.keys()].filter(isAboutClicks)] : [key]);
  const unsent = new Set();                          // keys whose last change the app didn't take: this page has it, the app another
  const taken = new Map(cache);                      // what the app has. (What it refused and somebody took back is that again: nothing is unsaved)
  // The menu waits for just the writes its command makes. The app answers before it saves to disk.
  let asking = null;
  function confirm(command) {
    const outer = asking, writes = asking = [];
    let result;
    try { result = command(); } finally { asking = outer; }
    if (!writes.length) return result;
    return Promise.all([result, ...writes.map(one => one.answer)]).then(async ([done, ...sent]) => {
      if (sent.every(Boolean)) return done;
      // One press can write several keys (snow). Put the accepted parts back too, unless something came after them.
      // (The lists of apps have no key here: they put themselves back.)
      await Promise.all(writes.map(({ key, value, was }, i) => {
        const still = () => cache.get(key) === value && !waiting.has(key);
        if (!sent[i] || !key || !still() || taken.get(key) !== value) return;
        return new Promise(resolve => push(key, was, [ok => {
          if (ok && still()) apply(key, was);
          resolve();
        }]));
      }));
      return false;
    });
  }
  function cancel(key) {
    for (const answer of waiting.get(key)?.answers ?? []) answer(false);
    waiting.delete(key);
  }
  function push(key, value, answers = []) {
    unsent.delete(key);                              // (what becomes of this one counts now)
    const lane = inLine(key)[0];
    if (sending.has(lane)) {
      const next = waiting.get(key) ?? { answers: [] };
      next.value = value;
      next.answers.push(...answers);
      waiting.set(key, next);
      return;
    }
    sending.add(lane);
    Promise.resolve().then(() => send(key, value)).then(() => {
      taken.set(key, value);
      for (const answer of answers) answer(true);
    }, e => {
      report(e);
      const held = taken.get(key);
      if (cache.get(key) === value && held !== value && (!answers.length || !waiting.has(key))) {
        if (clicks?.isPartOf(key)) clicks.putBack();
        else if (answers.length) apply(key, held ?? '');
        else unsent.add(key);
      }
      for (const answer of answers) answer(held === value);
    }).finally(() => {
      sending.delete(lane);
      const next = inLine(key).find(k => waiting.has(k));
      if (!next) {
        if (lane === CLICK_RULE) clicks?.over();
        tellSent();
        return;
      }
      const latest = waiting.get(next);
      waiting.delete(next);
      push(next, latest.value, latest.answers);
    });
  }
  // Resolves once every change made here has gone to the app, those that wait for one before them
  // too, to the keys whose last change failed. A page that goes away sends nothing more.
  const isSending = () => sending.size > 0 || presses.length > 0;
  const allSent = () => (isSending() ? new Promise(done => whenSent.push(done)) : Promise.resolve([...unsent]));
  function tellSent() {
    if (!isSending()) for (const done of whenSent.splice(0)) done([...unsent]);
  }
  // The same as it is right now, without waiting: the keys whose last change failed, and one for each change the app hasn't answered for yet.
  const refused = () => [...unsent], underWay = () => [...sending, ...waiting.keys(), ...presses.flatMap(({ lists }) => Object.keys(lists))];

  // What is chosen for an app stands in several lists, each a setting of its own, and one press can change more than one of them. They go
  // to the app one after the other, first what keeps companions out of something, then what lets them in. So whatever is saved when the
  // app ends in between, they never get further than before the press or after it. If the app doesn't take one of them, the rest of that
  // press isn't sent, and what it took of it is put back, the other way round. The next press waits for that, and sends what is still
  // missing for what it chose.
  const presses = [];                                // the oldest first: { app, lists: { a list: whether it's in there }, answer }
  // (This page has what the app has, and on top of it whatever is on its way.)
  function showLists() {
    for (const key of LISTS) {
      const value = presses.reduce((text, { app, lists }) => (Object.hasOwn(lists, key) ? listWith(text, app, lists[key]) : text), taken.get(key));
      if (value === undefined) cache.delete(key); else cache.set(key, value);
    }
  }
  function setLists(app, lists) {
    const key = appKey(app), is = listsOf(key);
    if (!key || Object.entries(lists).every(([list, isIn]) => is[list] === isIn)) return;
    const press = { app: key, lists }, answer = new Promise(done => { press.answer = done; });
    asking?.push({ answer });
    presses.push(press);
    showLists();
    if (presses.length === 1) sendLists();
  }
  async function sendLists() {
    const save = async (app, [list, isIn]) => {
      const value = listWith(taken.get(list), app, isIn);
      try { await send(list, value); } catch (e) { report(e); return false; }
      taken.set(list, value);
      return true;
    };
    const letsIn = ([list, isIn]) => isIn === (list === APPS_PAGES);
    while (presses.length) {
      const [press] = presses, { app } = press, took = [];
      const missing = Object.entries(press.lists).filter(([list, isIn]) => appsIn(taken.get(list)).includes(app) !== isIn);
      let isDone = true;
      for (const one of missing.sort((a, b) => letsIn(a) - letsIn(b))) {
        isDone = await save(app, one);
        if (!isDone) break;
        took.unshift(one);
      }
      if (!isDone) {
        press.lists = {};
        for (const [list, isIn] of took) await save(app, [list, !isIn]);
      }
      presses.shift();
      showLists();
      press.answer(isDone);
    }
    tellSent();
  }

  // The runtime's storage contract: synchronous string get/set, and which keys aren't saved (its isSaved asks that).
  const storage = {
    unsaved: () => allSent(),
    get(key, fallback = null) {
      if (key === MEMBERSHIP) return fallback;
      return cache.has(key) ? cache.get(key) : fallback;
    },
    set(key, value) {
      if (key === MEMBERSHIP || applying) return;       // keep another page's text, even when it reads as the default
      value = String(value);
      if (cache.get(key) === value && !unsent.has(key)) return;   // (the same once more, after the app didn't take it: another try)
      const was = cache.get(key) ?? taken.get(key) ?? '';
      cache.set(key, value);
      tell(key);
      if (asking && !clicks?.isPartOf(key)) asking.push({ key, value, was, answer: new Promise(answer => push(key, value, [answer])) });
      else push(key, value);
    },
  };

  // The saved size (else the app's default) and Alive, plus the system's motion preference, for the runtime's options at creation.
  function saved() {
    return { size: screenSize(cache.get(KEYS.size), DEFAULT_SIZE), alive: !frozen, reducedMotion: motion?.matches ?? false };
  }

  // The runtime's size is saved when it changes here (the menu's controls).
  function noteOptions() {
    const now = runtime.getOptions();
    if (options && now.size !== options.size) storage.set(KEYS.size, String(now.size));
    options = now;
  }
  // What the app has of a companion is in this page's words from here on. It can have it in others: nothing as long as nobody chose
  // anything, or what an older version wrote.
  function noteCompanion(id) {
    const key = `companion.${id}`;
    if (!runtime.isReady(id, { moves: false }) || cache.get(key) !== taken.get(key)) return;
    taken.set(key, runtime.companionText(id));
  }
  function bind(rt) {
    runtime = rt;
    options = rt.getOptions();
    // Until the first choice, what a refused change goes back to is the runtime's default. (The activity goes back to no choice:
    // that is Still for whoever asked for less motion. So do whether it snows and how often: the mode says that then, and "off"
    // would be a choice.)
    const { size, language, gatherings, weather } = options;
    for (const [key, value] of Object.entries({ [KEYS.size]: size, language, together: gatherings,
      weather: '', 'weather.calm': '', 'weather.often': '', [POINTER]: '',
      'weather.started': weather?.started, 'weather.piles': weather?.piles,
      'weather.balls': weather?.balls, 'weather.atYou': weather?.atYou, 'weather.bottom': weather?.bottom, 'weather.overFull': weather?.overFull })) {
      if (value != null && !taken.has(key)) taken.set(key, String(value));
    }
    for (const id of rt.getCompanions()) noteCompanion(id);
    handModes();
    const stop = rt.on('change', change => {
      if (change.type === 'options') noteOptions();
      else if (change.type === 'designs' && change.how === 'added') noteCompanion(change.id);
    });
    const followMotion = () => rt.setOptions({ reducedMotion: motion.matches });
    motion?.addEventListener('change', followMotion);
    if (motion) followMotion(); // The system can change while the runtime is loading.
    return () => { stop(); motion?.removeEventListener('change', followMotion); };
  }

  // What is saved for the modes: `{ is, rev }`, texts by their keys and the number of the last change. An answer and an event can
  // overtake each other, so only a higher number is taken, and then all of it. True if it was.
  let modes = savedModes;
  function hearModes({ is, rev }) {
    if (!(rev > modes.rev)) return false;
    modes = { is: { ...is }, rev };
    handModes();
    return true;
  }
  // The one place where the runtime gets it, at the start and after each change. (One that goes by the settings from before has no `setModes`.)
  function handModes() {
    if (!runtime?.setModes || !modesCount(modes.is, modesInForce)) return;
    try { runtime.setModes(modesIn(modes.is)); } catch (e) { report(e); }
  }

  // A change from another page: kept, and applied to the runtime without being sent again.
  function apply(key, value) {
    if (key === MEMBERSHIP || key.startsWith(SAVED_MODES) || !counts(key)) return;
    clicks?.heard(key, value);
    unsent.delete(key);                              // (what this page has is what the app has again)
    cancel(key);                                     // (nor does it send an older one after it)
    taken.set(key, value);
    if (LISTS.includes(key)) return showLists();
    if (cache.get(key) === value) return;
    applying++;
    try {
      cache.set(key, value);
      tell(key);
      if (!runtime) return;
      if (key.startsWith('companion.')) {
        const id = key.slice('companion.'.length);
        // Unloaded companions read this cache when they arrive; a settings broadcast must not
        // load them on every monitor. Designs already here get the change at once.
        if (runtime.getCompanions().includes(id) && runtime.isReady(id, { moves: false })) {
          runtime.readCompanion(id, value);
          noteCompanion(id);
        }
      } else if (WEATHER.includes(key)) {
        // All of it as stored, the time too (0: never): only the page where weather was switched on makes one.
        const [once, started, more, often, piles, balls, atYou, bottom, overFull, calm, kind] = WEATHER.map(k => cache.get(k));
        runtime.readWeather({ ...(once != null && { once }), started: started ?? '0', more, often, piles, balls, atYou, bottom, overFull, calm: calm ?? '', kind });
      } else if (key === POINTER) runtime.readPointer?.({ calm: value });     // (only a runtime with a mode has that)
      else if (key.startsWith(OWN_MODE)) tellMode(key.slice(OWN_MODE.length));
      else if (OPTIONS.includes(key)) runtime.setOptions({ [key]: value });
      else if (key === EVENTS) runtime.readEvents(value);
      else if (key === TOGETHER) runtime.setOptions({ gatherings: value });
      else if (key === KEYS.size) runtime.setOptions({ size: saved().size });
    } catch (e) {
      report(e);
    } finally {
      applying--;
      if (runtime) options = runtime.getOptions();
    }
  }

  // Its own mode, or null: the screen's. The runtime hears of each change, also of one that isn't here yet (runtime/chosen-modes.js).
  function ownMode(id) {
    const mode = cache.get(OWN_MODE + id);
    return OWN_MODES.includes(mode) ? mode : null;
  }
  function setOwnMode(id, mode) {
    if (mode !== null && !OWN_MODES.includes(mode)) throw new Error(`no mode ${mode} of its own`);
    const was = ownMode(id);
    choose(OWN_MODE + id, mode ?? '');
    if (ownMode(id) !== was) tellMode(id);
  }
  const ownModeHeard = new Set();
  function onOwnMode(fn) { ownModeHeard.add(fn); return () => ownModeHeard.delete(fn); }
  function tellMode(id) {
    runtime?.commands.setModeOf(id, ownMode(id));
    for (const fn of [...ownModeHeard]) fn(id);
  }
  // The ones there are, as the runtime takes them at its start (its option `looks`).
  const looks = () => Object.fromEntries([...cache.keys()].filter(key => key.startsWith(OWN_MODE)).map(key => key.slice(OWN_MODE.length))
    .filter(id => ownMode(id)).map(id => [id, { mode: ownMode(id) }]));

  // A click on it opens the settings window (or not); switched in the settings window, the same
  // on every monitor.
  const clickRule = () => (RULES.includes(cache.get(CLICK_RULE)) ? cache.get(CLICK_RULE) : '');
  const ownClicks = () => [...cache.keys()].filter(key => key.startsWith(CLICK_OPENS) && cache.get(key)).map(key => key.slice(CLICK_OPENS.length)).sort();
  const choose = (key, value) => { if (value || cache.has(key)) storage.set(key, value); };   // (nothing chosen needs no key)
  function opensSettings(id) {
    const own = cache.get(CLICK_OPENS + id), rule = clickRule();
    if (own) return own === 'true';
    return rule ? rule === 'all' : clickOpensByDefault.includes(id);
  }
  // (Whoever does what was chosen for all has no choice of their own any more, and goes along when that changes.)
  function setOpensSettings(id, on) {
    const rule = clickRule();
    clicks?.chose(id, Boolean(on));
    choose(CLICK_OPENS + id, rule && Boolean(on) === (rule === 'all') ? '' : String(Boolean(on)));
  }
  // The same for a menu that sets it for all at once and can take that back (`opens` in ui/menu/README.md). What was chosen for a
  // companion that is deleted for the moment is in there like everybody's: it can be brought back, and then it has it again.
  //
  // `all` and `restore` are many keys, and count as one change: the page shows it at once, and the app gets one key after the other, the
  // one for all of them first. If it doesn't take one of them, all of them go back to what they were, here and in the app, or some
  // choices would be gone without what was chosen in their place. They resolve to whether it was done.
  let clicks = null;                                 // one that is under way
  const isAboutClicks = key => key === CLICK_RULE || key.startsWith(CLICK_OPENS);
  function together(change) {
    if (!clicks) {
      const before = new Map([...cache].filter(([key]) => isAboutClicks(key))), after = new Map();   // after: what was chosen for one of them since
      let isDone = true, tell;
      const done = new Promise(resolve => { tell = resolve; });
      clicks = {
        done,
        begins() { isDone = true; after.clear(); },  // (another one before this one is through: they are one, and go back to what was before both)
        chose: (id, on) => { after.set(id, on); },
        isPartOf: key => isDone && isAboutClicks(key) && !after.has(key.slice(CLICK_OPENS.length)),   // (what is refused on the way back is a change like any other)
        heard: (key, value) => { if (isAboutClicks(key)) before.set(key, value); },
        putBack() {
          isDone = false;
          for (const key of new Set([...cache.keys(), ...before.keys()])) {
            if (!isAboutClicks(key)) continue;
            const was = before.get(key) ?? '';
            if ((cache.get(key) ?? '') !== was) cache.set(key, was);
            cancel(key);
            if ((taken.get(key) ?? '') !== was) waiting.set(key, { value: was, answers: [] });
          }
          for (const [id, on] of after) setOpensSettings(id, on);
        },
        over() { clicks = null; tell(isDone); },
      };
    }
    const { done } = clicks;
    clicks.begins();
    change();
    if (!sending.has(CLICK_RULE)) clicks.over();     // (nothing was another one)
    return done;
  }
  const opens = {
    of: opensSettings, set: setOpensSettings,
    all: on => together(() => {
      choose(CLICK_RULE, on ? 'all' : 'none');
      for (const id of ownClicks()) choose(CLICK_OPENS + id, '');
    }),
    saved: () => ({ rule: clickRule(), own: Object.fromEntries(ownClicks().map(id => [id, cache.get(CLICK_OPENS + id) === 'true'])) }),
    restore: ({ rule, own }, only) => together(() => {
      if (only !== undefined) {
        choose(CLICK_OPENS + only, Object.hasOwn(own, only) ? String(own[only]) : '');
        return;
      }
      choose(CLICK_RULE, RULES.includes(rule) ? rule : '');
      for (const id of ownClicks()) if (!Object.hasOwn(own, id)) choose(CLICK_OPENS + id, '');
      for (const [id, on] of Object.entries(own)) choose(CLICK_OPENS + id, String(on));
    }),
  };

  // Whether companions stay on monitors where an app is full screen.
  function overFullScreen() {
    const saved = cache.get(KEYS.overFullScreen);
    return saved === 'true' || saved === 'false' ? saved === 'true' : Boolean(overFullScreenDefault);
  }
  function setOverFullScreen(on) {
    storage.set(KEYS.overFullScreen, String(Boolean(on)));
  }

  // Whether the overlays draw in all of their screen's pixels (sharp.js). Off until somebody switches it on.
  const extraSharp = () => cache.get(KEYS.extraSharp) === 'true';
  function setExtraSharp(on) {
    storage.set(KEYS.extraSharp, String(Boolean(on)));
  }

  // Whether the big attacks in a duel are in front of all windows (`attacksInFront` in the overlays' world). On until switched off.
  const bigAttacksOver = () => cache.get(KEYS.bigAttacksOver) !== 'false';
  function setBigAttacksOver(on) {
    storage.set(KEYS.bigAttacksOver, String(Boolean(on)));
  }

  // "Less flashing" (engine/less-flashing.js). Off until somebody switches it on.
  const lessFlashing = () => cache.get(KEYS.lessFlashing) === 'true';
  function chooseLessFlashing(on) {
    storage.set(KEYS.lessFlashing, String(Boolean(on)));
  }

  // Whether the app looks for updates by itself. On until switched off. (The app follows the saved value: src-tauri/src/updater/turns.rs.)
  const updatesByItself = () => cache.get(KEYS.updatesByItself) !== 'false';
  function setUpdatesByItself(on) {
    storage.set(KEYS.updatesByItself, String(Boolean(on)));
  }

  // Whether nobody stays over text and controls (`keepFree` in the overlays' world). Off until somebody switches it on.
  const keepFree = () => cache.get(KEYS.keepFree) === 'true';
  function setKeepFree(on) {
    storage.set(KEYS.keepFree, String(Boolean(on)));
  }

  // Where companions go: `which` is 'icons', 'taskbar', 'windows' or 'apps'; on until switched off.
  function placeOn(which) {
    if (!Object.hasOwn(PLACES, which)) throw new Error(`no place ${which}`);
    return cache.get(PLACES[which]) !== 'false';
  }
  function setPlace(which, on) {
    if (!Object.hasOwn(PLACES, which)) throw new Error(`no place ${which}`);
    storage.set(PLACES[which], String(Boolean(on)));
  }
  // The apps in one of the LISTS, and in which of them this one is.
  const appList = list => appsIn(cache.get(list));
  function listsOf(app, lists = LISTS) {
    return Object.fromEntries(lists.map(list => [list, appList(list).includes(appKey(app))]));
  }
  // What is chosen for an app: its windows, its inside (both true or false), its page (null: whatever holds for its engine). Only what is
  // named is changed, and all of it is one change.
  function setApp(app, { window, inside, page }) {
    setLists(app, { ...(window !== undefined && { [WINDOWS_OFF]: !window }), ...(inside !== undefined && { [APPS_OFF]: !inside }),
      ...(page !== undefined && { [APPS_PAGES]: page === true, [APPS_PAGES_OFF]: page === false }) });
  }
  // The outside and inside choices are remembered separately, even while their master is off.
  function windowOn(app) {
    return !appList(WINDOWS_OFF).includes(appKey(app));
  }
  function setWindowOn(app, on) {
    setApp(app, { window: on });
  }
  function appOn(app) {
    return !appList(APPS_OFF).includes(appKey(app));
  }
  function setAppOn(app, on) {
    setApp(app, { inside: on });
  }
  // An app's web pages (reading them costs the app; places.rs): what was chosen for them, both ways, else
  // what holds for its engine.
  const seenApps = () => jsonList(cache.get(APPS_SEEN)).filter(e => typeof e?.app === 'string' && appKey(e.app));
  const isPageOnByItself = engine => pagesOn.includes(engine ?? 'chromium');
  // What was chosen for its page: true, false, or null where nobody chose and its engine decides.
  function pageChoice(app) {
    const key = appKey(app);
    return appList(APPS_PAGES_OFF).includes(key) ? false : appList(APPS_PAGES).includes(key) || null;
  }
  function pageOn(app) {
    const key = appKey(app);
    return pageChoice(key) ?? isPageOnByItself(seenApps().find(e => appKey(e.app) === key)?.engine);
  }
  function setPageOn(app, on) {
    setApp(app, { page: on });
  }
  // Every app with a switch: those with windows, most recently seen first, then any
  // switched off, or with its page switched on or off, that the list no longer has (named by their key).
  // `{ app, name, window, on, web, page, pageByItself }`: `web` is 'page' (all it shows is its page), 'browser' (its own
  // controls and its pages) or null; `page` whether its page is switched on, `pageByItself` whether it is until somebody chooses.
  // kept: some of them as they were here before (by their keys). They stay, and stay what they were, when they are seen no longer.
  function apps(kept = new Map()) {
    const all = new Map();
    function add({ app, name, web, pageByItself }) {
      const key = appKey(app);
      if (!all.has(key)) all.set(key, { app, name, window: windowOn(app), on: appOn(app), web, page: pageChoice(app) ?? pageByItself, pageByItself });
    }
    for (const { app, name, web, engine } of seenApps()) {
      add({ app, name: typeof name === 'string' && name.trim() ? name.trim() : app, web: WEB.has(web) ? web : null, pageByItself: isPageOnByItself(engine) });
    }
    for (const [list, web] of [[APPS_OFF, null], [APPS_PAGES, 'page'], [APPS_PAGES_OFF, 'page'], [WINDOWS_OFF, null]]) {
      for (const key of appList(list)) add(kept.get(key) ?? { app: key, name: key, web, pageByItself: isPageOnByItself() });
    }
    for (const one of kept.values()) add(one);
    return [...all.values()];
  }

  return {
    // (values: every setting as it is saved, text by key, also those nobody here knows. What is saved for the modes isn't among them.)
    storage, saved, values: () => Object.fromEntries(cache), bind, apply, confirm, allSent, refused, underWay, get: storage.get, set: storage.set, ownMode, setOwnMode, onOwnMode, looks, savedModes: () => ({ is: { ...modes.is }, rev: modes.rev }), hearModes, opensSettings, setOpensSettings, opens,
    overFullScreen, setOverFullScreen, extraSharp, setExtraSharp, bigAttacksOver, setBigAttacksOver, lessFlashing, setLessFlashing: chooseLessFlashing, updatesByItself, setUpdatesByItself, keepFree, setKeepFree, placeOn, setPlace, windowOn, setWindowOn, appOn, setAppOn, pageOn, setPageOn, setApp, listsOf, setLists, apps,
  };
}
