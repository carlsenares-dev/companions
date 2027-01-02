// How a player skin fights. A pest it catches in its stretchy net (playernet.js, 'box' in the settings, where there was a box of cushions
// before), or it takes its sword: mostly the net, and never the same one twice running.
//
// In a duel it has the plain blows everybody has, those two, and up to two weapons, which it draws anew for every duel (kit): a
// mace, a bow, a fishing rod, or its cushions to stand on and to hide behind. So two duels of the same skin are seldom alike. Each
// weapon is a file of its own (playerweapons.js) and is only ever used on another companion.

import { env, hash, weighted } from '../core.js';
import { can } from '../catalog.js';
import { baseOf } from '../travel.js';
import net from './playernet.js';
import swing from './swing.js';
import { bringWeapons } from './playerweapons-source.js';
import { bringBeds } from './playerbedfight-source.js';
import { joins } from './playerplaces.js';

let weapons = null;
// (Where they are a file of their own that comes later: until it is here they stay in there.)
function bring() {
  if (weapons) return null;
  const found = bringWeapons();
  if (found.then) return found.then(all => { weapons = all; }, () => {});
  weapons = found;
  return null;
}

// ---------- which may begin from here ----------
// far: how much air there is between the two, across; same: whether they stand on the same thing (two windows can be just as high: only what
// flies gets over there); drop: how much lower the other one stands (both in pixels at screen size); room: how much there is over its own head.
const close = most => ({ far, same }) => same && far <= most;
const SKY = 26, FITS = {
  // (It needs some sky over it, to heave the mace up into: from the ground, or off a window onto one lower down.)
  mace: ({ far, drop, room }) => room > SKY && (drop ? drop > 20 && drop < 170 && far < 60 : far <= 40),
  bow: ({ far, drop }) => (drop ? Math.abs(drop) < 90 && far > 14 && far < 120 : far <= 120),
  rod: ({ far, same }) => same && far >= 9 && far <= 70,
  blocks: ({ far, same, room }) => same && far >= 4 && far <= 38 && room > 40,
};

// Each move: how likely it is on a pest, and in a duel (where the net still lands this far apart: reach). later: one that came to
// be when many had already chosen among the others (engine/catalog.js). partner: it takes another companion to show it. odds: how often it
// hits, whoever it is for (else that is the other one's doing: fateOf in engine/fights.js). sky: how much room it needs over its head.
const weapon = (id, label, duel, more) => ({ id, pest: 0, duel, power: 1, ...more, later: true, partner: true, fits: FITS[id], get blow() { return weapons?.[id]; }, ready: bring,
  move: { label, attack } });
export const MOVES = [
  { id: 'box', move: net, pest: 2, duel: 1, reach: 44, fits: close(44) },
  { id: 'sword', move: swing, pest: 1, duel: 1.4, fits: close(34) },
  // (With less sky than it needs its leaps go out of the top of the screen: playermace.js.)
  weapon('mace', 'Mace', 1.8, { odds: 0.6, sky: SKY, needs: { sky: 64 } }),
  weapon('bow', 'Bow', 1.3),
  weapon('rod', 'Fishing rod', 1.3),
  // (Shown with a blow coming in first, which it stops.)
  weapon('blocks', 'Blocks', 2.4, { show: (g, foe, attackOnce) => attackOnce(foe, g, { move: 'charge', fate: 'out', way: 'block', after: 500 }) }),
];
const MOST = 2;                  // weapons in one duel
const SNIPES = 0.7;              // so often it begins something from further off, or over to another window, when it could

// ---------- a duel ----------
// Two player skins, one time of three: each has its bed there (playerbedfight.js), from the same kind of number as its weapons. That has to be
// here by the time they bow, and there has to be room, else it is a duel like any other. DRAWN: for a strip, a film or a test, always or never;
// both: whether they have what else they can have in a duel with their beds, too (extras; for now they don't).
const BEDS = 1 / 3;
export const DRAWN = { beds: null, both: false };
// asked: with them (true), or without; undefined: that is drawn.
function beds(D, asked) {
  const pair = [...D.f.values()], [a, b] = pair.map(f => Math.floor(f.sway * 1e6)), more = DRAWN.both;
  D.beds = !D.alone && D.friendly && pair.every(f => f.kit) && (D.beds ?? asked ?? DRAWN.beds ?? hash(a, b, 23) < BEDS);
  if (!D.beds || D.parts?.beds) return;
  let begins = null, bows = null;
  const found = bringBeds();
  if (found.then) found.then(it => { begins = it; }, () => {}); else begins = found;
  // (Like any other then, with what the two have with them there. next: what comes in the place of the bow, or null when they have bowed.)
  const without = (g, foe, next) => {
    if (D.beds) { D.beds = false; joins(D, 'beds', null); if (!more) for (const f of pair) f.kit.brings(D); }
    return next ? next(g, foe) : more ? null : D.bows(g, foe, async () => {});
  };
  joins(D, 'beds', { bows: (g, foe, next) => (bows ??= begins?.(D, without, asked) ?? without)(g, foe, next) });
  if (more) for (const f of pair) f.kit.brings(D);
}

// What it brings along, drawn once from what is switched on: { moves, fits(move, foe, far), may(foe, far), guards(S), guard(k) }. And once it is
// settled who fights whom (begins), what else it has with it: armor, a drink or a charm (extra: playerextras.js). f: its side of the duel (engine/fights.js), where a number drawn for something else decides all of this too, so that nothing else changes.
// (What needs more sky than there is over it here is the last thing it takes along.)
const above = y => y / env.S - 16;
function kit(me, f) {
  bring();
  const seed = Math.floor(f.sway * 1e6), on = MOVES.filter(({ id }) => can(me, `attack.playerfight.${id}`)), extras = on.filter(m => m.later);
  const drawn = extras.map((m, i) => [hash(seed, i, 5) + (above(me.y) > (m.sky ?? 0) ? 0 : 1), m]).sort(([a], [b]) => a - b).slice(0, MOST).map(([, m]) => m);
  const moves = on.filter(m => !m.later || drawn.includes(m)), drop = foe => (Math.abs(foe.y - me.y) <= 4 * env.S ? 0 : (foe.y - me.y) / env.S);
  const same = foe => !!me.anchor && !!foe.anchor && baseOf(me.anchor).id === baseOf(foe.anchor).id;
  const fits = (m, foe, far) => (!m.later || !!m.blow) && m.fits({ far, same: same(foe), drop: drop(foe), room: above(Math.min(me.y, foe.y)) });
  const its = { moves, fits, extra: null,
    // Whether it may begin one of them from here, further off than anything else begins. (Not every time.)
    may: (foe, far) => hash(seed, f.moves.length, 11) < SNIPES && moves.some(m => m.later && m.id !== f.lastMove && fits(m, foe, far)),
    // Whether it can hold its cushions up against that one: not against several one after the other, nor what comes along the ground
    // and on; and over its head only where that comes down on them (tops).
    guards: S => !!weapons && drawn.some(m => m.id === 'blocks') && !S.more && !S.low && !S.ways?.vault && (!S.hits?.flat || !!S.hits.tops),
    guard: k => weapons.guard(k),
    // (With their beds it is only them and what they always have. Where the rest comes later: it is still at the bow, or it does without.)
    begins: (D, opts) => { beds(D, opts?.beds); if (!D.beds) its.brings(D); },
    brings: D => {
      const has = () => { if (weapons && D.live()) its.extra = weapons.extras(D, me, f, seed); }, coming = bring();
      if (coming) coming.then(has); else has();
    } };
  return its;
}

async function attack(g, mite) {
  const me = g.me, m = weighted(MOVES, ({ id, pest }) => (id === me.lastMove ? 0 : pest));
  me.lastMove = m.id;
  await m.move.attack(g, mite);
}

export default {
  label: 'Net and sword',
  range: 'near',
  moves: MOVES,
  kit,
  beds: bringBeds,
  showcase: MOVES.filter(m => m.pest).map(m => [m.move.label, m.move.attack]),
  attack,
};
