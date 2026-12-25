// Fighting like the god of war (Ares): a different move each time, never the same twice running.
// Close by it's mostly the spear thrust or the shield charge, further off mostly the spear throw,
// the war cry or the shield throw; and now and then one of the big ones: fire rained down from
// above, the double axe, or creatures from his myths summoned to fight for him.
//
// In a duel it fights up close ("range": "near"): it goes right up to the other, its own way (his
// chariot, a mighty leap), and picks its move there. The moves that reach far (the throws, the
// fire, the summons) work just as well up close.

import { weighted } from '../core.js';
import thrust from './thrust.js';
import spearthrow from './spearthrow.js';
import shieldbash from './shieldbash.js';
import warcry from './warcry.js';
import shieldthrow from './shieldthrow.js';
import firestorm from './firestorm.js';
import labrys from './labrys.js';
import summon, { CREATURES } from './summon.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel: the special and big ones much more than the plain
// thrust). In a duel the throws, the fire and the summons still land this far apart (reach), and
// the big ones cost the other two hits (power): fights.js picks them there.
const AFAR = 64;
export const MOVES = [
  { id: 'thrust', move: thrust, near: 4, far: 1.5, duel: 0.5 },
  { id: 'shieldbash', move: shieldbash, near: 3, far: 2, duel: 1.2 },
  { id: 'warcry', move: warcry, label: 'War cry', near: 2, far: 2.5, duel: 1.2 },
  { id: 'spearthrow', move: spearthrow, near: 0.4, far: 3.5, duel: 2, reach: AFAR },
  { id: 'shieldthrow', move: shieldthrow, near: 1.5, far: 2.4, duel: 2, reach: AFAR },
  { id: 'firestorm', move: firestorm, near: 1.5, far: 2.2, duel: 2.5, reach: AFAR, power: 2 },
  { id: 'labrys', move: labrys, near: 2, far: 1.2, duel: 2.5, power: 2 },
  { id: 'summon', move: summon, near: 1.2, far: 1.6, duel: 2.5, reach: AFAR, power: 2 },
];
const FAR = 20;

export default {
  label: 'War weapons',
  range: 'near',
  moves: MOVES,
  // Each of its moves on its own, and the summons once with each creature (the gallery shows them
  // all on its moves sheet): [label, attack(g, mite)].
  showcase: [...MOVES.filter(m => m.id !== 'summon').map(m => [m.label ?? m.move.label, m.move.attack]),
    ...CREATURES.map(([id, creature]) => [`Summons: ${creature.label}`, (g, mite) => summon.attack(g, mite, id)])],
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
