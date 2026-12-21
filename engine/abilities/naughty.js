// Dealing with pests the way Santa deals with the naughty: a lump of coal, or a snowball, never the
// same twice running. Both fly, so in a duel he keeps his distance and throws ("range": "far").

import { weighted } from '../core.js';
import { standHere } from '../acts.js';
import coal from './coal.js';
import snowball from './snowball.js';

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'coal', move: coal, near: 2, far: 2, duel: 1.6 },
  { id: 'snowball', move: snowball, near: 2, far: 2.4, duel: 2 },
];
const FAR = 20;

export default {
  label: 'A lump of coal or a snowball',
  range: 'far',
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
