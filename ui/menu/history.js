// Undo and Redo (⌘Z, ⇧⌘Z) for what is changed in the menu. A list of changes, each with its own way back, no pictures of everything.
//
//   { name, back(), again(), untouched(isBack) }
//   name          what was done, in the menu's language ("Bit: Rainbow", "Delete Pip")
//   back, again   put it as it was, or as it was changed. A promise when somebody else does it; an answer with `refused` in it, or false,
//                 says that nothing was done, and that it can be asked for again as often as one likes. Whether it will ever work needn't
//                 be known: a step that is refused stays, but never bars the way to the others (step, below).
//                 One that took something of the person's away (deleted, discarded, replaced) has no `again`: brought back, that step is over, and
//                 Redo takes what was undone before it, as if this one had never been. Whoever wants it gone after all deletes it again: whatever Redo
//                 compared first, it could still take something newer with it
//   untouched     whether what this change set is still as it left it (isBack: as it was before, since it has been taken back). When something
//                 else has changed it since, or it can't be put back any more, that step falls out and the one before it is taken: a newer
//                 choice is never overwritten
// changed(): something lasting was changed. A temporary step has Undo all the same.
const MOST = 60;

export const isSame = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createHistory({ changed = () => {} } = {}) {
  const before = [], after = [];
  let pulled = null, work = Promise.resolve(), added = 0;   // pulled: the key of what is being pulled, whose steps are one. added: how many steps there have been

  function add(change) { before.push(change); if (before.length > MOST) before.shift(); after.length = 0; pulled = null; added++; if (!change.temporary) changed(); }
  const isUntouched = (change, isBack) => { try { return change.untouched(isBack); } catch { return false; } };   // (a companion that is gone)
  // The newest step is taken. One that is refused stays where it is, and that is all for this time: whoever tries again asks it again. Is it
  // refused then, too, the one before it is taken as well, and so on: a disk that is full for a while costs nobody a step, and one that is
  // refused each time is in nobody's way. (Before one that stays, those that were touched stay as well: it may be what touched them.)
  const refused = new WeakSet();
  async function step(from, to, isBack) {
    pulled = null;
    const then = added;
    let stays = false;
    for (const change of [...from].reverse()) {
      if (!from.includes(change)) continue;            // (something new was changed meanwhile, and there is no Redo any more)
      if (!isUntouched(change, isBack)) { if (!stays) from.splice(from.indexOf(change), 1); continue; }
      let done;
      try { done = await (isBack ? change.again() : change.back()); } catch (error) { console.error(error); done = false; }
      if (done === false || done?.refused) {
        if (!refused.has(change)) { refused.add(change); return false; }
        stays = true;
        continue;
      }
      if (from.includes(change)) from.splice(from.indexOf(change), 1);
      refused.delete(change);
      // (Without `again` it's over: Redo goes by it as if it had never been. So is what was undone while something new was changed: that ended Redo.)
      if (change.again && (isBack || then === added)) to.push(change);
      return change.name;
    }
    return stays ? false : null;
  }

  return {
    add,
    // Changes something that can be read and written: read() gives what this change sets, and nothing beside it; write(value) sets that.
    // canBe(value): whether it can still be set to that. pull: a key for what is changed in many small steps, a slider: until settle()
    // they are one change. Gives what does() gave.
    change(name, { read, write, canBe = () => true, pull = null }, does) {
      const was = read(), done = does(), now = read();
      if (isSame(was, now)) return done;
      if (pull !== null && pulled === pull) { before.at(-1).now = now; return done; }
      const change = { name, was, now, back: () => write(change.was), again: () => write(change.now),
        // (A slider that was pulled and put back where it was is no change either.)
        untouched: isBack => !isSame(change.was, change.now) && isSame(read(), isBack ? change.was : change.now) && canBe(isBack ? change.now : change.was) };
      add(change);
      pulled = pull;
      return done;
    },
    // The slider has been let go of: the next pull is another change.
    settle() { pulled = null; },
    // What was undone or redone, null when there is nothing (any more), false when nothing could be done. One after the other, also when
    // somebody presses faster than the app answers.
    undo: () => (work = work.then(() => step(before, after, false))),
    redo: () => (work = work.then(() => step(after, before, true))),
  };
}
