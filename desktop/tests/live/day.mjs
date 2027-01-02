// A person's day with the app in quick motion, for the long run (long.mjs): what happens in it (dayOf: made from a seed,
// so the same seed is the same day) and the playing of it on the running app (liveDay). The app, the windows and the
// clock are handed in, so tests/live-long.test.mjs plays whole days on a made-up desktop.
//
// A day is rounds of ten minutes. Each begins with less than four minutes in which a lot happens: windows that open,
// move, change their size, are covered, minimized and closed, the settings window with two companions taking the place
// of two others for a while and a Show me, a pause, Show mes, and two dozen windows that come and go quickly. The rest of
// the round is quiet: one window, the same companions, no settings window. That window has a text that is scrolled all the
// time, as each line of it is a place of its own for the companions, and a new one after every scroll. All rounds have
// the same things in them, in another order and at other places, and everything is there once in the first one, which
// isn't compared. So one quiet stretch is as good as the other, and what is different in the later ones came with the
// time.
import { LEVELS } from '../../app/pacing.js';
import { byRates } from './processes.mjs';
import { dayCast } from './cast.mjs';
import { driving } from './driving.mjs';
import { companionIn } from './log.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND;
export const ROUND = 10 * MINUTE;
// (After a busy part that took longer: a slow computer.)
const LEAST_QUIET = 5 * MINUTE;

// Random numbers from a seed (mulberry32).
export function seeded(seed) {
  let a = seed;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The frame of a window in the middle of the work area ({ x, y, width, height }), with room around it on all sides.
export const deskOf = work => ({ x: Math.round(work.x + work.width * 0.3), y: Math.round(work.y + work.height * 0.42), width: Math.round(work.width * 0.4), height: Math.round(work.height * 0.33) });
// What the app's settings hold at the start of a run: what it asks once has been asked.
// (activity: a computer that asks for less motion, as GitHub's Macs do, would have them all stand still. weather: with no choice it
// would snow now and then by itself.)
export const SETTINGS = { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en', activity: 'normal', weather: 'off' };
// A day on which it snows again and again.
export const SNOWY = { ...SETTINGS, 'weather.often': 'often', weather: 'snow' };

// ---------- the text ----------
// Every fourth line is longer than those around it, so that there is room for a companion at its end, and how long they
// are changes from line to line, so that after a scroll all of them are others.
const LINES = 60, SCROLL = 10 * SECOND;
export function textOf(random) {
  const letters = n => Array.from({ length: n }, (_, i) => (i % 6 === 5 ? ' ' : 'abdeghiklmnoprstu'[Math.floor(random() * 17)])).join('').trim();
  return Array.from({ length: LINES }, (_, i) => letters(i % 4 === 3 ? 22 + Math.floor(random() * 12) : 4 + Math.floor(random() * 10)));
}
// The line that comes to the top at the nth scroll: each of the first forty in turn, never one near the one before.
export const lineAt = nth => (nth * 7) % 40;

// ---------- the day ----------
// `work`: the part of the screen windows have ({ x, y, width, height }). Returns { cast, desk, text, rounds }: cast.mjs
// dayCast(), the frame of the window that is there all day, the lines of its text, and for each round its blocks,
// [{ name, steps }]. A step is { do, ..., wait }: `wait` ms pass after it.
export function dayOf({ seed, rounds, designs, work }) {
  const random = seeded(seed), cast = dayCast(designs, random);
  const between = (lo, hi) => Math.round(lo + random() * (hi - lo)), wait = (lo, hi) => between(lo * SECOND, hi * SECOND);
  const one = list => list[Math.floor(random() * list.length)];
  const shuffled = list => { const left = [...list], out = []; while (left.length) out.push(...left.splice(Math.floor(random() * left.length), 1)); return out; };

  // A window somewhere in the work area, with room above it for whoever wants to stand there.
  const size = () => ({ width: between(work.width * 0.25, work.width * 0.5), height: between(work.height * 0.2, work.height * 0.45) });
  const somewhere = ({ width, height } = size()) => ({ x: between(work.x, work.x + work.width - width), y: between(work.y + work.height * 0.15, work.y + work.height - height), width, height });
  const over = ({ x, y, width, height }, by = 20) => {
    const l = Math.max(work.x, x - by), t = Math.max(work.y, y - by);
    return { x: l, y: t, width: Math.min(work.x + work.width, x + width + by) - l, height: Math.min(work.y + work.height, y + height + by) - t };
  };

  function windows() {
    const a = somewhere(), b = somewhere(), moved = somewhere(a);
    // (What each of these needs doesn't change with their order, but where `a` is when it is covered.)
    const middle = shuffled(['drag', 'size', 'cover', 'minimize', 'go', 'go']);
    let at = a;
    return [{ do: 'open', window: 'a', frame: a, wait: wait(4, 8) }, { do: 'open', window: 'b', frame: b, wait: wait(4, 8) },
      ...middle.flatMap(what => {
        switch (what) {
          case 'drag': at = moved; return [{ do: 'drag', window: 'a', from: a, to: moved, ms: wait(1, 3), wait: wait(3, 6) }];
          case 'size': return [{ do: 'place', window: 'b', frame: { ...b, width: Math.round(b.width * (0.6 + random() * 0.3)), height: Math.round(b.height * (0.6 + random() * 0.3)) }, wait: wait(3, 6) }];
          case 'cover': return [{ do: 'open', window: 'c', frame: over(at), wait: wait(4, 8) }, { do: 'close', window: 'c', wait: wait(3, 6) }];
          case 'minimize': return [{ do: 'minimize', window: 'b', wait: wait(4, 8) }, { do: 'restore', window: 'b', wait: wait(3, 6) }];
          default: return [{ do: 'go', id: one(cast.walkers), window: one(['a', 'b']), wait: wait(4, 8) }];
        }
      }),
      { do: 'close', window: 'a', wait: wait(2, 4) }, { do: 'close', window: 'b', wait: wait(4, 6) }];
  }
  function settings() {
    const { regulars, visitors } = cast, [first, second] = shuffled(regulars), without = (...ids) => regulars.filter(id => !ids.includes(id));
    const way = one(cast.ways.filter(w => w.id !== first));
    return [{ do: 'openSettings', wait: wait(3, 5) },
      { do: 'cast', ids: [...without(first), visitors[0]], wait: wait(5, 10) },
      ...(way ? [{ do: 'showMe', ...way, fromSettings: true, wait: wait(10, 15) }] : []),
      { do: 'cast', ids: [...without(first, second), ...visitors], wait: wait(5, 10) },
      { do: 'cast', ids: regulars, wait: wait(3, 5) },
      { do: 'closeSettings', wait: wait(4, 6) }];
  }
  const pause = () => [{ do: 'pause', wait: wait(10, 25) }, { do: 'resume', wait: wait(3, 6) }];
  const showMe = () => [1, 2].flatMap(() => (cast.ways.length ? [{ do: 'showMe', ...one(cast.ways), wait: wait(12, 16) }] : []));

  // As when somebody goes through a folder of files: six windows open, and close in another order, four times.
  const files = () => [1, 2, 3, 4].flatMap(() => {
    const names = ['d', 'e', 'f', 'g', 'h', 'i'];
    return [...names.map(window => ({ do: 'open', window, frame: somewhere(), wait: wait(0.6, 1) })), ...shuffled(names).map(window => ({ do: 'close', window, wait: wait(0.4, 0.7) }))];
  });

  const BLOCKS = { windows, settings, pause, 'Show me': showMe, files };
  return { cast, desk: deskOf(work), text: textOf(random), rounds: Array.from({ length: rounds }, () => shuffled(Object.keys(BLOCKS)).map(name => ({ name, steps: BLOCKS[name]() }))) };
}

// ---------- playing it ----------
class Gone extends Error {}

// day: dayOf(); startApp(options) → app.mjs startApp(); windows: windows.mjs openHelper(); clock { now(), sleep(ms) };
// settings: what the app starts with; computer(): how busy the whole computer was since it was asked last, in percent; tell(text): what goes on.
// Returns { samples, stretches, expected, problems, entries, text, rates, broke }:
//   samples    one before the first round, then one a minute, and two in each pause: { t, round, quiet, paused, processes (processes.mjs), frames: { drawn, still, ms }, on: { id: surface }, computer }
//   stretches  the quiet parts: { round, from, to, ids: who had to be there }
//   expected   who had to be on the screen, [{ t, ids }], each from its time on
//   problems   what the app didn't do, [{ t, what }]
//   entries    the app's log
//   text       the window with the text, by its name in the app's world, and when it was scrolled: { window, scrolled: [t] }
//   rates      how fast the processor counted its cycles, before the first sample and after each round: [{ at, ... windows.mjs rate() }]
//   broke      why the day ended early through no fault of the app's, or null
// All times are ms since the app started.
export async function liveDay({ day, startApp, windows, clock, settings: starts = SETTINGS, computer = () => null, tell = () => {} }) {
  const { now, sleep } = clock, { regulars } = day.cast;
  const samples = [], stretches = [], problems = [], expected = [], open = new Map(), text = { window: null, scrolled: [] }, rates = [];
  const started = now(), time = () => now() - started, minutes = (t = time()) => Math.round(t / MINUTE);
  const app = startApp({ settings: starts, env: { COMPANIONS_DEBUG_COMPANIONS: regulars.join() } });
  const { until, ask, openSettings, closeSettings, byHand, quit } = driving({ clock, running: () => app });
  const { log } = app;
  let round = 0, quiet = false, paused = false, due = 0, broke = null;

  // ---------- what the log says ----------
  // The last line of each overlay about where everyone is.
  const lines = new Map();
  let read = 0;
  function look() {
    for (const end = log.read(); read < end; read++) { const e = log.entries[read]; if (e.kind === 'where') lines.set(e.overlay, e); }
    if (app.exit) throw new Gone(`the app is gone (${app.exit.why})`);
    return [...lines.values()];
  }
  const isThere = id => look().some(line => companionIn(line, id));
  const isOpen = () => { log.read(); const e = log.last('panel', x => x.window || x.closed); return Boolean(e && !e.closed); };
  const isPaused = () => { log.read(); return Boolean(log.last('paused')?.paused); };

  // ---------- the samples ----------
  let counted = 0;
  function sample() {
    const t = time(), on = Object.fromEntries(look().flatMap(line => line.companions.map(c => [c.id, c.on])));
    const drawn = log.since(counted).filter(e => e.kind === 'frames'), sum = of => drawn.reduce((all, e) => all + of(e), 0);
    let processes;
    try { processes = app.processes({ closely: true }); } catch (e) {
      // (Once it has worked, one that fails is left out.)
      if (!samples.length) throw e;
      tell(`after ${minutes()} min no sample: ${e.message}`);
      return;
    }
    if (!samples.length && processes.some(p => p.memory === null)) throw new Error('the system does not say how much memory the app has');
    counted = log.entries.length;
    samples.push({ t, round, quiet, paused, processes, on, computer: computer(),
      frames: { drawn: sum(e => LEVELS.reduce((n, level) => n + (e[level] ?? 0), 0)), still: sum(e => e.still), ms: sum(e => e.ms) } });
  }
  // ---------- the text ----------
  let next = Infinity, top = 0, stuck = 0;
  async function scroll() {
    const line = lineAt(text.scrolled.length + 1), before = top;
    top = await windows.scroll(open.get('desk'), line);
    text.scrolled.push(time());
    stuck = top === before ? stuck + 1 : 0;
    if (stuck > 2) throw new Error("the text in the test's own window does not scroll");
    while (next <= time()) next += SCROLL;
  }

  async function rate() {
    const is = await windows.rate();
    if (is) rates.push({ at: time(), ...is });
  }

  // Lets `ms` pass, scrolls the text and takes the samples that are due.
  async function rest(ms) {
    for (const end = now() + ms; ;) {
      look();
      if (time() >= due) { sample(); while (due <= time()) due += MINUTE; }
      if (time() >= next) await scroll();
      if (now() >= end) return;
      await sleep(Math.max(0, Math.min(end - now(), due - time(), next - time(), 2 * SECOND)));
    }
  }

  // ---------- the steps ----------
  const must = ids => expected.push({ t: log.entries.at(-1)?.t ?? 0, ids });
  const switchPause = on => ask(on ? 'Pause' : 'Resume', { do: 'pause' }, from => log.find(e => e.kind === 'paused' && e.paused === on, from), 10 * SECOND);
  const WINDOWS = {
    async open({ window, frame }) { open.set(window, await windows.open(frame)); },
    async drag({ window, from, to, ms }) {
      const steps = 12, part = (a, b, i) => Math.round(a + (b - a) * i / steps);
      for (let i = 1; i <= steps; i++) {
        await windows.place(open.get(window), { ...to, x: part(from.x, to.x, i), y: part(from.y, to.y, i) });
        await sleep(ms / steps);
      }
    },
    async place({ window, frame }) { await windows.place(open.get(window), frame); },
    async minimize({ window }) { await windows.minimize(open.get(window)); },
    async restore({ window }) { await windows.restore(open.get(window)); },
    async close({ window }) { await windows.close(open.get(window)); open.delete(window); },
  };
  const APP = {
    // (Whether it finds a place there is its own matter: it may have no room.)
    async go({ id, window }) { app.command({ do: 'go', id, to: open.get(window).key }); },
    async showMe({ id, key, fromSettings }) { app.command({ do: 'showMe', id, key, ...(fromSettings && { fromSettings }) }); },
    async openSettings() { await openSettings(); },
    // Switches off and on in the open settings window whoever is there and shouldn't be, or the other way round.
    async cast({ ids }) {
      // (Whoever isn't on the screen stands in Add companions, and the list has the others.)
      const press = on => byHand({ do: 'press', on }), there = expected.at(-1).ids;
      for (const id of there.filter(x => !ids.includes(x))) {
        must(expected.at(-1).ids.filter(x => x !== id));
        if (isThere(id)) await press(`onscreen:${id}`);
        await until(`${id} is switched off`, () => (isThere(id) ? 'it is still there' : null), 20 * SECOND);
      }
      for (const id of ids.filter(x => !there.includes(x))) {
        if (!isThere(id)) for (const on of ['add', `put:${id}`]) await press(on);
        await until(`${id} is switched on`, () => (isThere(id) ? null : 'it is not there'), 30 * SECOND);
        must([...expected.at(-1).ids, id]);
      }
    },
    async closeSettings() { await closeSettings(); },
    // What it uses meanwhile is between a sample when it has come to rest and one at the end.
    async pause() { await switchPause(true); await rest(3 * SECOND); paused = true; sample(); },
    async resume() { if (paused) sample(); paused = false; await switchPause(false); },
  };
  // What the app doesn't do is a problem of its, and the rest of that block is left out.
  async function trying(what, doing) {
    try { return await doing(); } catch (e) {
      if (e instanceof Gone || app.exit) throw e;
      problems.push({ t: time(), what: `${what}: ${e.message}` });
      tell(`after ${minutes()} min, ${what}: ${e.message}`);
      return null;
    }
  }
  async function play({ name, steps }) {
    // (`open` and the others in WINDOWS are the test's own windows: when those fail, the test is over.)
    for (const step of steps) {
      if (WINDOWS[step.do]) await WINDOWS[step.do](step);
      else if (await trying(name, async () => { await APP[step.do](step); return true; }) === null) break;
      await rest(step.wait);
    }
  }
  // Everything as it has to be in a quiet stretch, whatever went wrong before.
  async function putRight() {
    for (const window of [...open.keys()]) if (window !== 'desk') await WINDOWS.close({ window });
    if (isPaused()) await trying('Resume', APP.resume);
    if (isOpen()) await trying('closing the settings window', APP.closeSettings);
  }

  try {
    await until('the app starts', () => (log.last('started') ? null : 'no overlay page reported that it started'), 90 * SECOND);
    for (const id of regulars) await until(`${id} appears`, () => (isThere(id) ? null : 'it is not there'), 30 * SECOND);
    must(regulars);
    await WINDOWS.open({ window: 'desk', frame: day.desk });
    text.window = open.get('desk').key;
    await windows.write(open.get('desk'), day.text);
    next = time() + SCROLL;
    await rate();
    await rest(3 * SECOND);                                      // (with the first sample: no settings window was open yet)
    for (const blocks of day.rounds) {
      const ends = started + ++round * ROUND;
      quiet = false;
      for (const block of blocks) await play(block);
      await putRight();
      const from = time();
      quiet = true;
      await rest(Math.max(ends - now(), LEAST_QUIET));
      stretches.push({ round, from, to: time(), ids: expected.at(-1).ids });
      await rate();
      const { processes } = samples.at(-1);
      tell(`after ${minutes()} min: ${processes.length} processes with ${Math.round(processes.reduce((sum, p) => sum + p.memory, 0) / 1e6)} MB`);
    }
    const held = await quit().catch(e => e.message);
    if (held) problems.push({ t: time(), what: `quitting: ${held}` });
  } catch (e) {
    log.read();
    if (app.exit || e instanceof Gone) problems.push({ t: time(), what: e.message });
    else broke = `after ${minutes()} min: ${e.message}`;
  } finally {
    await windows.closeAll();
    await app.end();
  }
  byRates(samples.map(({ t, processes }) => ({ at: t, processes })), rates);
  return { samples, stretches, expected, problems, entries: log.entries, text, rates, broke };
}
