// Fighting like a unicorn: horn first. Close by mostly a horn charge, further off mostly a rainbow
// beam from its horn (which turns a pest into a butterfly or a flower), never the same twice running.
//
// In a duel it fights up close ("range": "near"), and its beam still reaches from further off.

import { weighted } from '../core.js';
import { standHere } from '../acts.js';
import horncharge from './horncharge.js';
import rainbowbeam from './rainbowbeam.js';

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'horncharge', move: horncharge, near: 3, far: 1, duel: 1.6, reach: 40 },
  { id: 'rainbowbeam', move: rainbowbeam, near: 1.5, far: 3, duel: 2, reach: 64 },
];
const FAR = 24;

export default {
  label: 'A horn charge or a rainbow beam',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    standHere(me);
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
