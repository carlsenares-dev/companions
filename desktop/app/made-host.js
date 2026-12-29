// The app's side of a person's own companions. For the settings window: what runtime/made.js calls the host.
// The app keeps the files (src-tauri/src/made.rs) and says who is on screen; this asks it, and passes on what
// it says. No page in here.
//
//   const host = createMadeHost({ made: config.made, drafts: config.drafts, invoke, screen: companions => ... });
//   host.hear(event)                         // each madeSaved, madeRemoved, draftSaved, draftRemoved and cast of the app
//
// host.drafts is the same for the drawings somebody still works on (src-tauri/src/drafts.rs, maker/drafts.js), with
// numbers and lines of its own: no companion's change waits for a draft's, and no draft's for a companion's.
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
const KEEPS_DELETED = 30;                                    // days: how long the app keeps what was deleted (src-tauri/src/kept.rs)

// One request at a time for each id, in the order they were asked for.
function createLines() {
  const lines = new Map();                                   // id -> its last request
  return {
    inLine(id, request) {
      const answer = (lines.get(id) ?? Promise.resolve()).then(request), done = answer.then(() => {}, () => {});
      lines.set(id, done);
      done.then(() => { if (lines.get(id) === done) lines.delete(id); });
      return answer;
    },
    async settled() { while (lines.size) await Promise.all(lines.values()); },
  };
}

// A recovery copy has its own name, even beside a live file of the same id.
// A numbered file is checked by its change and text, the others by their stamp.
function problemList(command, initial, line, since) {
  let rows = initial, last = since;
  // A short answer or a save can arrive before an earlier list of problems.
  const removed = new Map(), listeners = new Set();
  function forget(file, rev) {
    if (rev <= last || rev <= (removed.get(file) ?? 0)) return;
    removed.set(file, rev);
    if (rows.some(one => one.file === file)) replace(rows.filter(one => one.file !== file));
  }
  function replace(next) {
    const ids = new Set([...rows, ...next].map(one => one.id));
    rows = next;
    for (const id of ids) for (const fn of listeners) fn(id);
  }
  return {
    api: {
      problems: () => rows,
      onProblems(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      problemEntry({ id, file = `${id}.json`, stamp, rev }) {
        if (!id || (stamp == null && !rev)) return null;
        return { file, stamp: stamp ?? rev, remove: () => line(id, async () => {
          const gone = await command({ id, on: rev ?? 0, entry: { file, stamp: stamp ?? null } });
          if (gone?.id !== id || gone.text !== null || !gone.rev || gone.which) return false;
          forget(file, gone.rev);
          return true;
        }) };
      },
    },
    hear({ rev, problems, id }) {
      if (rev <= last) return;
      if (!problems) return forget(`${id}.json`, rev);
      last = rev;
      for (const [file, at] of removed) if (at <= rev) removed.delete(file);
      replace(problems.filter(one => !removed.has(one.file)));
    },
  };
}

// made: { rev, files: [{ id, rev, text }] }, what the app had when the window opened. drafts: the same for those,
// and draftProblems [{ id, problem, file }]: the files of drafts that the app left as they are, or put aside.
// screen(companions): who is on screen now, whenever the app says something newer. An answer to setOnScreen comes
// after it, and says whether that companion is on screen by the newest list: another window or the tray may have
// changed it since it was asked for.
// savesList: whether this run of the app can save who is on screen at all. When it can't, that is said once for
// the whole window (settings.js), so it isn't a failure of each request here.
export function createMadeHost({ made = { rev: 0, files: [] }, drafts = { rev: 0, files: [] }, madeProblems = [], draftProblems = [], invoke, screen = () => {}, savesList = true }) {
  const listeners = new Set(), draftListeners = new Set();
  const { inLine, settled } = createLines(), ofDrafts = createLines();
  const issues = problemList(args => invoke('made_delete', args), madeProblems, inLine, made.rev);
  const unfinished = problemList(args => invoke('draft_delete', args), draftProblems, ofDrafts.inLine, drafts.rev);
  let screenRev = made.rev, showing = [];
  // A subscriber starting after recovery must see the drafts that came back.
  // Keep the initial list number until all earlier events have arrived.
  const current = new Map(drafts.files.map(file => [file.id, file]));

  function onScreen({ rev, companions }) {
    if (rev <= screenRev) return;
    screenRev = rev;
    showing = companions;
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
    ...issues.api,
    list: async () => made,
    save: (id, text, on) => inLine(id, async () => ({ ...await ask('made_save', { id, text, on }), text })),   // (the app doesn't send the text back)
    remove: (id, on, used, together) => inLine(id, () => ask('made_delete', { id, on, ...(together && { together }) })),
    restore: (id, on, which) => inLine(id, () => ask('made_restore', { id, on, ...(which != null && { which }) })),
    setOnScreen: (id, on) => inLine(id, async () => {
      try { onScreen(await ask('set_on_screen', { id, on })); } catch (error) {
        if (error?.code === LIST_NOT_SAVED) onScreen(error.now);
        throw error;
      }
      return showing.includes(id);
    }),
    deleted: () => invoke('made_deleted'),
    keepsDeleted: KEEPS_DELETED,
    // The app opens the system's own window for it and writes the file: "saved" or "closed". (That can take as long as
    // somebody likes, so no request for the same companion waits for it.)
    saveFile: id => invoke('save_as_file', { id }),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    hear(event) {
      if (event.type === 'cast') { onScreen(event); return; }
      const draft = event.draft || event.type.startsWith('draft');
      (draft ? unfinished : issues).hear(event);
      if (event.type === 'fileProblems') return;
      const { id, rev, text = null } = event;                // (one that is gone has no text)
      if (event.type.startsWith('draft') && rev > (current.get(id)?.rev ?? drafts.rev)) current.set(id, { id, rev, text });
      for (const fn of [...(event.type.startsWith('draft') ? draftListeners : listeners)]) fn({ id, rev, text });
    },
    drafts: {
      ...unfinished.api,
      list: async () => ({ ...drafts, files: [...current.values()].filter(file => file.text !== null), problems: unfinished.api.problems() }),
      save: (id, text, on) => ofDrafts.inLine(id, async () => ({ ...await invoke('draft_save', { id, text, on }), text })),
      // on null: any that was told. used: { into, rev }, the file it was used in; the app looks whether that is still so. Or true.
      remove: (id, on = null, used = false) => ofDrafts.inLine(id, () => invoke('draft_delete', { id, on, ...(used && { used: true, ...(used.into && { into: used.into, intoRev: used.rev }) }) })),
      restore: (id, on, which, owner) => ofDrafts.inLine(id, () => invoke('draft_restore', { id, ...(owner && { owner }), ...(on !== undefined && { on }), ...(which != null && { which }) })),
      deleted: () => invoke('draft_deleted'),
      subscribe(fn) { draftListeners.add(fn); return () => draftListeners.delete(fn); },
    },
    // Resolves once nothing asked for here waits for its answer any more.
    settled: () => Promise.all([settled(), ofDrafts.settled()]).then(() => {}),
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

// An overlay starts with whoever is here. As their files come, add only those still wanted.
export function startCast(runtime, companions, made, update) {
  const known = new Set(runtime.getCompanions()), awaited = new Set();
  function join(id) {
    if (!awaited.delete(id)) return;
    const loading = runtime.setOnScreen(id, true);
    if (loading) loading.then(update, console.error); else update();
  }
  for (const id of companions) {
    const ready = made.first(id);
    if (!known.has(id)) awaited.add(id);
    else if (ready) { awaited.add(id); ready.then(() => join(id)); }
  }
  runtime.setOptions({ companions: companions.filter(id => !awaited.has(id)) });
  runtime.on('change', change => {
    if (change.type === 'designs' && change.how === 'added') join(change.id);
  });
  return awaited;
}
