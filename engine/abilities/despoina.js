// Fighting like the queen of spring and of the dead (Persephone, "Despoina", the Mistress): a
// different move each time, never the same twice running. Close by mostly a burst of thorns;
// further off a vine that wraps it and tosses it away, a spray of pomegranate seeds, or the touch
// of winter that withers it; and now and then the big one: the narcissus, and the earth opening
// under it.
//
// In a duel she fights up close ("range": "near"), and the moves that reach far are used from afar
// too (fights.js picks them there).

import { weighted } from '../core.js';
import thornburst, { RUN } from './thornburst.js';
import vinetoss from './vinetoss.js';
import seedspray from './seedspray.js';
import withering from './withering.js';
import narcissus from './narcissus.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel: the special and big ones more than the thorns). In a duel
// the thorns land as far as they run, the others this far apart (reach).
const AFAR = 64;
export const MOVES = [
  { id: 'thornburst', move: thornburst, near: 4, far: 0.6, duel: 0.8, reach: RUN },
  { id: 'vinetoss', move: vinetoss, near: 2, far: 2.6, duel: 2.2, reach: AFAR },
  { id: 'seedspray', move: seedspray, near: 1.6, far: 3, duel: 2, reach: AFAR },
  { id: 'withering', move: withering, near: 1.6, far: 2.2, duel: 2, reach: AFAR },
  { id: 'narcissus', move: narcissus, near: 1, far: 1.4, duel: 2.5, reach: AFAR },
];
const FAR = 20;

export default {
  label: 'Thorns, vines, seeds and withering',
  range: 'near',
  moves: MOVES,
  // Each of her moves on its own (the gallery shows them all on her moves sheet): [label, attack(g, mite)].
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near)) || MOVES[0];
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
