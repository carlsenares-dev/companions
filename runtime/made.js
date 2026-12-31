// What a person made (companions of their own, skins and animations for others, and hats): between the host, which keeps the
// files, and a runtime. The only place that brings what is kept into a runtime, the same in the menu's page and in an
// overlay of its own.
//
//   const made = bindMade(runtime, host);
//   await made.ready;                      // what was kept is here (nobody is put on screen: that's the host's)
//   made.of('bit')                         // the person's skins and animations for it: { skins, animations, scenes }
//   made.of(EVERYONE)                      // what is in one list for everybody: { hats, colors, blocks, objects }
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
// So there is one rule for everything that comes from the host, in any order and any number of times (follow.js): a
// change counts when its rev is higher than what is known. Answers and refusals are changes like the ones it tells.
//
// A file is read (readKept in engine/made-file.js). A companion's design gets what its plan adds, and the runtime gets
// it: added, in the place of the one before, or taken away; one after the other for each companion. When only the skins in
// it are others, the companion on screen gets those and goes on with what it does (setSkins). A file whose design it already
// shows changes nothing. Skins and animations are kept at hand by the companion they are for, and go to
// the runtime too, all of them together (setOwn), at the start and whenever one of them changes: it wears and does what was
// chosen in place and goes on with what it does. The hats are one list, whomever each is for, and go there once (setHats). A runtime isn't
// asked for any of that before there is one of them. An animation with things in it (scenes) goes the way of the other animations. Objects are only
// kept: whoever puts one into such an animation takes a copy of it.
// One that can't be read or shown is left out, and problems() names it; the others go on.
//
// What the host has now, and what is used of it, are two things. When a change can't be read, the file before it goes on
// being shown, but it isn't what is kept any more: it keeps its own rev, so nothing that builds on it can be saved, and
// it's locked, unless the new one is only damaged. A file known to be of another kind takes its place, readable or not.
import { applyPlan } from '../engine/plans.js';
import { withPlays } from '../engine/plays.js';
import { placeOf } from '../engine/hat-place.js';
import { EVERYONE, KINDS, LIMITS, isMadeId, kindOf, listOf, readKept, readTaken, writeMade } from '../engine/made-file.js';
import { follow } from './follow.js';

// How many of each kind a person can add (how many files a host keeps: LIMITS in engine/made-file.js).
const inEach = part => Object.fromEntries(Object.entries(KINDS).filter(([, its]) => its[part]).map(([kind, its]) => [kind, its[part]]));
export const MOST_OF = inEach('most');

const LISTS = inEach('list');                                  // where `of` has each kind
const nothingIn = isShared => Object.freeze(Object.fromEntries(Object.entries(LISTS).filter(([kind]) => !!KINDS[kind].isShared === isShared).map(([, list]) => [list, Object.freeze([])])));
const NOTHING = nothingIn(false), NOTHING_SHARED = nothingIn(true), nothingOf = id => (id === EVERYONE ? NOTHING_SHARED : NOTHING);
const ownerOf = file => listOf(file.kind, file.for);

const bindings = new WeakMap();                                // runtime -> { host, made }: asked again, the same one

// Leave time for a frame, also in a window nobody sees: its animation clock stands still and its timers come once a second,
// but messages come at once. (scheduler.yield would go on before most frames.)
const nextTurn = () => new Promise(done => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); done(); };
  port2.postMessage(null);
});

// The number that this page's own last save of a file has got, 0 without one. (`rev` and `kept` can be further by the time a save is answered.)
// By the host's `save`, which stays the same one in whatever object a page hands the host on.
const saves = new WeakMap();
export const lastSave = (host, id) => saves.get(host.save)?.get(id) ?? 0;
function saved(save, id, rev) {
  if (!saves.has(save)) saves.set(save, new Map());
  saves.get(save).set(id, rev);
  return rev;
}

export function bindMade(runtime, host, { first = new Map(), pause = nextTurn } = {}) {
  const before = bindings.get(runtime);
  if (before?.host === host) return before.made;
  if (before) throw new Error('These companions come from another host already.');

  // id -> { rev, text, kind, problem }: the newest change of each, what the host has now. text null: it's gone. kind: null
  // when the text says none. problem: why it can't be read (readKept), else null.
  const newest = new Map();
  // id -> { rev, text, kind, locked, ... }: the newest of its files that could be read, with its parts (a companion:
  // design, source), its own rev and text; none when it's gone or something else has its place. locked: nothing is
  // written over what is kept. (A damaged file is made whole again by the next save.)
  const files = new Map();
  const sets = new Map();                                      // a companion's id, or EVERYONE -> the files in its lists (`of`)
  const listeners = new Set(), problems = new Set();
  const unshown = new Map();                                   // id -> why the runtime doesn't show what is known (an error, or undefined)
  const turns = new Map();                                     // id -> the last thing asked of the runtime for it
  const giving = new Map();                                    // the same -> the promise that what is in those lists by then reaches the runtime
  let noList = null, stopped = false;
  function inTurn(id, job) {
    const turn = (turns.get(id) ?? Promise.resolve()).then(job), quiet = turn.catch(() => {});
    turns.set(id, quiet);
    quiet.then(() => { if (turns.get(id) === quiet) turns.delete(id); });
    return turn;
  }

  const { all } = runtime.inspect;
  const same = (a, b) => writeMade({ design: a }) === writeMade({ design: b });   // (in the file's text the order of keys is fixed)
  const withoutSkins = ({ skins, ...rest }) => rest;
  // The design it has, without what the runtime lays into that from other files (setOwn).
  const baseOf = id => runtime.baseOf?.(id) ?? all[id].design;
  // Makes the runtime show this design for it (null: none). True when it does then. What it does to get there can
  // resolve without having done it, when something else came in between: so it's looked at again afterwards.
  async function put(id, design) {
    if (stopped) return false;
    if (!design) {
      try { runtime.removeDesign(id); } catch (e) { if (all[id]) throw e; }   // (it isn't there: fine)
      return !all[id];
    }
    const whole = withPlays(applyPlan(design)), shown = () => !!all[id] && same(baseOf(id), whole);
    if (shown()) return true;
    if (!all[id]) await runtime.addDesign(whole);
    // (Only its skins are others: it goes on with what it does. A runtime that can't do that now gets the whole design.)
    else if (!(same(withoutSkins(baseOf(id)), withoutSkins(whole)) && runtime.setSkins?.(id, whole.skins))) await runtime.replaceDesign(id, whole);
    return shown();
  }
  // Brings the runtime to what is known by now. (Where nobody is, a skin takes nobody's place.)
  async function show(id) {
    const { design = null } = kept(id) ?? {};
    try {
      if ((!design && !all[id] && newest.get(id).text !== null) || await put(id, design)) unshown.delete(id); else unshown.set(id);
    } catch (error) { unshown.set(id, error); }
  }
  const kept = id => (files.get(id)?.kind === 'companion' ? files.get(id) : null);

  // Puts the list of the files of this kind for that companion, or for everybody, together anew. The other lists stay the same ones.
  function listAnew(kind, id) {
    const list = [...files].filter(([, file]) => file.kind === kind && ownerOf(file) === id).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, file]) => file);
    const set = Object.freeze({ ...(sets.get(id) ?? nothingOf(id)), [LISTS[kind]]: Object.freeze(list) });
    if (Object.values(set).some(one => one.length)) sets.set(id, set); else sets.delete(id);
  }

  // firstFiles: each has its own wait for the reading, then for the fitting.
  const readingFirst = new Map(), starting = new Map();
  for (const [id, ids] of first) {
    let finish;
    const read = new Promise(done => { finish = done; });
    readingFirst.set(id, { read, finish });
    starting.set(id, read.then(() => Promise.all([id, ...ids].map(settled))));   // (a hat's file goes to the runtime in a turn of its own)
  }

  // Gives the runtime that companion's skins and animations, or everybody's hats, colors and blocks, as they are by its turn. (Many changes one after the other, like
  // the list at the start, are given once.)
  let reading = false, fitting = Promise.resolve(), shared = NOTHING_SHARED;
  // A new runtime can share the last one's engine. Clear every shared list before the first companion joins.
  const send = {
    colors: files => runtime.setColors?.(files.map(({ color }) => color)),
    blocks: files => runtime.setBlocks?.(files.map(({ block }) => block)),
    hats: files => runtime.setHats?.(files.map(({ for: whose, hat }) => ({ ...hat, for: whose })), placeOf),
  };
  for (const give of Object.values(send)) give([]);
  function giveOwn(id) {
    if (!giving.has(id)) giving.set(id, inTurn(id, async () => {
      if (readingFirst.has(id)) await readingFirst.get(id).read;
      else if (reading) {
        await store.ready;
        // A whole set can take a turn of its own.
        fitting = fitting.then(pause);
        await fitting;
      }
      giving.delete(id);
      if (stopped) return;
      const lists = made.of(id), { skins, animations, scenes } = lists;
      if (id === EVERYONE) {
        // (A list that can't be given holds up none of the others, and has its turn again the next time.)
        for (const [name, give] of Object.entries(send)) if (lists[name] !== shared[name]) {
          try { await give(lists[name]); shared = { ...shared, [name]: lists[name] }; } catch (error) { console.error(error); }
        }
      } else await runtime.setOwn(id, { skins: skins.map(({ skin }) => skin), animations: animations.map(({ colors, follows, on, play }) => ({ colors, follows, on, play })), scenes: scenes.map(({ scene }) => scene) });
    }).catch(error => console.error(error)));
    return giving.get(id);
  }

  // Whatever goes wrong with one file stays with that one: the files after it are read. (Under an id that isn't one of
  // these there can't be a file of theirs.)
  const readOne = (id, text) => (isMadeId(id) ? readKept(text, { id, source: true }) : { problem: 'refused' });
  // Release each companion as soon as its own files have been read. Fit those
  // together, then give the lists their turns.
  function finish(id) {
    readingFirst.get(id).finish();
    readingFirst.delete(id);
  }
  async function visit(list, hear) {
    let length = 0, count = 0;
    async function read(batch) {
      for (const file of batch) {
        if (stopped) break;
        if (count >= 12 || length >= LIMITS.file * 2) {
          await pause();
          count = length = 0;
          if (stopped) break;
        }
        hear(file);
        count++;
        length += file.text?.length ?? 0;
      }
    }
    if (first.size) {
      const rest = new Map(list.map(file => [file.id, file]));
      for (const [id, ids] of [...first].sort((a, b) => a[1].size - b[1].size)) {
        const batch = [];
        for (const one of ids) if (rest.has(one)) { batch.push(rest.get(one)); rest.delete(one); }
        // A made design can join the cast as soon as addDesign runs. Supply its shared looks first.
        if (isMadeId(id)) {
          await read(batch.filter(file => file.id !== id));
          await settled(EVERYONE);
          await read(batch.filter(file => file.id === id));
        } else await read(batch);
        finish(id);
      }
      list = [...rest.values()];
      await Promise.all(starting.values());
      if (list.length && count) { await pause(); length = count = 0; }
    }
    reading = true;
    try { await read(list); } finally { reading = false; }
  }
  // The only way in for what the host keeps.
  const store = follow(host, ({ id, rev, text }) => {
    const was = files.get(id) ?? null, read = text === null ? {} : readOne(id, text), { problem = null } = read;
    const kind = read.kind ?? (problem === 'refused' || problem === 'newer' ? kindOf(text) : null);
    const problemBefore = newest.get(id)?.problem;
    newest.set(id, { rev, text, kind, problem });
    let is = null;
    if (read.kind) is = { rev, text, ...read };
    else if (problem && was && (!kind || kind === was.kind)) {  // (what is shown stays; its own lock is in its text)
      const locked = problem !== 'damaged' || readOne(id, was.text).locked;
      is = locked === was.locked ? was : { ...was, locked };
    }
    if (is) files.set(id, is); else files.delete(id);
    if (problem || problemBefore) for (const fn of [...problems]) try { fn(id); } catch (error) { console.error(error); }
    if (is === was && was) return;
    // (Nobody else's design is touched. No skin, animation or hat was ever one of the runtime's designs.)
    if (isMadeId(id) && !(is && problem) && !(LISTS[was?.kind] && !kept(id))) inTurn(id, () => show(id));
    const changed = new Set();
    for (const file of [was, is]) if (file && LISTS[file.kind]) { listAnew(file.kind, ownerOf(file)); changed.add(ownerOf(file)); }
    // (Whoever waits for this file waits until its companion has it.)
    for (const whose of changed) { const given = giveOwn(whose); inTurn(id, () => given); }
    for (const whose of changed) for (const fn of [...listeners]) try { fn(whose); } catch (error) { console.error(error); }
  }, visit);
  const settled = id => turns.get(id) ?? Promise.resolve();

  // Asks the host for a change. Resolves to its rev once the runtime has been brought to what is known then (that may
  // be something newer), and rejects as the host does, then too.
  async function ask(id, request) {
    try { return (await store.ask(request)).rev; } finally { await settled(id); }
  }

  const ready = (async () => {
    try { await store.ready; } catch (error) {
      noList = { id: null, problem: 'unreadable', error };
      for (const id of readingFirst.keys()) finish(id);
    }
    await Promise.all(turns.values());
  })();

  const made = {
    ready,
    first: id => starting.get(id),
    kept,                                                      // the companion that is shown: { rev, text, design, source, built, locked }, or null (built: only when its file has it)
    all: (kind = 'companion') => [...files.keys()].filter(id => files.get(id).kind === kind),
    shown: id => !stopped && !unshown.has(id),                 // whether the runtime shows what is kept
    rev: id => newest.get(id)?.rev ?? 0,                       // the number of its last change, also when it's gone
    now: id => newest.get(id) ?? null,                         // what the host has: { rev, text, kind, problem }, text null when it's gone; null: never heard of
    file: id => files.get(id) ?? null,                         // like kept, for a file of any kind: { rev, text, kind, locked, … its parts }
    // The person's skins and animations for this companion, also for one that isn't here: { skins, animations, scenes }, each a
    // list of files as `file` gives them, in the order of their ids. With EVERYONE { hats, colors, blocks, objects }, all of them. The same objects until something
    // about them changes.
    of: id => sets.get(id) ?? nothingOf(id),
    // fn(id) hears whose skins or animations have changed, with EVERYONE the shared lists. Returns a function that ends it.
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    onProblems(fn) {
      problems.add(fn);
      const off = host.onProblems?.(fn);
      return () => { problems.delete(fn); off?.(); };
    },
    // The ones left out, [{ id, rev, problem, kind, error }]: "damaged", "newer", "refused" or "too-big" (readKept),
    // "not-shown" (its design can't be loaded), and with id null "unreadable": there was no list. kind: where it's known.
    // Only the separate confirmation can delete one that is too long to be read. (A skin
    // of a companion somebody made that is just being deleted has a file for a moment, and is none of them.)
    problems: () => [...noList ? [noList] : [], ...[...newest].flatMap(([id, { rev, text, kind, problem }]) => {
      if (problem && kind === 'companion-skin' && readTaken(text)) return [];
      const one = { id, rev, problem: problem ?? 'not-shown', ...(kind && { kind }) };
      return problem ? [one] : unshown.has(id) ? [{ ...one, error: unshown.get(id) }] : [];
    })],
    settled,                                                   // resolves once all that was heard of it so far has reached the runtime; never rejects
    save: (id, text, on) => { const { save } = host; return ask(id, host.save(id, text, on)).then(rev => saved(save, id, rev)); },
    remove: (id, on = made.rev(id), together = false) => ask(id, together ? host.remove(id, on, false, true) : host.remove(id, on)),
    restore: (id, on, ...which) => ask(id, host.restore(id, on, ...which)),        // (on: what the remove resolved to, never a guess: it says which deletion)
    put: (id, design) => inTurn(id, () => put(id, design)),    // only shown, not kept yet; rejects when it can't be loaded
    stop() { stopped = true; store.stop(); bindings.delete(runtime); },
  };
  bindings.set(runtime, { host, made });
  runtime.on('destroy', made.stop);
  return made;
}
