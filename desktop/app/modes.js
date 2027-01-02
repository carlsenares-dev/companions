// The modes in the settings window. The screen's is the app's (src-tauri/src/modes.rs): it says at the start which one counts, and
// each change comes as an event, wherever it was made. Asked to change it, the app answers with what counts then. Answer and event
// can overtake each other: each state has a number, and only a newer one is taken. A companion's own mode is a setting like the
// others (store.js). What a person changed about the modes themselves is a number of texts (engine/saved-modes.js), which the app
// saves together or not at all. And only the app lets it snow in a mode where Snow is off (src-tauri/src/snow.rs).
//
// `calls` is what the menu gets from here (its host's `modes`):
//   now()          { mode, until, back, chosen }: 'ambient', 'relaxed', 'lively' or 'wild'; for Wild when it ends (ms since 1970, null
//                  while it stays) and which one comes then; and whether somebody chose it, or it is the one there is until then
//   set(mode)      the screen's. A promise: true, or false when the app didn't take it (now() is what it was)
//   stay(on)       whether Wild stays; only while there is Wild. A promise like set's
//   of(id)         a companion's own: 'ambient', 'relaxed', 'lively', 'still', or null for the screen's
//   setOf(id, that)  the same words. A promise like set's (refused, it is back to what it was)
//   saved()        { is, rev }: every text saved for the modes, by its key, and the number of their last change
//   change(what)   saves some of them together: all, or none. what: { of, was, now, rev }. now: the new texts by their keys, null for one
//                  that goes; was: what each of them was, null for none (and of any other setting that was read for it: compared, never
//                  written); of: the mode it is about; rev: with the number of saved(), refused if anything changed since. Or a function
//                  that is given saved() once it is this change's turn, and gives back that, or null if there is nothing to change.
//                  One change goes after the other. A promise, which never fails: { ok, why, is, rev }. ok: it counts. why: null,
//                  'conflict' (it was worked out from something else than what is saved), 'full', 'failed' (not written: nothing has
//                  changed), or 'readonly': it counts, but nothing is saved until the app ends. is, rev: as in saved(), right after the
//                  change, or what it was refused by
//   snowNow()      lets it snow from now on in the mode that counts, also while Snow is off in it: then for once, the switch stays off, and
//                  that is over when its snow has melted, somebody stops it, or another mode comes. Asked for again, a new shower begins.
//                  (So More, which would ask for one of its own after a while, is for where the switch is on.) A promise: true, or false
//                  when it doesn't: as long as the settings from before the modes count, the runtime's startShower is for that
//   on(fn)         fn() is called after every change of any of it. Gives back what takes it away again
//   track(about, promise)   a change of some of it that the menu works out in its turn, under the name of what was changed: a window that closes
//                  waits for it, and stays when the promise says { refused: { text } } (closing.js). Gives the promise back
const NONE = { mode: null, until: null, back: null, chosen: false, rev: 0 };   // (an app without modes)

export function createModes({ mode, store, runtime, invoke, report, track = (about, promise) => promise }) {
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
  function underWay(answer) {
    asked.add(answer);
    answer.then(() => asked.delete(answer));
    return answer;
  }
  const ask = (command, args) => underWay((async () => {
    try {
      hear(await invoke(command, args));
      return true;
    } catch (e) {
      report(e);
      return false;
    }
  })());

  // What is saved for the modes, from an answer or an event.
  function hearSaved(saved) {
    if (store.hearModes(saved)) tell();
  }
  let last = Promise.resolve();                              // the change before the next one
  function change(what) {
    last = last.then(async () => {
      try {
        const wanted = typeof what === 'function' ? what(store.savedModes()) : what;
        if (!wanted) return { ok: true, why: null, ...store.savedModes() };
        const { of = null, was, now, rev = null } = wanted, answer = await invoke('change_modes', { of, was, now, rev });
        hearSaved(answer);
        return answer;
      } catch (e) {
        report(e);
        return { ok: false, why: 'failed', ...store.savedModes() };
      }
    });
    return underWay(last);
  }

  return {
    hear, hearSaved,
    // Once the app has answered all it was asked: a window that closes waits for that before it has everything saved.
    async settled() { while (asked.size) await Promise.all(asked); },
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
      saved: store.savedModes,
      change, track,
      snowNow: () => underWay(Promise.resolve().then(() => invoke('snow_now')).catch(e => { report(e); return false; })),
      on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    },
  };
}
