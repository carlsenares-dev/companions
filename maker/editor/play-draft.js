// An animation on its way into the companion it is for, while somebody draws it on a screen of its own (play-editor.js), without
// a page. The host of the companion's editor has every step of it as its draft. The companion's own steps hear nothing of
// that: when somebody is back, all of it is one (visited in work.js).
//
//   const draft = createPlayDraft({ source, name, id, tell })
//   draft.take(out, why, begun)     what play-editor.js's onChange says. Gives what the host answers. Where the companion can't have that, it's a
//                            promise that fails with { problem }
//   draft.now()              the companion as it is with it: what the host was told last, and what stays when somebody goes back
//   draft.back()             { source, says, begun }: that, and why it isn't picked any more although it was: "twelve", as below. Else null.
//                            begun: whether all of its pictures were made since somebody came
//   draft.problem()          why nobody can go back: no letter left ("colors"), no room ("file") or no draft ("wrong")
//   draft.used(out, current) { source, says, problem, begun }: the companion with it, picked for its moment. current: play-editor.js's now(),
//                            with the state on the grid, even when the draft says something else. Without it, the last draft or out is used.
//                            says: null, or why it's in there and not picked: "twelve" (there are as many for now and then, or as many dances, as there can be) or "fileFull" (there's room for
//                            it, but not for playing it, which takes twice as much). With a problem it can't be used as it is
//   draft.isTold()           whether the host was told anything
//   draft.isNewest()         whether that is what take() heard of last, and it can stay so
//
// source, name: the companion as it was when somebody came. id: of the animation. tell(source): tells the host.
//
// Every answer goes into the source from the beginning, never into what came of the one before: that editor goes on with the
// letters it was opened with. The same answer gives the same source, so whoever compares them sees that nothing is different.
// On the way there it's picked only if it was before. Even pictures that can't play can be kept. With "none" there's nothing at all.
import { hasRoom } from '../room.js';
import { keepPlay, pickedOf } from '../source.js';

export function createPlayDraft({ source: start, name, id, tell }) {
  const wasPicked = pickedOf(start).some(play => play.id === id), made = new WeakMap();   // made: an answer -> what comes of it, by whether it's picked
  let newest = null, begun = false, now = start, problem = null, isTold = false, unplayable = null;

  function withIt(out, pick) {
    if (!out) return { source: start, picked: false, problem: null };
    const known = made.get(out) ?? made.set(out, {}).get(out);
    return (known[pick] ??= put(out, pick));
  }
  function put(out, pick) {
    const got = keepPlay(start, out, { pick });
    return got.problem || got.source === start || hasRoom(got.source, name, start) ? got : { ...got, problem: 'file' };
  }

  const refused = () => Promise.reject(Object.assign(new Error(problem), { problem }));
  // Why one that was to be picked isn't. (All twelve places for the moment can be taken.)
  const saysOf = got => (got.picked || got.problem ? null : 'twelve');
  function used(out = null, current) {
    // The check can have been for an earlier step.
    const why = current ? current.problem : unplayable && (problem ?? unplayable), madeHere = current?.begun ?? begun;
    if (why) return { source: now, says: null, problem: why, begun: madeHere };
    const its = current ? out : newest ?? out, got = withIt(its, true), asItWas = withIt(its, wasPicked);
    if (got.problem === 'file' && !asItWas.problem) return { source: asItWas.source, says: 'fileFull', problem: null, begun: madeHere };
    return { source: got.source, says: its && saysOf(got), problem: got.problem, begun: madeHere };
  }

  return {
    take(out, why, isBegun = false) {
      const opening = !out && (why === 'none' || why === 'opening');
      unplayable = opening ? null : why;
      if (!out && !opening) { problem = why; return refused(); }
      newest = out; begun = !!out && isBegun;
      const got = withIt(out, wasPicked), isIn = !got.problem || got.problem === 'file';
      problem = got.problem;
      let answer;
      // (Too large for a file, it's told all the same: whoever closes everything now has it as far as the host can keep it.)
      if (isIn && (out || now !== start)) { now = got.source; isTold = true; answer = tell(now); }
      if (!problem) return answer;
      Promise.resolve(answer).catch(() => {});
      return refused();
    },
    now: () => now, problem: () => problem, used, isTold: () => isTold, isNewest: () => !problem,
    back: () => ({ source: now, says: wasPicked && newest ? saysOf(withIt(newest, true)) : null, begun }),
  };
}
