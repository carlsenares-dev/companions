// The modes in the settings window. The screen's is the app's (src-tauri/src/modes.rs): it says at the start which one counts, and
// each change comes as an event, wherever it was made. Asked to change it, the app answers with what counts then. Answer and event
// can overtake each other: each state has a number, and only a newer one is taken. A companion's own mode is a setting like the
// others (store.js).
//
// `calls` is what the menu gets from here (its host's `modes`):
//   now()          { mode, until, back, chosen }: 'ambient', 'relaxed', 'lively' or 'wild'; for Wild when it ends (ms since 1970, null
//                  while it stays) and which one comes then; and whether somebody chose it, or it is the one there is until then
//   set(mode)      the screen's. A promise: true, or false when the app didn't take it (now() is what it was)
//   stay(on)       whether Wild stays; only while there is Wild. A promise like set's
//   of(id)         a companion's own: 'ambient', 'relaxed', 'lively', 'still', or null for the screen's
//   setOf(id, that)  the same words. A promise like set's (refused, it is back to what it was)
//   on(fn)         fn() is called after every change of any of it. Gives back what takes it away again
const NONE = { mode: null, until: null, back: null, chosen: false, rev: 0 };   // (an app without modes)

export function createModes({ mode, store, runtime, invoke, report }) {
  let state = mode ?? NONE;
  const listeners = new Set();
  function tell() {
    for (const fn of [...listeners]) try { fn(); } catch (e) { report(e); }
  }
  store.onOwnMode(tell);

  // The runtime here never runs. It has the mode for the menu, which asks it what there is in one.
  function hear({ mode, until, back, chosen, rev, gently = false }) {
    if (!(rev > state.rev)) return;
    state = { mode, until, back, chosen, rev };
    runtime.commands.setMode(mode, { gently, chosen });
    tell();
  }
  const asked = new Set();                                   // what the app hasn't answered yet
  function ask(command, args) {
    const answer = (async () => {
      try {
        hear(await invoke(command, args));
        return true;
      } catch (e) {
        report(e);
        return false;
      }
    })();
    asked.add(answer);
    answer.then(() => asked.delete(answer));
    return answer;
  }

  return {
    hear,
    // Once the app has answered all it was asked: a window that closes waits for that before it has everything saved.
    settled: () => Promise.all(asked),
    calls: {
      now: () => ({ mode: state.mode, until: state.until, back: state.back, chosen: state.chosen }),
      set: mode => ask('set_mode', { mode }),
      stay: on => ask('stay_in_wild', { on: Boolean(on) }),
      of: store.ownMode,
      async setOf(id, that) {
        try {
          return await store.confirm(() => store.setOwnMode(id, that)) !== false;
        } catch (e) {
          report(e);
          return false;
        }
      },
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    },
  };
}
