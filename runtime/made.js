// The companions a person made: between the host, which keeps their files, and a runtime. The only place
// that brings what is kept into a runtime, the same in the menu's page and in an overlay of its own.
//
//   const made = bindMade(runtime, host);
//   await made.ready;                      // what was kept is here (nobody is put on screen: that's the host's)
//
// host, the same functions in every app (the contract: runtime/README.md). A change is { id, rev, text }: text null
// when it's gone, rev higher than that of every change before it, for all companions together.
//   list()                 -> { rev, files: [change] }, or a promise for it
//   subscribe(fn)          -> a function that ends it; fn hears each change, the page's own too
//   save(id, text, on), remove(id, on), restore(id, on)
//                          -> a promise for its change; refused with "changed" unless `on` is still the newest rev (for
//                             restore: that of the deletion). A refusal is { code, message, now }: now is the change
//                             that is kept, when the host knows it
//   setOnScreen(id, on)    -> a promise; `on` is true or false there
//
// So there is one rule for everything that comes from the host, in any order and any number of times (hear): a change
// counts when its rev is higher than what is known. Answers and refusals are changes like the ones it tells.
//
// A file is read, its design gets what its plan adds, and the runtime gets it: added, in the place of the one
// before, or taken away; one after the other for each companion. A file whose design it already shows changes
// nothing. One that can't be read or shown is left out, and problems() names it; the others go on. A host keeps
// other things a person made too (KINDS in engine/made-file.js): a file of another kind is no companion, so there is
// none of that id here, and nothing to say about it.
import { applyPlan } from '../engine/plans.js';
import { withPlays } from '../engine/plays.js';
import { isMadeId, isOtherKind, readMade, writeMade } from '../engine/made-file.js';

export const MOST_MADE = 50;                                    // companions of their own a person can add (how many files a host keeps: LIMITS)

const bindings = new WeakMap();                                // runtime -> { host, made }: asked again, the same one

export function bindMade(runtime, host) {
  const before = bindings.get(runtime);
  if (before?.host === host) return before.made;
  if (before) throw new Error('These companions come from another host already.');

  // id -> { rev, text, design, source, locked, problem }: the newest change of each, and its file, read. A file that
  // can't be read has a problem, and the text and design of the one before it, if there was one: that is still shown
  // then. What a newer version wrote is locked: it isn't written over. A damaged file is made whole again by the next
  // save. design null: it's gone, or never could be read.
  const known = new Map();
  const unshown = new Map();                                   // id -> why the runtime doesn't show what is known (an error, or undefined)
  const turns = new Map();                                     // id -> the last thing asked of the runtime for it
  let listed = 0, noList = null, stopped = false;
  function inTurn(id, job) {
    const turn = (turns.get(id) ?? Promise.resolve()).then(job), quiet = turn.catch(() => {});
    turns.set(id, quiet);
    quiet.then(() => { if (turns.get(id) === quiet) turns.delete(id); });
    return turn;
  }

  const { all } = runtime.inspect;
  const same = (a, b) => writeMade({ design: a }) === writeMade({ design: b });   // (in the file's text the order of keys is fixed)
  // Makes the runtime show this design for it (null: none). True when it does then. What it does to get there can
  // resolve without having done it, when something else came in between: so it's looked at again afterwards.
  async function put(id, design) {
    if (stopped) return false;
    if (!design) {
      try { runtime.removeDesign(id); } catch (e) { if (all[id]) throw e; }   // (it isn't there: fine)
      return !all[id];
    }
    const whole = withPlays(applyPlan(design)), shown = () => !!all[id] && same(all[id].design, whole);
    if (!shown()) await (all[id] ? runtime.replaceDesign(id, whole) : runtime.addDesign(whole));
    return shown();
  }
  // Brings the runtime to what is known by now.
  async function show(id) {
    try {
      if (await put(id, known.get(id).design)) unshown.delete(id); else unshown.set(id);
    } catch (error) { unshown.set(id, error); }
  }

  // Whatever goes wrong with one file stays with that one: the files after it are read.
  const readOne = (id, text) => { try { return readMade(text, { id, source: true }); } catch { return { problem: 'refused' }; } };
  // The only way in for what the host keeps.
  function hear({ id, rev, text }) {
    const was = known.get(id);
    if (!(rev > (was?.rev ?? listed))) return;
    let read = text === null ? { design: null } : isMadeId(id) ? readOne(id, text) : { problem: 'refused' };
    if (read.problem === 'damaged' && isOtherKind(text)) read = { design: null };
    if (read.problem) known.set(id, { ...(was ?? { text, design: null }), rev, locked: read.problem !== 'damaged', problem: read.problem });
    else {
      known.set(id, { rev, text, design: read.design, source: read.source ?? null, locked: !!read.locked });
      if (isMadeId(id)) inTurn(id, () => show(id));            // (nobody else's design is touched)
    }
  }
  const settled = id => turns.get(id) ?? Promise.resolve();

  // Asks the host for a change. Resolves to its rev once the runtime has been brought to what is known then (that may
  // be something newer), and rejects as the host does, then too.
  async function ask(id, request) {
    try {
      const change = await request;
      hear(change);
      return change.rev;
    } catch (error) {
      if (error?.now) hear(error.now);
      throw error;
    } finally { await settled(id); }
  }

  const off = host.subscribe(hear);
  const ready = (async () => {
    try {
      const { rev, files } = await host.list(), here = new Set(files.map(({ id }) => id));
      files.forEach(hear);
      // (one that was told before the list came and isn't in it has gone since)
      for (const id of known.keys()) if (!here.has(id)) hear({ id, rev, text: null });
      listed = rev;
    } catch (error) { noList = { id: null, problem: 'unreadable', error }; }
    await Promise.all(turns.values());
  })();

  const made = {
    ready,
    kept: id => (known.get(id)?.design ? known.get(id) : null),   // its file as it's kept: { rev, text, design, source, locked }, or null
    all: () => [...known.keys()].filter(made.kept),
    shown: id => !stopped && !unshown.has(id),                 // whether the runtime shows what is kept
    rev: id => known.get(id)?.rev ?? 0,                        // the number of its last change, also when it's gone
    // The ones left out, [{ id, rev, problem, error }]: "damaged", "newer" or "refused" (readMade), "not-shown" (its
    // design can't be loaded), and with id null "unreadable": there was no list. Their files are there: remove and
    // restore work for them too.
    problems: () => [...noList ? [noList] : [], ...[...known].flatMap(([id, { rev, problem }]) => (problem ? [{ id, rev, problem }]
      : unshown.has(id) ? [{ id, rev, problem: 'not-shown', error: unshown.get(id) }] : []))],
    settled,                                                   // resolves once all that was heard of it so far has reached the runtime; never rejects
    save: (id, text, on) => ask(id, host.save(id, text, on)),
    remove: (id, on = made.rev(id)) => ask(id, host.remove(id, on)),
    restore: (id, on) => ask(id, host.restore(id, on)),        // (on: what the remove resolved to, never a guess: it says which deletion)
    put: (id, design) => inTurn(id, () => put(id, design)),    // only shown, not kept yet; rejects when it can't be loaded
    stop() { stopped = true; off?.(); bindings.delete(runtime); },
  };
  bindings.set(runtime, { host, made });
  runtime.on('destroy', made.stop);
  return made;
}
