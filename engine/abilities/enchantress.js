// Fighting like the goddess of love (Aphrodite): with charm, a different move each time, never the
// same twice running. Close by mostly a dazzling flash of her beauty; further off a kiss blown its
// way that makes it swoon and float off in hearts, or a thorny rose vine that creeps over and
// coils round it; and now and then her son Eros flutters in and shoots it with one of his arrows.
//
// In a duel she fights from a little way off ("range": "near" with moves that reach far), and the
// moves that reach far are used from afar too (fights.js picks them there).

import { weighted } from '../core.js';
import { pointOf } from '../companion.js';
import dazzle from './dazzle.js';
import blownkiss, { kissFrom } from './blownkiss.js';
import eros from './eros.js';
import thornvine from './thornvine.js';

const LIPS = [11, 11];              // her fingertips at her lips, in her side view

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel: the special and big ones more than the dazzle). In a duel
// those that reach far land this far apart (reach).
const AFAR = 64;
export const MOVES = [
  { id: 'dazzle', move: dazzle, near: 4, far: 1, duel: 1 },
  { id: 'blownkiss', move: { ...blownkiss, attack: kissFrom(me => pointOf(me, LIPS)) }, near: 1.5, far: 3, duel: 2.2, reach: AFAR },
  { id: 'thornvine', move: thornvine, near: 2, far: 2, duel: 2.2, reach: AFAR },
  { id: 'eros', move: eros, near: 1.2, far: 2.2, duel: 2.5, reach: AFAR },
];
const FAR = 20;

export default {
  label: 'Beauty, kisses, roses and Eros',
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
