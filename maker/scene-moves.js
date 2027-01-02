// What a move needs to be seen in the menu's big picture (scene-show.js): where the companion begins, who comes along, and for
// some a version of its own of the way there, because a picture is no screen: the trip is always the one between its floor and
// its windows, the bug is there at once, and the pointer is one of ours while the person's is somewhere else. Everything else
// is the runtime's Show me (runtime/showme.js), so a companion does here what it does on the screen.
//
//   needsOf(me, key, how)    { scene, beam, needs, guest, visitor }: the scene it's seen in (scene-world.js); a beam to hang from; the
//                            room it takes, as the move itself says it, or null; a companion that stands there with it, as { id, at,
//                            from, joins, twin } (at and from: where they stand, 0..1 along the floor; joins: it takes part by
//                            itself, else Show me is asked for that one; twin: another one of its own kind), or null; one that has
//                            to be known because Show me calls it, by its id, or null
//   prepare(me, key, how, places)   → { key, step, pointer }, once it is in the scene: puts it where it begins and gives its
//                            own version of the move, if it has one, for Show me's `step`. how: { attack }, places: what
//                            scene-show.js lends it
// (Those that can't be seen in here at all: scene-keys.js.)
import { ability } from '../engine/abilities.js';
import * as acts from '../engine/acts.js';
import { attackMoves, ownFight, ownIdle, ownTravel, sleepStyle, strikesFoe } from '../engine/catalog.js';
import { animate, wait } from '../engine/core.js';
import { hasRoomFor } from '../engine/foe-room.js';
import { spawnPest } from '../engine/pestkinds.js';
import { playName } from '../engine/play-pictures.js';
import { travelTo, wormholeEnds } from '../engine/travel.js';
import { FLOOR } from '../engine/world.js';
import { measure } from './stage-world.js';

// Its own things that are done with a friend, whoever that is. (Those that name theirs have `partners`.) One that isn't in here
// and comes to nothing alone is tried once more with a friend, too.
export const WITH_A_FRIEND = new Set(['aroma', 'bighug', 'clickfriend', 'company', 'courier', 'filefriend', 'foxscarf', 'headbunt', 'healinglight', 'hitchhike', 'hornmagic', 'insultpost',
  'landahoy', 'lovematch', 'mimic', 'needapush', 'newrole', 'paintover', 'pickpocket', 'piggyback', 'pingpong', 'playercake', 'reminder', 'remotecontrol',
  'savepoint', 'spellword', 'tailtap', 'voxelstack', 'walkthedog', 'waxportrait']);
// Who comes for a game that needs another, someone who can take the other part.
const PARTNERS = { 'party.join': 'bit', 'basketball.catch': 'clawd', 'basketball.throw': 'recycle-bin' };
const FRIENDS = ['bit', 'chrome'];
// ... and for a fight. For a last resort they stand further apart: there is a storm round the one, and the other is thrown back. A duel
// for their beds takes two of a kind, and the ground for both beds and what is built round them (engine/abilities/playerbedroom.js).
const FIGHTS = { 'fight.duel': { at: 0.62, from: 0.3 }, 'fight.ultra': { at: 0.7, from: 0.36 }, 'fight.beds': { at: 0.7, from: 0.3 } };
const BEDS = { kin: true, bare: true, sky: 68, floor: 170 };
export const TWIN = 'twin';                                    // the id of another one of its own kind
export const friendOf = id => FRIENDS.find(one => one !== id);
export const company = id => ({ id: friendOf(id), at: 0.5, from: 0.22, joins: true });

export function needsOf(me, key, how = {}) {
  const { id } = me.design, foe = attackIn(me, key, how)?.foe, needs = foe ? { ...foe.move.needs, fits: high => hasRoomFor(foe.move, high) } : key === 'fight.beds' ? BEDS : roomOf(me, key);
  const beam = !!ability(key)?.hangs || (key === 'nap' && !!ability(sleepStyle(me.design))?.hangs), partner = PARTNERS[key] ?? ability(key)?.partners?.find(one => one !== id) ?? null;
  const fight = foe || ownFight(me.design).includes(key) ? FIGHTS['fight.duel'] : FIGHTS[key];
  const who = needs?.kin ? { id: TWIN, twin: true } : { id: friendOf(id) }, guest = fight ? { ...who, ...fight, joins: false } : needs?.kin || WITH_A_FRIEND.has(key) ? { ...company(id), ...who } : null;
  return { scene: key === 'fight.ultra' ? 'storm' : 'wide', beam, needs, guest, visitor: partner === id ? friendOf(id) : partner };
}

// What it says itself (`needs` in engine/abilities.js). An animation with things in it has the floor alone, and room for all of it there.
function roomOf(me, key) {
  const play = me.design.plays?.find(one => one.scene && playName(me.design, one) === key), room = play && measure(me).rooms?.[play.id];
  if (room) return { bare: true, floor: room.left + room.right, sky: room.up };
  const { needs = null } = ability(key) ?? {};
  return typeof needs === 'function' ? needs(me) : needs;
}

const GENERAL = new Set(['jetpack', 'hook', 'wormhole', 'skywindows']);
const go = (key, to) => g => travelTo(to, g, key);

// places: { floor(part), on(surface, part), isUp(me), stand(me, spot) }, parts from 0 to 1 along it.
export function prepare(me, key, how, places) {
  const { floor, on, isUp, stand } = places, strike = attackIn(me, key, how);
  if (strike?.foe) return { key: strike.foe.id };
  if (strike) { stand(me); return { key: 'pests:bug', step: atBug(oneOf(me, strike.move)) }; }
  // Only a drawn hop has its own entry in Show me. A ready hop can
  // use the same short trip, with the way there specified.
  if (key === 'hop' && how.ready) {
    stand(me, floor(0.35));
    return { key: 'near', step: async g => { await travelTo(floor(0.6), g, 'hop', true); return true; } };
  }
  if (key === 'near' || key === 'walk') {
    if (isUp(me)) stand(me);
    return { key: 'near', step: stroll(floor) };
  }
  if (GENERAL.has(key) || ownTravel(me.design).includes(key)) {
    const { from, to } = trip(me, key, places);
    if (from) stand(me, from);
    return { key, step: to && (ability(key)?.goes?.(me, to, me.anchor?.ledge ?? null) ?? true) ? go(key, to) : null };
  }
  // (Close to where it's going to be: only the thing itself is asked for.)
  if (key === 'lounge') { stand(me, on('low', 0.3)); return { key, step: async g => { await travelTo({ ...on('low', 0.55), rest: 'lounge' }, g, 'walk'); await wait(SITS, g); return true; } }; }
  if (key === 'chair') { stand(me, floor(0.35)); return { key }; }
  if (key === 'text') {
    stand(me, on('low', 0.6));
    return { key, step: async g => { const spot = acts.chooseSpot(me, { only: 'text' }); if (!spot) return false; await travelTo(spot, g); await wait(READS, g); await travelTo(floor(0.4), g); return true; } };
  }
  if (key === 'lean') {
    stand(me, floor(0.2));
    return { key, step: async g => { const { x1, y } = FLOOR.geom(), spot = acts.chooseSpot(me, { only: 'lean', near: { x: x1, y } }); if (!spot) return false; await travelTo(spot, g); await acts.lookAround(g); return true; } };
  }
  if (key === 'pointer') { stand(me, floor(0.35)); return { key, pointer: true }; }
  // (Its own things begin where the page shows it first. Up on a window, where the last move may have left it, there isn't room for all of them.)
  if (ownIdle(me.design).includes(key) && isUp(me)) stand(me);
  return { key };
}
const SITS = 2200, READS = 1500;                               // ms it stays in the deck chair, and between two lines

// "attack" plays its attack: with how.attack one move of those it is made of. As a key of its own, that is "attack.<style>.<move>".
// It is seen on a bug (move: which of them), or on another companion where it takes one (foe: that one, as attackMoves has it). Null for
// whatever isn't an attack.
function attackIn(me, key, { attack = null }) {
  if (key !== 'attack' && !key.startsWith('attack.')) return null;
  const move = key.split('.').slice(2).join('.') || attack, its = attackMoves(me.design).find(one => one.move.id === move);
  return its && strikesFoe(me.design, its.id) ? { foe: its } : { move };
}
// That one of an attack that is made of several moves, whichever of them it may pick on its own now, or null.
const oneOf = (me, move) => ability(me.design.moves?.attack)?.moves?.find(({ id }) => id === move)?.move ?? null;
// A bug is there at once (on a screen it takes its time to climb out), and it goes at it.
const atBug = one => async g => {
  const { me } = g, bug = spawnPest(g, me.anchor, 'bug');
  if (!bug) return false;
  await animate(200, g, t => { bug.rise = Math.round(6 * t); });
  delete bug.rise;
  me.pose.eyes = bug.x > me.x ? 'right' : 'left';
  await wait(150, g);
  await (one?.attack ?? acts.attackOf(me))(g, bug);
  me.pose.eyes = 'center';
  await wait(200, g);
  return true;
};
// Along the floor and back, the way it walks.
const stroll = floor => async g => {
  const { x1, x2 } = FLOOR.geom(), way = (g.me.x - x1) / (x2 - x1) < 0.5 ? [0.72, 0.3] : [0.22, 0.6];
  for (const part of way) await travelTo(floor(part), g, 'walk');
  return true;
};
// A trip with one of its ways: up onto the low window and down from it again. One that only goes down begins up on the tall one, and so does
// one that goes across from there to the low one.
function trip(me, key, { floor, on, isUp, stand }) {
  if (roomOf(me, key)?.across) return { from: on('tall', 0.8), to: on('low', 0.5) };
  if (ability(key)?.down) return { from: on('tall', 0.8), to: floor(0.34) };
  if (key === 'wormhole') {
    // (Both its ends need room beside the windows.)
    stand(me, floor(0.3));
    const fits = to => { const { here, there } = wormholeEnds(me, to, FLOOR); return here && there; };
    return { to: [0.5, 0.35, 0.65, 0.2, 0.8].map(part => on('low', part)).find(fits) ?? [0.85, 0.75, 0.65].map(floor).find(fits) ?? null };
  }
  return { to: isUp(me) ? floor(0.3) : on('low', 0.5) };
}
