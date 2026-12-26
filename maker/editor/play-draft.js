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
//   draft.problem()          why nobody can go back with it as it is, or null: "colors" (no letter is left for one of its colors) or "file"
//                            (its files have no room for it)
//   draft.used(out)          { source, says, problem, begun }: the companion with it, picked for its moment. out: as play-editor.js's now() gives it,
//                            for one that was only opened: of that nothing was said. says: null, or why it's in there and not picked: "twelve" (there are as many for now and then, or as many dances, as there can be) or "fileFull" (there's room for
//                            it, but not for playing it, which takes twice as much). With a problem it can't be used as it is
//   draft.isTold()           whether the host was told anything
//   draft.isNewest()         whether that is what take() heard of last, and it can stay so. Not while that can't be shown: the host has an
//                            older one then
//
// source, name: the companion as it was when somebody came. id: of the animation. tell(source): tells the host.
//
// Every answer goes into the source from the beginning, never into what came of the one before: that editor goes on with the
// letters it was opened with. The same answer gives the same source, so whoever compares them sees that nothing is different.
// On the way there it's picked only if it was before: nobody has said yet that they want it. Where it can't be shown (`why`) the last one
// that could be stays, with the problem that one has, and with "none" there is none at all, so it's the very source from the beginning.
import { hasRoom } from '../room.js';
import { keepPlay, pickedOf } from '../source.js';

export function createPlayDraft({ source: start, name, id, tell }) {
  const wasPicked = pickedOf(start).some(play => play.id === id), made = new WeakMap();   // made: an answer -> what comes of it, by whether it's picked
  let newest = null, begun = false, now = start, problem = null, isTold = false, isBehind = false;   // isBehind: the last thing heard was of one that can't be shown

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
  // Why one that was to be picked isn't. (Only for now and then, and to dance, others can have all the places.)
  const saysOf = got => (got.picked || got.problem ? null : 'twelve');
  function used(out = null) {
    const its = newest ?? out, got = withIt(its, true), asItWas = withIt(its, wasPicked);
    if (got.problem === 'file' && !asItWas.problem) return { source: asItWas.source, says: 'fileFull', problem: null, begun };
    return { source: got.source, says: its && saysOf(got), problem: got.problem, begun };
  }

  return {
    take(out, why, isBegun = false) {
      isBehind = !out && why !== 'none';
      // (What keeps somebody here is still the one before, so that is what there is to say.)
      if (isBehind) return problem ? refused() : undefined;
      newest = out; begun = !!out && isBegun;
      const got = withIt(out, wasPicked), isIn = !got.problem || got.problem === 'file';
      problem = got.problem;
      let answer;
      // (Too large for a file, it's told all the same: whoever closes everything now has it as far as the host can keep it.)
      if (isIn) { now = got.source; isTold = true; answer = tell(now); }
      if (!problem) return answer;
      Promise.resolve(answer).catch(() => {});
      return refused();
    },
    now: () => now, problem: () => problem, used, isTold: () => isTold, isNewest: () => !problem && !isBehind,
    back: () => ({ source: now, says: wasPicked && newest ? saysOf(withIt(newest, true)) : null, begun }),
  };
}
