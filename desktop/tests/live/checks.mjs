// The live test's checks: what the companions have to do on a desktop, judged from the app's debug log
// (log.mjs). The app, the windows, the pictures and the clock are handed in (run.mjs has the real ones),
// so tests/live-checks.test.mjs runs all of it on a made-up desktop with things going wrong.
//
// A check passes, fails, or was "not tested": what it needs didn't come about here (the window never
// went full screen), so it says nothing about the app. That is counted and shown, never as a pass.
//
// Nothing the log said before a check asked for something counts as its result: `mark` is where the
// lines begin that do.
import { STRINGS } from '../../../ui/strings.js';
import { absent, companionIn, declined, notAsMade, notOn, notOnScreen, notResting, notShown, notStill, offScreenSpells, savedAfter, settled, showMeResult, toPage, topsOf } from './log.mjs';

export const PARTS = ['start', 'made', 'windows', 'screen', 'travel', 'life', 'rest'];
export class NotTested extends Error {}

// The ways through the air (of those there are): a companion has to leave the ground, and one that
// has nowhere to go up to has to say so.
const RISES = new Set(['jetpack', 'parachute']);
const ROOM = 60;   // free above a window for anyone at the size they start with, in page pixels

// env:
//   system        'macOS' or 'Windows'
//   cast          cast.mjs castOf()
//   skin          cast.mjs writeSkin(): a player skin's file, and the name and looks of its companion
//   windows       windows.mjs openHelper(), and `screen` what it says about the screen
//   startApp      (part, { settings, env, start }) → app.mjs startApp()
//   picture       (part, name) takes one of a failed check; tryPicture({ window, body, id }) → what it shows
//   clock         { now(), sleep(ms) }
//   cpuLimit      percent of one processor core at rest
//   only          the parts to run (all)
//   result, note  told about each result and note as they come
// Returns { results: [{ part, name, status: 'pass' | 'FAIL' | 'not tested', detail, seconds }], notes }.
export async function liveTest({ system, cast, skin, windows, screen, startApp, picture, tryPicture, clock, cpuLimit, only = PARTS, result = () => {}, note: tell = () => {} }) {
  const { sleep, now } = clock, { players: PLAYERS, ways: WAYS, four: FOUR } = cast, [ONE, TWO] = PLAYERS;
  // At Still they stay where they are until a test sends them somewhere or their place goes away.
  const QUIET = { 'desktop.hinted': '1', 'desktop.axOffered': '1', language: 'en' };
  const STILL = { ...QUIET, ...Object.fromEntries(PLAYERS.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) };

  // ---------- results ----------
  const results = [], notes = [];
  const note = text => { notes.push(text); tell(text); };
  async function check(name, fn) {
    const from = now(), r = { part, name, status: 'pass', detail: '', seconds: 0 };
    try { r.detail = String(await fn() || ''); } catch (e) { r.status = e instanceof NotTested ? 'not tested' : 'FAIL'; r.detail = e.message; }
    r.seconds = Math.round((now() - from) / 100) / 10;
    results.push(r);
    result(r);
    if (r.status === 'FAIL') picture(part, name);
    return r.status === 'pass';
  }

  // ---------- the running app ----------
  let app = null, part = '', mark = 0, testsScreenEdges = [], askedToQuit = false;
  const overlay = () => app.log.last('overlay', e => e.primary);
  const label = () => overlay()?.overlay;
  const where = () => app.log.last('where', e => e.overlay === label(), mark);
  const world = () => app.log.last('world', e => e.overlay === label())?.world;
  const here = id => companionIn(where(), id);
  // The primary overlay's place and the desktop units in one of its page's pixels.
  const page = () => ({ bounds: overlay().bounds, unit: app.log.last('page', e => e.overlay === label() && e.config)?.config.unit ?? 1 });

  // Waits until `problem()` returns null; throws `what` and the last problem after `ms`.
  async function until(what, problem, ms) {
    const end = now() + ms;
    for (;;) {
      app.log.read();
      const p = problem();
      if (!p) return;
      if (app.exit) throw new Error(`${what}: the app is gone (${app.exit.why})`);
      if (now() > end) throw new Error(`${what}: after ${Math.round(ms / 1000)} s ${p}`);
      await sleep(50);
    }
  }
  // Has the app do something and waits for the line that answers it: `find(from)` looks for it from
  // that place in the log on. Only what the log says after the answer counts from then on.
  async function ask(what, command, find, ms) {
    const from = app.log.read();
    app.command(command);
    const refused = () => { const e = app.log.find(x => x.kind === 'command' && x.error, from)?.entry; return e ? `: ${e.error}` : ''; };
    await until(what, () => (find(from) ? null : `the app did not answer${refused()}`), ms);
    const answer = find(from);
    mark = answer.at + 1;
    return { ...answer, from };
  }
  // Sends a companion to `to` (a window's key, or 'floor') and waits until it rests there. (It picks
  // its way by chance, and the longest take over 20 s on a busy computer.)
  async function go(id, to, ms = 60000) {
    const what = `${id} was sent to ${to}`;
    const { entry } = await ask(what, { do: 'go', id, to }, from => app.log.find(e => e.kind === 'go' && e.id === id && e.to === to, from), 5000);
    if (!entry.found) throw new Error(`${what} but finds no place there that shows and has room`);
    await until(what, () => notResting(here(id), where()) || (to === 'floor' ? (here(id).on === 'floor' ? null : `it is on ${here(id).on}`) : notOn(here(id), to)), ms);
  }
  const home = async id => { const c = here(id); if (!settled(c) || c.on !== 'floor') await go(id, 'floor'); };
  // Asks for a Show me and waits until the app says it's over and the companion rests again. The app
  // numbers each one: only the answer to this one counts.
  async function show(id, key, { fromSettings = false } = {}) {
    const start = here(id);
    const { from } = await ask(`Show me ${key} (${id})`, { do: 'showMe', id, key, ...(fromSettings ? { fromSettings } : {}) },
      at => { const r = showMeResult(app.log.since(at), id, key); return r.answered ? { at: at + r.answeredAt } : null; }, 60000);
    await until(`${id} after Show me ${key}`, () => notResting(here(id), where()), 30000);
    return showMeResult(app.log.since(from), id, key, start);
  }

  // The settings window opens, as from the tray. The app says itself which window it is
  // (`{"kind":"panel","window":"win:2a"}`).
  async function openSettings(opened = () => {}) {
    const { from, entry } = await ask('the settings window opens', { do: 'openSettings' }, at => app.log.find(e => e.kind === 'panel' && e.window, at), 20000);
    opened(entry.window);
    await until('its page comes up', () => (app.log.find(e => e.kind === 'panel' && e.cast, from) ? null : 'it has not'), 30000);
    return entry.window;
  }
  // Has a person's hand do something in the settings window (app/by-hand.js), and returns what its page says about it.
  // A control that isn't there yet gets a few seconds to come, as a person would wait to see it.
  async function byHand(command) {
    const what = `the settings window: ${command.do} ${command.on ?? command.into ?? ''}`.trim(), end = now() + 5000;
    for (;;) {
      const { entry } = await ask(what, command, from => app.log.find(e => e.kind === 'settings_did' && e.does === command.do, from), 20000);
      if (entry.done) return entry;
      if (!entry.why.startsWith('there is no ') || now() > end) throw new Error(`${what}: ${entry.why}`);
      await sleep(200);
    }
  }
  // Quits, and waits until the app has ended as it should.
  async function quit() {
    if (app.exit) throw new Error(`it was gone already (${app.exit.why})`);
    askedToQuit = true;
    app.command({ do: 'quit' });
    for (const end = now() + 15000; !app.exit && now() < end;) await sleep(50);
    app.log.read();
    if (!app.exit) throw new Error('it still ran 15 s after Quit');
    if (app.exit.code !== 0) throw new Error(`it ended with ${app.exit.why}`);
    if (!app.log.last('quit')) throw new Error('its log has no "quit" line');
  }

  // One part: the app started afresh, its checks, and at the end a clean quit, a log without errors,
  // everyone still there, and nobody drawn off the screen for long. `expected`: who has to be on screen;
  // `checks` may return who has to be there at the end instead. `options.start`: 2 when the app starts for
  // the second time, with what it left the first time.
  async function run(name, expected, options, checks) {
    if (!only.includes(name)) return;
    part = name; mark = 0; testsScreenEdges = []; askedToQuit = false;
    app = startApp(name, options);
    const nth = options.start > 1 ? ` (start ${options.start})` : '';
    const started = await check(`the app starts, and everyone appears wholly on the screen${nth}`, async () => {
      const line = () => app.log.last('started', e => overlay() && e.overlay === label());
      await until('the app started', () => (line() ? null : 'no overlay page reported that it started'), 60000);
      const missing = expected.filter(id => !line().companions.includes(id));
      if (missing.length) throw new Error(`asked for ${expected.join(', ')}, but ${missing.join(', ')} did not come (only ${line().companions.join(', ') || 'nobody'})`);
      for (const id of expected) await until(`${id} appears`, () => notOnScreen(here(id), where()), 15000);
      const { width, height } = where();
      return `${expected.join(', ')} on ${width} x ${height}`;
    });
    let atEnd = expected;
    try { if (started) atEnd = await checks() ?? expected; } finally {
      await windows.closeAll();
      app.log.read();
      const gone = absent(app.log.entries, atEnd);
      if (!askedToQuit) await check(`it quits cleanly${nth}`, quit);
      await app.end();
      await check(`its log has no errors${nth}`, async () => {
        const errors = app.log.entries.filter(e => e.kind === 'error');
        if (errors.length) throw new Error(`${errors.length} errors, the first: ${String(errors[0].message).split('\n').slice(0, 3).join(' | ')}`);
      });
      if (started) await check(`everyone was there to the end, and nobody drawn off the screen for more than a moment${nth}`, async () => {
        if (gone.length) throw new Error(`${gone.join(', ')} went missing`);
        const spells = offScreenSpells(app.log.entries).filter(s => !testsScreenEdges.some(([a, b]) => s.from < b && s.to > a));
        if (spells.length) throw new Error(spells.slice(0, 4).map(s => `${s.id} for ${((s.to - s.from) / 1000).toFixed(1)} s, up to ${s.outside} px, ${s.resting ? `resting on ${s.on}` : 'on its way'}`).join('; '));
      });
    }
  }

  // ---------- the test's own windows ----------
  const { work } = screen, u = Math.round;
  // In the middle of the screen, with room above for anyone and far above the floor.
  const MIDDLE = { x: u(work.x + work.width * 0.3), y: u(work.y + work.height * 0.42), width: u(Math.min(640, work.width * 0.45)), height: u(work.height * 0.33) };
  // Whether the world has that window's top edge where the window is. Null when it has.
  function seesNot(w) {
    const tops = topsOf(world(), w.key), at = toPage(w.frame, page());
    if (!tops.length) return `the window (${w.key}) is not in it, only ${(world()?.surfaces ?? []).map(s => s.id).join(', ') || 'no surface at all'}`;
    const top = tops[0];
    if (Math.abs(top.y - at.t) > 2 || top.x1 < at.l - 2 || tops.at(-1).x2 > at.r + 2) return `its edge there is at y ${top.y} from ${top.x1} to ${tops.at(-1).x2}, the window at y ${at.t} from ${at.l} to ${at.r}`;
    return null;
  }
  const inWorld = key => world()?.occluders.find(o => o.id === key);
  const openMiddle = async () => {
    const w = await windows.open(MIDDLE);
    await until("the app's world has the test's window", () => seesNot(w), 5000);
    return w;
  };
  // Whoever stood on `key`, which just closed, falls and lands on something that is there.
  async function fall(ids, key) {
    for (const id of ids) {
      await until(`${id} notices`, () => (!where() ? 'the log says nothing new' : here(id)?.owner !== key ? null : `it still stands on ${here(id).on}, which is gone`), 5000);
      await until(`${id} lands`, () => notResting(here(id), where()), 15000);
    }
  }

  // ---------- the first start ----------
  await run('start', ['bit'], {}, async () => {
    await check('Bit says once how to find the settings', async () => {
      await until('the hint', () => (app.log.last('hint') ? null : 'nobody has said it'), 20000);
      return app.log.last('hint').text;
    });
  });

  // ---------- a companion somebody makes ----------
  // Four starts, each with what the one before left: only the first gets settings, and who is on screen is what the
  // app saved. A file dropped on the settings window here is the page's own drop event with a file in it, so it
  // shows everything from there on, not that the web view hands the page a file from the system.
  const alone = { env: { COMPANIONS_DEBUG_APPS: '0' } }, renamed = { ...skin, name: 'Ada' }, again = { ...skin, name: 'Mila' };
  const PAUSED = STRINGS[system === 'macOS' ? 'pausedMac' : 'pausedWindows'];
  let mine = null, kept = false, named = skin, deleted = false;   // named: as it is kept by now
  const files = () => app.made();
  // Whether the folder has its file and no other, with the name and looks of `as`. Null when it has, else what is wrong.
  function notKept(as) {
    const there = files();
    if (there.length !== 1 || there[0].id !== mine) return `the folder has ${there.map(f => f.id).join(', ') || 'no companion'}, not just ${mine}`;
    const problem = notAsMade(there[0], as);
    return problem && `in its file ${problem}`;
  }
  // It rests on the screen as `as` says, and is kept so.
  const isThere = async (what, as) => {
    await until(what, () => notResting(here(mine), where()) || notAsMade(here(mine), as), 60000);
    const problem = notKept(as);
    if (problem) throw new Error(`${what}: ${problem}`);
    return `${as.name} (${mine}) on ${here(mine).on}`;
  };
  const isGone = () => (absent(app.log.entries, [mine]).length ? null : 'it is still on the screen');
  const gone = async what => {
    await until(what, isGone, 10000);
    if (files().length) throw new Error(`${what}: the folder still has ${files().map(f => f.id).join(', ')}`);
  };
  const saysPaused = async () => (await byHand({ do: 'look' })).notices.includes(PAUSED);

  await run('made', ['bit'], { ...alone, settings: { ...QUIET, 'companion.bit': JSON.stringify({ activity: 'still' }) }, start: 1 }, async () => {
    if (!await check('a skin file dropped on the settings window becomes a companion, saved and on its page there', async () => {
      await openSettings();
      const from = app.log.read();
      await byHand({ do: 'drop', file: skin.file });
      const saved = () => app.log.find(e => e.kind === 'made' && e.event === 'saved', from);
      await until('it is saved', () => (saved() ? null : 'the app saved no companion'), 20000);
      mine = saved().entry.id;
      const problem = notKept(skin);
      if (problem) throw new Error(problem);
      for (const end = now() + 10000; ; await sleep(250)) {
        const { title } = await byHand({ do: 'look' });
        if (title === skin.name) break;
        if (now() > end) throw new Error(`the settings window shows ${title}, not ${skin.name}`);
      }
      return `${skin.name} (${mine})`;
    })) return;
    kept = await check('it comes on the screen, whole, and stands somewhere, drawn like its file', () => isThere('it was dropped', skin));
    return kept ? ['bit', mine] : ['bit'];
  });

  if (kept) await run('made', ['bit', mine], { ...alone, start: 2 }, async () => {
    await check('after a restart the same companion is there, with its name, its looks and its file', () => isThere('the app started again', skin));
    await check('a new name is saved within a second when the settings window closes while it is typed', async () => {
      await openSettings();
      await byHand({ do: 'press', on: `roster:${mine}` });
      const from = app.log.read();
      app.command({ do: 'type', into: 'made:name', text: renamed.name }, { do: 'closeSettings' });
      await until('the settings window closes', () => (app.log.find(e => e.kind === 'panel' && e.closed, from) ? null : 'it is still open'), 10000);
      const typed = () => app.log.find(e => e.kind === 'settings_did' && e.does === 'type', from)?.entry;
      await until('the name is typed', () => (typed() ? null : "the window's page did not answer"), 5000);
      if (!typed().done) throw new Error(`the name was not typed: ${typed().why}`);
      const ms = () => savedAfter(app.log.since(from), 'type', mine);
      await until('the new name', () => (ms() === null ? 'nothing was saved' : null), 5000);
      const problem = notKept(renamed);
      if (problem) throw new Error(problem);
      named = renamed;
      if (ms() > 1000) throw new Error(`it took ${ms()} ms`);
      await until('the companion on the screen', () => notAsMade(here(mine), renamed), 10000);
      return `${ms()} ms`;
    });
    await check('a name that is still being typed when the app quits is saved', async () => {
      await openSettings();
      await byHand({ do: 'press', on: `roster:${mine}` });
      await byHand({ do: 'type', into: 'made:name', text: again.name });
      if (!notKept(again)) throw new Error('it was saved before Quit already');
      try { await quit(); } finally { if (!notKept(again)) named = again; }   // (saved, however the app ended)
      const problem = notKept(again);
      if (problem) throw new Error(problem);
    });
  });

  if (kept) await run('made', ['bit', mine], { ...alone, start: 3 }, async () => {
    await check('after another start it has its new name', () => {
      if (named === skin) throw new NotTested('it was not renamed');
      return isThere('the app started again', named);
    });
    const as = named;
    let stopped = null;   // where it was when everyone stopped
    const resume = () => ask('Resume', { do: 'pause' }, from => app.log.find(e => e.kind === 'paused' && !e.paused, from), 5000);
    await check('Pause stops everyone where they are, and the open settings window says so', async () => {
      await openSettings();
      if (await saysPaused()) throw new Error('the settings window says so before');
      // (On its way somewhere, so that stopping shows. Asked again when it was there already.)
      for (let times = 1; !stopped; times++) {
        app.command({ do: 'showMe', id: mine, key: 'far' });
        await until('it was sent somewhere', () => (here(mine)?.moving ? null : 'it never set off'), 60000);
        await ask('Pause', { do: 'pause' }, from => app.log.find(e => e.kind === 'paused' && e.paused, from), 5000);
        await until('Pause', () => (where()?.paused ? null : 'the overlay is not paused'), 5000);
        if (here(mine)?.moving) stopped = here(mine);
        else {
          await resume();
          if (times === 5) throw new NotTested('it was never on its way when everyone stopped');
        }
      }
      const from = app.log.entries.indexOf(where()), lines = () => app.log.since(from).filter(e => e.kind === 'where' && e.overlay === label());
      if (!await saysPaused()) throw new Error('the settings window does not say that everyone is paused');
      await sleep(4000);
      // (The page of a hidden overlay may be let to say something only now and then.)
      await until('while everyone is paused', () => (lines().length < 3 ? 'the log stopped saying where anyone is' : null), 30000);
      const problem = notStill(lines(), ['bit', mine]);
      if (problem) throw new Error(problem);
      return `${as.name} on its way at ${stopped.x},${stopped.y}`;
    });
    await check('Resume lets them go on, and the settings window says nothing more', async () => {
      if (!stopped) throw new NotTested('nobody was stopped on the way');
      await resume();
      await until('it goes on', () => (where()?.paused ? 'the overlay is still paused' : notResting(here(mine), where())), 60000);
      const { x, y, on } = here(mine), far = Math.round(Math.hypot(x - stopped.x, y - stopped.y));
      if (await saysPaused()) throw new Error('the settings window still says that everyone is paused');
      return `${far} px further, on ${on}`;
    });
    const remove = async () => {
      await byHand({ do: 'press', on: `roster:${mine}` });
      await byHand({ do: 'press', on: 'made:delete' });
      await gone('it was deleted');
    };
    deleted = await check('deleted in the settings window, it is gone from the screen and from the folder', remove);
    if (!deleted) return ['bit'];
    const back = await check('Undo brings it back as it was', async () => {
      await byHand({ do: 'press', on: `undo:${mine}` });
      return isThere('it was brought back', as);
    });
    if (back) deleted = await check('deleted again, it is gone again', remove);
    else deleted = !files().length;
    return ['bit'];
  });

  if (kept) await run('made', ['bit'], { ...alone, start: 4 }, async () => {
    await check('a deleted companion is not back after a restart', async () => {
      if (!deleted) throw new NotTested('it was not deleted');
      await gone('the app started again');
    });
    await check('a change made just before Quit is saved, with the settings window open, and the app ends', async () => {
      await openSettings();
      await byHand({ do: 'press', on: 'roster:bit' });
      const from = app.log.read(), size = 1, sizeIn = () => JSON.parse(app.settings()['companion.bit'] ?? '{}').size;
      await byHand({ do: 'press', on: `size:${size}` });
      // (An overlay heard of it, so the app has it. It writes its file half a second later.)
      const told = () => app.log.find(e => e.kind === 'host' && e.event === 'stored' && e.key === 'companion.bit', from)?.entry;
      await until('its new size', () => (told() ? null : 'the companions never heard of it'), 5000);
      const before = sizeIn() === size;
      await quit();
      if (sizeIn() !== size) throw new Error(`the file has the size ${sizeIn()}, not ${size}`);
      return before ? 'it was in the file before Quit already' : `Quit ${Math.round(app.log.last('quit').t - told().t)} ms after the change, which was not in the file yet`;
    });
  });

  // ---------- ordinary windows, and the app's own ----------
  const both = { settings: STILL, env: { COMPANIONS_DEBUG_COMPANIONS: PLAYERS.join(), COMPANIONS_DEBUG_APPS: '0' } };
  await run('windows', PLAYERS, both, async () => {
    let w;
    if (!await check("the app sees an ordinary window's top edge", async () => { w = await openMiddle(); return `${w.key} at y ${w.frame.y}`; })) return;
    const stood = await check('a companion gets onto the top of an ordinary window', () => go(ONE, w.key));
    await check('when the window moves, the companion goes with it', async () => {
      if (!stood) throw new NotTested('nobody got onto the window');
      const before = here(ONE), { unit } = page(), old = w.frame;
      mark = app.log.read();
      await windows.place(w, { ...old, x: old.x + 80, y: old.y - 40 });
      const dx = (w.frame.x - old.x) / unit, dy = (w.frame.y - old.y) / unit;
      await until('the window moved', () => seesNot(w) || notOn(here(ONE), w.key)
        || (Math.abs(here(ONE).x - before.x - dx) > 3 ? `it is at x ${here(ONE).x}, not ${before.x + dx}` : null)
        || (Math.abs(here(ONE).y - before.y - dy) > 3 ? `it is at y ${here(ONE).y}, not ${before.y + dy}` : null), 5000);
    });
    // (Asked again when it chose another place there is: it picks among them by chance.)
    await check("from the floor, a companion finds the test's window by itself", async () => {
      const chosen = [];
      for (let times = 1; times <= 6; times++) {
        for (const id of PLAYERS) await home(id);
        await show(TWO, 'far');
        if (!notOn(here(TWO), w.key)) return times > 1 ? `the ${times}th time` : '';
        chosen.push(here(TWO)?.on ?? 'nothing');
      }
      throw new Error(`${TWO} was asked ${chosen.length} times to go somewhere, and went to ${chosen.join(', ')}`);
    });
    await check('when the window closes, whoever stood on it falls and lands on the screen', async () => {
      if (!stood) throw new NotTested('nobody got onto the window');
      if (notOn(here(ONE), w.key)) await go(ONE, w.key);
      const on = PLAYERS.filter(id => here(id)?.owner === w.key);
      mark = app.log.read();
      await windows.close(w);
      await until('the window closes', () => (inWorld(w.key) ? "it is still in the app's world" : null), 5000);
      await fall(on, w.key);
      return on.join(', ');
    });
    await windows.closeAll();

    let own = null;
    await check('the settings window opens', () => openSettings(window => { own = window; }));
    await check('probe: a page of the app in a frame of the settings window works', async () => {
      const said = () => app.log.since().filter(e => e.kind === 'probe').map(({ kind, overlay, qpc, agent, ...rest }) => rest);
      await until('the probe', () => (said().some(e => e.step === 'done') ? null : `it said ${JSON.stringify(said())}`), 70000);
      if (!said().findLast(e => e.step === 'done').all) throw new Error(JSON.stringify(said()));
      return JSON.stringify(said());
    });
    const onSettings = await check('a companion can stand on the settings window', async () => {
      if (!own) throw new NotTested('it did not open');
      await until('the settings window is open', () => (inWorld(own) ? null : `it (${own}) is not in the companions' world, so nobody can stand on it`), 5000);
      const { bounds, unit } = page(), room = inWorld(own).t - (work.y - bounds.top) / unit;
      if (room < ROOM) throw new NotTested(`this screen is too small: there are only ${u(room)} px above the window`);
      await go(ONE, own);
    });
    await check('Show me in the settings window makes a companion travel', async () => {
      if (!own) throw new NotTested('it did not open');
      const { id, key } = WAYS.findLast(way => way.id === TWO && !RISES.has(way.key)) ?? WAYS.at(-1);
      const from = app.log.read(), r = await show(id, key, { fromSettings: true }), problem = notShown(r);
      if (problem) throw new Error(`${key} (${id}): ${problem}`);
      // The window's own page asked for it, and got the answer its row shows.
      const told = () => app.log.find(e => e.kind === 'settings_shown' && e.id === id && e.key === key, from)?.entry;
      await until(`${key} (${id}) from the settings window`, () => (!told() ? "the window's page never got an answer" : told().played ? null : 'the page was told that it did not play'), 5000);
      return `${key} (${id}): ${r.far} px far`;
    });
    await check('when the settings window closes, whoever stood on it falls and lands on the screen', async () => {
      if (!own) throw new NotTested('it did not open');
      if (onSettings && notOn(here(ONE), own)) await go(ONE, own);
      const on = PLAYERS.filter(id => here(id)?.owner === own);
      await ask('the settings window closes', { do: 'closeSettings' }, at => app.log.find(e => e.kind === 'panel' && e.closed, at), 5000);
      await until('the settings window closed', () => (inWorld(own) ? "it is still in the app's world" : null), 5000);
      if (!onSettings || !on.length) throw new NotTested('it closes, but nobody stood on it');
      await fall(on, own);
      return on.join(', ');
    });
  });

  // ---------- the screen's edges ----------
  await run('screen', PLAYERS, both, async () => {
    // From the log's line `from` on, everyone rests with the whole body on the screen, and it stays
    // so. `hides`: the overlay may also be hidden and paused, when nobody shows (full screen on Windows).
    const wholly = async (what, from, { ms = 15000, hides = false } = {}) => {
      mark = from;
      const paused = () => hides && where()?.paused;
      const problems = w => PLAYERS.map(id => [id, notResting(companionIn(w, id), w)]).filter(([, p]) => p).map(([id, p]) => `${id}: ${p}`).join('; ');
      const problem = () => {
        if (!where()) return 'the log says nothing new about where anyone is';
        if (paused()) return null;
        return where().paused ? 'the overlay is paused, though it should show' : problems(where()) || null;
      };
      await until(what, problem, ms);
      const start = app.log.read();
      await sleep(4000);
      app.log.read();
      const lines = app.log.since(start).filter(e => e.kind === 'where' && e.overlay === label());
      if (!paused() && lines.length < 2) throw new Error(`${what}: the log stopped saying where anyone is`);
      for (const line of lines) for (const id of PLAYERS) {
        const c = companionIn(line, id), off = !(hides && line.paused) && (!c || settled(c)) && notOnScreen(c, line);
        if (off) throw new Error(`${what}: ${id}: ${off}`);
      }
      await until(`${what}, and stays so`, problem, 5000);
      return where().paused ? 'the overlay is hidden and paused' : PLAYERS.map(id => `${id} on ${here(id).on}`).join(', ');
    };
    // The world has the window (its top edge may rightly be left out: nobody fits on it).
    const there = w => until("the app's world has the window", () => (inWorld(w.key) ? null : `${w.key} is not in it`), 5000);
    // (These say themselves what is off the screen. The picture is of the screen with the window.)
    const checkEdges = (name, fn) => check(name, async () => {
      const from = app.log.last('where').t;
      try { return await fn(); } catch (e) { if (!(e instanceof NotTested)) picture(part, name); throw e; } finally {
        mark = app.log.read();
        await windows.closeAll();
        await sleep(3000);
        app.log.read();
        testsScreenEdges.push([from, app.log.last('where').t]);
      }
    });
    await checkEdges('nobody stands on a window with its top too close to the top of the screen', async () => {
      // Less room above it than a companion is tall (Bit is 39 at the size it starts with).
      const w = await windows.open({ ...MIDDLE, y: Math.max(30, work.y) });
      await there(w);
      const what = `${ONE} was sent to a window with its top at y ${w.frame.y}`;
      const { at } = await ask(what, { do: 'go', id: ONE, to: w.key }, from => app.log.find(e => e.kind === 'go' && e.to === w.key, from), 5000);
      await sleep(500);
      return `top at y ${w.frame.y}: ${await wholly(what, at + 1)}`;
    });
    await checkEdges('with a window over the whole screen, every body stays wholly on the screen', async () => {
      // Below a menu bar as tall as on a Mac with a camera notch (33 points).
      const w = await windows.open({ x: 0, y: 33, width: screen.width, height: screen.height - 33 });
      await there(w);
      const from = app.log.read();
      for (const id of PLAYERS) app.command({ do: 'showMe', id, key: 'far' });
      for (const id of PLAYERS) await until(`${id} was asked to go somewhere`, () => (showMeResult(app.log.since(from), id, 'far').answered ? null : 'the app did not answer'), 60000);
      return `top at y ${w.frame.y}: ${await wholly(`everyone went somewhere, with a window from y ${w.frame.y} down`, app.log.read(), { ms: 20000 })}`;
    });
    await checkEdges('when the window someone stands on goes full screen, every body stays wholly on the screen', async () => {
      const w = await openMiddle();
      await go(ONE, w.key);
      const from = app.log.read(), answer = await windows.fullScreen(w);
      if (!answer.full) throw new NotTested(`the test's window did not go full screen: ${answer.why ?? 'the system refused'}`);
      const seen = () => app.log.find(e => e.kind === 'fullscreen' && e.overlay === label() && e.on, from);
      await until('a window went full screen', () => (seen() ? null : 'the app has not noticed'), 10000);
      const how = await wholly('a window went full screen', seen().at + 1, { hides: system === 'Windows' });
      await windows.fullScreen(w).catch(e => note(`the test's window did not leave full screen: ${e.message}`));
      return `${JSON.stringify(answer.frame)}: ${how}`;
    });
  });

  // ---------- Show me for every general way to travel ----------
  await run('travel', PLAYERS, both, async () => {
    // (Everyone on the floor first, so nobody is in the other's way up on the window.) `room`: there is
    // certainly room for every way, so the app has no reason to decline.
    const every = async (name, { room }) => {
      for (const { id, key } of WAYS) await check(`Show me ${key} (${id}), ${name}`, async () => {
        for (const who of PLAYERS) await home(who);
        const r = await show(id, key);
        if (!room && declined(r)) throw new NotTested('the app says there is no room for it on this screen');
        const problem = notShown(r, { rise: RISES.has(key) ? 15 : 0 });
        if (problem) throw new Error(problem);
        return `${r.far} px far, ${r.rise} px up`;
      });
    };
    // (Windows that are open already would be somewhere to go: the note says so.)
    const others = (world()?.surfaces ?? []).filter(s => s.kind === 'edge' && s.ownerId?.startsWith('win:')).map(s => s.id);
    if (others.length) note(`there are edges of other windows on this screen, so "nothing but the floor" isn't quite so: ${others.join(', ')}`);
    await every('nothing but the floor to stand on', { room: false });
    if (!await check('a window opens', async () => { await openMiddle(); })) return;
    await every('with a window', { room: true });
  });

  // ---------- a life of their own ----------
  await run('life', FOUR, { settings: { ...QUIET, activity: 'lively' }, env: { COMPANIONS_DEBUG_COMPANIONS: FOUR.join() } }, async () => {
    await check("left alone, a companion gets onto the test's window by itself", async () => {
      const w = await openMiddle(), on = () => FOUR.filter(id => !notOn(here(id), w.key));
      mark = app.log.read();
      await until('companions with a life of their own', () => (on().length ? null
        : `nobody is on ${w.key}: ${FOUR.map(id => `${id} on ${here(id)?.on ?? 'its way'}`).join(', ')}`), 180000);
      return on().join(', ');
    });
  });

  // ---------- resting ----------
  await run('rest', PLAYERS, both, async () => {
    // (The log costs some of it too: a line a second for everyone.)
    await check(`resting, it uses less than ${cpuLimit} % of a processor core`, async () => {
      await sleep(8000);
      const before = app.cpuSeconds(), from = now();
      await sleep(20000);
      const used = (app.cpuSeconds() - before) / ((now() - from) / 1000) * 100;
      if (used > cpuLimit) throw new Error(`${used.toFixed(1)} % over 20 s`);
      return `${used.toFixed(1)} % over 20 s`;
    });
    // Last, because a question about recording the screen would cover what the checks look at.
    try {
      const w = await openMiddle();
      await go(ONE, w.key);
      const { bounds, unit } = page(), { l, t, r, b } = here(ONE).body;
      note(`pictures of the screen: ${tryPicture({ window: w, id: ONE, body: { l: bounds.left + l * unit, t: bounds.top + t * unit, r: bounds.left + r * unit, b: bounds.top + b * unit } })}`);
    } catch (e) { note(`pictures of the screen: not tried (${e.message})`); }
  });
  return { results, notes };
}
