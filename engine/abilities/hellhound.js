// Fighting like the hound of the underworld (Cerberus): a different move each time, never the same
// twice running. Close by mostly its three heads biting in turn or a pounce through fire, further
// off mostly fire from all three heads.
//
// In a duel it fights up close ("range": "near") and its fire reaches from afar too (fights.js
// picks among its "moves").

import { weighted } from '../core.js';
import tribite from './tribite.js';
import triplefire from './triplefire.js';
import hellpounce from './hellpounce.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel), and how far apart its fire still lands in one (reach).
export const MOVES = [
  { id: 'tribite', move: tribite, near: 4, far: 1, duel: 1 },
  { id: 'triplefire', move: triplefire, near: 2, far: 4, duel: 1.6, reach: 64 },
  { id: 'hellpounce', move: hellpounce, near: 2.5, far: 2.5, duel: 1.6 },
];
const FAR = 24;

export default {
  label: 'Bites, fire and a pounce',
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
