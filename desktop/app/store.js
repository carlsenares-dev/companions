// Every page's settings: the one store the app keeps (src-tauri/src/settings.rs), served to the
// runtime synchronously from the copy the page got when it started. A change made here goes to
// the app, which saves it and passes it to every other page; a change from another page arrives
// as `apply(key, value)` and reaches this page's runtime at once. Nothing is ever sent back that
// didn't change here, so pages never echo each other.
//
// Who is on screen is the app's (its cast): the runtime's own `onScreen` key is never stored.
// The runtime doesn't store the size or Alive; this does, under the desktop's own keys. Alive counts only with the menu that has
// a button for it (`hasPause`): with the other one nobody could set it back, so everyone is alive, and what was saved stays as it is.

import { screenSize } from '../engine/setting-values.js';

export const KEYS = { size: 'desktop.size', alive: 'desktop.alive', hinted: 'desktop.hinted', overFullScreen: 'desktop.overFullScreen', extraSharp: 'desktop.extraSharp',
  bigAttacksOver: 'desktop.bigAttacksOver' };
// The app's size until one is chosen (a saved size always wins).
export const DEFAULT_SIZE = 3;
const MEMBERSHIP = 'onScreen';
const OPTIONS = ['activity', 'language'];         // the runtime's own options it keeps in the store
const EVENTS = 'events';                          // ... one that is no plain word: what is switched for everyone, as JSON
const TOGETHER = 'together';                      // ... and one with another name there: how often they get together, `gatherings`
// Its weather (runtime/weather.js). These go to the app one after the other, in this order, so that no page hears of a kind
// before the time its shower began.
const WEATHER = ['weather.started', 'weather.more', 'weather.often', 'weather.piles', 'weather.balls', 'weather.bottom', 'weather.overFull', 'weather'];
// Whether a click on a companion opens the settings window. What was chosen for one of them comes first: one key
// each, `desktop.clickOpens.<id>`, 'true' or 'false' ('' is no choice: a page can't take a key away). Then what was
// chosen for all, `desktop.clickOpens`, 'all' or 'none', which holds for those who come later, too. Until somebody
// chooses, it is on for the companions of the first start (the app's default cast) and off for everyone else.
export const CLICK_RULE = 'desktop.clickOpens', CLICK_OPENS = `${CLICK_RULE}.`;
const RULES = ['all', 'none'];
// Where companions go (src-tauri/src/places.rs reads the same keys): desktop icons, the taskbar's
// search box, windows, inside apps, and where they cover something (only a person puts one there), 'false'
// when switched off; the apps switched off on their own, a JSON list of app keys in lower case; the
// apps whose web pages are switched on, and those whose are switched off, lists like it; the apps
// with windows, most recently seen first (`{ app, name, file, web, engine }`, `web`
// 'page' or 'browser' for apps that show web content, `engine` what draws it, Chromium's if it isn't
// said; written by the app only).
export const PLACES = { icons: 'desktop.places.icons', taskbar: 'desktop.places.taskbar', windows: 'desktop.places.windows', apps: 'desktop.places.apps', byHand: 'desktop.places.byHand' };
export const WINDOWS_OFF = 'desktop.apps.windowsOff';
export const APPS_OFF = 'desktop.apps.off';
export const APPS_PAGES = 'desktop.apps.pages';
export const APPS_PAGES_OFF = 'desktop.apps.pagesOff';
export const APPS_SEEN = 'desktop.apps.seen';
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

// `send(key, value)` returns a promise (the app's `store_set`). `frozen`: Alive stays off whatever
// the settings say (the COMPANIONS_DEBUG=freeze test switch). `hasPause`: the settings menu can switch Alive off and on
// (which-menu.js: the old one). `clickOpensByDefault`: the ids whose
// click opens the settings until switched (the app's default cast). `overFullScreenDefault`:
// "Show over full-screen apps" until switched (the app follows the saved value itself). `pagesOn`: the
// engines whose apps have their web pages switched on until somebody chooses.
export function createStore({ values = {}, send, report = console.error, frozen = false, hasPause = false, clickOpensByDefault = [],
  overFullScreenDefault = false, pagesOn = [] }) {
  const cache = new Map(Object.entries(values));
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let runtime = null, options = null, applying = 0;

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
      await Promise.all(writes.map(({ key, value, was }, i) => {
        const still = () => cache.get(key) === value && !waiting.has(key);
        if (!sent[i] || !still() || taken.get(key) !== value) return;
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
        if (!sending.size) for (const done of whenSent.splice(0)) done([...unsent]);
        return;
      }
      const latest = waiting.get(next);
      waiting.delete(next);
      push(next, latest.value, latest.answers);
    });
  }
  // Resolves once every change made here has gone to the app, those that wait for one before them
  // too, to the keys whose last change failed. A page that goes away sends nothing more.
  const allSent = () => (sending.size ? new Promise(done => whenSent.push(done)) : Promise.resolve([...unsent]));
  // The same as it is right now, without waiting: the keys whose last change failed, and one for each change the app hasn't answered for yet.
  const refused = () => [...unsent], underWay = () => [...sending, ...waiting.keys()];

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
      if (asking && !clicks?.isPartOf(key)) asking.push({ key, value, was, answer: new Promise(answer => push(key, value, [answer])) });
      else push(key, value);
    },
  };

  // The saved size (else the app's default) and Alive, plus the system's motion preference, for the runtime's options at creation.
  const canPause = hasPause && !frozen;
  function saved() {
    return { size: screenSize(cache.get(KEYS.size), DEFAULT_SIZE), alive: !frozen && !(canPause && cache.get(KEYS.alive) === 'false'),
      reducedMotion: motion?.matches ?? false };
  }

  // The runtime's size and Alive are saved when they change here (the menu's controls).
  function noteOptions() {
    const now = runtime.getOptions();
    if (options && now.size !== options.size) storage.set(KEYS.size, String(now.size));
    if (options && now.alive !== options.alive && canPause) storage.set(KEYS.alive, String(now.alive));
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
    // that is Still for whoever asked for less motion.)
    const { size, alive, language, gatherings, weather } = options;
    for (const [key, value] of Object.entries({ [KEYS.size]: size, [KEYS.alive]: alive, language, together: gatherings,
      weather: weather?.kind, 'weather.started': weather?.started, 'weather.often': weather?.often, 'weather.piles': weather?.piles,
      'weather.balls': weather?.balls, 'weather.bottom': weather?.bottom, 'weather.overFull': weather?.overFull })) {
      if (value != null && !taken.has(key)) taken.set(key, String(value));
    }
    for (const id of rt.getCompanions()) noteCompanion(id);
    const stop = rt.on('change', change => {
      if (change.type === 'options') noteOptions();
      else if (change.type === 'designs' && change.how === 'added') noteCompanion(change.id);
    });
    const followMotion = () => rt.setOptions({ reducedMotion: motion.matches });
    motion?.addEventListener('change', followMotion);
    if (motion) followMotion(); // The system can change while the runtime is loading.
    return () => { stop(); motion?.removeEventListener('change', followMotion); };
  }

  // A change from another page: kept, and applied to the runtime without being sent again.
  function apply(key, value) {
    if (key === MEMBERSHIP) return;
    clicks?.heard(key, value);
    unsent.delete(key);                              // (what this page has is what the app has again)
    cancel(key);                                     // (nor does it send an older one after it)
    taken.set(key, value);
    if (cache.get(key) === value) return;
    applying++;
    try {
      cache.set(key, value);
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
        const [started, more, often, piles, balls, bottom, overFull, kind] = WEATHER.map(k => cache.get(k));
        runtime.setOptions({ weather: { kind, often, started: started ?? '0', more, piles, balls, bottom, overFull } });
      } else if (OPTIONS.includes(key)) runtime.setOptions({ [key]: value });
      else if (key === EVENTS) runtime.readEvents(value);
      else if (key === TOGETHER) runtime.setOptions({ gatherings: value });
      else if (key === KEYS.size) runtime.setOptions({ size: saved().size });
      else if (key === KEYS.alive && canPause) runtime.setOptions({ alive: value !== 'false' });
    } catch (e) {
      report(e);
    } finally {
      applying--;
      if (runtime) options = runtime.getOptions();
    }
  }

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

  // Where companions go: `which` is 'icons', 'taskbar', 'windows', 'apps' or 'byHand'; on until switched off.
  function placeOn(which) {
    if (!Object.hasOwn(PLACES, which)) throw new Error(`no place ${which}`);
    return cache.get(PLACES[which]) !== 'false';
  }
  function setPlace(which, on) {
    if (!Object.hasOwn(PLACES, which)) throw new Error(`no place ${which}`);
    storage.set(PLACES[which], String(Boolean(on)));
  }
  // The apps listed under `key` (WINDOWS_OFF, APPS_OFF, APPS_PAGES, APPS_PAGES_OFF), as saved.
  function appList(key) {
    return jsonList(cache.get(key)).filter(a => typeof a === 'string').map(appKey).filter(Boolean);
  }
  function setListed(listKey, app, listed) {
    const key = appKey(app);
    if (!key) return;
    const list = appList(listKey).filter(a => a !== key);
    if (listed) list.push(key);
    storage.set(listKey, JSON.stringify(list));
  }
  // The outside and inside choices are remembered separately, even while their master is off.
  function windowOn(app) {
    return !appList(WINDOWS_OFF).includes(appKey(app));
  }
  function setWindowOn(app, on) {
    setListed(WINDOWS_OFF, app, !on);
  }
  function appOn(app) {
    return !appList(APPS_OFF).includes(appKey(app));
  }
  function setAppOn(app, on) {
    setListed(APPS_OFF, app, !on);
  }
  // An app's web pages (reading them costs the app; places.rs): what was chosen for them, both ways, else
  // what holds for its engine.
  const seenApps = () => jsonList(cache.get(APPS_SEEN)).filter(e => typeof e?.app === 'string' && appKey(e.app));
  const engineOf = key => seenApps().find(e => appKey(e.app) === key)?.engine ?? 'chromium';
  function pageOn(app) {
    const key = appKey(app);
    if (appList(APPS_PAGES_OFF).includes(key)) return false;
    return appList(APPS_PAGES).includes(key) || pagesOn.includes(engineOf(key));
  }
  function setPageOn(app, on) {
    for (const [list, listed] of [[APPS_PAGES, on], [APPS_PAGES_OFF, !on]]) {
      if (appList(list).includes(appKey(app)) !== listed) setListed(list, app, listed);
    }
  }
  // Every app with a switch: those with windows, most recently seen first, then any
  // switched off, or with its page switched on or off, that the list no longer has (named by their key).
  // `{ app, name, window, on, web, page }`: `web` is 'page' (all it shows is its page), 'browser' (its own
  // controls and its pages) or null; `page` whether its page is switched on.
  function apps(keep = []) {
    const out = [], keys = new Set();
    const entry = (app, name, web) => ({ app, name, window: windowOn(app), on: appOn(app), web, page: pageOn(app) });
    for (const e of seenApps()) {
      const key = appKey(e.app);
      if (keys.has(key)) continue;
      keys.add(key);
      out.push(entry(e.app, typeof e.name === 'string' && e.name.trim() ? e.name.trim() : e.app, WEB.has(e.web) ? e.web : null));
    }
    for (const [list, web] of [[APPS_OFF, null], [APPS_PAGES, 'page'], [APPS_PAGES_OFF, 'page'], [WINDOWS_OFF, null]]) {
      for (const key of appList(list)) {
        if (keys.has(key)) continue;
        keys.add(key);
        out.push(entry(key, key, web));
      }
    }
    // Keep a switch that just cleared the last exclusion available for Undo in this window.
    for (const key of keep) if (!keys.has(key)) out.push(entry(key, key, null));
    return out;
  }

  return {
    storage, saved, bind, apply, confirm, allSent, refused, underWay, get: storage.get, set: storage.set, opensSettings, setOpensSettings, opens,
    overFullScreen, setOverFullScreen, extraSharp, setExtraSharp, bigAttacksOver, setBigAttacksOver, placeOn, setPlace, windowOn, setWindowOn, appOn, setAppOn, pageOn, setPageOn, apps,
  };
}
