// An animation on its way into the companion it is for, while somebody draws it on a screen of its own (play-editor.js), without
// a page. The host of the companion's editor has every step of it as its draft. The companion's own steps hear nothing of
// that: when somebody is back, all of it is one (visited in work.js).
//
//   const draft = createPlayDraft({ source, name, id, tell })
//   draft.take(out, why)     what play-editor.js's onChange says. Gives what the host answers. Where the companion can't have that, it's a
//                            promise that fails with { problem }
//   draft.now()              the companion as it is with it: what the host was told last, and what stays when somebody goes back
//   draft.problem()          why nobody can go back with it as it is, or null: "colors" (no letter is left for one of its colors) or "file"
//                            (its files have no room for it)
//   draft.used(out)          { source, says, problem }: the companion with it, picked for its moment. out: as play-editor.js's now() gives it,
//                            for one that was only opened: of that nothing was said. says: null, or why it's in there and not picked: "twelve" (there are as many for now and then as there can be) or "fileFull" (there's room for
//                            it, but not for playing it, which takes twice as much). With a problem it can't be used as it is
//   draft.isTold()           whether the host was told anything
//
// source, name: the companion as it was when somebody came. id: of the animation. tell(source): tells the host.
//
// Every answer goes into the source from the beginning, never into what came of the one before: that editor goes on with the
// letters it was opened with. The same answer gives the same source, so whoever compares them sees that nothing is different.
// On the way there it's picked only if it was before: nobody has said yet that they want it. Where it can't be shown (`why`) the last one
// that could be stays, and with "none" there is none at all, so it's the very source from the beginning.
import { hasRoom } from '../room.js';
import { keepPlay, pickedOf } from '../source.js';

export function createPlayDraft({ source: start, name, id, tell }) {
  const wasPicked = pickedOf(start).some(play => play.id === id), made = new WeakMap();   // made: an answer -> what comes of it, by whether it's picked
  let newest = null, now = start, problem = null, isTold = false;

  function withIt(out, pick) {
    if (!out) return { source: start, picked: false, problem: null };
    const known = made.get(out) ?? made.set(out, {}).get(out);
    return (known[pick] ??= put(out, pick));
  }
  function put(out, pick) {
    const got = keepPlay(start, out, { pick });
    return got.problem || got.source === start || hasRoom(got.source, name, start) ? got : { ...got, problem: 'file' };
  }

  function used(out = null) {
    const its = newest ?? out, got = withIt(its, true), asItWas = withIt(its, wasPicked);
    if (got.problem === 'file' && !asItWas.problem) return { source: asItWas.source, says: 'fileFull', problem: null };
    return { source: got.source, says: !its || got.picked || got.problem ? null : 'twelve', problem: got.problem };
  }

  return {
    take(out, why) {
      if (!out && why !== 'none') return undefined;
      newest = out;
      const got = withIt(out, wasPicked), isIn = !got.problem || got.problem === 'file';
      problem = got.problem;
      let answer;
      // (Too large for a file, it's told all the same: whoever closes everything now has it as far as the host can keep it.)
      if (isIn) { now = got.source; isTold = true; answer = tell(now); }
      if (!problem) return answer;
      Promise.resolve(answer).catch(() => {});
      return Promise.reject(Object.assign(new Error(problem), { problem }));
    },
    now: () => now, problem: () => problem, used, isTold: () => isTold,
  };
}
