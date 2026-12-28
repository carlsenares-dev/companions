// Armor for one duel, for the player skins: its own set (playerarmor.js), put on in the place of the bow. A nod to the other one, and it all
// comes clattering down on it, piece after piece, in little more than a second. The other one takes a step back and has a look.
//
// From then on it is the armor it always is: every hit knocks some of it off. Whatever is left of it goes with the duel, however that ends, and
// only that: what it had on before stays on, and so does what somebody chose for it meanwhile. One that wears armor already, or other clothes,
// keeps to those. Not an ability itself.

import { env, isCurrent, animate, clamp, easeOut, paced, Cancelled } from '../core.js';
import { cast } from '../companion.js';
import { dropSuit, ownSet, roomFor } from './playerarmor.js';
import { LIVES } from './playerarmorlives.js';
import { putOn } from './playerdressing.js';
import { armored } from './playerunseen.js';
import { smooth } from './playersewing.js';

const NOD = 230;                                                       // ms: the nod
// So much of the time it takes on any other day (eight to ten seconds): with each of them it is a second and a quarter.
const PACE = { moonarmor: 0.087, lionarmor: 0.097, thornarmor: 0.112 };

export function suit({ D, me, foe, tell }) {
  const set = ownSet(me.design);
  // (It keeps what it has on, even when all of that is knocked off it.)
  if (armored(me)) { if (me.over) me.over.stays = true; return null; }
  if (!D.friendly || me.outfit.body !== 'none' || !me.anchor || !roomFor(me, set)) return null;
  let mine = null, over = false;
  return {
    async bows(g) {
      const way = Math.sign(foe.x - me.x) || 1;
      me.rotAround = 'feet'; me.pose.eyes = 'closed';
      try { await animate(NOD, g, t => { me.rot = way * 0.24 * Math.sin(Math.PI * smooth(t)); }); } finally { me.rot = 0; }
      me.pose.eyes = 'center';
      if (over || !D.live()) return;
      const dressing = putOn(paced(g, PACE[set.id]), set, { life: LIVES[set.id] });
      mine = me.over;
      // (Other clothes chosen for it in the middle of that: it goes on in those.)
      try { await dressing; mine = me.over; tell.used = true; } catch (e) { if (!(e instanceof Cancelled) || !isCurrent(g)) throw e; }
    },
    async bowed(g) {
      const it = g.me, away = Math.sign(it.x - me.x) || 1, { step, face, mark } = D.support ?? {};
      if (!step || !tell.used && !mine) return;
      face(it, me); mark(it);
      it.pose.eyes = 'wide';
      let done = 0;
      try { await animate(420, g, t => { const x = away * 8 * env.S * easeOut(clamp(1.6 * t, 0, 1)); step(D, it, x - done); done = x; it.rot = away * 0.12 * Math.sin(Math.PI * t); }); } finally { it.rot = 0; it.pose.legs = 'stand'; }
      it.pose.eyes = 'center';
    },
    undo(attack) {
      if (attack || over) return;
      over = true;
      if (mine && me.over === mine) dropSuit(me, cast.includes(me));
    },
  };
}
