// The app as its pages see it, for tests: the settings window and one overlay for each of two monitors, side by
// side, in one headless Chrome. The pages are the real ones, staged into a folder; what src-tauri does with
// the made companions, who is on screen and the closing window is done here in the same order (made.rs, panel.rs,
// overlay/mod.rs, overlay/transfer.rs), without a desktop; so are drawings somebody still works on (drafts.rs). A test can make any request fail, wait or answer late.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KINDS, kindOf } from '../../engine/made-file.js';
import { ROOT, openTarget, serve, sleep } from '../../web/test/harness.mjs';

// What the app serves, with the rules it has for its pages, from a folder of its own (other tests use desktop/dist).
// `instead`: { a file's path there: its text }, for a test that needs another one in its place.
export async function servePages({ instead = {} } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'companions-pages-')));
  execFileSync(process.execPath, ['desktop/scripts/stage.mjs', '--out', root], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  for (const [file, text] of Object.entries(instead)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }
  const { csp } = JSON.parse(fs.readFileSync(path.join(ROOT, 'desktop/src-tauri/tauri.conf.json'), 'utf8')).app.security;
  const server = await serve({ root, csp: Object.entries(csp).map(([what, from]) => `${what} ${[].concat(from).join(' ')}`).join('; ') });
  return { base: server.base, close() { server.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

const BRIDGE = `
  const waiting = new Map(), channels = [];
  let last = 0;
  window.bridge = {
    send: event => channels.at(-1).onmessage(event),
    answer(n, value, error) { const { ok, no } = waiting.get(n); waiting.delete(n); if (error) no(error); else ok(value); },
  };
  window.__TAURI__ = { core: { Channel: class {}, invoke: (command, { events, ...args } = {}) => new Promise((ok, no) => {
    waiting.set(++last, { ok, no });
    if (events) channels.push(events);
    toApp(JSON.stringify({ n: last, command, args }));
  }) } };
`;

// The file without its source, as the overlays get it.
const shown = text => { const { source, ...rest } = JSON.parse(text); return JSON.stringify(rest); };
const refused = (code, now) => ({ code, message: code, ...(now && { now }) });

// What was deleted and isn't there again, the newest first.
const deletedIn = (deleted, files, now) => ({ all: [...deleted].filter(([id]) => !files.has(id)).reverse().map(([id, text]) => ({ id, rev: now(id).rev, text, at: Date.now() })), more: false });

// The drafts, with numbers of their own.
function keepDrafts(files) {
  const revs = new Map(), deleted = new Map();
  let rev = 0;
  const now = id => ({ id, rev: revs.get(id) ?? 0, text: files.get(id) ?? null });
  const there = id => { if (!files.has(id)) throw refused('not-found', now(id)); };
  // on null: whatever its number is. used: it's in its companion, so it isn't one of the deleted.
  function change(id, text, on, tell, used = false) {
    if (on != null && now(id).rev !== on) throw refused('changed', now(id));
    if (text === null) { if (!used) deleted.set(id, files.get(id)); files.delete(id); } else files.set(id, text);
    revs.set(id, ++rev);
    tell('settings', text === null ? { type: 'draftRemoved', id, rev } : { type: 'draftSaved', id, rev, text });
    return { id, rev };
  }
  for (const id of [...files.keys()].sort()) revs.set(id, ++rev);
  return {
    now, there, change,
    restore(id, on, tell) {
      if (on != null && now(id).rev !== on) throw refused('changed', now(id));
      if (files.has(id) || !deleted.has(id)) throw refused('not-found', now(id));
      const text = deleted.get(id);
      deleted.delete(id);
      return { ...change(id, text, null, tell), text };
    },
    deleted: () => deletedIn(deleted, files, now),
    listing: () => ({ rev, files: [...files.keys()].map(now) }),
  };
}

const isOfModes = key => key.startsWith('modes.');
const modesOf = store => Object.fromEntries(Object.entries(store).filter(([key]) => isOfModes(key)));
const withoutModes = store => Object.fromEntries(Object.entries(store).filter(([key]) => !isOfModes(key)));

// kept: { files: Map id -> text, drafts: the same (none without it), store, cast: the saved list, apps: those installed, as installed_apps
// gives them, each with icon(size) → its bytes, or null (none without it) }: what is on the disk.
// Give the same one to another app and it is the app started again. problems: the files it couldn't use. width, height: of each monitor.
// saves: false for a run that couldn't read the settings, and so saves none. newerSettings: because a newer app wrote them.
// settingsKeptAside: the name a damaged file was kept under. hint: what somebody on the first monitor says
// once (config.hint). pixels: how many each monitor has to a point, on a system whose overlays can have fewer (sharp.js); app.pixels:
// the same later, for a page opened then. frozen: nobody on the overlays moves by themselves (COMPANIONS_DEBUG=freeze).
// modes: the screen has a mode (modes.rs), Lively until kept.store.mode or somebody says another one. Without it the pages get none.
// No clock ends Wild here: app.wildIsOver() does. What is saved for the modes (`modes.…` in kept.store) is what this app read at its
// start and what it has saved and told since (app.savedModes). Written there by a test, it counts from the next start. app.refuses:
// why the next changes of it aren't saved ('full' or 'failed'), or null. This app is one where all of that is in force, whatever
// modes.rs says: a change of what Wild does starts its time anew, and snow for once (snow.rs) there is as soon as `modes.taken` is
// saved. Nothing but another mode or a test takes that away. (The pages go by engine/saved-modes.js: `servePages({ instead })`.)
export async function startApp({ browser, server, kept, problems = [], width = 1200, height = 800, saves = true, newerSettings = false, settingsKeptAside = null, hint = null, notice = null, pixels = [1, 1], frozen = false, modes = false }) {
  const SIZE = { width, height };
  const deleted = new Map(), places = new Map(), drafts = keepDrafts(kept.drafts ??= new Map());
  const app = {
    kept, asked: [], errors: [], windows: {}, pixels,
    logged: [],                              // the pages' lines for the debug log
    fail: {},                                // command -> a number of times to fail, or true; `code`: with which code
    code: 'write-failed',
    gates: {},                               // command -> a promise its answer waits for, before anything happens
    savedAs: [],                             // the texts that went into files of their own
    eventsLate: false,                       // the events of a change come after its answer
    rev: 0, revs: new Map(),                 // the number of the last change, and each companion's (made.rs)
    failures: new Map(), cast: [], questions: 0,
    stayed: false, closing: null, quits: false, tickets: 0, shows: 0,
    settingsWrite: { rev: 0, failed: false },
    pages: 0, settingsPages: 0,              // each loading of a page has its number
    hidden: false,                           // everyone is, from the settings window or the tray (`hide`, below): the overlays are paused
    stretch: 0,                              // how often they went on after that
    starts: false,                           // with the computer
    newer: 'newest',                         // what somebody hears who asks for a newer version: that, 'newer' or 'unknown'
    modeRev: 0,                              // the changes of the mode so far
    savedModes: { is: modesOf(kept.store), rev: 0 },
    refuses: null,
    attached: null,                          // called with a page's label once its config is made, before the page has it
  };
  // Who can be on screen: of what a person made, only the companions.
  const known = id => (id.startsWith('my-') ? kept.files.has(id) && !!KINDS[kindOf(kept.files.get(id))]?.onScreen : true);
  const member = id => app.cast.find(m => m.id === id);
  const put = (id, monitor) => app.cast.push({ id, monitor });
  for (const id of kept.cast) if (known(id)) put(id, 0);
  const ids = () => app.cast.map(m => m.id);
  const changed = id => { app.revs.set(id, ++app.rev); return app.rev; };
  for (const id of [...kept.files.keys()].sort()) changed(id);
  const now = id => ({ id, rev: app.revs.get(id) ?? 0, text: kept.files.get(id) ?? null });
  const listing = text => ({ rev: app.rev, files: [...kept.files].map(([id, file]) => ({ id, rev: app.revs.get(id), text: text(file) })) });

  // ---------- a page ----------
  async function open(label, file, handle, dots = app.pixels[0]) {
    const page = await openTarget(browser.cdp), queue = [];
    const evaluate = async expression => {
      const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (e) throw new Error(`${label}: ${e.exception?.description || e.text}`);
      return result.value;
    };
    const win = app.windows[label] = {
      label, page, evaluate, ready: false,
      // (Without waiting for it: a page can close meanwhile.)
      send: event => { if (win.ready) page.send('Runtime.evaluate', { expression: `bridge.send(${JSON.stringify(event)})` }).catch(() => {}); },
      async until(expression, what = expression, ms = 30000) {   // (long: a slow computer takes its time, and only a failure waits for all of it)
        for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await evaluate(expression)) return;
        throw new Error(`${label}, timed out: ${what}\n${JSON.stringify([...app.errors, ...page.logs].slice(-8))}`);
      },
      close: async () => { win.ready = false; if (app.windows[label] === win) delete app.windows[label]; await page.close(); },
    };
    page.on(async (method, params) => {
      if (method !== 'Runtime.bindingCalled') return;
      const { n, command, args } = JSON.parse(params.payload);
      if (command === 'debug_log') { app.logged.push({ overlay: label, ...args.entry }); if (args.entry.kind === 'error') app.errors.push(`${label}: ${args.entry.message}`); }
      else app.asked.push({ from: label, command, args });
      const later = [];                      // events kept until the answer is out
      const reply = (value, error = null) => page.send('Runtime.evaluate', { expression: `bridge.answer(${n}, ${JSON.stringify(value ?? null)}, ${JSON.stringify(error)})` }).catch(() => {});
      await app.gates[command];
      const failing = app.fail[command];
      if (failing) {
        if (failing !== true) app.fail[command]--;
        reply(null, refused(app.code, command.startsWith('made_') ? now(args.id) : command.startsWith('draft_') ? drafts.now(args.id) : null));
        return;
      }
      const tell = (to, event) => (app.eventsLate ? later.push([to, event]) : app.windows[to]?.send(event));
      try { reply(await handle(win, command, args, tell)); } catch (error) { reply(null, error); }
      if (later.length) { await sleep(60); for (const [to, event] of later) app.windows[to]?.send(event); }
    });
    await page.send('Runtime.addBinding', { name: 'toApp' });
    await page.send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: dots, mobile: false });
    if (app.reducedMotion) {
      await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    }
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: BRIDGE });
    await page.send('Page.navigate', { url: `${server.base}/app/${file}` });
    return win;
  }
  const overlays = event => [0, 1].map(i => [`overlay-${i}`, event]);

  // Whether somebody is on any monitor (`inhabited` in src-tauri/src/overlay/mod.rs): each page that knows it otherwise hears of it.
  const inhabited = () => !app.hidden && app.cast.some(m => !app.failures.has(m.id));
  function tellInhabited(tell) {
    const now = inhabited();
    for (const [to, event] of overlays({ type: 'inhabited', inhabited: now })) {
      const win = app.windows[to];
      if (win?.ready && win.inhabited !== now) { win.inhabited = now; tell(to, event); }
    }
  }

  // ---------- what the commands do ----------
  function onScreen(id, on, tell, place = null) {
    const was = member(id);
    if (on) {
      if (!was) { put(id, 0); tell('overlay-0', { type: 'appear', id }); }
      else if (app.failures.delete(id)) tell(`overlay-${was.monitor}`, { type: 'appear', id });
    } else if (was) {
      app.cast.splice(app.cast.indexOf(was), 1);
      app.failures.delete(id);
      tell(`overlay-${was.monitor}`, { type: 'vanish', id });
    }
    tellInhabited(tell);
    const screen = { rev: ++app.rev, companions: ids() };
    tell('settings', { type: 'cast', ...screen });
    const list = kept.cast.filter(one => ids().includes(one) || (one !== id && !known(one)));
    if (on && !list.includes(id)) list.splice(place ?? list.length, 0, id);
    for (const one of ids()) if (!list.includes(one)) list.push(one);
    if (app.listFails || !saves) throw refused('list-not-saved', screen);
    kept.cast = list;
    return screen;
  }
  function saved(id, text, tell) {
    const before = kept.files.get(id), rev = changed(id);
    kept.files.set(id, text);
    if (!before || shown(before) !== shown(text)) {
      for (const [to, event] of overlays({ type: 'madeSaved', id, rev, text: shown(text) })) tell(to, event);
      if (app.failures.delete(id)) tell(`overlay-${member(id).monitor}`, { type: 'appear', id });
    }
    tell('settings', { type: 'madeSaved', id, rev, text });
  }
  // The mode that counts, with its number, and a change of it: saved, counted, and told to every page.
  const HALF_AN_HOUR = 30 * 60000;
  function modeNow() {
    const { mode = 'lively', until = null, back = null } = JSON.parse(kept.store.mode ?? '{}');
    return { mode, until, back, chosen: kept.store.mode !== undefined, rev: app.modeRev };
  }
  function changeMode(next, tell, gently = false) {
    const text = JSON.stringify(next);
    if (text !== kept.store.mode) {
      kept.store.mode = text;
      app.modeRev++;
      for (const to of ['overlay-0', 'overlay-1', 'settings']) tell(to, { type: 'mode', ...modeNow(), gently });
      const once = kept.store['weather.once'];
      if (once && JSON.parse(once).mode !== modeNow().mode) {
        delete kept.store['weather.once'];
        for (const to of ['overlay-0', 'overlay-1', 'settings']) tell(to, { type: 'stored', key: 'weather.once', value: '' });
      }
    }
    return modeNow();
  }
  const buildsOn = (id, on) => { if (now(id).rev !== on) throw refused('changed', now(id)); };
  const commands = {
    accessibility_state: () => app.config?.accessibility ?? null,   // (the settings window asks every second)
    ask_accessibility: ({ open }) => (open ? null : app.config?.dialog ?? null),
    desktop_pictures_state: () => app.config?.desktopPictures ?? null,
    ask_desktop_pictures: ({ open }) => { app.picturesAsked = [...app.picturesAsked ?? [], open]; return app.config?.desktopPictures ?? null; },
    // (Only the settings window hears of these.)
    draft_save: ({ id, text, on }, tell) => drafts.change(id, text, on, tell),
    draft_delete: ({ id, on, used, into, intoRev }, tell) => {
      if (used && into != null && (!kept.files.has(into) || now(into).rev !== intoRev)) throw refused('changed', drafts.now(id));
      drafts.there(id);
      return { ...drafts.change(id, null, on, tell, used), text: null };
    },
    draft_restore: ({ id, on }, tell) => drafts.restore(id, on, tell),
    draft_deleted: () => drafts.deleted(),
    made_deleted: () => deletedIn(deleted, kept.files, now),
    installed_apps: () => (kept.apps ?? []).map(({ icon, ...one }) => one),
    installed_app_icon({ id, size }) {
      const { icon } = kept.apps.find(one => one.id === id) ?? {};
      if (!icon) throw refused('not-found');
      return icon(size);
    },
    // (What is kept when it's asked for. The system's window is open for as long as app.gates.save_as_file waits.)
    save_as_file({ id }) {
      if (!kept.files.has(id)) throw refused('not-found', now(id));
      app.savedAs.push(kept.files.get(id));
      return 'saved';
    },
    made_save({ id, text, on }, tell) {
      buildsOn(id, on);
      saved(id, text, tell);
      return { id, rev: now(id).rev };
    },
    made_delete({ id, on }, tell) {
      buildsOn(id, on);
      if (!kept.files.has(id)) throw refused('not-found', now(id));
      deleted.set(id, kept.files.get(id));
      kept.files.delete(id);
      const rev = changed(id);
      if (kept.cast.includes(id)) places.set(id, kept.cast.indexOf(id)); else places.delete(id);
      try { onScreen(id, false, tell); } catch { /* the settings try again */ }
      for (const [to, event] of overlays({ type: 'madeRemoved', id, rev })) tell(to, event);
      tell('settings', { type: 'madeRemoved', id, rev });
      return { id, rev, text: null };
    },
    made_restore({ id, on }, tell) {
      buildsOn(id, on);
      if (kept.files.has(id) || !deleted.has(id)) throw refused('not-found', now(id));
      const text = deleted.get(id);
      deleted.delete(id);
      saved(id, text, tell);
      const back = now(id);
      if (places.has(id)) try { onScreen(id, true, tell, places.get(id)); } catch { throw refused('list-not-saved', back); }
      return back;
    },
    set_on_screen({ id, on }, tell) {
      if (!known(id)) throw refused('not-found');
      return onScreen(id, on, tell);
    },
    set_hidden({ on }, tell) {
      if (app.hidden === on) return;
      app.hidden = on;
      for (const [to, event] of overlays(on ? { type: 'pause' } : { type: 'resume', stretch: ++app.stretch })) tell(to, event);
      tellInhabited(tell);
      tell('settings', { type: 'paused', on });
    },
    set_mode({ mode }, tell) {
      if (!['ambient', 'relaxed', 'lively', 'wild'].includes(mode)) throw 'there is no such mode';
      const before = modeNow();
      if (mode !== 'wild') return changeMode({ mode }, tell);
      return before.mode === 'wild' ? before : changeMode({ mode, until: Date.now() + HALF_AN_HOUR, back: before.mode }, tell);
    },
    stay_in_wild({ on }, tell) {
      const { mode, back } = modeNow();
      if (mode !== 'wild') throw 'only Wild can stay';
      return changeMode({ mode, back, ...(!on && { until: Date.now() + HALF_AN_HOUR }) }, tell);
    },
    // All of it or nothing: compared, written, and only then it counts here and is told.
    change_modes({ of = null, was, now, rev = null }, tell, from) {
      if (from !== 'settings') throw `${from} is not the settings window`;
      for (const key of Object.keys(now)) if (!isOfModes(key) || !Object.hasOwn(was, key)) throw `${key}: refused`;
      const saved = { ...withoutModes(kept.store), ...app.savedModes.is }, answer = why => ({ ok: !why || why === 'readonly', why, ...app.savedModes });
      if ((rev !== null && rev !== app.savedModes.rev) || Object.entries(was).some(([key, text]) => (saved[key] ?? null) !== text)) return answer('conflict');
      if (Object.entries(now).every(([key, text]) => (saved[key] ?? null) === text)) return answer(null);
      if (app.refuses) return answer(app.refuses);
      const is = Object.fromEntries(Object.entries({ ...app.savedModes.is, ...now }).filter(([, text]) => text !== null));
      if (saves) {
        for (const key of Object.keys(modesOf(kept.store))) delete kept.store[key];
        Object.assign(kept.store, is);
      }
      app.savedModes = { is, rev: app.savedModes.rev + 1 };
      for (const to of ['overlay-0', 'overlay-1', 'settings']) tell(to, { type: 'modes', ...app.savedModes });
      const { mode, until, back } = modeNow();
      if (of === 'wild' && mode === 'wild' && until) changeMode({ mode, until: Date.now() + HALF_AN_HOUR, back }, tell);
      return answer(saves ? null : 'readonly');
    },
    snow_now(args, tell, from) {
      if (from !== 'settings') throw `${from} is not the settings window`;
      if (!Object.hasOwn(app.savedModes.is, 'modes.taken')) return false;
      const { mode } = modeNow(), started = Date.now(), { on } = JSON.parse(app.savedModes.is[`modes.${mode}`] ?? '{}');
      const writes = [['weather.started', String(started)]];
      if (!(on?.snow ?? mode !== 'ambient')) writes.unshift(['weather.once', JSON.stringify({ started, mode })]);
      for (const [key, value] of writes) {
        kept.store[key] = value;
        for (const to of ['overlay-0', 'overlay-1', 'settings']) tell(to, { type: 'stored', key, value });
      }
      return true;
    },
    set_start_with_windows: ({ on }) => (app.starts = on),
    check_for_updates: () => app.newer,
    // (Every page but the one that changed it hears of it.)
    store_set({ key, value }, tell, from) {
      if (key === 'mode' || key === 'weather.once' || isOfModes(key)) throw 'only the app changes this setting';
      kept.store[key] = value;
      for (const to of Object.keys(app.windows)) if (to !== from) tell(to, { type: 'stored', key, value });
    },
    settings_flush: () => app.settingsWrite,
    async settings_sent({ ticket, stay }) {
      if (app.closing === null && !stay && ticket === app.tickets) app.stayed = false;
      if (app.closing !== ticket) return null;
      app.closing = null;
      if (stay && !app.stayed) {
        const held = app.quits ? 'quit' : 'closing';
        Object.assign(app, { stayed: true, quits: false });
        return held;
      }
      await gone();
      return null;
    },
  };
  // Everyone is hidden, or shown again, from the tray.
  app.hide = on => commands.set_hidden({ on }, (to, event) => app.windows[to]?.send(event));
  // The mode is chosen in the tray, or Wild's half an hour is over.
  const tellAll = (to, event) => app.windows[to]?.send(event);
  app.chooseMode = mode => commands.set_mode({ mode }, tellAll);
  // Something saved for the modes as if the settings window had asked for it.
  app.changeModes = what => commands.change_modes(what, tellAll, 'settings');
  app.wildIsOver = () => changeMode({ mode: modeNow().back }, tellAll, true);
  // Changed by somebody else than the settings window. What that hears comes back, to be sent when the test likes.
  app.elsewhere = (id, text) => {
    const events = [];
    saved(id, text, (to, event) => { if (to === 'settings') events.push(event); else app.windows[to]?.send(event); });
    return events;
  };
  let closed = null;                         // tells who waits for the window to go
  async function gone() {
    const settings = app.windows.settings;
    Object.assign(app, { stayed: false, closing: null });
    await settings?.close();
    closed?.();
  }

  // ---------- the settings window ----------
  // (`page`: with what stands behind its name in the address.)
  app.openSettings = async ({ wait = true, page = 'settings.html' } = {}) => {
    const win = await open('settings', page, async (self, command, args, tell) => {
      if (command === 'settings_attach') {
        self.ready = true;
        const config = { page: ++app.settingsPages, version: '0.9.0', store: withoutModes(kept.store), savedModes: app.savedModes, cast: ids(), made: listing(text => text), madeProblems: problems, drafts: drafts.listing(), draftProblems: [],
          failed: [...app.failures].map(([id, what]) => ({ id, ...what })), savesSettings: saves, newerSettings, settingsKeptAside,
          settingsWrite: app.settingsWrite, paused: app.hidden, startWithWindows: app.starts,
          clickOpensByDefault: ['bit'], overFullScreenDefault: null, fineScreen: app.pixels.some(n => n >= 2), places: false, noInside: [], dock: true, accessibility: null, desktopPictures: null, show: null, reveal: null, debug: true, ...(modes && { mode: modeNow() }), ...app.config };
        app.attached?.(self.label);
        return config;
      }
      return commands[command]?.(args, tell, self.label) ?? null;
    });
    if (wait) await win.until('!!window.__companions', 'the menu is there');
    return win;
  };
  // The window is asked to close, or with `quits` the app to quit. Resolves to whether it went: true, or false when its page kept it.
  // (limit: how long its page has for an answer, in ms. The app gives it three seconds; so close to the page's own time a busy computer would be too late. patience: how long the page itself waits, if not as in the app.)
  app.closeSettings = async ({ quits = false } = {}) => {
    const ticket = app.closing = ++app.tickets, went = new Promise(resolve => { closed = () => resolve(true); });
    app.quits = quits;
    app.windows.settings.send({ type: 'closing', ticket, wait: app.patience ?? (quits ? 1500 : 700) });
    const limit = sleep(app.limit ?? (quits ? 3000 : 2200)).then(async () => { if (app.closing === ticket) { app.timeWasUp = true; await gone(); } });
    const stays = (async () => { while (app.closing === ticket) await sleep(10); await sleep(50); return app.windows.settings ? false : went; })();
    const result = await Promise.race([went, stays]);
    limit.catch(() => {});
    return result;
  };

  // ---------- the overlays ----------
  // Whose page says the notice about flashing light (`says_notice` in src-tauri/src/overlay/mod.rs): the one that has it for as long
  // as somebody is there, else the first with somebody. The app looks once a second whether that is another one now, and whether somebody
  // is on any monitor: app.look() does.
  let noticeAt = null;
  const saysNotice = () => {
    if (!notice || kept.store['desktop.flashingTold'] || app.hidden) return null;
    const able = [0, 1].filter(i => app.windows[`overlay-${i}`]?.ready && app.cast.some(m => m.monitor === i));
    return able.includes(noticeAt) ? noticeAt : able[0] ?? null;
  };
  app.look = () => {
    const at = saysNotice();
    if (at !== noticeAt && at !== null) app.windows[`overlay-${at}`].send({ type: 'firstStart', hint: null, notice, offer: null, revisions: null });
    noticeAt = at;
    tellInhabited(tellAll);
  };
  app.openOverlay = async i => {
    const label = `overlay-${i}`;
    const win = await open(label, 'overlay.html', async (self, command, args, tell) => {
      if (command === 'attach') {
        self.ready = true;
        const floor = { x1: 0, x2: SIZE.width, y: SIZE.height - 40, z: 9, weight: 0.4 };
        self.number = ++app.pages;
        self.inhabited = inhabited();
        const config = { label, page: self.number, stretch: app.stretch, companions: app.cast.filter(m => m.monitor === i).map(m => m.id), inhabited: self.inhabited, ...SIZE, halvesCanvas: true, world: { viewport: { ...SIZE, dpr: app.pixels[i] }, floor, surfaces: [], occluders: [] },
          made: listing(shown), clickOpensByDefault: ['bit'],
          ...(i === 0 && { hint: kept.store['desktop.hinted'] ? null : hint, offer: app.offerShown ? null : app.offer }), notice: saysNotice() === i ? notice : null,
          debug: { log: true, freeze: frozen }, store: withoutModes(kept.store), savedModes: app.savedModes, power: 'mains', paused: app.hidden, ...(modes && { mode: modeNow() }) };
        if (config.notice) noticeAt = i;
        app.attached?.(label);
        return config;
      }
      if (command === 'first_start') {
        if (!self.ready || args.page !== self.number) return false;
        if (args.kind === 'flashing' ? !args.shown && saysNotice() !== i : i !== 0) {
          if (args.kind === 'flashing' && noticeAt === i) noticeAt = null;
          return false;
        }
        if (args.kind === 'hint' && hint && !kept.store['desktop.hinted']) {
          if (args.shown) kept.store['desktop.hinted'] = '1';
          return true;
        }
        if (args.kind === 'flashing' && notice && !kept.store['desktop.flashingTold']) {
          if (args.shown) kept.store['desktop.flashingTold'] = '1';
          return true;
        }
        if (args.kind === 'accessibility' && app.offer && !app.offerShown) {
          if (args.shown) app.offerShown = true;
          return true;
        }
        return false;
      }
      if (command === 'shown') app.logged.push({ overlay: label, kind: 'shown', t: performance.now(), ticket: args.ticket, played: args.played, reason: args.reason ?? null });
      const m = member(args.id);
      if (command === 'failed' && m?.monitor === i) {
        app.failures.set(args.id, { text: args.text, last: args.last });
        app.windows.settings?.send({ type: 'failed', ...args });
      }
      // (Nothing comes of an answer to another question than the one that is open.)
      if (command === 'wandered' && m?.monitor === i && m.question === args.question && args.page === self.number) {
        m.question = null;
        if (args.gone) {
          m.monitor = 1 - i;
          tell(`overlay-${m.monitor}`, { type: 'arrive', id: args.id, side: i ? 'right' : 'left', at: 0.5 });
        }
      }
      return commands[command]?.(args, tell, self.label) ?? null;
    }, app.pixels[i]);
    await win.until('!!window.__companions && __companions.runtime.inspect.cast.every(c => c.bbox)', 'the overlay runs');
    return win;
  };
  // One that is on screen plays a Show me now. The app's own lines about it are in the log too.
  app.showMe = (id, key) => {
    const overlay = `overlay-${member(id).monitor}`, ticket = ++app.shows;
    app.logged.push({ overlay, kind: 'show_me', t: performance.now(), id, key, with: null, ticket });
    app.windows[overlay].send({ type: 'showMe', ticket, id, key, with: null, elsewhere: ids().filter(one => member(one).monitor !== member(id).monitor) });
  };
  // Asks one to go over to the other monitor, `room`: to make room.
  app.wander = (id, room = false) => {
    const m = member(id);
    m.question = ++app.questions;
    app.windows[`overlay-${m.monitor}`].send({ type: 'wander', id, side: m.monitor ? 'left' : 'right', question: m.question, room });
  };
  app.where = async () => Promise.all([0, 1].map(i => app.windows[`overlay-${i}`].evaluate(`__companions.runtime.inspect.cast.map(c => c.design.id)`)));
  app.close = async () => { for (const win of Object.values(app.windows)) await win.close(); };
  return app;
}
