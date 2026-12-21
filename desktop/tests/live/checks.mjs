// The live test's checks: what the companions have to do on a desktop, judged from the app's debug log
// (log.mjs). The app, the windows, the pictures and the clock are handed in (run.mjs has the real ones),
// so tests/live-checks.test.mjs runs all of it on a made-up desktop with things going wrong.
//
// A check passes, fails, or was "not tested": what it needs didn't come about here (the window never
// went full screen), so it says nothing about the app. That is counted and shown, never as a pass.
//
// Nothing the log said before a check asked for something counts as its result: `mark` is where the
// lines begin that do.
import { absent, companionIn, declined, notOn, notOnScreen, notResting, notShown, offScreenSpells, settled, showMeResult, toPage, topsOf } from './log.mjs';

export const PARTS = ['start', 'windows', 'screen', 'travel', 'life', 'rest'];
export class NotTested extends Error {}

// The ways through the air (of those there are): a companion has to leave the ground, and one that
// has nowhere to go up to has to say so.
const RISES = new Set(['jetpack', 'parachute']);
const ROOM = 60;   // free above a window for anyone at the size they start with, in page pixels

// env:
//   system        'macOS' or 'Windows'
//   cast          cast.mjs castOf()
//   windows       windows.mjs openHelper(), and `screen` what it says about the screen
//   startApp      (part, { settings, env }) → app.mjs startApp()
//   picture       (part, name) takes one of a failed check; tryPicture({ window, body, id }) → what it shows
//   clock         { now(), sleep(ms) }
//   cpuLimit      percent of one processor core at rest
//   only          the parts to run (all)
//   result, note  told about each result and note as they come
// Returns { results: [{ part, name, status: 'pass' | 'FAIL' | 'not tested', detail, seconds }], notes }.
export async function liveTest({ system, cast, windows, screen, startApp, picture, tryPicture, clock, cpuLimit, only = PARTS, result = () => {}, note: tell = () => {} }) {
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
  let app = null, part = '', mark = 0, testsScreenEdges = [];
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

  // One part: the app started afresh, its checks, and at the end a clean quit, a log without errors,
  // everyone still there, and nobody drawn off the screen for long. `expected`: who has to be on screen.
  async function run(name, expected, options, checks) {
    if (!only.includes(name)) return;
    part = name; mark = 0; testsScreenEdges = [];
    app = startApp(name, options);
    const started = await check('the app starts, and everyone appears wholly on the screen', async () => {
      const line = () => app.log.last('started', e => overlay() && e.overlay === label());
      await until('the app started', () => (line() ? null : 'no overlay page reported that it started'), 60000);
      const missing = expected.filter(id => !line().companions.includes(id));
      if (missing.length) throw new Error(`asked for ${expected.join(', ')}, but ${missing.join(', ')} did not come (only ${line().companions.join(', ') || 'nobody'})`);
      for (const id of expected) await until(`${id} appears`, () => notOnScreen(here(id), where()), 15000);
      const { width, height } = where();
      return `${expected.join(', ')} on ${width} x ${height}`;
    });
    try { if (started) await checks(); } finally {
      await windows.closeAll();
      app.log.read();
      const gone = absent(app.log.entries, expected);
      await check('it quits cleanly', async () => {
        if (app.exit) throw new Error(`it was gone already (${app.exit.why})`);
        app.command({ do: 'quit' });
        for (const end = now() + 15000; !app.exit && now() < end;) await sleep(50);
        app.log.read();
        if (!app.exit) throw new Error('it still ran 15 s after Quit');
        if (app.exit.code !== 0) throw new Error(`it ended with ${app.exit.why}`);
        if (!app.log.last('quit')) throw new Error('its log has no "quit" line');
      });
      await app.end();
      await check('its log has no errors', async () => {
        const errors = app.log.entries.filter(e => e.kind === 'error');
        if (errors.length) throw new Error(`${errors.length} errors, the first: ${String(errors[0].message).split('\n').slice(0, 3).join(' | ')}`);
      });
      if (started) await check('everyone was there to the end, and nobody drawn off the screen for more than a moment', async () => {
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

    // The app says itself which window its settings are (`{"kind":"panel","window":"win:2a"}`).
    let own = null;
    await check('the settings window opens', async () => {
      const { from, entry } = await ask('the settings window opens', { do: 'openSettings' }, at => app.log.find(e => e.kind === 'panel' && e.window, at), 20000);
      own = entry.window;
      await until('its page comes up', () => (app.log.find(e => e.kind === 'panel' && e.cast, from) ? null : 'it has not'), 30000);
      return own;
    });
    await check('probe: a page of the app in a frame of the settings window works', async () => {
      const said = () => app.log.since().filter(e => e.kind === 'probe');
      await until('the probe', () => (said().some(e => e.step === 'done') ? null : `it said ${JSON.stringify(said())}`), 40000);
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
