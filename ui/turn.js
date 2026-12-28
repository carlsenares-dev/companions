// Turns a switch of one companion in `does`, its own ones as they are saved (setCompanion).
import { forAll } from '../engine/activity.js';
import { attackMoves, can, canByDefault, eventOf } from '../engine/catalog.js';

// What it does without a choice of its own isn't one: switched back to that, the choice goes, and the companion follows what is on for
// everyone again. With an attack those that came later are written down, too, as they are now: what one of those does without a choice of
// its own changes with the first choice among the others (engine/catalog.js).
export function turn(design, does, id, on) {
  const attacks = attackMoves(design), later = attacks.some(one => one.id === id) ? attacks.filter(({ move }) => move.later).map(one => [one.id, can({ design, does }, one.id)]) : [];
  delete does[id];                                         // (the newest is the last: engine/settings.js)
  if (on !== (forAll.events[eventOf(id)] || canByDefault(design, id))) does[id] = on;
  for (const [one, was] of later) does[one] = one === id ? on : was;
}
