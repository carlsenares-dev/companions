// What a slot of a companion's choices (maker/choices.js) has to have in the end, worked out from what a person clicked and was told, for
// tools/own-animations-chance.test.mjs. Only where the windows that had a hand in that slot were open one after the other: then what was
// clicked last is the one right answer. Of two windows that choose at the same moment the last request to arrive wins (a known limit), and
// nobody can tell from the clicks which one that was.
//
//   const expected = lastChosen({ windows, choices, placed, restored, removed, idsOf, switchOf, valueIn });
//   expected(slot)      a Set of what is right, or null when two windows that were open together had a hand in it
//
// It's one value. More of them only where a person wasn't told what became of something: a window was closed before the answer, or a
// replacement stopped halfway, and the old one was chosen while it went on.
//
// Each of these has the number of its window, when it was pressed and when it was answered (Infinity: never):
//   choices    { slot, value, isRefused, used, from, id }: used by "Use it" (else undefined), opened as `from`, kept as `id`
//   placed     { old, by, as, answer }: `by` was to take the place of `old`
//   restored   { id, rev, answer }, removed { id, answer }
// windows[n] is { opened, closed, left }: left is what the app had chosen when it was closed. idsOf(choice): the ids it can have been kept under.
const isDone = ({ answer }) => !!answer && !answer.refused, isUnheard = ({ answered }) => answered === Infinity;

export function lastChosen({ windows, choices, placed, restored, removed, idsOf, switchOf, valueIn }) {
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
  // Whether the new one got the place: "yes", "no" or "either". isMeanwhile: the old one was only chosen while it went on.
  function gotIt(it, isMeanwhile) {
    if (!it.answer) return 'either';
    const { id, rev, refused } = it.answer;
    if (!refused) return 'yes';
    if (refused.code === 'not-picked' && !rev) return 'no';
    // (Without an id it was refused before anything was done, or the new one was deleted on the way.)
    if (!id) return removed.some(gone => gone.window === it.window && gone.id === it.by && gone.pressed < it.answered) ? 'either' : 'no';
    return isMeanwhile ? 'either' : 'yes';
  }
  // This one was chosen for the slot at that moment: when another one is just taking its place there, that one gets the choice.
  function chosen(slot, state, at, n) {
    const now = placed.filter(it => it.window === n && it.as === slot && it.old === state.value && it.pressed < at && at < it.answered).map(it => [it, gotIt(it, true)]), sure = now.some(([, how]) => how === 'yes');
    return [...(sure ? [] : [state]), ...now.filter(([, how]) => how === 'yes' || (!sure && how === 'either')).flatMap(([it]) => chosen(slot, moved(state, it), at, n))];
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
      if (it.slot === slot) step(it.pressed, !isUnheard(it), () => (it.used && !isSwitch(slot) ? ids : [it.value]).flatMap(value => chosen(slot, { value }, it.pressed, n)));
      // (Used for another moment it's taken out of this one.)
      else if (it.used && slot !== 'skin' && !isSwitch(slot)) step(it.pressed, !isUnheard(it), now => now.map(state => (ids.includes(state.value) ? { value: null } : state)));
    }
    for (const it of placed.filter(mine)) {
      const how = gotIt(it, false), old = switchOf(it.old);
      if (!isSwitch(slot)) { if (how !== 'no' && it.as === slot) step(it.pressed, how === 'yes', now => now.flatMap(state => (state.value === it.old ? chosen(slot, moved(state, it), it.pressed, n) : [state]))); }
      else if (switchOf(it.by) === slot && it.as === 'idle' && how !== 'no') {
        // Its switch: as the old one's was. After that whatever is clicked for either of them, as long as both can be there.
        step(it.pressed, how === 'yes', () => [...reach(old, n, it.pressed)].map(value => ({ value })));
        const late = gotIt(it, true);
        if (late !== 'no') for (const one of choices) if (one.window === n && one.slot === old && !one.isRefused && one.pressed > it.pressed && one.pressed < Math.min(it.answered, until)) step(one.pressed, late === 'yes' && !isUnheard(one), () => [{ value: one.value }]);
      }
    }
    if (!isSwitch(slot)) for (const it of restored.filter(mine)) if (isDone(it) || isUnheard(it)) step(it.pressed, !isUnheard(it), now => now.flatMap(state => (state.by && isUndoOf(it, state.by) ? chosen(slot, state.was, it.pressed, n) : [state])));
    return steps.sort(([a], [b]) => a - b).reduce((now, [, next]) => next(now), before);
  }

  // From the first window to this one. What the app has when a window is closed has to be right by then, and is what the next one starts with.
  function reach(slot, last, until = Infinity) {
    const hands = handsIn(slot);
    let states = [{ value: usualOf(slot) }];
    for (let n = 0; n <= last; n++) if (hands.has(n)) {
      states = inWindow(n, slot, states, n === last ? until : Infinity);
      if (n === last || windows[n].closed === Infinity) continue;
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
