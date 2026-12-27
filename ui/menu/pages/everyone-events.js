// What happens now and then on the screen and can be switched for everyone at once (EVENTS in engine/catalog.js): what its one switch
// shows, and what a press on it does. Plain data, without the page.
//
//   whether                                               | the switch     | a press
//   somebody on the screen does it                        | on             | false: nobody does, whatever is set on their own pages
//   nobody does                                           | off            | whatever stands there for everyone goes away, and only if still
//                                                         |                | nobody would do it then, it's true: whoever has no choice of
//                                                         |                | its own does it from now on, also those who come later
//   nobody there can                                      | off, locked    |
//   whoever can has it switched off on its own page       | off, locked    | (nothing said for everyone goes over that)
//   ... and it's off for everyone as well                 | off            | only that goes away, or their own switches would stay locked, too
//
// So with Clawd there parties are his, without him everybody's, and the line beside the switch says whose (`who`, `all`). Nobody's own
// choice is ever changed by it.
import { can, canByDefault, possible } from '../../../engine/catalog.js';
import { asChosen } from '../../../engine/settings.js';

// Which of its habits stands for each. (A party is thrown by some and joined by nearly all: it's there when somebody throws one.)
export const HABITS = { parties: 'party.host', fights: 'fight.duel', bugs: 'pests', evil: 'fight.evil', pointer: 'pointer' };
const ownOf = (me, habit) => asChosen(me).does?.[habit];

// them: those on the screen; events: what is said for everyone (getOptions().events). Gives { on, who, all, why }: who does it, whether
// that is everybody there who can, and why it's locked: 'nobody', 'own' or null.
export function eventNow(event, them, events) {
  const habit = HABITS[event], able = them.filter(me => possible(me.design, habit)), who = able.filter(me => can(asChosen(me), habit));
  const why = !able.length ? 'nobody' : events[event] !== false && able.every(me => ownOf(me, habit) === false) ? 'own' : null;
  return { on: who.length > 0, who, all: who.length === able.length, why };
}
// What is to stand there for everyone after a press: true, false, or null for nothing.
export function pressedTo(event, them, events) {
  const habit = HABITS[event], able = them.filter(me => possible(me.design, habit));
  if (eventNow(event, them, events).on) return false;
  const does = me => ownOf(me, habit) ?? canByDefault(me.design, habit);
  return able.some(does) || able.every(me => ownOf(me, habit) === false) ? null : true;
}
export const withEvent = (events, event, value) => { const { [event]: _, ...others } = events; return value === null ? others : { ...others, [event]: value }; };
