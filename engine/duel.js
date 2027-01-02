import { isCurrent } from './core.js';

// The duel going on, for whoever asks at any time: the runtime in every frame, armor that loses a piece with each hit
// (abilities/playerarmor.js). The fights themselves (fights.js) are a file of their own on the website, which a page may
// not have loaded yet, or never does (runtime/fights.js). So who duels is kept here, once for the page, and an ability
// takes it from here, never from fights.js.

// Who begins one with whom is here, too, as that is asked before there are any fights (who wins it is in who-wins.js). These never begin one with each
// other, nor does one of them go for the other as an evil one. (Somebody who asks for it gets it.)
const NEVER = { ares: 'aphrodite', cupid: 'aphrodite', apollo: 'artemis' };
const never = (a, b) => NEVER[a.design.id] === b.design.id;
export const mayBegin = (a, b) => a !== b && !never(a, b) && !never(b, a);

let current = null;
// Null when there's none.
export const duelOn = () => (current?.live() ? current : null);
// Whether it's taken by the duel: one of the two, or the friend that is coming to help one of them and who comes along, who have runs of their own.
export function dueling(me) {
  const D = duelOn();
  return !!D && (D.fighters.includes(me) || [D.help, ...(D.help?.also ?? [])].some(h => h?.me === me && !h.closed && !!h.booked && isCurrent(h.booked)));
}
// Whom the big attack in it is about, from its beginning until all of the duel is over, also what comes once it's decided (the other one is
// helped up): the one whose ultra it is, a friend it does it with, and all it is aimed at. Null when there's none, or none yet.
// (For cover.js: they are in front of a host's windows meanwhile. So are two player skins with their beds, from when they put them up.)
export const bigAttack = () => current?.inFront?.() ?? null;
// After everything has moved and before drawing, through the winner's joy.
export const duelApart = now => current?.beforeDraw?.(now);
// If the runtime ends the group, take their feet from the last frame into its settling run.
export const releaseDuelFeet = me => (current?.ultra?.release ?? current?.release)?.(me);
// For fights.js: its duel begins, and all of it is over (unless another one has begun meanwhile).
export const duelBegins = D => { current = D; };
export const duelEnds = D => { if (current === D) current = null; };
