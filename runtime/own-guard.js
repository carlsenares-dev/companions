// An animation that a person made for a companion of ours never takes that companion away. What plays them (engine/plays.js)
// is asked through here: when one throws, or is taken out of the design or changed while it plays, the companion goes on
// with what it was doing, by itself.
//
//   guardPlays(fault)     fault(me, play, error) → whether that one rests from now on: then it is out of me.design. What it
//                         says no to goes on being an error of the companion, as for one that somebody made themselves
//   guardNamedPlays(design)    the same for those that are moves of their own names (withPlays in plays.js). Asked again after each
//                         withPlays
//
// What the companion does then:
//   walking        walks the rest of the way by itself, or in the new pictures of one that was changed
//   a bug          fights it by itself. (A duel: this one blow comes to nothing, the next is its own again. So with one for a fight)
//   asleep         sleeps on as it is
//   in the air     the rest of the way without pictures
//   now and then   that is over, and its life goes on
//   dancing        dances on by itself
//
// An error of a picture that shows only when it is drawn comes from there (draw in index.js): fault in follow-own.js.
import { ability, registerAbilities } from '../engine/abilities.js';
import { attackOf } from '../engine/acts.js';
import { setShape } from '../engine/companion.js';
import { Cancelled, isCurrent, stoppable } from '../engine/core.js';
import { isSwitched } from '../engine/play-moments.js';
import { playName } from '../engine/play-pictures.js';
import '../engine/plays.js';                                   // (first: it brings what is guarded here)
import { bringPlayer, playsFor } from '../engine/plays-here.js';
import { walkOn } from '../engine/travel.js';

const player = playsFor({ plays: [null] });                    // (what the engine gets for any design that has some)
const unguarded = () => false;
let fault = unguarded;
export function guardPlays(ask) {
  fault = ask;
  return () => { if (fault === ask) fault = unguarded; };
}

const isIn = (me, play) => !!me.design.plays?.includes(play);
// A run token that ends as soon as the animation is out of the design.
const whileIn = (g, play) => stoppable(g, () => !isIn(g.me, play));
// After `error`: whether the companion goes on without it. Not when something else has begun for it.
const goesOn = (g, play, error) => isCurrent(g) && (error instanceof Cancelled ? !isIn(g.me, play) : fault(g.me, play, error));
const turnBack = me => setShape(me, 'normal', 'front');

// What `ask` gives, or `other` when that animation throws and rests from now on. inRun: whether what it does in a run came to its end;
// when not, the companion goes on without it.
function safely(me, play, ask, other = null) {
  try { return ask(); } catch (error) { if (!play || !fault(me, play, error)) throw error; return other; }
}
async function inRun(g, play, ask) {
  try { await ask(); return true; } catch (error) { if (!play || !goesOn(g, play, error)) throw error; return false; }
}
// The first of its animations for which that is true.
const first = (me, is) => me.design.plays?.find(is);          // (its file can be gone by the time it is asked for)

bringPlayer({
  ...player,
  hopIn: (play, g, arc) => player.hopIn(play, g, arc, fault),
  pointerIn: (play, g, options) => player.pointerIn(play, g, options, fault),
  winIn: (play, g, face) => player.winIn(play, g, face, fault),
  loseIn: (play, g, face) => player.loseIn(play, g, face, fault),
  dazedIn: (play, me, face) => player.dazedIn(play, me, face, fault),
  playNow: (me, as) => safely(me, first(me, play => play.as === as), () => player.playNow(me, as)),
  playOf: (me, name) => safely(me, first(me, play => playName(me.design, play) === name), () => player.playOf(me, name)),
  // (One that can't be measured has room nowhere.)
  playHere: (me, what, at) => safely(me, first(me, play => play.as === what || playName(me.design, play) === what), () => player.playHere(me, what, at, fault)),
  spotToPlay: (me, play) => safely(me, play, () => player.spotToPlay(me, play, fault)),
  walkHere: (me, ledge, toX) => safely(me, first(me, play => play.as === 'walk'), () => player.walkHere(me, ledge, toX, fault)),
  hopHere: (me, end, s, onto) => safely(me, first(me, play => play.as === 'hop'), () => player.hopHere(me, end, s, onto, fault)),
  pointerHere: (me, now) => safely(me, first(me, play => play.as === 'pointer'), () => player.pointerHere(me, now, fault), false),
  edgesIn: (me, play) => player.edgesIn(me, play, fault),
  boxIn: (me, play) => player.boxIn(me, play, fault),

  async walkIn(play, ledge, toX, g, options) {
    let there;
    const along = toX - (ledge.geom()?.x1 ?? 0);               // (the surface may move meanwhile, and takes that place along)
    if (await inRun(g, play, async () => { there = await player.walkIn(play, ledge, toX, whileIn(g, play), options); })) return there;
    turnBack(g.me);
    return walkOn(ledge, along + (ledge.geom()?.x1 ?? 0), g, options);
  },

  attackIn: play => async (g, mite) => {
    if (await inRun(g, play, () => player.attackIn(play)(whileIn(g, play), mite))) return;
    turnBack(g.me);
    if (mite.alive && !mite.foe) await attackOf(g.me, true)(g, mite);
  },

  attackTime: (me, play) => safely(me, play, () => player.attackTime(me, play)),

  // (One for a fight: when it is out, or throws, this one blow comes to nothing, and what has landed has landed.)
  fightMove(D, me, foe, gap, far, id, how, moves, other) {
    const move = player.fightMove(D, me, foe, gap, far, id, how, moves, other, fault);
    if (!move) return null;
    const { play, blow } = move, guarded = part => (k, ms) => inRun(k.g, play, () => blow[part](Object.create(k, { g: { value: whileIn(k.g, play) } }), ms));
    return { ...move, blow: { ...blow, ready: guarded('ready'), strike: guarded('strike') } };
  },

  // (The nap goes on between these: sleepOn in acts.js.)
  sleepIn(play) {
    const its = player.sleepIn(play);
    return {
      fallAsleep: g => inRun(g, play, () => its.fallAsleep(g)),
      sleeping: (me, now) => safely(me, play, () => its.sleeping(me, now)),
      zeds: me => safely(me, play, () => its.zeds(me)),
      wakeUp: g => inRun(g, play, () => its.wakeUp(g)),
      cutShort: its.cutShort,
    };
  },

  // (Asked for every frame of a dance: false, no picture of it is on, and the companion does a ready move.)
  danceIn(play) {
    const its = player.danceIn(play);
    return { frame: (me, beat) => safely(me, play, () => its.frame(me, beat), false), cutShort: its.cutShort };
  },

  // The way it goes is one of ours, and an error of that is its own: only which picture shows is asked of the animation. (Drawing
  // asks that, each frame.)
  async flying(me, trip) {
    const play = first(me, ({ as }) => as === 'fly');
    let isOff = false;                                         // it has set off
    const its = async () => {
      isOff = true;
      const { fly } = me.pose;
      if (!fly) return trip();
      const mine = me.pose.fly = (now, view) => safely(me, play, () => fly(now, view));
      try { return await trip(); } finally { if (me.pose.fly === mine) me.pose.fly = null; }
    };
    try { return await player.flying(me, its); } catch (error) { if (isOff || !play || !fault(me, play, error)) throw error; }
    return trip();
  },
});

const guarded = new WeakSet();
export function guardNamedPlays(design) {
  for (const { as, id } of design.plays ?? []) {
    const name = playName(design, { id }), its = isSwitched(as) && as !== 'fight' ? ability(name) : null;   // (a fight's: fightMove, above)
    if (!its || guarded.has(its)) continue;
    const safe = its.travel ? {
      ...its, travel: (spot, g, from) => its.travel(spot, g, from, fault),
      goes: (me, spot, from) => safely(me, first(me, play => play.id === id), () => its.goes(me, spot, from, fault), false),
    } : { ...its, room: me => safely(me, first(me, play => play.id === id), () => its.room(me, fault), false), idle: async g => {
      if (!await inRun(g, first(g.me, play => play.id === id), () => its.idle(g))) turnBack(g.me);
    } };
    guarded.add(safe);
    registerAbilities({ [name]: safe });
  }
}
