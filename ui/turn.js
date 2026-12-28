// A press on a switch of one companion, in its choices as they are saved (`does`: turn in engine/catalog.js). With an attack the ones that
// came later are written down, too, as they are now: what one of those does without a choice of its own changes with the
// first choice among the others.
import { attackMoves, can, turn as turnOne } from '../engine/catalog.js';

export function turn(design, does, id, on) {
  const attacks = attackMoves(design), later = attacks.some(one => one.id === id) ? attacks.filter(one => one.move.later).map(one => [one.id, can({ design, does }, one.id)]) : [];
  turnOne(design, does, id, on);
  for (const [one, was] of later) does[one] = one === id ? on : was;
}
