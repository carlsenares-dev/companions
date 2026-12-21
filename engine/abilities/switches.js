// Dealing with pests the way Krampus deals with the naughty: a swat with his switches, or into the
// basket on his back and off he stomps with it, never the same twice running. He goes right up to
// them, so in a duel he fights up close ("range": "near").

import { weighted } from '../core.js';
import { standHere } from '../acts.js';
import switchswat from './switchswat.js';
import basketgrab from './basketgrab.js';

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'switchswat', move: switchswat, near: 3, far: 2, duel: 1.6 },
  { id: 'basketgrab', move: basketgrab, near: 2, far: 2.4, duel: 1.4 },
];
const FAR = 20;

export default {
  label: 'His switches or his basket',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    standHere(me);                                         // (up off an edge he sat on)
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
