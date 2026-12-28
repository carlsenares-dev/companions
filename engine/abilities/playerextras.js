// What a player skin can have with it in a duel beside its weapons (playerweapons.js): armor it puts on for it (playersuit.js), a drink
// (playerdrink.js) or a charm at its neck (playercharm.js). One of the three at the most, drawn once for each of the two and for each
// duel, and what can't be used in that one is left out. Now and then it has none. Not an ability itself.
//
// The duel (engine/fights.js) knows none of them. It only asks, at a few places, whoever has put an answer there:
//   bows      a skin that puts on armor does that in the place of the bow, and the other one looks at it
//   turn      a move of its own (a sip), or one for the other one (it looks for somebody that has gone out of its sight)
//   saves     whether somebody stays up at the blow that would beat it
//   undo      what was only there for this duel goes: before the end of it and, for the drinks, before a big attack
//
//   sees      what one of them sees in the place of the other one, when it can't see that one
//
// Each part is what one of them can have ({ frame, bows, bowed, turn, asks, saves, undo, ghost }, all of them optional), or null when it has
// no use for it here. frame(now) comes in every frame, once everything has been drawn; asks() is a move for the other one.

import { hash } from '../core.js';
import { props } from '../stage.js';
import { charm } from './playercharm.js';
import { DRINKS, drink } from './playerdrink.js';
import { suit } from './playersuit.js';

// Which one: armor and a drink one time of three each, the charm one of five, and else none. Of the drinks each as often as the others.
// (From the number that also decides its weapons, but by itself: which weapons it has says nothing about it.)
export function drawn(seed) {
  const roll = hash(seed, 3, 17);
  return roll < 1 / 3 ? 'armor' : roll < 2 / 3 ? DRINKS[Math.floor(DRINKS.length * hash(seed, 4, 17))] : roll < 13 / 15 ? 'charm' : null;
}
// Whether it drinks at once, or only when it is behind.
const waits = seed => hash(seed, 5, 17) < 0.5;
// (What is drawn for a strip, a film or a test, in the place of that: one name for everybody or { a companion's id: name }, and when.)
export const DRAWN = { id: undefined, late: undefined };

// For one of the two as the duel begins. Gives what it drew (id), and whether it has made use of it (used).
export function extras(D, me, f, seed) {
  const { id: set } = DRAWN, id = set === undefined ? drawn(seed) : typeof set === 'object' && set ? set[me.design.id] ?? null : set, tell = { id, used: false };
  const foe = D.fighters.find(o => o !== me), about = { D, me, f, foe, o: D.f.get(foe), tell, late: DRAWN.late ?? waits(seed) };
  const part = id && (id === 'armor' ? suit(about) : id === 'charm' ? charm(about) : drink(about, id));
  if (part) (D.extras ?? answers(D)).set(me, part);
  return tell;
}

function answers(D) {
  const parts = D.extras = new Map(), other = me => parts.get(D.fighters.find(o => o !== me));
  const eye = { kind: 'extras', owner: null, drawFront(now) {
    if (D.live()) for (const part of parts.values()) part.frame?.(now); else D.undo();
  } };
  props.add(eye);
  D.bows = async (g, foe, bow) => {
    const own = parts.get(g.me);
    await (own?.bows ? own.bows(g, foe, bow) : bow(g, foe));
    await other(g.me)?.bowed?.(g);
  };
  D.sees = me => other(me)?.ghost?.();
  D.turn = me => parts.get(me)?.turn?.() ?? other(me)?.asks?.() ?? null;
  // (Not where it has been settled who wins, by a god, by a friend who comes to help or because the other one is beaten already: a charm changes
  // nothing about that.)
  D.saves = (me, S) => !D.favor && !D.gods && D.fighters.every(q => D.f.get(q).hp > 0) && !!parts.get(me)?.saves?.(S);
  D.undo = attack => {
    for (const part of parts.values()) part.undo?.(attack);
    if (attack) return;
    props.delete(eye);
    for (const g of D.raw.values()) g.waiting?.delete(D.undo);
  };
  // (Whoever gets something else to do is itself again from that moment on, and so is the other one, before what was going on cleans up.)
  for (const g of D.raw.values()) g.waiting?.add(D.undo);
  return parts;
}
