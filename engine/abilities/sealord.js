// Fighting like the god of the sea (Poseidon): a different move each time, never the same twice
// running. Close by it's mostly the trident thrust; further off the trident hurled, the jet of
// water and the shaking of the earth; and now and then one of the big ones: a tidal wave,
// Charybdis the whirlpool, or the creatures of the sea called up to fight for it.
//
// In a duel it fights from afar ("range": "far"): the sea fights for it, and it keeps its distance
// (fights.js picks its moves there: the special and big ones much more than the plain thrust, and
// from afar only those that reach that far; the thrust only up close, where the other is in reach
// of the trident).

import { weighted } from '../core.js';
import tridentthrust from './tridentthrust.js';
import tridentthrow from './tridentthrow.js';
import waterjet from './waterjet.js';
import quake from './quake.js';
import tidalwave from './tidalwave.js';
import charybdis from './charybdis.js';
import seacall, { CREATURES } from './seacall.js';

// Each move: how likely it is on a pest close by (near) and further off (far: more than `FAR` of
// its pixels away), and in a duel (duel: the special and big ones much more than the plain
// thrust). In a duel all but the thrust land this far apart (reach).
const AFAR = 64;
export const MOVES = [
  { id: 'tridentthrust', move: tridentthrust, near: 4, far: 1.2, duel: 0.5 },
  { id: 'tridentthrow', move: tridentthrow, near: 0.6, far: 3, duel: 2, reach: AFAR },
  { id: 'waterjet', move: waterjet, near: 1, far: 3, duel: 2, reach: AFAR },
  { id: 'quake', move: quake, near: 1.5, far: 2, duel: 2, reach: AFAR },
  { id: 'tidalwave', move: tidalwave, near: 1, far: 1.4, duel: 2.5, reach: AFAR },
  { id: 'charybdis', move: charybdis, near: 1, far: 1.4, duel: 2.5, reach: AFAR },
  { id: 'seacall', move: seacall, near: 0.8, far: 1.5, duel: 2.5, reach: AFAR },
];
const FAR = 20;

export default {
  label: 'Trident, waves and the creatures of the sea',
  range: 'far',
  moves: MOVES,
  // Each of its moves on its own, and the creatures once each (the gallery shows them all on its
  // moves sheet): [label, attack(g, mite)].
  showcase: [...MOVES.filter(m => m.id !== 'seacall').map(m => [m.move.label, m.move.attack]),
    ...CREATURES.map(([id, creature]) => [`Calls up: ${creature.label}`, (g, mite) => seacall.attack(g, mite, id)])],
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
