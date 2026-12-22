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

const SECOND = 1000, MINUTE = 60 * SECOND;
export const TIMES = {
  arrive: 2 * MINUTE,    // until everybody has to be there
  settle: 20 * SECOND,   // from then on, until it counts
  life: 3,               // so many times a minute with nobody at the computer, with a sample before and after each
  busy: 30 * SECOND,     // the pointer alone, and then as long with a window
  move: 33,              // from one move to the next
};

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

// ---------- playing it ----------
// ids: everybody's, of whom cast.mjs mix() takes some; counts: countsOf(); startApp({ step, ... }) → app.mjs startApp();
// windows: windows.mjs openHelper(); work: the work area; clock { now(), sleep(ms) }; computer(): how busy the whole
// computer was since it was asked last, in percent; compositor(): processes.mjs compositorNow(); tell(text): what goes on.
// Returns { desk, zero, steps, broke }:
//   desk    the name of the test's window in the app's world
//   zero    { life, busy, samples } without the app; its samples have only the compositor
//   steps   { count, ids, began, life, busy, samples: { life, busy }, missing, problems, entries } for each number:
//     began          when it was started, on the system's clock (windows.mjs)
//     life, busy     what was noted in each part of them: { from, to, late (windows.mjs watched()), ms, computer, pointer, moves },
//                    the last two [[when, x, y]]: each move of the pointer, and of the window's corner
//     samples        before and after each part of life, and before and after busy: { t, processes (processes.mjs), compositor }
//     missing        who never came
//     problems       what the app didn't do, [{ t, what }], ms since it was started
//     entries        its log
//   A sample's `compositor` is one of its own, { t, processes }, with only the system's compositor in it; or { why } it couldn't be
//   read.
//   broke   why it ended early through no fault of the app's, or null
export async function liveSteps({ ids: everybody, counts, startApp, windows, work, clock, computer = () => null, compositor, tell = () => {}, times = TIMES }) {
  const { now, sleep } = clock, steps = [], place = deskOf(work);
  let zero = null, desk = null, app = null, broke = null;
  const { until, quit } = driving({ clock, running: () => app });
  const starts = (step, ids) => startApp({ step, settings: SETTINGS, flags: 'log,awake,measure', env: { COMPANIONS_DEBUG_COMPANIONS: ids.join() } });
  const itStarts = () => until('the app starts', () => (app.log.last('started') ? null : 'no overlay page reported that it started'), 90 * SECOND);

  function composed() {
    const t = now();
    try { return { t, processes: [compositor()] }; } catch (e) { return { why: e.message.split('\n')[0] }; }
  }
  // `move(ms)` every so often for as long, or as soon as the one before is done.
  async function moves(move) {
    const begun = now();
    for (let next = begun; now() - begun < times.busy;) {
      await move(now() - begun);
      next = Math.max(next + times.move, now());
      await sleep(next - now());
    }
  }
  // Notes what goes on while `doing(noted)` does something.
  async function part(doing) {
    const noted = {};
    computer();
    const begun = now();
    await windows.watch(desk);
    await doing(noted);
    return { ...await windows.watched(), ms: now() - begun, computer: computer(), ...noted };
  }
  const quiet = () => part(() => sleep(MINUTE));
  const point = async ({ pointer }, { x, y }) => { pointer.push([await windows.warp({ x, y }), x, y]); };
  const pointing = () => part(noted => { noted.pointer = []; return moves(ms => point(noted, pointerAt(work, ms))); });
  const dragging = () => part(noted => {
    Object.assign(noted, { pointer: [], moves: [] });
    return moves(async ms => {
      const to = windowAt(work, place, ms);
      await point(noted, { x: Math.round(to.x + place.width / 2), y: to.y + 10 });   // (by the middle of its title bar)
      noted.moves.push([await windows.drag(desk, to), to.x, to.y]);
    });
  });
  // The window at its place, and the pointer in the middle of it, where nobody stands.
  async function putBack() {
    await windows.place(desk, place);
    await windows.warp({ x: Math.round(place.x + place.width / 2), y: Math.round(place.y + place.height / 2) });
  }

  async function play(count) {
    await putBack();
    await sleep(5 * SECOND);       // (the processes of the one before have ended by then)
    const ids = mix(everybody, count), began = await windows.clock(), started = now(), time = () => now() - started;
    app = starts(count, ids);
    const { log } = app, step = { count, ids, began, life: [], busy: [], samples: { life: [], busy: [] }, missing: [], problems: [], entries: log.entries };
    steps.push(step);
    const alive = () => { log.read(); if (app.exit) throw new Error(`the app is gone (${app.exit.why})`); };
    const sample = () => {
      alive();
      const t = time(), processes = app.processes({ closely: true });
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
      step.samples.life.push(sample());
      for (let i = 0; i < times.life; i++) { step.life.push(await quiet()); step.samples.life.push(sample()); }
      step.samples.busy.push(step.samples.life.at(-1));
      step.busy.push(await pointing(), await dragging());
      step.samples.busy.push(sample());
      await sleep(2.5 * SECOND);   // (what the page noted last is in the log then)
      await quit().catch(e => step.problems.push({ t: time(), what: `quitting: ${e.message}` }));
    } catch (e) {
      log.read();
      if (!app.exit) throw e;
      step.problems.push({ t: time(), what: e.message.includes('is gone') ? e.message : `the app is gone (${app.exit.why}); ${e.message}` });
    } finally {
      await app.end();
    }
    tell(`with ${count}: ${step.problems.map(p => p.what).join('; ') || 'done'}`);
  }

  try {
    desk = await windows.open(place);
    await putBack();
    // Started and quit once before anything counts: the system takes its time over a program it has never seen.
    app = starts(0, mix(everybody, 1));
    try { await itStarts(); await quit(); } finally { await app.end(); }
    await sleep(times.settle);
    const samples = [{ compositor: composed() }], life = [await quiet()];
    samples.push({ compositor: composed() });
    const busy = [await pointing(), await dragging()];
    samples.push({ compositor: composed() });
    zero = { life, busy, samples: { life: samples.slice(0, 2), busy: samples.slice(1) } };
    tell('without the app: done');
    for (const count of counts) await play(count);
  } catch (e) { broke = steps.length ? `with ${steps.at(-1).count}: ${e.message}` : e.message; } finally { await windows.closeAll(); }
  return { desk: desk?.key ?? null, zero, steps, broke };
}
