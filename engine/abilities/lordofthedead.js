// Fighting like the lord of the dead (Hades): a different move each time, never the same twice
// running. Close by it's mostly a strike of its bident or the Helm of Darkness, further off mostly
// a wave of underworld fire, the hands of the dead or a swarm of souls; and now and then the big
// one: it calls on the underworld (Cerberus, Charon's boat, the shades of the dead).
//
// In a duel it fights up close ("range": "near"): it goes right up to the other its own way (a
// pool of shadow, its chariot) and picks its move there, or from where it is with a move that
// reaches that far (the fire, the hands, the souls, the helm, the summons).

import { weighted } from '../core.js';
import bident from './bident.js';
import hellfire from './hellfire.js';
import deadhands from './deadhands.js';
import soulswarm from './soulswarm.js';
import darkhelm from './darkhelm.js';
import underworld, { CREATURES } from './underworld.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel: the special and big ones much more than the plain bident
// strike). In a duel the moves that reach from afar still land this far apart (reach): fights.js
// picks them there.
const AFAR = 64;
export const MOVES = [
  { id: 'bident', move: bident, near: 4, far: 0.5, duel: 0.5 },
  { id: 'darkhelm', move: darkhelm, near: 1.6, far: 1.6, duel: 2.2, reach: AFAR },
  { id: 'hellfire', move: hellfire, near: 2, far: 3, duel: 2, reach: AFAR },
  { id: 'deadhands', move: deadhands, near: 1.8, far: 2.6, duel: 2.2, reach: AFAR },
  { id: 'soulswarm', move: soulswarm, near: 1.6, far: 2.4, duel: 2, reach: AFAR },
  { id: 'underworld', move: underworld, near: 1, far: 1.5, duel: 2.5, reach: AFAR },
];
const FAR = 20;

export default {
  label: 'Bident, fire, souls and the dead',
  range: 'near',
  moves: MOVES,
  // Each of its moves on its own, and the summons once with each creature (the gallery shows them
  // all on its moves sheet): [label, attack(g, mite)].
  showcase: [...MOVES.filter(m => m.id !== 'underworld').map(m => [m.move.label, m.move.attack]),
    ...CREATURES.map(([id, creature]) => [`Calls up: ${creature.label}`, (g, mite) => underworld.attack(g, mite, id)])],
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
