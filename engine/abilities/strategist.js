// Fighting like the goddess of wisdom and of strategy in war (Athena): a different move each time,
// never the same twice running, and the right one for where things stand. Close by mostly the
// counter (she reads the attack and turns it back on it); further off her spear thrown, the
// Gorgon's stare from her shield, her owl dropping on it out of the sky, or an olive tree bursting
// up under it; and now and then her great stratagem, the Trojan Horse.
//
// In a duel she fights up close ("range": "near"), like the hoplite she is, and the moves that
// reach far are used from afar too (fights.js picks them there).

import { weighted } from '../core.js';
import counter from './counter.js';
import spearthrow from './spearthrow.js';
import gorgonstare from './gorgonstare.js';
import owl from './owl.js';
import olivestrike from './olivestrike.js';
import trojanhorse from './trojanhorse.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel: the special and big ones more than the counter). In a duel
// all but the counter land this far apart (reach).
const AFAR = 64;
export const MOVES = [
  { id: 'counter', move: counter, near: 4, far: 0.8, duel: 1 },
  { id: 'spearthrow', move: spearthrow, near: 0.5, far: 3, duel: 1.5, reach: AFAR },
  { id: 'gorgonstare', move: gorgonstare, near: 2, far: 2.2, duel: 2.2, reach: AFAR },
  { id: 'owl', move: owl, near: 1.5, far: 2.2, duel: 2.2, reach: AFAR },
  { id: 'olivestrike', move: olivestrike, near: 1.5, far: 2, duel: 2.2, reach: AFAR },
  { id: 'trojanhorse', move: trojanhorse, near: 0.8, far: 1.2, duel: 2.5, reach: AFAR },
];
const FAR = 20;
// The owl's label on her moves sheet (its own is the idle's).
const LABELS = { owl: 'Her owl swoops' };

export default {
  label: 'Spear, shield, Gorgon, owl and stratagems',
  range: 'near',
  moves: MOVES,
  // Each of her moves on its own (the gallery shows them all on her moves sheet): [label, attack(g, mite)].
  showcase: MOVES.map(m => [LABELS[m.id] || m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
