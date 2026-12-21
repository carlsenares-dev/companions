// The gallery's own clock. Importing this module replaces the page's clock, frames, timers and
// random numbers: time only moves when the gallery steps it, and "random" numbers come from a
// seed. So the real engine code runs unchanged and draws the same pictures on every run and on
// every machine. Import it before anything else on the page.

import { seedOf, randomFrom } from './random.js';
export { seedOf };
let T = 0, frames = [], timers = [], nextId = 1, random = randomFrom(1);

performance.now = () => T;
window.requestAnimationFrame = cb => { frames.push(cb); return frames.length; };
window.cancelAnimationFrame = () => {};
window.setTimeout = (cb, ms = 0, ...args) => {
  const id = nextId++;
  timers.push({ id, at: T + Math.max(0, ms), run: () => cb(...args) });
  return id;
};
window.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
// The time of day (a clock companion's hands) starts at 10:10, local time on any machine.
const TEN_TEN = new Date(2026, 0, 1, 10, 10).getTime();
Date.now = () => TEN_TEN + T;

// mulberry32: a small, fast generator that gives the same numbers for the same seed.
Math.random = () => random();

// Lets everything that was waiting on the last frame finish before the next one.
const channel = new MessageChannel();
const settle = () => new Promise(resolve => { channel.port1.onmessage = () => resolve(); channel.port2.postMessage(0); });

export const clock = {
  now: () => T,
  reset(at, seed) { T = at; frames = []; timers = []; random = randomFrom(seed); },
  // Moves time forward by ms: due timers fire in order, then one animation frame.
  async step(ms) {
    T += ms;
    for (;;) {
      const due = timers.filter(t => t.at <= T).sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      timers = timers.filter(t => t !== due);
      due.run();
    }
    const now = frames;
    frames = [];
    for (const cb of now) cb(T);
    await settle();
  },
};
