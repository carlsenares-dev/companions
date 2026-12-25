// Hunting like the goddess of the hunt (Artemis): a different move each time, never the same twice
// running. Mostly a single perfect shot; close by often a leap back with a shot from the air,
// further off an arrow that splits in three or a volley that rains down; and now and then one of
// the big ones: an arrow of moonlight, her hounds let loose, or her golden-horned hind.
//
// In a duel she fights from afar ("range": "far"): every move reaches across, so she keeps her
// distance and shoots from there.

import { weighted } from '../core.js';
import silvershot from './silvershot.js';
import splitshot from './splitshot.js';
import leapshot from './leapshot.js';
import volley from './volley.js';
import moonarrow from './moonarrow.js';
import hounds from './hounds.js';
import hind from './hind.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// her pixels away), and in a duel (duel: the special and big ones much more than the plain shot).
// They all land from afar (reach): fights.js picks them there.
const AFAR = 64;
export const MOVES = [
  { id: 'silvershot', move: silvershot, near: 3, far: 3.5, duel: 0.5, reach: AFAR },
  { id: 'leapshot', move: leapshot, near: 3, far: 0.6, duel: 2, reach: AFAR },
  { id: 'splitshot', move: splitshot, near: 1.4, far: 2.6, duel: 2, reach: AFAR },
  { id: 'volley', move: volley, near: 1.2, far: 2.4, duel: 2, reach: AFAR },
  { id: 'moonarrow', move: moonarrow, near: 1, far: 1.4, duel: 2.5, reach: AFAR },
  { id: 'hounds', move: hounds, near: 0.9, far: 1.2, duel: 2.5, reach: AFAR },
  { id: 'hind', move: hind, near: 0.8, far: 1.1, duel: 2.5, reach: AFAR },
];
const FAR = 30;

export default {
  label: 'Silver arrows, her hounds and the moon',
  range: 'far',
  moves: MOVES,
  // Each of her moves on its own (the gallery shows them all on her moves sheet): [label, attack(g, mite)].
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
