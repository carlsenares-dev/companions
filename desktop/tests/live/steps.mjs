// The app with more and more companions, for the run that measures it (many.mjs): started anew for each number of them,
// it lives for some minutes while nobody does anything, and then for one while the pointer moves about and a window is
// dragged around. What is noted meanwhile is turned into numbers by lag.mjs. The app, the windows and the clock are
// handed in, so tests/live-many.test.mjs plays all of it on a made-up desktop.
//
// All of it is also done once without the app, for what the computer and the test's own window do by themselves.
import { mix } from './cast.mjs';
import { deskOf, SETTINGS } from './day.mjs';
import { driving } from './driving.mjs';
import { absent } from './log.mjs';
import { byRates } from './processes.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND;
export const TIMES = {
  arrive: 2 * MINUTE,    // until everybody has to be there
  settle: 20 * SECOND,   // from then on, until it counts
  life: 3,               // so many times a minute with nobody at the computer, with a sample before and after each
  busy: 30 * SECOND,     // the pointer alone, and then as long with a window
  move: 33,              // from one move to the next
};
// Two versions of the app on one computer (pairs.mjs has the numbers): with each number of companions both live twice, in
// these turns, so that a computer that gets faster or slower meanwhile favors neither. Each start is shorter than with one
// version, so that all of it stays under two hours with the build.
export const TURNS = ['before', 'after', 'after', 'before'], IN_TURNS = { ...TIMES, life: 2, busy: 20 * SECOND };

// Everybody at rest: nobody is at the computer, so all of them nap, and between two naps they do as little as can be chosen.
// `after`: from the last input until it counts, as a nap begins 45 s after it.
export const AT_REST = { flags: 'log,measure', settings: { activity: 'background' }, after: 75 * SECOND };

// '1,5,20,50,all' as numbers, smallest first, for as many companions as there are.
export function countsOf(list, all) {
  const counts = list.map(v => (v === 'all' ? all : /^[1-9]\d{0,4}$/.test(v) ? Math.min(Number(v), all) : NaN));
  if (counts.some(Number.isNaN)) throw new Error(`--steps ${list.join()}: it takes numbers of companions from 1, and "all", with commas between them.`);
  return [...new Set(counts)].sort((a, b) => a - b);
}

// ---------- the ways of the pointer and the window ----------
const swing = (ms, seconds) => Math.sin(ms / 1000 / seconds * 2 * Math.PI);
// The pointer comes by everywhere in the work area, about as fast as a hand that looks for something.
export const pointerAt = (work, ms) => ({ x: Math.round(work.x + work.width * (0.5 + 0.48 * swing(ms, 7))), y: Math.round(work.y + work.height * (0.5 + 0.48 * swing(ms, 5))) });
// The window's corner, from its place (`desk`) around and back to it every twelve seconds.
export const windowAt = (work, desk, ms) => ({ x: Math.round(desk.x + work.width * 0.25 * swing(ms, 6)), y: Math.round(desk.y + work.height * 0.2 * swing(ms, 4)) });

// ---------- a start of the app that is measured ----------
// What this run and the one with snow (snow.mjs) have in common. startApp(options) → app.mjs startApp(); windows:
// windows.mjs openHelper(); work: the work area; clock { now(), sleep(ms) }; computer(): how busy the whole computer was
// since it was asked last, in percent; compositor(): processes.mjs compositorNow(). Returns
//   steps             what was noted of each start, as live() makes them
//   desk()            the test's own window, once open() has opened it at its place
//   part(doing)       notes what goes on while `doing(noted)` does something; quiet(): while nobody does anything for a minute
//   composed()        a sample of the system's compositor alone
//   rate()            measures how fast the processor counts its cycles: before and after everything that is compared (live() does
//                     it too), as the samples between two such times go by those
//   rates             what it was, [{ at: when, ... windows.mjs rate() }]; ended(): all samples have their processor time by them
//   live(own, how, doing)  see there
//   drive             driving.mjs, for the app that runs now
export function measuring({ startApp, windows, work, clock, computer = () => null, compositor, times }) {
  const { now, sleep } = clock, steps = [], place = deskOf(work), rates = [], taken = [];
  let desk = null, app = null;
  const drive = driving({ clock, running: () => app }), { until, quit } = drive;
  const itStarts = () => until('the app starts', () => (app.log.last('started') ? null : 'no overlay page reported that it started'), 90 * SECOND);

  const taking = processes => { taken.push({ at: now(), processes }); return processes; };
  async function rate() {
    const is = await windows.rate();
    if (is) rates.push({ at: now(), ...is });
  }
  function composed() {
    const t = now();
    try { return { t, processes: taking([compositor()]) }; } catch (e) { return { why: e.message.split('\n')[0] }; }
  }
  async function part(doing) {
    const noted = {};
    computer();
    const begun = now();
    await windows.watch(desk);
    await doing(noted);
    return { ...await windows.watched(), ms: now() - begun, computer: computer(), ...noted };
  }
  const quiet = () => part(() => sleep(MINUTE));
  // The window at its place, and the pointer in the middle of it, where nobody stands. Without open() there is none, and the pointer stays where it is.
  async function putBack() {
    if (!desk) return;
    await windows.place(desk, place);
    await windows.warp({ x: Math.round(place.x + place.width / 2), y: Math.round(place.y + place.height / 2) });
  }
  async function open() { desk = await windows.open(place); await putBack(); await rate(); }
  // Started and quit once before anything counts: the system takes its time over a program it has never seen.
  async function once(how) {
    app = startApp(how);
    try { await itStarts(); await quit(); } finally { await app.end(); }
  }

  // Starts the app with `how` ({ step: its name, ids, settings, flags, env }), waits until everybody is there and has settled, has
  // `doing(step, { sample, time, log, alive, app })` done, and quits. time() is how old the app is, in ms; alive() throws when it is gone. The step is { ...own, ids, began, missing, problems, entries }:
  //   began          when it was started, on the system's clock (windows.mjs)
  //   missing        who never came
  //   problems       what the app didn't do, [{ t, what }], ms since it was started
  //   entries        its log
  // sample() is { t, processes (processes.mjs), compositor }, the last one of its own, { t, processes }, with only the
  // system's compositor in it, or { why } it couldn't be read. What is no fault of the app's is thrown.
  async function live(own, { ids, settings = SETTINGS, flags = 'log,awake,measure', env = {}, ...how }, doing) {
    await putBack();
    await sleep(5 * SECOND);       // (the processes of the one before have ended by then)
    await rate();
    const began = await windows.clock(), started = now(), time = () => now() - started;
    app = startApp({ settings, flags, env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), ...env }, ...how });
    const { log } = app, step = { ...own, ids, began, missing: [], problems: [], entries: log.entries };
    steps.push(step);
    const alive = () => { log.read(); if (app.exit) throw new Error(`the app is gone (${app.exit.why})`); };
    const sample = () => {
      alive();
      const t = time(), processes = taking(app.processes({ closely: true }));
      if (processes.some(p => p.memory === null)) throw new Error('the system does not say how much memory the app has');
      return { t, processes, compositor: composed() };
    };
    try {
      await itStarts();
      const comeIn = now() + times.arrive;
      await until('its page times the frames', () => (log.last('timing') ? null : 'its log has none of them. Is it from before COMPANIONS_DEBUG=measure?'), 60 * SECOND);
      while (!log.last('everyone') && now() < comeIn) { alive(); await sleep(250); }
      if (!log.last('everyone')) {
        step.missing = absent(log.entries, ids);
        step.problems.push({ t: time(), what: step.missing.length ? `${step.missing.join(', ')} never came` : `not everybody was drawn within ${times.arrive / 1000} s` });
      }
      await sleep(times.settle);
      await doing(step, { sample, time, log, alive, app });
      await sleep(2.5 * SECOND);   // (what the page noted last is in the log then)
      const held = await quit().catch(e => e.message);
      if (held) step.problems.push({ t: time(), what: `quitting: ${held}` });
    } catch (e) {
      log.read();
      if (!app.exit) throw e;
      step.problems.push({ t: time(), what: e.message.includes('is gone') ? e.message : `the app is gone (${app.exit.why}); ${e.message}` });
    } finally {
      await app.end();
      await rate();
    }
    return step;
  }
  return { steps, place, desk: () => desk, open, once, part, quiet, composed, live, drive, rate, rates, ended: () => byRates(taken, rates) };
}

// ---------- playing it ----------
// ids: everybody's, of whom cast.mjs mix() takes some; counts: countsOf(); tell(text): what goes on; turns: TURNS for two
// versions, or null; resting: whether all of them are at rest (AT_REST) until the pointer moves, and not awake; the rest as measuring() takes it, and startApp gets { step: how many, or stepName(), version, ... }.
// Returns { desk, zero, steps, resting, rates, broke }:
//   desk    the name of the test's window in the app's world
//   zero    { life, busy, samples } without the app; its samples have only the compositor. Null with two versions, which
//           are compared with each other
//   steps   { count, version, turn, life, busy, samples: { life, busy }, ... live()'s } for each number (version and turn, from
//           1, only with two versions):
//     life, busy     what was noted in each part of them: { from, to, late (windows.mjs watched()), ms, computer, pointer, moves },
//                    the last two [[when, x, y]]: each move of the pointer, and of the window's corner
//     samples        before and after each part of life, and before and after busy
//   rates   measuring()'s
//   broke   why it ended early through no fault of the app's, or null
export const stepName = ({ count, version, turn }) => (version ? `${count}-${turn}-${version}` : count);
// The same in words.
export const inWords = ({ count, version, turn }) => (version ? `with ${count}, ${version} (turn ${turn})` : `with ${count}`);
export async function liveSteps({ ids: everybody, counts, tell = () => {}, turns = null, resting = false, times = turns ? IN_TURNS : TIMES, ...given }) {
  const { windows, work, clock: { now, sleep } } = given, run = measuring({ ...given, times }), { steps, place, part, quiet, composed } = run;
  let zero = null, broke = null;

  // `move(ms)` every so often for as long, or as soon as the one before is done.
  async function moves(move) {
    const begun = now();
    for (let next = begun; now() - begun < times.busy;) {
      await move(now() - begun);
      next = Math.max(next + times.move, now());
      await sleep(next - now());
    }
  }
  const point = async ({ pointer }, { x, y }) => { pointer.push([await windows.warp({ x, y }), x, y]); };
  const pointing = () => part(noted => { noted.pointer = []; return moves(ms => point(noted, pointerAt(work, ms))); });
  const dragging = () => part(noted => {
    Object.assign(noted, { pointer: [], moves: [] });
    return moves(async ms => {
      const to = windowAt(work, place, ms);
      await point(noted, { x: Math.round(to.x + place.width / 2), y: to.y + 10 });   // (by the middle of its title bar)
      noted.moves.push([await windows.drag(run.desk(), to), to.x, to.y]);
    });
  });

  async function play(which) {
    const { problems } = await run.live({ ...which, life: [], busy: [], samples: { life: [], busy: [] } }, { step: stepName(which), version: which.version, ids: mix(everybody, which.count),
      ...(resting && { flags: AT_REST.flags, settings: { ...SETTINGS, ...AT_REST.settings } }) }, async ({ life, busy, samples }, { sample }) => {
      if (resting) { await windows.nudge(); await sleep(AT_REST.after); }   // (after the same input each time: how long ago it was decides, too)
      samples.life.push(sample());
      for (let i = 0; i < times.life; i++) { life.push(await quiet()); samples.life.push(sample()); }
      samples.busy.push(samples.life.at(-1));
      busy.push(await pointing(), await dragging());
      samples.busy.push(sample());
    });
    tell(`${inWords(which)}: ${problems.map(p => p.what).join('; ') || 'done'}`);
  }
  async function withoutTheApp() {
    const samples = [{ compositor: composed() }], life = [await quiet()];
    samples.push({ compositor: composed() });
    const busy = [await pointing(), await dragging()];
    samples.push({ compositor: composed() });
    zero = { life, busy, samples: { life: samples.slice(0, 2), busy: samples.slice(1) } };
    tell('without the app: done');
  }

  try {
    await run.open();
    const first = { settings: SETTINGS, flags: 'log,awake,measure', env: { COMPANIONS_DEBUG_COMPANIONS: mix(everybody, 1).join() } };
    for (const version of turns ? new Set(turns) : [undefined]) await run.once({ step: version ? `0-${version}` : 0, version, ...first });
    await sleep(times.settle);
    if (!turns) await withoutTheApp();
    for (const which of counts.flatMap(count => turns?.map((version, i) => ({ count, version, turn: i + 1 })) ?? [{ count }])) await play(which);
  } catch (e) { broke = steps.length ? `${inWords(steps.at(-1))}: ${e.message}` : e.message; } finally { await windows.closeAll(); run.ended(); }
  return { desk: run.desk()?.key ?? null, zero, steps, resting, rates: run.rates, broke };
}
