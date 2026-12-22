// The fights (engine/fights.js: duels, and turning evil) as the runtime has them. Most hosts have them from the start. A
// host can also bring them when there's something to fight, as the website does: many kilobytes for what happens once an
// hour. Then nobody waits for them. The runtime asks ready() when a duel or an evil spell is due, and goes on without one
// while they aren't here; only a Show me of a fight, and a host's command, wait for bring().
// Who duels and who is evil can be asked at any time, here or not: duelOn() (engine/duel.js) and me.evil.
//
//   code      engine/fights.js, or null while it isn't here. Whatever a duel or an evil one calls for (watching, hunting,
//             running away) can use it as it is: neither begins without it
//   ready()   whether it's here. If not, it's sent for; after it couldn't be had, only once every AGAIN
//   bring()   a promise: true once it's here, false when it can't be had (it never rejects)
import { clockNow } from '../engine/clock.js';

const AGAIN = 10 * 60000;                   // ms

// source: engine/fights.js itself, or a function that brings it (a promise of it, or of null).
export function createFights(source) {
  let coming = null, failedAt = null;
  const fights = {
    code: typeof source === 'function' ? null : source,
    ready() {
      if (!fights.code && !coming && (failedAt === null || clockNow() - failedAt >= AGAIN)) fights.bring();
      return !!fights.code;
    },
    bring() {
      if (fights.code) return Promise.resolve(true);
      return coming ??= load().finally(() => { coming = null; });
    },
  };
  async function load() {
    try {
      fights.code = await source() || null;
      if (!fights.code) throw new Error('nothing came');
    } catch (e) {
      // Not an error of the page's: there are just no fights. (Said once.)
      if (failedAt === null) console.warn('Companions: no fights for now, they could not be loaded:', e?.message ?? e);
      failedAt = clockNow();
    }
    return !!fights.code;
  }
  return fights;
}
