// A clock, a day and chance of its own for whatever plays in here: only for a worker in which nothing else goes on meanwhile, since it
// takes the place of the worker's own. Time stands still but for step(), and chance begins at the same number each time, so the same
// move plays the same way whenever it is asked for.
//
//   const time = ownTime(seed)
//   await time.step(ms)        that much later: whatever is due then runs in its order, then one frame, and then whatever waited for that
//   time.now()                 ms since it began
//   time.chance(seed)          chance begins anew
//   time.end()                 the worker has its own clock again. What is still waiting here waits for good
//
// settle(): resolves once everything the last step set off has run. seedOf(text): a number to begin with, randomFrom(number): what chance is from there.

const START = 1000, TEN_TEN = new Date(2026, 0, 1, 10, 10).getTime();   // (a clock's hands at ten past ten, as in all pictures)
const NAMES = ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout'];

export function ownTime(seed, settle) {
  let now = START, frames = [], timers = [], n = 0, random = randomFrom(seed);
  const was = { now: performance.now, day: Date.now, random: Math.random, ...Object.fromEntries(NAMES.map(name => [name, globalThis[name]])) };
  const hadNow = Object.hasOwn(performance, 'now');
  performance.now = () => now;
  Date.now = () => TEN_TEN + now;
  Math.random = () => random();
  Object.assign(globalThis, {
    requestAnimationFrame(does) { frames.push(does); return frames.length; },
    cancelAnimationFrame() {},
    setTimeout(does, ms = 0, ...given) { timers.push({ id: ++n, at: now + Math.max(0, ms), does: () => does(...given) }); return n; },
    clearTimeout(id) { timers = timers.filter(one => one.id !== id); },
  });
  return {
    now: () => now - START,
    chance(from) { random = randomFrom(from); },
    async step(ms) {
      now += ms;
      for (;;) {
        const due = timers.filter(one => one.at <= now).sort((a, b) => a.at - b.at || a.id - b.id)[0];
        if (!due) break;
        timers = timers.filter(one => one !== due);
        due.does();
      }
      const all = frames;
      frames = [];
      for (const does of all) does(now);
      await settle();
    },
    end() {
      if (hadNow) performance.now = was.now; else delete performance.now;
      Date.now = was.day; Math.random = was.random;
      for (const name of NAMES) if (was[name] === undefined) delete globalThis[name]; else globalThis[name] = was[name];
      frames = []; timers = [];
    },
  };
}

export function seedOf(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function randomFrom(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
