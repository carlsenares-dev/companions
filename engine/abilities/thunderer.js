// Fighting like the king of the gods (Zeus, the Thunderer): a different move each time, never the
// same twice running. Mostly he hurls his thunderbolt or sends chain lightning; close by often a
// thunderclap that blasts along the ground, or he shakes the aegis; and now and then one of the big
// ones: a storm called down out of the sky, his eagle diving with his bolt, or Pegasus bringing the
// lightning.
//
// In a duel he fights from afar ("range": "far"): every move reaches across, so he keeps his
// distance and strikes from there.

import { weighted } from '../core.js';
import thunderbolt from './thunderbolt.js';
import chainlightning from './chainlightning.js';
import thunderclap from './thunderclap.js';
import aegis from './aegis.js';
import stormcloud from './stormcloud.js';
import eagle from './eagle.js';
import pegasus from './pegasus.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel: the special and big ones much more than the plain
// thunderbolt). They all land from afar (reach): fights.js picks them there.
const AFAR = 64;
export const MOVES = [
  { id: 'thunderbolt', move: thunderbolt, near: 3, far: 3.5, duel: 0.5, reach: AFAR },
  { id: 'chainlightning', move: chainlightning, near: 3, far: 2.5, duel: 2, reach: AFAR },
  { id: 'thunderclap', move: thunderclap, near: 3, far: 1.2, duel: 2, reach: AFAR },
  { id: 'aegis', move: aegis, near: 2, far: 1.5, duel: 2, reach: AFAR },
  { id: 'stormcloud', move: stormcloud, near: 1, far: 1.4, duel: 2.5, reach: AFAR },
  { id: 'eagle', move: eagle, near: 0.9, far: 1.2, duel: 2.5, reach: AFAR },
  { id: 'pegasus', move: pegasus, near: 0.8, far: 1, duel: 2.5, reach: AFAR },
];
const FAR = 30;
// The summons' labels on its moves sheet.
const SUMMONED = { eagle: 'Summons: his eagle', pegasus: 'Summons: Pegasus' };

export default {
  label: 'Thunderbolts, storms and the aegis',
  range: 'far',
  moves: MOVES,
  // Each of its moves on its own (the gallery shows them all on its moves sheet): [label, attack(g, mite)].
  showcase: MOVES.map(m => [SUMMONED[m.id] || m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
