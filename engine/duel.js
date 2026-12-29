import { isCurrent } from './core.js';

// The duel going on, for whoever asks at any time: the runtime in every frame, armor that loses a piece with each hit
// (abilities/playerarmor.js). The fights themselves (fights.js) are a file of their own on the website, which a page may
// not have loaded yet, or never does (runtime/fights.js). So who duels is kept here, once for the page, and an ability
// takes it from here, never from fights.js.

let current = null;
// Null when there's none.
export const duelOn = () => (current?.live() ? current : null);
// Whether it's taken by the duel: one of the two, or the friend that is coming to help one of them, who has a run of its own.
export function dueling(me) {
  const D = duelOn(), h = D?.help;
  return !!D && (D.fighters.includes(me) || (h?.me === me && !h.closed && !!h.booked && isCurrent(h.booked)));
}
// Whom the big attack in it is about, from its beginning until all of the duel is over, also what comes once it's decided (the other one is
// helped up): the one whose ultra it is, a friend it does it with, and all it is aimed at. Null when there's none, or none yet.
// (For cover.js: they are in front of a host's windows meanwhile. So are two player skins with their beds, from when they put them up.)
export function bigAttack() {
  const D = current;
  const U = D?.ultra;
  if (D?.beds?.sides) return D.fighters;
  return U ? [U.by, ...(U.friendRun && isCurrent(U.friendRun) ? [U.friend] : []), ...U.targets.filter(me => !U.runs.has(me) || isCurrent(U.runs.get(me)))] : null;
}
// The two are kept out of each other in every frame (bodies.js), until all of it is over, the winner's joy too: once
// everything has moved and before they're drawn.
export function duelApart(now) {
  const D = current;
  if (!D) return;
  // Keep the first fault available even if the next frame succeeds.
  try { D.apart(now); } catch (error) { D.apartError ??= error ?? new Error('Duel frame failed'); }
}
// If the runtime ends the group, take their feet from the last frame into its settling run.
export const releaseDuelFeet = me => (current?.ultra?.release ?? current?.release)?.(me);
// For fights.js: its duel begins, and all of it is over (unless another one has begun meanwhile).
export const duelBegins = D => { current = D; };
export const duelEnds = D => { if (current === D) current = null; };
