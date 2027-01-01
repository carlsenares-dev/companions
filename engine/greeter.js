// Who greets the person in a way of its own: `toYou` of an ability among its own things (abilities.js), as long as that one is
// switched on. Everybody else hops when it's clicked and does nothing about a pointer beyond playing with it.
import { ability } from './abilities.js';
import { can, ownIdle } from './catalog.js';

export const greeter = me => {
  for (const id of ownIdle(me.design)) { const { toYou } = ability(id) ?? {}; if (toYou && can(me, id)) return toYou; }
  return null;
};
// Whether it can do that where it is: it has something under its feet.
export const canGreet = me => !!me.anchor && me.anchor.rest !== 'hang';
