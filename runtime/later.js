// What a host brings only once it's needed, as the website does (the fights, parties and games, the colors a person chose, ...).
import { clockNow } from '../engine/clock.js';

// A download runs on the browser's clock, even while animation is paused. Stop
// waiting on teardown or after 30 seconds. Another caller can still use the file.
export async function waitForFile(file, signal, timeout = 30000) {
  let timer, cancel;
  const stopped = new Promise(resolve => {
    cancel = () => resolve(null);
    if (signal?.aborted) return cancel();
    signal?.addEventListener('abort', cancel);
    if (timeout) timer = setTimeout(cancel, timeout);
  });
  try { return await Promise.race([file, stopped]); }
  finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
}

// A function that loads it when it's called. It answers with a promise that never rejects: true once it's here, false when it
// can't be had. While it loads, everybody who asks gets the same promise; after a failure the next one who asks tries again.
//
//   source    loads it: a promise of something once it's here (of nothing, or a rejected one, when it can't be had)
//   without   what there is as long as it's missing, for the one warning in the console: "no fights"
export function bringer(source, without) {
  let coming = null, said = false;
  async function load() {
    try {
      if (await source()) return true;
      throw new Error('nothing came');
    } catch (e) {
      // Not an error of the page's: it goes on without. (Said once.)
      if (!said) console.warn(`Companions: ${without} for now, they could not be loaded:`, e?.message ?? e);
      said = true;
      return false;
    }
  }
  return () => (coming ??= load().finally(() => { coming = null; }));
}

// Code for something that is due now and then, and that nobody waits for: whoever would begin it asks ready(), and goes on
// without it while it isn't here. Only a Show me of it, and a host's command, wait for bring().
//
//   code      what came, or null while it isn't here
//   ready()   whether it's here. If not, it's sent for; after it couldn't be had, only once every AGAIN
//   bring()   a promise: true once it's here, false when it can't be had (it never rejects)
//
// source: the module itself (it's here from the start), or a function that brings it (a promise of it, or of null).
const AGAIN = 10 * 60000;                   // ms
export function comesLater(source, without) {
  let coming = false, failedAt = null;
  const load = bringer(async () => (its.code = await source() || null), without);
  const its = {
    code: typeof source === 'function' ? null : source,
    ready() {
      if (!its.code && !coming && (failedAt === null || clockNow() - failedAt >= AGAIN)) its.bring();
      return !!its.code;
    },
    bring() {
      if (its.code) return Promise.resolve(true);
      coming = true;
      return load().then(here => { coming = false; if (!here) failedAt = clockNow(); return here; });
    },
  };
  return its;
}
