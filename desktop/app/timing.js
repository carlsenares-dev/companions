// What each frame costs an overlay's page and when what the app tells it arrives, for the debug log and only with
// COMPANIONS_DEBUG=log,measure (read by tests/live/lag.mjs). Without that switch the page never makes one of these.
//
// A frame's work on the page's one thread, in the order it is done:
//   moving    what is due, the world as it is now, and everyone's place, blinking and glances (runtime/index.js: loop)
//   drawing   everyone, their things and the effects
//   areas     where the companions can be clicked (runtime/index.js: hitRegions)
//   regions   telling the app that, when it changed
//   acting    what the companions' own scripts do until each of them waits for the next frame
//   pacing    how soon the next frame has to come (pacing.js)
export const PARTS = ['moving', 'drawing', 'areas', 'regions', 'acting', 'pacing'];
// The scripts go on in promise jobs once the frame's callback is over, a few after each other. After this many jobs
// they have all come to their next wait, or as good as all: there is no telling when the last one is done.
const JOBS = 30;

const round = v => Math.round(v * 10) / 10;

export function createTiming({ now = () => performance.now() } = {}) {
  let one = null, on = false, last = 0, frames = [], worlds = [], pointer = [], world = 0;
  const add = (part, ms) => { if (one) one.ms[part] = (one.ms[part] ?? 0) + ms; };
  // The time since the last mark was this part's. (Between frames, where the areas can change too, nobody worked since then.)
  function mark(part) { const t = now(); if (on) add(part, t - last); last = t; }
  async function acting(mine) {
    for (let i = 0; i < JOBS; i++) await null;
    if (one === mine) { mark('acting'); on = false; }
  }
  return {
    mark,
    // The runtime's clock with every frame timed. `pace()`: the { level, mode } this frame was planned at (pacing.js).
    clock: ({ requestFrame, cancelFrame }, pace) => ({ cancelFrame, requestFrame: callback => requestFrame(at => {
      if (one) frames.push(one);
      last = now();
      const { level, mode } = pace(), mine = one = { at: last, level, mode, ms: {} };
      on = true;
      callback(at);
      acting(mine);
    }) }),
    // `fn` with its time counted as this part's, wherever it runs.
    timed: (part, fn) => () => { const t = now(); try { return fn(); } finally { add(part, now() - t); } },
    // The pace the weather asked for the next frame (runtime.inspect.weatherLevel()), which is given back.
    weatherAsked(level) { if (one) one.weather = level; return level; },
    // A world came, the `world`th since the page started, with the one it began with; the pointer moved to (x, y).
    startsWithWorld() { world = 1; },
    worldCame() { worlds.push([++world, round(now())]); },
    pointerCame(x, y) { pointer.push([round(now()), x, y]); },
    // What there is since this was asked last, of the frames that are over: when each began, the first letters of their
    // paces, of the power modes these were for and of the paces the weather asked for after them, and each part's ms. All
    // on this page's clock, which says `now`.
    take() {
      const out = { now: now(), at: frames.map(f => round(f.at)), levels: frames.map(f => f.level[0]).join(''), modes: frames.map(f => f.mode[0]).join(''), weather: frames.map(f => (f.weather ?? 'still')[0]).join(''),
        ms: Object.fromEntries(PARTS.map(part => [part, frames.map(f => round(f.ms[part] ?? 0))])), worlds, pointer };
      frames = []; worlds = []; pointer = [];
      return out;
    },
  };
}
