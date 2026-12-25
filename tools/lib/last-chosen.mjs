// What a slot of a companion's choices (maker/choices.js) has to have in the end, worked out from what a person clicked and was told, for
// tools/own-animations-chance.test.mjs. Only where the windows that had a hand in that slot were open one after the other: then what was
// clicked last is the one right answer. Of two windows that choose at the same moment the last request to arrive wins (a known limit), and
// nobody can tell from the clicks which one that was.
//
//   const expected = lastChosen({ windows, choices, placed, restored, removed, saved, idsOf, switchOf, valueIn });
//   expected(slot)      a Set with the one right value, or null when two windows that were open together had a hand in it
//
// There are two only for a known limit (kept-things.js): the old one was chosen while another one took its place, and that one was gone, too, before
// this was done. Then the old one can still be what is chosen.
//
// A replacement can stop halfway, and the old one was chosen while it went on: then nobody was told whether the new one has got that choice,
// too, and both are there. So that, and only that, is read from what the window has saved.
// What a window was closed over is in no answer either. Any of it is right for what the app had by then, and that is what the next one starts with.
//
// Each of these has the number of its window, when it was pressed and when it was answered (Infinity: never):
//   choices    { slot, value, isRefused, used, from, id }: used by "Use it" (else undefined), opened as `from`, kept as `id`
//   placed     { old, by, as, answer }: `by` was to take the place of `old`
//   restored   { id, rev, answer }, removed { id, answer }
// saved: every choice the app has taken, { window, at, before, after }: when, and what it had for the companion before and after.
// windows[n] is { opened, closed, left }: left is what the app had chosen when it was closed. idsOf(choice): the ids it can have been kept under.
const isSwitched = as => as === 'idle' || as === 'dance';      // (their choice is a switch, not a pick)
const isDone = ({ answer }) => !!answer && !answer.refused, isUnheard = ({ answered }) => answered === Infinity;

export function lastChosen({ windows, choices, placed, restored, removed, saved, idsOf, switchOf, valueIn }) {
  const isSwitch = slot => slot.startsWith('does:'), usualOf = slot => (slot === 'skin' ? 'original' : isSwitch(slot) ? true : null);

  // ---------- which windows had a hand in it ----------
  // Everybody who chose for this slot, or did something with one that ever was chosen in it or took such a one's place.
  function handsIn(slot) {
    const its = choices.filter(it => it.slot === slot), ids = new Set(isSwitch(slot) ? placed.flatMap(({ old, by }) => [old, by]).filter(id => switchOf(id) === slot) : its.map(({ value }) => value));
    for (let size = -1; size !== ids.size;) {
      size = ids.size;
      for (const it of choices) if (it.used && [it.from, ...idsOf(it)].some(id => ids.has(id) || (isSwitch(slot) && switchOf(id) === slot))) for (const id of [it.from, ...idsOf(it)]) ids.add(id);
      for (const { old, by } of placed) if (ids.has(old) || ids.has(by)) ids.add(old).add(by);
    }
    const isAbout = (...some) => some.some(id => ids.has(id));
    return new Set([...its, ...choices.filter(it => it.used && isAbout(it.from, ...idsOf(it))), ...placed.filter(({ old, by }) => isAbout(old, by)), ...[...restored, ...removed].filter(({ id }) => isAbout(id))].map(({ window }) => window));
  }

  // ---------- one after the other ----------
  // What the slot can have by then is a list of states { value, was, by }: `by` is the replacement that has put the value there, `was` the state before
  // that, which the Undo of it brings back.
  const moved = (state, it) => ({ value: it.by, was: state, by: it });
  // Whether the new one was deleted, or yet another one took its place, while that went on. (Without an answer nobody knows.)
  const isGone = it => [...removed.filter(({ id }) => id === it.by), ...placed.filter(({ old }) => old === it.by)].some(({ window, pressed, answer }) => window === it.window && pressed < it.answered && (!answer || !!answer.rev));
  // Whether the new one got the place, from what a person was told: "yes", "no", or "look": it stopped somewhere on its way. isMeanwhile: about the old
  // one being chosen while it went on.
  function gotIt(it, isMeanwhile) {
    if (!it.answer) return 'look';
    const { id, rev, refused } = it.answer;
    if (!refused) return 'yes';
    // (It says that the old one is still chosen. Of one with a switch nothing is: there it's only that the switch is as it was before.)
    if (refused.code === 'not-picked' && (isMeanwhile || !rev)) return isSwitched(it.as) && isMeanwhile ? 'look' : 'no';
    // (Without an id it was refused before anything was done, or the new one was gone on the way.)
    if (!id) return isGone(it) ? 'look' : 'no';
    return isMeanwhile ? 'look' : 'yes';
  }
  // Whether this window has saved that value for the slot, after `from` and while the replacement went on, and not because somebody clicked just that.
  const hasSaved = ({ window, answered }, slot, value, from) => saved.some(({ at, before, after, ...its }) => its.window === window && at > from && at < answered && valueIn(after, slot) === value && valueIn(before, slot) !== value
    && !choices.some(it => it.window === window && it.slot === slot && it.value === value && it.pressed < at && at < it.answered));
  // When that click was saved: the last time before its answer that its slot got its value. (It had it already: when it was clicked.)
  const savedAt = (click, slot, value) => saved.findLast(({ window, at, before, after }) => window === click.window && at > click.pressed && at < click.answered && valueIn(after, slot) === value && valueIn(before, slot) !== value)?.at ?? click.pressed;
  // With this click the slot has one of these states: when another one is just taking its place there, that one gets the choice.
  function chosen(slot, state, click) {
    const now = placed.filter(it => it.window === click.window && it.as === slot && it.old === state.value && it.pressed < click.pressed && click.pressed < it.answered).map(it => [it, gotIt(it, true)]).filter(([, how]) => how !== 'no');
    const sure = now.filter(([, how]) => how === 'yes'), its = sure.length === 1 && now.length === 1 ? sure[0] : now.find(([it]) => hasSaved(it, slot, it.by, savedAt(click, slot, state.value))) ?? sure[0];
    return its ? [...(isGone(its[0]) ? [state] : []), ...chosen(slot, moved(state, its[0]), click)] : [state];   // (gone: the known limit)
  }
  // Whether this Undo is that of the replacement `it`: the old one went by it, or by a later try of the same, and wasn't back since.
  function isUndoOf(back, it) {
    const tries = placed.filter(other => other.window === back.window && other.old === back.id && other.pressed >= it.pressed && other.answered < back.pressed);
    const wasBack = [...restored.filter(other => other.rev === back.rev), ...removed].some(other => other !== back && other.window === back.window && other.id === back.id && isDone(other) && other.pressed > it.answered && other.answered < back.pressed);
    return it.window === back.window && it.old === back.id && !wasBack && tries.some(({ answer }) => answer?.rev === back.rev);
  }

  // What the slot can have when this window has done all that it was asked for before `until`.
  function inWindow(n, slot, before, until) {
    const steps = [], mine = it => it.window === n && it.pressed < until;
    const step = (at, isSure, next) => steps.push([at, now => (isSure ? next(now) : [...now, ...next(now)])]);
    for (const it of choices.filter(mine)) {
      if (it.isRefused) continue;
      const ids = it.used ? idsOf(it) : [];
      if (it.slot === slot) step(it.pressed, !isUnheard(it), () => (it.used && !isSwitch(slot) ? ids : [it.value]).flatMap(value => chosen(slot, { value }, it)));
      // (Used for another moment it's taken out of this one.)
      else if (it.used && slot !== 'skin' && !isSwitch(slot)) step(it.pressed, !isUnheard(it), now => now.map(state => (ids.includes(state.value) ? { value: null } : state)));
    }
    for (const it of placed.filter(mine)) {
      const how = gotIt(it, false), old = switchOf(it.old);
      if (!isSwitch(slot)) { if (it.as === slot) step(it.pressed, true, now => now.flatMap(state => (state.value === it.old && (how === 'yes' || (how === 'look' && hasSaved(it, slot, it.by, it.pressed))) ? chosen(slot, moved(state, it), it) : [state]))); }
      else if (switchOf(it.by) === slot && isSwitched(it.as)) {
        // Its switch: as the old one's was. After that whatever is clicked for either of them, as long as both can be there.
        const late = choices.filter(one => one.window === n && one.slot === old && !one.isRefused && one.pressed > it.pressed && one.pressed < Math.min(it.answered, until)), then = gotIt(it, true);
        const isIts = (value, sure, from) => (sure === 'yes' ? true : sure === 'look' && hasSaved(it, slot, value, from));
        step(it.pressed, true, now => { const its = [...reach(old, n, it.pressed)].filter(value => isIts(value, late.length && then !== 'yes' ? 'look' : how, it.pressed)).map(value => ({ value })); return its.length ? its : now; });
        for (const one of late) if (isIts(one.value, then, savedAt(one, old, one.value))) step(one.pressed, !isUnheard(one) && !isGone(it), () => [{ value: one.value }]);
      }
    }
    if (!isSwitch(slot)) for (const it of restored.filter(mine)) if (isDone(it) || isUnheard(it)) step(it.pressed, !isUnheard(it), now => now.flatMap(state => (state.by && isUndoOf(it, state.by) ? chosen(slot, state.was, it) : [state])));
    return steps.sort(([a], [b]) => a - b).reduce((now, [, next]) => next(now), before);
  }

  // From the first window to this one. What the app has when a window is closed has to be right by then, and is what the next one starts with.
  function reach(slot, last, until = Infinity) {
    const hands = handsIn(slot);
    let states = [{ value: usualOf(slot) }];
    for (let n = 0; n <= last; n++) if (hands.has(n)) {
      states = inWindow(n, slot, states, n === last ? until : Infinity);
      if (windows[n].closed === Infinity || (n === last && until !== Infinity)) continue;
      const left = valueIn(windows[n].left, slot), can = new Set(states.map(({ value }) => value));
      if (!can.has(left)) throw new Error(`window ${n} was closed, and ${slot} had ${left} then, though ${[...can].join(' or ')} was chosen last (it was the only one that chose for it)`);
      states = [{ value: left }];
    }
    return new Set(states.map(({ value }) => value));
  }

  return slot => {
    const hands = [...handsIn(slot)].map(n => windows[n]);
    return hands.some((one, i) => hands.some((other, j) => i < j && one.opened < other.closed && other.opened < one.closed)) ? null : reach(slot, windows.length - 1);
  };
}
