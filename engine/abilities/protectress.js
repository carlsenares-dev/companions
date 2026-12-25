// Fighting like the cat goddess who protects the home (Bastet): a different move each time, never
// the same twice running. Close by mostly a pounce and a few swats, the way a cat plays with what
// it caught; further off the rattle of her sistrum, whose jingling drives evil away, or the light of
// her ankh, which changes it into a sacred scarab; now and then her sacred kittens come running; and
// her strongest, her fierce side: she becomes Sekhmet, the lioness, roars and charges.
//
// In a duel she fights up close ("range": "near"), and the moves that reach far (the sistrum, the
// ankh, the kittens, Sekhmet's roar) are used from afar too (fights.js picks them there).

import { weighted } from '../core.js';
import pawswat from './pawswat.js';
import sistrum from './sistrum.js';
import ankh from './ankh.js';
import kittens from './kittens.js';
import sekhmet from './sekhmet.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel: the special and big ones more than the plain swats). In a
// duel those that reach far land this far apart (reach); Sekhmet costs the other two hits (power).
const AFAR = 64;
export const MOVES = [
  { id: 'pawswat', move: pawswat, near: 4, far: 1.2, duel: 0.8 },
  { id: 'sistrum', move: sistrum, near: 1.6, far: 3, duel: 2.2, reach: AFAR },
  { id: 'ankh', move: ankh, near: 1.3, far: 2.2, duel: 2.2, reach: AFAR },
  { id: 'kittens', move: kittens, near: 1.3, far: 2.2, duel: 2.4, reach: AFAR },
  { id: 'sekhmet', move: sekhmet, near: 1.3, far: 1.6, duel: 2.6, reach: 40, power: 2 },
];
const FAR = 20;

export default {
  label: 'Swats, her sistrum and ankh, her kittens and Sekhmet',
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
