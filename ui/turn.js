// Turns a switch of one companion in `does`, its own ones as they are saved (setCompanion).
import { screenMode } from '../engine/modes.js';
import { forAll } from '../engine/activity.js';
import { attackMoves, can, canByDefault, eventOf } from '../engine/catalog.js';

// What it does without a choice of its own isn't one: switched back to that, the choice goes, and the companion follows what is on for
// everyone again. With an attack those that came later are written down, too, as they are now: what one of those does without a choice of
// its own changes with the first choice among the others (engine/catalog.js).
export function turn(design, does, id, on) {
  const attacks = attackMoves(design), later = attacks.some(one => one.id === id) ? attacks.filter(({ move }) => move.later).map(one => [one.id, can({ design, does }, one.id)]) : [];
  delete does[id];                                         // (the newest is the last: engine/settings.js)
  // In a mode an event can start on even if the catalog says off.
  const event = eventOf(id);
  const inherited = screenMode.mode && event ? can({ design, does }, id) : forAll.events[event] || canByDefault(design, id);
  if (on !== inherited) does[id] = on;
  for (const [one, was] of later) does[one] = one === id ? on : was;
}
