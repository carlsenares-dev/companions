// What a player skin can have with it in a duel beside its weapons (playerweapons.js): armor it puts on for it (playersuit.js), a drink
// (playerdrink.js) or a charm at its neck (playercharm.js). One of the three at the most, drawn once for each of the two and for each
// duel, and what can't be used in that one is left out. Now and then it has none. Not an ability itself.
//
// Each is { frame, bows, bowed, must, turn, asks, saves, undo, ghost }, all of them optional, or null when it has no use for it here:
//   bows      a skin that puts on armor does that in the place of the bow, and the other one looks at it (bowed)
//   must      a move that can't wait
//   turn      a move of its own (a sip), and asks: one for the other one (it looks for somebody that has gone out of its sight)
//   saves     whether somebody stays up at the blow that would beat it
//   ghost     what the other one sees in the place of it, when it can't see it
//   undo      what was only there for this duel goes: before the end of it and, for the drinks, before a big attack
// Together they are one part of the duel (playerplaces.js says when that asks for what).

import { hash } from '../core.js';
import { charm } from './playercharm.js';
import { DRINKS, drink } from './playerdrink.js';
import { joins } from './playerplaces.js';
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
  const has = D.extras = new Map(), other = me => has.get(D.fighters.find(o => o !== me));
  joins(D, 'extras', {
    frame(now) { for (const it of has.values()) it.frame?.(now); },
    async bows(g, foe, next) {
      const own = has.get(g.me);
      await (own?.bows ? own.bows(g) : next(g, foe));
      await other(g.me)?.bowed?.(g);
    },
    must: me => has.get(me)?.must?.(),
    turn: me => has.get(me)?.turn?.() ?? other(me)?.asks?.(),
    sees: me => other(me)?.ghost?.(),
    // (Not where it has been settled who wins, by a god, by a friend who comes to help or because the other one is beaten already: a charm changes
    // nothing about that. Whoever is to win anyway has it break in the place of a last hit that doesn't count.)
    saves: (me, S) => (!D.favor || (D.favor.winner === me && !D.favor.god && !D.favor.lastHit && !D.favor.ends)) && !D.gods && D.fighters.every(q => D.f.get(q).hp > 0) && !!has.get(me)?.saves?.(S),
    undo(attack) { for (const it of has.values()) it.undo?.(attack); },
    drops(me) { has.get(me)?.undo?.(); has.delete(me); },
  });
  return has;
}
