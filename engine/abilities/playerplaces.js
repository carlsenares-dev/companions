// The places at which a duel (engine/fights.js) asks for something of its own, one set of them for all that it can have at once: the duel of two
// player skins with their beds (playerbedfight.js), what each of them has with it, armor, a drink or a charm (playerextras.js), and what two rivals
// have with each other, whoever they are (rivalry in engine/fight-help.js). Whatever has something to say there joins as a part, and is asked in the
// order of PARTS. Where nothing joins, a duel has none of this. Not an ability itself.
//
// A part has any of these:
//   bows      (g, foe, next)   the beginning of one of the two. next(g, foe) is what would come without this part: the other part's, and the bow
//   must      (me)             a move that can't wait, whatever is coming at it: it comes back, it is thrown, it stands up again
//   turn      (me)             a move of its own. (Something it has to answer comes first: a part looks at that itself)
//   away      (me)             whether it is beaten already and on its way back: then that part alone says what a blow does
//   saves     (me, S)          whether it goes on after the blow that would have been the last. What it wears comes before its bed, so the parts
//                              are asked from the last to the first, and only until one of them says yes
//   sees      (me)             what it sees in the place of the other one
//   frame     (now)            every frame, once everything has been drawn
//   undo      (attack)         what was only there for this duel goes: before its end, however it ends, as often as it is asked for. attack: a big
//                              attack begins, and what would be in its way goes
//   drops     (me)             it has nothing of this with it any more, for the rest of this duel

import { props } from '../stage.js';

const PARTS = ['beds', 'extras', 'rivals'];

// The part `name` of this duel from now on (null: no part any more).
export function joins(D, name, part) { (D.parts ?? opens(D))[name] = part; }

function opens(D) {
  const parts = D.parts = {}, there = () => PARTS.map(name => parts[name]).filter(Boolean);
  const first = (ask, ...about) => { for (const part of there()) { const it = part[ask]?.(...about); if (it) return it; } return null; };
  const eye = { kind: 'parts', owner: null, drawFront(now) {
    if (!D.live()) { D.undo(); return; }
    for (const part of there()) part.frame?.(now);
  } };
  props.add(eye);
  // (Which parts there are can change on the way: no room for the beds, and it goes on with what comes after them.)
  const bows = (k, bow) => (g, foe) => { const part = parts[PARTS[k]]; return k === PARTS.length ? bow(g, foe) : part?.bows ? part.bows(g, foe, bows(k + 1, bow)) : bows(k + 1, bow)(g, foe); };
  Object.assign(D, {
    bows: (g, foe, bow) => bows(0, bow)(g, foe),
    turn: me => first('must', me) ?? first('turn', me),
    sees: me => first('sees', me) ?? undefined,
    saves(me, S) {
      const all = there(), back = all.find(part => part.away?.(me));
      return back ? back.saves(me, S) : all.reverse().some(part => part.saves?.(me, S));
    },
    undo(attack) {
      for (const part of there().reverse()) part.undo?.(attack);
      if (attack) return;
      props.delete(eye);
      for (const g of D.raw.values()) g.waiting?.delete(D.undo);
    },
  });
  // (Whoever gets something else to do is itself again from that moment on, and so is the other one, before what was going on cleans up.)
  for (const g of D.raw.values()) g.waiting?.add(D.undo);
  return parts;
}
