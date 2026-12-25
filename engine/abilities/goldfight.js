// Fighting like King Midas: a different move each time, never the same twice running. Close by
// mostly his golden touch (a pest becomes a little gold statue for his pocket), further off a heavy
// gold bar or a shower of coins.
//
// In a duel he goes up close ("range": "near"); the bar and the coins reach the other from further
// off too (fights.js picks among his "moves"), and his touch holds the other there in gold for a
// moment. A mortal king: no god's tempo.

import { weighted } from '../core.js';
import goldtouch from './goldtouch.js';
import goldbar from './goldbar.js';
import coinshower from './coinshower.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// his pixels away), and in a duel (duel), and how far apart its blow still lands in one (reach).
const AFAR = 60;
export const MOVES = [
  { id: 'goldtouch', move: goldtouch, near: 3.4, far: 0.8, duel: 1.6 },
  { id: 'goldbar', move: goldbar, near: 1, far: 2.6, duel: 1.4, reach: AFAR },
  { id: 'coinshower', move: coinshower, near: 1, far: 2.4, duel: 1.4, reach: AFAR },
];
const FAR = 22;

export default {
  label: 'Golden touch, gold bar and coins',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
