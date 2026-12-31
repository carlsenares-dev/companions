// A companion's offer (macOS: the Accessibility permission, src-tauri/src/macos/accessibility.rs).
// Once, a while after the companions appear on the primary monitor, one of them says something
// short in a speech bubble, and a click on it then opens the settings window at the part the
// offer is about. This decides when (app/overlay.js does the rest):
//
// - the companions have been on screen `after` ms, counted in their frames (a paused or empty
//   screen doesn't count), nothing else is being said (the first-start hint, the notice about flashing) and someone is free
//   to say it;
// - someone is at the computer: input within the last minute, so the bubble isn't wasted on an
//   empty room (it waits until they're back);
// - then the app is asked once more (the permission may have been given meanwhile), and says
//   whether it's still wanted;
// - a click on the companion that says it counts while its bubble shows and a moment after, once.

export const PRESENT_MS = 60_000;   // input this recently: someone is there
export const SAY_FOR = 12_000;      // how long the bubble shows
export const GRACE_MS = 4_000;      // a click this soon after the bubble went still counts

export function createOffer({ after, present = PRESENT_MS, sayFor = SAY_FOR, grace = GRACE_MS }) {
  let since = null, state = 'waiting', by = null, saidAt = 0;
  return {
    // 'waiting', 'asking' (the app), 'saying' (its bubble, and a moment after) or 'done'.
    get state() { return state; },
    // At each frame: whether it's time to ask the app now (it is then asking, so only once).
    due(now, { idleMs = 0, busy = false } = {}) {
      if (state !== 'waiting') return false;
      since ??= now;
      if (busy || now - since < after || idleMs >= present) return false;
      state = 'asking';
      return true;
    },
    // Who says it, from `now`: a companion's id, or none (the app said no, or nobody was free).
    answer(id, now) {
      if (state !== 'asking') return;
      by = id ?? null;
      saidAt = now;
      state = by ? 'saying' : 'done';
    },
    // A click on `id` at `now`: true when it's a click on the offer (only the first one).
    click(id, now) {
      if (state !== 'saying') return false;
      if (now - saidAt > sayFor + grace) { state = 'done'; return false; }
      if (id !== by) return false;
      state = 'done';
      return true;
    },
  };
}
