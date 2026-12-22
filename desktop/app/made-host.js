// The app's side of a person's own companions, for the settings window: what runtime/made.js calls the host.
// The app keeps the files (src-tauri/src/made.rs) and says who is on screen; this asks it, and passes on what
// it says. No page in here.
//
//   const host = createMadeHost({ made: config.made, invoke, screen: companions => ... });
//   host.hear(event)                         // each madeSaved, madeRemoved and cast of the app
//
// Every change has a number of the app's, rev, one count for all of them. Answers and events carry it, so they
// can come in any order: who hears of a change (runtime/made.js for the files, `screen` for who is on screen)
// takes only what has a higher number than what it has.
//
// `companions` can name one whose file hasn't come yet: followScreen, below, puts it on screen when it's there.
//
// One request for a companion at a time, in the order they were asked for: two on their way at once can arrive
// in either order. Turning a companion on or off goes through the same line, for the shipped ones too.
const LIST_NOT_SAVED = 'list-not-saved';

// made: { rev, files: [{ id, rev, text }] }, what the app had when the window opened.
// screen(companions): who is on screen now, whenever the app says something newer. An answer to setOnScreen comes
// after it.
// savesList: whether this run of the app can save who is on screen at all. When it can't, that is said once for
// the whole window (settings.js), so it isn't a failure of each request here.
export function createMadeHost({ made = { rev: 0, files: [] }, invoke, screen = () => {}, savesList = true }) {
  const listeners = new Set();
  const lines = new Map();                                   // id -> its last request
  let screenRev = made.rev;

  function inLine(id, request) {
    const answer = (lines.get(id) ?? Promise.resolve()).then(request), done = answer.then(() => {}, () => {});
    lines.set(id, done);
    done.then(() => { if (lines.get(id) === done) lines.delete(id); });
    return answer;
  }
  function onScreen({ rev, companions }) {
    if (rev <= screenRev) return;
    screenRev = rev;
    screen(companions);
  }
  // With "list-not-saved" everything was done, and only the list of who is on screen isn't saved: `now` is what
  // the answer would have been.
  async function ask(command, args) {
    try { return await invoke(command, args); } catch (error) {
      if (error?.code !== LIST_NOT_SAVED || savesList) throw error;
      return error.now;
    }
  }

  return {
    list: async () => made,
    save: (id, text, on) => inLine(id, async () => ({ ...await ask('made_save', { id, text, on }), text })),   // (the app doesn't send the text back)
    remove: (id, on) => inLine(id, () => ask('made_delete', { id, on })),
    restore: (id, on) => inLine(id, () => ask('made_restore', { id, on })),
    setOnScreen: (id, on) => inLine(id, async () => {
      try { onScreen(await ask('set_on_screen', { id, on })); } catch (error) {
        if (error?.code === LIST_NOT_SAVED) onScreen(error.now);
        throw error;
      }
    }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    hear(event) {
      if (event.type === 'cast') { onScreen(event); return; }
      const { id, rev } = event, text = event.type === 'madeRemoved' ? null : event.text;
      for (const fn of [...listeners]) fn({ id, rev, text });
    },
    // Resolves once nothing asked for here waits for its answer any more.
    async settled() { while (lines.size) await Promise.all(lines.values()); },
  };
}

// The runtime follows the app's list of who is on screen, `companions` at first. One in it whose design isn't here
// yet comes on screen with its design. Returns follow(companions), without a list: the last one once more.
export function followScreen(runtime, companions) {
  const follow = (list = companions) => {
    companions = list;
    runtime.setOptions({ companions });
  };
  runtime.on('change', change => {
    if (change.type === 'designs' && change.how === 'added' && companions.includes(change.id)) follow();
  });
  return follow;
}
