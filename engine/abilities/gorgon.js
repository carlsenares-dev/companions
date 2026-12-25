// Fighting like the Gorgon (Medusa): a different move each time, never the same twice running.
// Close by mostly her snakes snapping or her tail lashing, further off her stone gaze or a snake
// spitting venom.
//
// In a duel she fights up close ("range": "near"); her gaze and her venom reach from afar too
// (fights.js picks among her "moves"), and her gaze holds the other there as stone for a moment.

import { weighted } from '../core.js';
import stonegaze from './stonegaze.js';
import snakebite from './snakebite.js';
import tailslam from './tailslam.js';
import venomspit from './venomspit.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel), and how far apart its blow still lands in one (reach).
const AFAR = 64;
export const MOVES = [
  { id: 'snakebite', move: snakebite, near: 3, far: 0.6, duel: 1.4, reach: 20 },
  { id: 'tailslam', move: tailslam, near: 2.2, far: 0.4, duel: 1.4 },
  { id: 'stonegaze', move: stonegaze, near: 2, far: 3, duel: 2, reach: AFAR },
  { id: 'venomspit', move: venomspit, near: 0.8, far: 2.4, duel: 1.4, reach: AFAR },
];
const FAR = 22;

export default {
  label: 'Stone gaze, snakes and tail',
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
