// Each press takes its place at once. One pull counts as one press.
// Undo waits there for the answer. A refused press leaves no step.
// Only an accepted change ends an earlier Redo.
// A newer choice elsewhere retires the older steps for that setting.
// A refused Undo or Redo stays on its side for another try.
//
//   { name, back(), again(), untouched(isBack), of }
//   name          what was done, in the menu's language ("Bit: Rainbow", "Delete Pip")
//   back, again   put it as it was, or as it was changed. A promise when somebody else does it; an answer with `refused` in it, or false,
//                 says that nothing was done, and that it can be asked for again as often as one likes. Whether it will ever work needn't
//                 be known: a step that is refused stays, but never bars the way to the others (step, below).
//                 A notice says what is still missing instead of "Undone".
//                 One that took something of the person's away (deleted, discarded, replaced) has no `again`: brought back, that step is over, and
//                 Redo takes what was undone before it, as if this one had never been. Whoever wants it gone after all deletes it again: whatever Redo
//                 compared first, it could still take something newer with it
//   untouched     whether what this change set is still as it left it (isBack: as it was before, since it has been taken back). When something
//                 else has changed it since, or it can't be put back any more, that step falls out and the one before it is taken: a newer
//                 choice is never overwritten
//   matches       for a step with keys: whether what they stand for is as this change left it (isBack: as it was before). undefined, or an
//                 error: what it's about is away for the moment, a companion that was deleted. Then the step isn't over, it waits: nothing is
//                 done with it, and the one before it is taken
//   of            what it is about, as in `keys`, for a step without keys: 'bit skin'
//   within        keys of something larger, where this changed a part of it: an older step about all of that isn't judged by what is there now
//                 while this one is the newer
// changed(): something lasting was changed. A temporary step has Undo all the same. went(about): something was put back, or changed again:
// what it's about, as in its keys ('clawd outfit head'), or null.
const MOST = 60;

export const isSame = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createHistory({ changed = () => {}, went = () => {}, confirm = command => command() } = {}) {
  const before = [], after = [];
  let pulled = null, work = Promise.resolve(), queued = 0, pressed = 0, kept = 0, writing = false;

  function drop(list, entry) { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); }
  // A change, or a promise of one (nothing when the press didn't take).
  function add(change, keys = null, previous = null) {
    const entry = previous ?? { at: ++pressed, keys };
    pulled = null;
    if (!previous) before.push(entry);
    let pending = null;
    function keep(step) {
      if (entry.pending !== pending) return;           // (the same pull went on)
      entry.pending = null;
      if (!before.includes(entry)) return;
      if (!step) drop(before, entry);
      else {
        const first = !entry.change;
        entry.change = step;
        entry.keys = step.keys;
        if (!first) return;
        kept = Math.max(kept, entry.at);
        for (const other of [...after]) if (other.undone < entry.at) drop(after, other);
        if (!step.temporary) changed();
      }
      if (before.length > MOST) {
        const ready = before.filter(one => !one.pending);
        for (const old of ready.slice(0, Math.max(0, ready.length - MOST))) drop(before, old);
      }
    }
    if (change.then) entry.pending = pending = change.then(keep, error => { console.error(error); keep(null); });
    else { entry.pending = null; keep(change); }
    return entry;
  }
  const holds = (test, isBack) => { try { return test(isBack); } catch { return false; } };   // (a companion that is gone)
  // Only the newest step for a setting says what should hold. If it differs, even a matching older step is out.
  const overlaps = (a, b) => a.some(key => b.includes(key));
  function retire(keys, through) {
    for (const entry of [...before, ...after]) {
      if (entry.at > through || !entry.keys || !overlaps(keys, entry.keys)) continue;
      if (pulled?.entry === entry) pulled = null;
      drop(before, entry);
      drop(after, entry);
    }
  }
  function observe(keys) {
    if (writing || before.some(entry => entry.pending && !entry.keys)) return;
    for (const list of [before, after]) {
      const seen = new Set(before.filter(entry => entry.pending).flatMap(entry => entry.keys));
      for (const entry of [...list].reverse()) {
        if (!entry.keys) continue;
        const covered = entry.keys.some(key => seen.has(key));
        for (const key of [...entry.keys, ...entry.change?.within ?? []]) seen.add(key);
        if (covered || (keys && !overlaps(keys, entry.keys))) continue;
        try { if (entry.change.matches(list === after) === false) retire(entry.keys, pressed); } catch { /* gone for now */ }
      }
    }
  }
  // The newest step is taken. One that is refused stays where it is, and that is all for this time: whoever tries again asks it again. Is it
  // refused then, too, the one before it is taken as well, and so on: a disk that is full for a while costs nobody a step, and one that is
  // refused each time is in nobody's way. (Before one that stays, those that were touched stay as well: it may be what touched them.)
  // only: a key ('clawd paint'). Then it's the newest step about that, and all others stay where they are.
  const refused = new WeakSet();
  async function step(from, to, isBack, then, only) {
    let stays = false;
    const blocked = new Set();
    for (const entry of [...from].reverse()) {
      if (entry.at > then || (only && !entry.keys?.includes(only))) continue;
      if (entry.pending) await entry.pending;
      // (One that has to wait for its turn, and was pressed after this Redo, only begins when this is over.)
      if (isBack) for (const one of [...before]) if (one.pending && one.at > entry.undone && !(one.inTurn && one.at > then)) await one.pending;
      if (!from.includes(entry)) continue;
      const { change } = entry;
      if (entry.keys?.some(key => blocked.has(key))) continue;
      let is = true;
      if (change.matches) try { is = change.matches(isBack); } catch { is = undefined; }
      if (is === undefined) continue;                          // (away for now)
      if (!is) {
        if (!stays) {
          if (change.keys) retire(change.keys, then); else drop(from, entry);
        }
        continue;
      }
      if (!holds(change.untouched, isBack)) { if (!stays) drop(from, entry); continue; }
      let done;
      writing = true;
      try { done = await confirm(() => isBack ? change.again() : change.back()); } catch (error) { console.error(error); done = false; }
      finally { writing = false; }
      if (done === false || done?.refused) {
        if (!refused.has(change)) { refused.add(change); return false; }
        stays = true;
        for (const key of entry.keys ?? []) blocked.add(key);
        continue;
      }
      drop(from, entry);
      refused.delete(change);
      // (Without `again` it's over: Redo goes by it as if it had never been. So is what was undone while something new was changed: that ended Redo.)
      // (What was pressed after this Redo and waits for its turn has its place already, and that is behind this one.)
      if (change.again && (isBack || then >= kept)) {
        entry.undone = then;
        const later = isBack ? to.findIndex(one => one.inTurn && one.at > then) : -1;
        to.splice(later < 0 ? to.length : later, 0, entry);
      }
      went(change.of ?? entry.keys?.[0] ?? null);
      return done?.notice ? done : change.name;
    }
    return stays ? false : null;
  }
  // One after the other: every Undo and Redo, and what is changed in its turn (inTurn). counts: whether a window that closes has to wait for it.
  function next(does, counts = true) {
    const done = work.then(does), over = () => { if (counts) queued--; };
    if (counts) queued++;
    work = done.then(over, over);
    return done;
  }
  function queue(from, to, isBack, only = null) {
    pulled = null;
    const then = pressed;
    return next(() => step(from, to, isBack, then, only), [...before, ...after].some(entry => entry.inTurn));
  }
  // While anything waits for its turn, what was changed at once still has its place in the order behind that: only then does it end Redo.
  function press(change, keys = null, previous = null) {
    if (!queued) return add(change, keys, previous);
    const entry = add(next(() => change), keys ?? change.keys ?? null, previous);
    entry.inTurn = true;
    return entry;
  }

  return {
    add: press, observe,
    // For changes that share one saved value with others, and with their Undo and Redo: run() begins once all that was pressed before it is
    // over, and reads what is there only then. It gives a promise of the step, or of nothing when nothing was changed. The step has its place
    // in the order at once. keys: what it can change, as far as that is known before. The promise is kept when the step counts.
    inTurn(run, keys = null) {
      const entry = add(next(run), keys);
      entry.inTurn = true;
      return entry.pending;
    },
    // Whether any of those is under way or waits, or an Undo or Redo where there are any, and a promise that none does.
    isBusy: () => queued > 0,
    async settled() { while (queued) await work; },
    // Changes something that can be read and written: read() gives what this change sets, and nothing beside it; write(value) sets that.
    // accepted() checks whether a successful delayed answer still counts for Undo.
    // inOrder: reserve the press now, but read and change the setting only after its previous answer.
    // canBe(value): whether it can still be set to that. pull: a key for what is changed in many small steps, a slider: until settle()
    // they are one change. Gives what does() gave.
    change(name, { read, write, accepted = () => true, inOrder = false, canBe = () => true, pull = null, keys = null, temporary = false }, does) {
      if (keys) observe(keys);
      const waiting = inOrder && keys && before.findLast(one => one.pending && one.keys && overlaps(keys, one.keys))?.pending;
      const last = pull !== null && pulled?.key === pull && before.includes(pulled.entry) ? pulled : null;
      const change = { name, keys, temporary, back: () => write(change.was), again: () => write(change.now),
        matches: isBack => { const value = read(); return value === undefined && keys ? undefined : isSame(value, isBack ? change.was : change.now); },
        // (A slider that was pulled and put back where it was is no change either.)
        untouched: isBack => !isSame(change.was, change.now) && canBe(isBack ? change.now : change.was) };
      let was;
      function run() {
        was = read();
        change.was = last ? last.was : was;
        const answer = confirm(does);
        change.now = read();
        return answer;
      }
      const done = waiting ? waiting.then(run) : run();
      if (done === false || done?.refused || (!done?.then && isSame(was, change.now))) return done;
      const step = done?.then ? done.then(answer => {
        if (answer === false || answer?.refused || !accepted()) return last?.step;
        if (isSame(was, change.now)) change.now = read();     // (only visible once the host has answered)
        return isSame(was, change.now) ? last?.step : change;
      }) : change;
      const entry = press(step, keys, last?.entry);
      if (pull !== null) pulled = { key: pull, was: change.was, step, entry };
      return done;
    },
    // The slider has been let go of: the next pull is another change.
    settle() { pulled = null; },
    // What was undone or redone, null when there is nothing (any more), false when nothing could be done. One after the other, also when
    // somebody presses faster than the app answers. undo(only): the newest step about that key, wherever it is among the others.
    undo: only => queue(before, after, false, only),
    redo: () => queue(after, before, true),
    // Whether undo(only) has something to take back: what was set last there is still as it was left.
    canUndo(only) {
      const last = [...before].reverse().find(({ keys }) => keys?.includes(only));
      return !!last && (!!last.pending || !!holds(last.change.matches, false));
    },
  };
}
