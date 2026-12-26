// Fights between companions. Now and then two on screen that fight have a duel, one against one;
// rarely, one that can turn evil does, and goes after the others.
//
// A duel: two friends bow to each other, and then both fight at the same time. Each runs its own fight (fighter), deciding
// again and again from where things stand (choose). What it's about is the distance between them. One that fights up close
// ("range" of its attack ability) stays just out of the other's reach, shifting back and forth (measure), until it goes in;
// one that shoots backs off, and when it's caught it gets away as it can (getAway: a leap back, over the other's head, a hook,
// a wormhole, its own way), or pushes the other off first (pushOff), and turns round to shoot again. After every exchange there's a breath in which they part.
// Two that shoot, on something too short for that distance, try for a moment; then one of them is off to somewhere near, or they shoot from where they are (cramped).
//
// Mostly they strike with plain blows, which everybody understands (blows.js): a shove, a kick, a jump onto the other, a sweep at its
// feet, a ball thrown from afar. Its own attack, the one it uses on pests (abilities/), is the special moment: not at once, twice at
// the most, never twice running, and rather when it decides the duel (pickMove).
//
// Every attack can be seen coming: a wind-up, over to the other if it doesn't go there by itself, then the attack.
// How long each takes is known beforehand (fight-times.js, blows.js), so the other answers in time with what fits it (noticed,
// dodge): back out of reach, over the attacker's head, up into the air, under a shot, or over it and closer. Or it's too late
// (tooLate). An attack that goes past leaves whoever made it open for a moment, and the other uses it (mayAttack: its counter):
// that's where most hits come from. Now and then a feint, or both go at the same time and bounce off each other (clash).
//
// A blow only lands if the other is still in reach (up close) and not mid-dodge; else it's a whoosh of air. A hit lights the
// other up with a starry bang and throws it back out of reach, a heavy one less far (knocked). An attack that takes hold of the
// other (throws it, reels it in, swallows or mails it) has its body until it lets go. Each takes 3 hits, a tough one now and then 4: that's
// four plain blows, or two of its own attacks. The blow that takes the last one is made with its biggest move, and it gathers itself for it first (gather). The one that's beaten
// flies in a high arc and sits there with stars round its head; the winner is glad, helps it up, and they jump and clap hands
// (together). One that's evil, or struck by an ultra, goes down and pops (goDown), and a little later it's back somewhere else. The
// others on screen watch and cheer (watch). The longer it goes on the less they get out of the way; a duel that drags on is
// decided on the hits each has left. A blow that makes peace (Cupid's love arrow) ends it at once, nobody beaten: the two make
// friends, and an evil one is itself again.
//
// They are never drawn over each other (bodies.js, asked in every frame: duel.js).
//
// The attacks were written for pests, so in a duel they're aimed at a stand-in for the other
// companion (standIn), a target that behaves like a pest. An attack made of several moves (its
// ability's "moves", like Ares's) has its special and big moves picked much more often than its
// plain one (pickMove), and a move that reaches far is used from afar too.
//
// A design can have fight stats ("fight" in design.json): how much it takes ("hits", where 3 to 5 is usual: one
// that takes 6 or 7 has one hit more than the others in every other duel),
// how quick its attacks are in a duel ("tempo": 0.6 takes 0.6 of the time) and
// its "ultra": an ability that beats the other at once, and now and then everyone watching too (unleash). It can finish a
// duel or be a last stand. When a god with an ultra meets an ordinary opponent, the duel picks a favored fighter using the
// opponent's "daring". Only the god can use an ultra then, as a last stand. Two gods whose ultras can meet (gods) fight as
// equals: once, before it's decided, the one with fewer hits left lets its ultra loose at the other, whose own goes right through it and
// strikes the one that began (clashOfGods). That one has lost, and goes down on one knee. How heavy a fighter is and whether it flies tell
// the rest: how quick it is, how far it's thrown, how it gets out of the way.
//
// Evil: its eyes glow red (or as its design says) and it goes after
// the others one by one (hunt): those that fight have a duel with it, the rest run. It's over when
// it's beaten, or after a while it calms down.
//
// Everything runs on the companions' run tokens (core.js): a duel that's interrupted (a fighter
// picked up or clicked, taken off screen, its window closed) stops at once, and whoever is left
// goes back to its own life. Inside a duel, each move runs on a token of its own that a hit or a
// dodge can cut short (perform).
//
// The website loads this file only when there's something to fight (runtime/fights.js), so nothing here is kept between
// fights: who duels is in duel.js, who is evil on the companion itself (me.evil).

import { clockNow } from './clock.js';
import { duelBegins, duelEnds } from './duel.js';
import { friendsOf } from './friends.js';
import { showsWholeAt } from './cover.js';
import { env, clamp, rand, chance, pick, lerp, weighted, easeOut, tick, wait, animate, frame, isCurrent, stoppable, theirs, Cancelled } from './core.js';
import { cast, setShape, pulse, spotPoint, spotScale, snapShape, resetPose, onScreen, spanOf, landsOn, groundLift } from './companion.js';
import { keeper, outline, airBeside } from './bodies.js';
import { BLOWS, SHOTS, blowsOf, settled, push } from './blows.js';
import { TIMES } from './fight-times.js';
import { travelTo, arrive, fallDown, baseOf } from './travel.js';
import { discoverLedges, visibleOn, surfaceBelow, surfaceAcross, windowList, newName, FLOOR, castleLeft } from './world.js';
import { clearProps, props } from './stage.js';
import { BANG, HEART } from './props.js';
import { sprite, colorOf } from './pixels.js';
import { BUG_SIZE } from './pests.js';
import { blendHex, toLab } from './color.js';
import * as fx from './particles.js';
import { can, attacksOn, attackStyle, walkStyle, ownTravel } from './catalog.js';
import { ability } from './abilities.js';
import { carries } from './abilities/footing.js';
import { inTurn } from './arms.js';
import { playsFor } from './plays-here.js';
import { arcHeight } from './abilities/bounce.js';
import { attackOf, chooseSpot, standHere, happyHop, lookAround, wave } from './acts.js';

// ---------- the look of it ----------
// The anger mark that pops up when it picks a fight, and a question mark when its fight is called off.
const ANGER = sprite(`
.R.R.
RR.RR
.....
RR.RR
.R.R.
`, { R: '#E8343F' }, -2, -2);
const HUH = sprite(`
.QQ.
...Q
..Q.
....
..Q.
`, { Q: '#FFE38A' }, -2, -2);
// Hit, a companion lights up for a moment, and a comic bang and sparks show where it's hit.
const GLOW = '#FFD040', PALE = '#FFFBEA';
const BANG_STAR = sprite(`
...O...
.O.Y.O.
..YWY..
OYWWWYO
..YWY..
.O.Y.O.
...O...
`, { O: '#FF9B3D', Y: '#FFD84A', W: '#FFFFFF' }, -3, -3);
const STAR = sprite(`
.Y.
YWY
.Y.
`, { Y: '#FFC93C', W: '#FFFBEA' }, -1, -1);
const SPARK = ['#FFFFFF', '#FFF3A0', '#FFD84A'];
const AIR = ['#FFFFFF', '#DCE3EA'];
const GOLD = ['#FFE680', '#FFC93C', '#FFF6CF', '#FFFFFF'];
const NEXT_TO_NOTHING = 0.01;                             // the hits left to a god who would be beaten, until their ultras have met
const DUST = ['#E9E2D8', '#D8CFC2'];
const EVIL_SMOKE = ['#5A1020', '#8E1B2C', '#2B0A14'];
const CALM = ['#FFFFFF', '#E6DCFF', '#FFE38A'];          // an evil one being itself again

// ---------- how it fights ----------
// (Distances in pixels at screen size, between the two as they are drawn.)
const STRIKE_GAP = 3;          // up close: how far apart it gets to attack
const REACH = 11;              // ... and how far apart a blow still lands
const MEASURE = 18;            // ... how far apart they eye each other
const DASH = 28;               // ... and from how far it goes in
const CLOSE = 13;              // shooting: so close, and it's caught
const SHOT = 160;              // ... and how far it can shoot
const OFF = 8;                 // ... and how far off the other has to be for it
const TRIES = 1600;            // ms that two that shoot go for that distance where they can't get it
const HITS = 3;                // how much each can take
const PLAIN = 0.75, OWN = 1.5; // ... and how much a plain blow costs (blows.js), and its own attack (a move of one made of several says it itself: 1, or its "power")
const BREATH = [500, 1000];    // ms after a hit in which nobody begins anything
const ROUND_STEPS = 40 * Math.PI; // how far its legs have swung (pose.stride) stays between 0 and this, backwards too
const LONGEST = 21000;         // ms of fighting before it's decided on hits left
// Split each of 9999 equal intervals at the help threshold. Alternate winners between
// intervals and pair up every third counter. No draw is taken from the ordinary fight.
export function helpRoll(roll, wins) {
  const scaled = roll * 9999, i = Math.floor(scaled);
  return { help: scaled - i < [0, .15, .35, .6, .85][Math.min(4, wins)], small: i % 2 === 1, together: i % 3 === 0 };
}
const RUNS_OUT = 1300;         // ms that an attack from afar still has once it has missed twice
const OVERDUE = 4000;          // an attack that takes so many ms longer than it ever does is stuck, and broken off

// From how far it fights: "far" for an attack that flies or reaches across ("range": "far" in the
// ability: arrows, fireballs, beams, skulls, a tongue...), else up close, as with an attack somebody drew
// for it (plays.js). One whose own attack is made of several moves keeps those in a duel.
export const rangeOf = me => ((movesOf(me) || !playsFor(me.design)?.playNow(me, 'attack')) && ability(attackStyle(me.design))?.range === 'far' ? 'far' : 'near');

// How far it reaches to a side as it stands there, wings and claws and all: what it keeps from the other one. And its body alone.
const half = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const bodyHalf = me => (me.shape.bw / 2) * me.s;
const height = me => (me.shape.bh + me.shape.leg) * me.s;
const baseUnder = me => (me.anchor ? baseOf(me.anchor) : null);
const gapBetween = (a, b) => Math.abs(a.x - b.x) - half(a) - half(b);
const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const level = (a, b) => Math.abs(a.y - b.y) <= 4 * env.S;
const inReach = (a, b, gap = REACH) => level(a, b) && gapBetween(a, b) <= gap * env.S;
const lookAt = (me, o) => { me.pose.eyes = o.x < me.x - 2 ? 'left' : o.x > me.x + 2 ? 'right' : 'center'; };
const floats = me => ['fly', 'none'].includes(walkStyle(me.design));
// Light enough on its feet to leap over the other (not a flier, nor a heavy one).
const canLeap = me => !floats(me) && (me.design.moves?.pace ?? 1) >= 1;
// What it stands on, or where it's headed (the surface below it while it's in the air).
const groundOf = me => baseUnder(me) || (me.dest ? baseOf(me.dest) : surfaceBelow(me.x, me.y - 1).ledge);
// Where it is, or where it's going while it travels.
const goal = me => (me.moving && me.dest && spotPoint(me, me.dest)) || me;
// The moves of an attack made of several ("moves" in its ability: Ares's), or null.
const movesOf = me => ability(attackStyle(me.design))?.moves || null;
// Those of them it uses: one that is switched off never comes in a duel either. (All of them when none is on. One alone has no switch.)
const movesOn = me => { const on = attacksOn(me); return on.length ? on.map(({ move }) => move) : movesOf(me); };

// How heavy it is, by how much of it there is (1: an ordinary one, about 12 by 12 pixels), and more when it takes its time.
const weightOf = me => { const sh = me.shapes.normal; return clamp((sh.bw * (sh.bh + sh.leg)) / 170, 0.5, 1.7) * (me.design.moves?.pace < 1 ? 1.2 : 1); };

// Something popping up over its head for a moment (the anger mark, "!", "?").
function mark(me, art) {
  const top = me.bbox ? me.bbox.t : me.y - height(me);
  fx.emit({ kind: 'sprite', art, x: me.x, y: top - 4 * me.s, vy: -3 * me.s, life: 800, scale: Math.max(1, Math.round(me.s * 0.8)) });
}

// The tint of one that's hit: for ms it shines golden, fading back to its own colors. One that's
// closer to gold than to pale (the duck, Spark) shines pale instead, so the hit shows on everyone.
function litUp(me, ms) {
  const t0 = clockNow(), main = me.look.color('@main', 0, 0, t0);
  const off = color => { const to = toLab(color); return Math.hypot(...toLab(main.slice(0, 7)).map((v, i) => v - to[i])); };
  const golden = main[0] === '#' && off(GLOW) < off(PALE);
  return c => {
    const left = 1 - (clockNow() - t0) / ms;
    if (left <= 0) return c;
    if (c[0] !== '#') return left > 0.4 ? GLOW : c;       // (a rainbow skin's colors don't mix: all golden, then back)
    return blendHex(c.slice(0, 7), golden ? PALE : GLOW, 0.7 * Math.min(1, 2 * left));
  };
}

// The bang where a blow lands.
const bang = (x, y, s) => fx.emit({ kind: 'sprite', art: BANG_STAR, x, y, life: 240, scale: Math.max(1, Math.round(s * 0.8)), fade: 1 });

// Waits for all of them (anything on a duel's token stops at its next frame once the duel is off),
// then passes on the first error (a real one before being cut short, which it may have caused).
async function both(...runs) {
  const out = await Promise.allSettled(runs.filter(Boolean)), failed = out.filter(r => r.status === 'rejected');
  const bad = failed.find(r => !(r.reason instanceof Cancelled)) || failed[0];
  if (bad) throw bad.reason;
}

// Where it can stand on a surface: not over its ends (the floor ends at the sandcastle), with all
// of it on the screen (wings reach further than the body) and, in the gallery, inside the picture.
function span(me, base, D) {
  const g = base?.geom();
  if (!g) return null;
  // (A line that has another name now can begin further right than by its old one, which g.x1 still says: places on it are told from
  // there. Where it ends g.x2 says as it is now.)
  const room = (me.shape.bw / 2 + 1) * me.s, now = newName({ ledge: base, dx: 0 }).ledge.geom() ?? g;
  let lo = Math.max(g.x1, now.x1) + room, hi = (base === FLOOR ? castleLeft() : g.x2) - room;
  if (D?.area) { lo = Math.max(lo, D.area.x1 + room); hi = Math.min(hi, D.area.x2 - room); }
  if (hi < lo) return null;
  [lo, hi] = onScreen(me, me.s, lo, hi);
  // (Nearer to the side of the screen than this it counts as hidden there, however small it is: visibleOn in world.js. A website takes it
  // away then, in the middle of the duel.)
  const side = 8 * me.s;
  return { lo: clamp(side, lo, hi), hi: clamp(env.W - side, lo, hi), g };
}

// ---------- the stand-in ----------
// What an attack is aimed at in a duel. It behaves like a pest (pests.js): x and y (its feet), s,
// ledge and dx (its surface), face, back and tall (a bug's), alpha, hit, alive, type and colors.
// While it's "on" the other companion it's where that one is (x at the side facing the attacker, y
// where a pest's middle would be the companion's middle). The attack's blows are judged as they happen (there):
// a blow (hit = 1, or the finishing one: killMite, or alive = false when it's taken away:
// swallowed, mailed, shipped) that lands lights the other up and knocks it back (landed), and the first
// one that lands costs it a hit. The other gets out of the way by leaving the stand-in behind (freeze): from then on
// it stays where that one was, and the rest of the attack goes there, at nothing. An attack that moves the stand-in
// (x, y, s, alpha, ledge = null: thrown about, reeled in, swallowed) takes hold of the other if it's there,
// and has its body until it's done (inGrip). It's never on a surface (ledge is null), so miteTo
// does nothing: the other doesn't come when an attack waits for it. An attack that sets `peace` on it before a blow makes
// peace with that blow, if it lands (makePeace).
function standIn(D, A, B) {
  const fB = fighterOf(D, B), dir = () => Math.sign(B.x - A.x) || 1;
  const inset = () => Math.max(0, B.shape.bw / 2 - 2) * B.s, lift = () => Math.max(0, (B.shape.bh + B.shape.leg) / 2 - 2) * B.s;
  const onIt = () => ({ x: B.x - dir() * inset(), y: B.y - B.jump + B.bob - lift() });
  const now = clockNow(), colors = ['@main', '@~main', '@+main'].map(t => B.look.color(t, 0, 0, now));
  let mode = 'on', at = null, side = 1, alive = true, hitV = 0, lastBlow = -Infinity, ghost = null;
  // Is the other where the blow lands? Visible, not mid-dodge, and still in reach (up close: a move
  // that reaches further has its own, S.reach: strike; a plain blow goes all the way to it by itself) or in sight
  // of the shot (from afar).
  // Nothing lands while an ultra goes off, nor once they've made peace or the other is down.
  const there = () => D.live() && !D.ultra && !D.peace && !fB.down && B.alpha >= 0.5 && !fB.dodging && (!S.close || (inReach(A, B, S.hits ? 2 * REACH : S.reach ?? REACH) && B.jump < 4 * B.s));
  // Where a blow that misses goes: where the other just was (a shot, a move that reaches further), or the air just in
  // front of it.
  const missAt = () => (!S.close || S.reach ? onIt() : { x: A.x + dir() * (half(A) + 4 * env.S), y: A.y - lift() });
  // The other as it was when it got out of the way: what an attack draws round it (a tab, a box) stays there.
  const freeze = (p = missAt()) => {
    if (mode !== 'on') return;
    mode = 'off'; at = { ...p, s: B.s, alpha: 1 }; S.goneAt = clockNow();
    const was = Object.fromEntries(['x', 'y', 'jump', 'bob', 'rot', 's', 'alpha', 'bbox', 'rig', 'view', 'face'].map(k => [k, { value: B[k], writable: true, enumerable: true, configurable: true }]));
    ghost = Object.create(B, { ...was, shape: { value: { ...B.shape }, writable: true } });
  };
  const place = () => { B.x = at.x + side * inset(); B.y = at.y + lift(); };
  const grab = () => {
    mode = 'held'; side = dir(); at = { ...onIt(), s: B.s, alpha: B.alpha };
    Object.assign(S, { foeSide: side, heldAt: clockNow() });
    hold(D, B, S);
  };
  const take = () => {
    if (mode === 'on' && there()) grab();
    else freeze();
    return mode === 'held';
  };
  const blow = final => {
    if (D.peace) return;                                  // (made peace: no blow lands or misses any more)
    const t = clockNow(), fresh = t - lastBlow > 200;     // (a flurry of blows sparks less)
    S.firstAt ??= t;
    lastBlow = t;
    if ((mode === 'on' && there()) || mode === 'held') landed(D, A, B, S, fresh);
    else { const was = S.connected; freeze(); if (fresh && !was) { S.missed = true; S.misses++; whoosh(at.x, at.y, B.s, dir()); } return; }
    // Finished off without a blow of its own (no killMite): it's been taken away for a moment.
    if (final) queueMicrotask(() => { if (S.struck) return; if (mode === 'on') grab(); B.alpha = 0; fx.puff(B.x, B.y - height(B) / 2, B.s); });
  };
  const S = {
    kind: 'standIn', misses: 0, close: rangeOf(A) === 'near', get foe() { return mode === 'off' ? ghost : B; }, from: A, type: 'companion', ...BUG_SIZE, colors, home: B.anchor ? { ...B.anchor } : null, t0: now,
    get mode() { return mode; },
    freeze,
    get x() { return (at ?? onIt()).x; },
    set x(v) { if (take()) { at.x = v; place(); } else at.x = v; },
    get y() { return (at ?? onIt()).y; },
    set y(v) { if (take()) { at.y = v; place(); } else at.y = v; },
    get s() { return at ? at.s : B.s; },
    set s(v) { if (take()) { at.s = v; B.s = Math.max(1, Math.round(v)); place(); } else at.s = v; },
    get alpha() { return at ? at.alpha : 1; },
    set alpha(v) { if (take()) { at.alpha = v; B.alpha = clamp(v, 0, 1); } else at.alpha = v; },
    get face() { return -dir(); },
    set face(v) {},
    // Whether A is right at it: no closer than this do the two of a duel ever get (bodies.js), so what runs until it is there ends by this.
    get touched() { if (mode !== 'on' || !level(A, B)) return false; const P = outline(A, clockNow()), Q = outline(B, clockNow()); return Math.max(airBeside(P, Q), airBeside(Q, P)) <= 2 * env.S; },
    get ledge() { return null; },
    set ledge(v) { if (v === null && take()) S.air = true; },
    dx: 0,
    get hit() { return hitV; },
    set hit(v) { if (v && !hitV) blow(false); hitV = v; },
    get alive() { return alive; },
    set alive(v) { if (v || !alive) return; alive = false; blow(true); },
    die() { S.struck = true; },
    // Over without another blow: it comes down from a throw that hit it as it began (knockback.js).
    down() { alive = false; },
  };
  return S;
}

// A blow that lands: B lights up and sparks fly where it's hit; the attack's first blow that
// lands costs it one of its hits, or S.power of them (a big move of Ares's: two), with more sparks;
// one with its ultra still to come makes its last stand on its last hit. A favored fighter keeps
// its last hit, and the duel plays out the deciding exchange after any attack already under way. Unless
// the attack has hold of it, whatever it was doing is over (cut) and it is
// knocked back (hurt). A blow that makes peace (makePeace) does none of that.
function landed(D, A, B, S, fresh) {
  if (S.peace) { if (D.fighters.every(me => fighterOf(D, me).hp > 0)) makePeace(D, A, B); return; }
  if (D.favor?.lastHit) return;
  const f = fighterOf(D, B), first = !S.connected;
  if (!first && f.hp <= 0) return;                                       // (it's decided: what still comes flying does nothing any more)
  f.seen = S;
  if (first || fresh) B.tint = litUp(B, !first ? 110 : S.final || f.hp <= (S.power ?? 1) ? 420 : 260);   // (the later ones of a volley: only a flicker)
  const rescue = first && f.hp <= (S.power ?? 1) && fighterOf(D, A).hp > 0 && askForHelp(D, B);
  const favored = rescue || D.favor?.winner === B, last = !D.favor && !D.gods && !!f.ultra && f.stands && !D.ultra;
  const power = S.power ?? 1, decides = first && !last && !favored && !D.gods && f.hp > 0 && f.hp <= power;
  if (first || fresh) {
    const n = decides ? 2 : 1, at = S.at ?? S;                          // (a plain blow says where: on the head, at the feet)
    fx.burst(at.x, at.y, B.s, SPARK, first ? 12 * n : 7, first ? 13 * n : 9, 0, first ? 360 * n : 240);
    if (decides) fx.burst(at.x, at.y, B.s, GOLD, 22, 22, 30, 900);
    if (first) bang(at.x, at.y - (S.at ? 0 : 2 * B.s), B.s * n);
    D.hits++;
  }
  if (first) {
    S.connected = true;
    if (D.fighters.every(me => fighterOf(D, me).hp > 0)) {
      const saved = favored && f.hp <= power;
      if (saved) {
        D.favor.lastHit = true;
        // A cut can reset the leap before the hit reaction begins. Keep the height at impact.
        if (f.act) f.act.savedFeet = B.y - B.jump;
      }
      // (Between two gods the blow that would decide it leaves next to nothing, less than any other blow does, and then their ultras do.)
      if (D.gods) { D.gods.last = A; D.gods.due ||= f.hp <= power; }
      f.hp = Math.max(D.gods ? Math.min(f.hp, NEXT_TO_NOTHING) : last || saved ? 1 : 0, f.hp - power);
    }
    D.calm = clockNow() + rand(...BREATH);
    if (f.hp <= 0) D.decided ??= clockNow();
  }
  if (!f.heldBy && first) { f.hurt = { from: A, power: S.power ?? 1, how: S.hits, final: f.hp <= 0 }; cut(D, B); }
}

// A blow that makes peace (an attack sets `peace` on the stand-in before it: Cupid's love arrow):
// the duel is over at once, nobody beaten. The other drops what it's doing, nothing lands any more,
// the attack plays out, and then the two make friends (befriend).
function makePeace(D, A, B) {
  D.peace = { by: A };
  D.stop = true;
  cut(D, B);
}

// A blow into thin air: a few streaks of it.
function whoosh(x, y, s, dir) {
  for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: x - dir * i * 2 * s, y: y + (i - 1.5) * 1.5 * s, vx: dir * rand(16, 24) * s, life: 220, size: 0.5, color: AIR[i % 2], fade: 0.8 });
}

// The attack has hold of it: its own fight lets go of its body until the attack is done.
function hold(D, me, S) {
  const f = fighterOf(D, me);
  f.heldBy = S; f.hurt = null;
  Object.assign(me, { moving: true, dest: null, jump: 0, bob: 0 });
  // (Behind the same windows as whoever has it, but not from one surface to another: there it stays behind its own.)
  if (S.home && baseOf(S.home) === groundOf(S.from)) carries(S.from, me, () => f.heldBy === S);
  cut(D, me);
}

// ---------- a duel ----------
export { duelOn } from './duel.js';

// A run token that stops when the duel does: what a fighter does in it ends at its next frame, as
// if cancelled, while its own run goes on (to the end of the duel). `duel` tells what it starts.
const inDuel = (g, D) => ({ me: g.me, duel: true, get n() { return D.live() ? g.n : -1; } });

// Both fighters, each with its own side of things: its hits left (hp, of max), the move it's doing
// (act, and doing: its name) and its attack (attack: the stand-in it's aimed at), what's happened to it (hurt, heldBy,
// the attack it is to answer, struck by an ultra), until when it's open (it can't get out of the way of anything), when it
// may attack (next) or get away (runAt) again, how it's built (quick: 0.6 for a heavy one to 1.3; flies), its fight stats
// (tempo, ultra) and its temper: how fast it reacts, how eager it is to attack.
// The duel also knows until when nobody begins anything (calm), who's on the way to the other's surface (goes), who's
// watching (watchers), the ultra going off (ultra) and since when two that shoot have been without room for it (short).
function newDuel(gA, gB, { hits = null, area = null, ledges = null, wins = 0, onGodResult }, favorGod = false) {
  const D = { fighters: [gA.me, gB.me], hits: 0, area, ledges: ledges || discoverLedges, raw: new Map([[gA.me, gA], [gB.me, gB]]),
    over: false, stop: false, result: null, start: clockNow(), endAt: Infinity, watchers: new Set(), ultra: null, calm: 0, goes: null, short: null, friendly: !gA.me.evil && !gB.me.evil };
  D.live = () => !D.over && isCurrent(gA) && isCurrent(gB);
  const apart = keeper(gA.me, gB.me, { free: () => !isCurrent(gA) || !isCurrent(gB) || [...D.f.values()].some(f => f.heldBy), weigh: weightOf, room: (me, way) => (baseUnder(me) ? roomToward(me, way, D) : Infinity) });
  // (In every frame, right before they're drawn. Where their feet are then stays known, for the one that's left when the other goes: ending.)
  D.apart = now => {
    apart(now);
    if (helping(D)) for (const keep of D.help.apart) keep(now);
    if (D.live()) for (const f of D.f.values()) f.feet = f.me.alpha >= 0.5 ? f.me.y - f.me.jump : Infinity;
  };
  const answersAsGod = me => me.design.fight?.god || me.design.fight?.godmode;
  D.f = new Map(D.fighters.map(theirs((me, i) => {
    const stats = me.design.fight || {}, quick = clamp(1.25 - 0.4 * (weightOf(me) - 0.6), 0.65, 1.3) * (floats(me) ? 1.1 : 1);
    const hp = hits?.[i] ?? Math.max(1, HITS + (stats.hits ? Math.floor((rand(...stats.hits) - 4) / 5 + rand(0, 1)) : 0));   // (tougher than the others: now and then one more)
    const f = { me, g: inDuel(D.raw.get(me), D), hp, max: hp, act: null, doing: '', attack: null, hurt: null, heldBy: null, back: null, answer: null, counter: null, seen: null,
      dodging: false, lastWay: null, lastMove: null, moves: [], struck: false, down: false, open: 0, next: 0, runAt: 0, leftAt: 0, leaves: null, feints: 0, wide: rand(-2, 4), quick, flies: floats(me), high: 0, sway: rand(0, 6),
      tempo: stats.tempo ?? 1, ultra: ability(stats.ultra)?.ultra ? stats.ultra : null, stands: false };
    const roll = rand(0, 1), foe = foeOf(D, me);
    if (favorGod && stats.god && f.ultra && !answersAsGod(foe)) {
      // Use the last-stand roll so choosing the winner leaves the sequence of ordinary moves alone.
      D.favor = { god: me, winner: roll < (foe.design.fight?.daring ?? 0.1) ? foe : me, lastHit: false, wins, onGodResult, roll };
    }
    Object.assign(f, { stands: roll < 0.35, reflex: rand(130, 260), bold: rand(0.8, 1.25) });
    return [me, f];
  })));
  return D;
}
const fighterOf = (D, me) => D.f.get(me);
const foeOf = (D, me) => (D.fighters[0] === me ? D.fighters[1] : D.fighters[0]);
// Two gods (or one, and an equal of theirs) whose ultras can meet ("meets", "comes" and "through" in the ability): { due: it is time for that, last: who landed the last blow }.
const meetsOf = me => { const it = (me.design.fight?.god || me.design.fight?.godmode) && ability(me.design.fight.ultra); return (it?.comes && it.through && it.meets) || null; };
const godsIn = D => (D.fighters.every(meetsOf) ? { due: false, last: null } : null);
// (Out of time, what's begun is still fought out: an attack under way, an ultra, or that of one that's losing and has it to come.)
const late = D => clockNow() >= D.endAt;
const fighting = D => D.live() && !D.stop && !D.favor?.lastHit && !D.gods?.due && D.fighters.every(me => fighterOf(D, me).hp > 0) && (!late(D) || !!D.ultra?.on || D.fighters.some(me => fighterOf(D, me).attack || losing(D, me)));
// 0 as it begins, 1 when it has gone on for long: they tire, and get out of the way less often.
const worn = D => clamp((clockNow() - D.start - 5000) / 9000, 0, 1);

// The duel itself, with both fighters' run tokens (runGroup in runtime/index.js). Options for the
// gallery: hits ([a, b]: how many each can take), area ({ x1, x2 }: stay inside the picture),
// ledges (what to stand on).
export function duel(gA, gB, opts = {}) {
  const D = newDuel(gA, gB, opts, !opts.shown);
  if (!opts.shown) {
    D.runHelper = opts.runHelper;
    D.canHelp = opts.canHelp;
  }
  D.gods = godsIn(D);
  return fightOut(D);
}
async function fightOut(D) {
  duelBegins(D);
  try {
    try {
      await faceOff(D);
      const now = clockNow(), [first, second] = chance(0.5) ? D.fighters : [...D.fighters].reverse();
      Object.assign(D, { start: now, endAt: now + LONGEST, calm: now + rand(500, 900) });
      fighterOf(D, first).next = now; fighterOf(D, second).next = now + rand(900, 1600);       // (not both at once)
      await both(...D.fighters.map(theirs(me => fighter(D, me))));
    } catch (e) {
      if (!(e instanceof Cancelled)) { D.over = true; D.result = { off: true }; throw e; }
    }
    await finish(D);
  } finally { D.over = true; duelEnds(D); }
}

// Both get up (onto a proper surface) and turn to each other. Two that are friends bow, as before any match; one that is
// evil, and whoever it goes for, are angry.
async function faceOff(D) {
  await both(...D.fighters.map(theirs(async me => {
    const g = fighterOf(D, me).g, foe = foeOf(D, me);
    standHere(me);
    const base = baseUnder(me);
    if (!base || (base.kind !== 'edge' && base.kind !== 'floor')) await goTo(g, chooseSpot(me, { only: 'floor' }) || { ledge: FLOOR, dx: clamp(me.x, 20 * env.S, castleLeft() - 20 * env.S), rest: 'stand' });
    if (!D.friendly) {
      setShape(me, 'normal', 'front');
      lookAt(me, foe);
      await wait(rand(100, 350), g);
      mark(me, ANGER);
      pulse(me, 'stretch');
      await guard(D, g, rand(500, 800));
      return;
    }
    face(me, foe);
    await wait(260, g);
    await bow(g, foe);
  })));
}

// A bow to the other: it tips over toward it, stays there for a moment and comes up again.
async function bow(g, foe) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, deep = 0.3 * clamp(1.4 - weightOf(me) * 0.3, 0.7, 1.1);
  me.rotAround = 'feet';
  me.pose.eyes = 'closed';
  try {
    await animate(230, g, t => { me.rot = dir * deep * easeOut(t); });
    await wait(240, g);
    await animate(230, g, t => { me.rot = dir * deep * (1 - t * t); });
  } finally { me.rot = 0; }
  lookAt(me, foe);
}

// One fighter's side of the duel, until it's decided: again and again it picks a move from where
// things stand and does it, while the other does the same.
async function fighter(D, me) {
  const f = fighterOf(D, me);
  try {
    while (fighting(D)) {
      if (f.heldBy) await inGrip(D, me);
      else if (D.gods && losing(D, me)) D.gods.due = true;
      else await perform(D, me, ...choose(D, me));
    }
    if (D.gods) await recoverForReply(D, me, true);                     // (what is still under way counts, and holds are let go of)
    if (D.favor?.lastHit && (D.help || D.favor.winner === me)) await recoverForReply(D, me, true);
    D.stop = true;                                                      // decided, for the other one too: a blow still to land changes the hits, not that
    D.rest ||= f.hp > 0;                                                // (it has done with its last attack)
    const loss = reactToLoss(D, f);
    if (loss) await loss;
  } catch (e) {
    if (!(e instanceof Cancelled)) D.over = true;                       // its fight failed: over for the other one too
    throw e;
  } finally { me.hurry = false; if (!f.down || !isCurrent(D.raw.get(me))) me.tint = null; }   // (lying there it still shows the blow; taken away from there it doesn't)
}

function reactToLoss(D, f) {
  if (f.hp <= 0 && D.friendly) return downed(D, f.g);
  if (f.struck && f.me.alpha >= 0.5) return defeat(f.g, D, D.ultra.by);   // (the end takes it from there)
}

// What to do next: [its name, the move, keep (not cut short by an attack it could get out of the way of)].
function choose(D, me) {
  const f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), now = clockNow();
  if (f.back) { const S = f.back; f.back = null; return ['comes back', g => comeBack(D, g, S), true]; }
  if (!me.anchor) return ['comes down', g => drop(D, g), true];           // cut short up in the air: down first
  if (f.clash) { const C = f.clash; f.clash = null; return ['clash', g => clashing(D, g, C), true]; }
  if (losing(D, me)) { f.hurt = null; return ['last stand', g => unleash(D, g), true]; }
  if (f.hurt) { const h = f.hurt; f.hurt = null; return ['is hit', g => knocked(D, g, h), true]; }
  if (f.flinch) return ['flinches', g => guard(D, g, 120)];
  if (D.ultra) return ['stands in awe', g => awe(D, g)];
  if (f.answer) {
    const S = f.answer; f.answer = null;
    if (!S.done && S.mode === 'on' && S.baits) return ['jumps too early', g => tooEarly(D, g, S), true];
    if (!S.done && S.mode === 'on') return S.fate === 'hit' ? ['too late', g => tooLate(D, g, S), true] : ['gets out of the way', g => dodge(D, g, S), true];
  }
  if (D.favor && late(D)) return ['waits', g => guard(D, g, 200)];
  if (f.calm || foe.alpha < 0.5 || o.heldBy || o.hurt) return ['waits', g => guard(D, g, 200)];   // the other is gone for a moment, or in its grip
  if (caught(D, me)) return f.lastMove !== push.id && now > f.open && chance(0.55) ? ['pushes it off', g => pushOff(D, g), true] : ['gets away', g => getAway(D, g), true];
  if (f.leaves) {
    const spot = f.leaves, pt = spotPoint(me, spot); f.leaves = null;
    if (pt && !crowded(me, pt.x, pt.y)) return ['goes elsewhere', g => onItsWay(D, g, spot), true];
  }
  if (mayAttack(D, me)) {
    // (Where there's no room to shoot from afar, one of the two rather goes somewhere near where there is.)
    const spot = cramped(D) && o.doing !== 'goes elsewhere' && now - f.leftAt > 3000 ? spotAround(me, foe, D, 24 * env.S, LEAP * env.S, true) : null;
    if (spot && baseOf(spot).id !== baseUnder(me)?.id) { f.leftAt = now; return ['goes elsewhere', g => onItsWay(D, g, spot), true]; }
    return ['attacks', g => attackIt(D, g), true];
  }
  if (mayFollow(D, me)) return ['goes after it', g => follow(D, g), true];
  return ['measures', g => measure(D, g)];
}

// Whether it can begin something now: it's ready, the other can be seen and stands somewhere, and neither is in the middle
// of an attack, unless that one has just gone past it: then the other is open, and pays for it.
function mayAttack(D, me) {
  const f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), now = clockNow();
  if (foe.alpha < 0.5 || o.heldBy || o.hurt || !me.anchor || D.ultra || late(D)) return false;
  const pays = o.attack ? f.counter === o.attack && o.attack.missed : now < o.open && !!f.counter;
  // (Two that shoot now and then do it at the same time.)
  // One that fights up close, with the other still at drawing its bow: in, before it has shot.
  const rushes = !!o.attack && rangeOf(foe) === 'far' && rangeOf(me) === 'near' && o.attack.answerAt - now > 350 && gapBetween(me, foe) <= DASH * env.S && (o.attack.rushed ??= chance(0.45));
  if (rushes) return level(me, foe) && !!foe.anchor;
  if (o.attack && !pays && !(rangeOf(me) === 'far' && rangeOf(foe) === 'far' && (o.attack.both ??= chance(0.25)))) return false;
  if (!pays && (now < f.next || now < D.calm || o.dodging)) return false;
  if (rangeOf(me) === 'far') return !!foe.anchor && (gapBetween(me, foe) > (pays || !level(me, foe) ? 0 : OFF) * env.S || cramped(D)) && apart(me, foe) <= SHOT * env.S;
  return level(me, foe) && !!foe.anchor && foe.jump < 5 * foe.s && gapBetween(me, foe) <= (pays ? DASH + 6 : DASH) * env.S;
}
// Two that shoot, both on something so short that they can't get as far apart as they want to be for it, and they have tried for a
// while. (Asked when one of them would shoot but for the distance: only then does the time run.)
function cramped(D) {
  const [A, B] = D.fighters, way = Math.sign(A.x - B.x) || 1;
  if (!D.fighters.every(me => me.anchor && rangeOf(me) === 'far')) return false;
  const short = level(A, B) && baseUnder(A).id === baseUnder(B).id && gapBetween(A, B) + roomToward(A, way, D) + roomToward(B, -way, D) <= OFF * env.S;
  D.short = short ? D.short ?? clockNow() : null;
  return short && clockNow() - D.short > TRIES;
}
// One that shoots, with the other right on it.
function caught(D, me) {
  const f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe);
  return rangeOf(me) === 'far' && rangeOf(foe) === 'near' && clockNow() > f.runAt && !o.attack && foe.alpha >= 0.5 && level(me, foe) && gapBetween(me, foe) < CLOSE * env.S;
}
// On different surfaces: one of the two goes over to the other, one that fights up close or one whose shots don't reach.
function mayFollow(D, me) {
  const f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), now = clockNow();
  if (D.goes || now < D.calm - 300 || now < f.next - 400 || !foe.anchor || o.attack) return false;
  if (rangeOf(me) === 'far') return apart(me, foe) > SHOT * env.S;
  return !level(me, foe) || baseUnder(me)?.id !== baseUnder(foe)?.id;
}

// Does one move on a token of its own, watching every frame for what should cut it short: a hit
// (landed), an attack it's time to answer (noticed), or the time
// running out. A move cut short stops at its next frame, and what it left behind is tidied up.
async function perform(D, me, name, move, keep = false) {
  const f = fighterOf(D, me), act = { me, duel: true, cut: false, get n() { return act.cut ? -1 : f.g.n; } };
  let done = false;
  f.act = act; f.doing = name;
  const run = move(act).catch(e => { if (!(e instanceof Cancelled)) throw e; }).finally(() => {
    done = true;
    if (f.act === act) f.act = null;
    if (act.cut && D.live()) tidy(D, me, act.savedFeet);
  });
  run.catch(() => {});                                                     // (an error waits for `await run` below)
  while (!done) {
    await new Promise(r => frame(r));
    if (!D.live()) break;                                                  // (the move ends by itself now; and closing, there is no next frame)
    if (done || act.cut || usingUltra(D, me)) continue;
    // (The blow that decided it has landed: what's left of that attack is broken off, unless it still has hold of the other.)
    if (D.decided && clockNow() - D.decided > 600 && ![...D.f.values()].some(q => q.heldBy) && f.hp > 0 && f.attack?.connected) act.cut = true;
    // (One that never ends, whatever it waits for: the duel goes on without it.)
    if (clockNow() > f.attack?.overAt) act.cut = true;
    // (Shots into thin air: after the second one it may just end, so that nothing vanishes in the middle, but doesn't go on for long.)
    if (f.attack?.misses > 1 && !f.attack.close && clockNow() > (f.attack.stopAt ??= clockNow() + RUNS_OUT)) act.cut = true;
    if (!keep && (noticed(D, me) || !fighting(D))) act.cut = true;
  }
  await run;
}

// An ultra has its own follow-through after the hit. Its duel token still stops it if the duel ends.
const usingUltra = (D, me) => D.ultra?.on && D.ultra.by === me;
const cut = (D, me) => { const act = fighterOf(D, me).act; if (act && !usingUltra(D, me)) act.cut = true; };

// The other's attack, once it's time to do something about it.
function noticed(D, me) {
  const f = fighterOf(D, me), S = fighterOf(D, foeOf(D, me)).attack;
  if (!S || (f.calm && S.fate === 'hit' && !S.baits) || S === f.seen || S.answerAt === undefined || clockNow() < Math.max(S.answerAt, S.t0 + f.reflex)) return false;
  f.seen = f.answer = S;
  return true;
}

// After a move was cut short: whatever it had out goes away and it stands normally again, on what
// it was moving along (up in the air, it falls next: choose). In the other's grip it stays where
// that has it.
function tidy(D, me, savedFeet) {
  const jump = me.jump;
  // (What still flies there goes with a puff.)
  for (const p of props) if (p.owner === me && p.alpha !== 0 && Math.abs(p.x - me.x) > half(me) && p.y > 0) fx.burst(p.x, p.y, me.s, AIR, 5, 6, 0, 260);
  clearProps(me);
  resetPose(me);
  Object.assign(me, { jump: 0, bob: 0, chute: 0, sink: 0, hurry: false, dest: null });
  if (fighterOf(D, me).heldBy) { setShape(me, 'normal', 'front'); me.moving = true; return; }
  me.alpha = 1;
  face(me, foeOf(D, me));
  if (!standsOn(me, D)) {
    if (savedFeet !== undefined) me.y = savedFeet;
    me.anchor = null;
    me.moving = true;
  } else me.jump = savedFeet === undefined ? jump : Math.max(0, me.y - savedFeet);
}

// If it's on a surface (not up in the air), it stands on it where it is: true.
function standsOn(me, D) {
  const below = surfaceBelow(me.x, me.y - 1);
  if (Math.abs(below.g.y - me.y) >= 2 * me.s) return false;
  landHere(me, D);
  return true;
}

// ---------- on its feet ----------
// It turns to the other: side-on, when it has a side to show, else with its eyes.
const sideways = me => !!me.design.body.side?.art || walkStyle(me.design) === 'profile';
function face(me, foe) {
  const dir = Math.sign(foe.x - me.x) || 1;
  lookAt(me, foe);
  if (!sideways(me)) { if (me.target.view !== 'front') setShape(me, 'normal', 'front'); return; }
  if (me.target.view !== 'side' || me.target.face !== dir) setShape(me, 'side', 'side', dir);
}

// A bit of the way along what it stands on (dx, screen pixels), its legs going with it. Without legs it goes in little hops,
// one that flies just goes. How far it really went.
function step(D, me, dx, f = fighterOf(D, me)) {
  const base = baseUnder(me), sp = base && span(me, base, D), p = me.pose;
  if (!sp || me.anchor.rest === 'lean') return 0;
  const x = clamp(me.x + dx, sp.lo, sp.hi), d = x - me.x, u = Math.abs(d) / me.s;
  me.anchor = { ledge: base, dx: x - sp.g.x1, rest: 'stand' }; me.x = x;
  if (f.flies) return d;
  f.walked = (f.walked || 0) + u;
  const legs = me.design.body.legs, footless = legs?.style === 'none';
  if (footless) me.jump = u > 0.02 ? Math.abs(Math.sin(f.walked * Math.PI / 7)) * 1.6 * me.s : Math.max(0, me.jump - 0.3 * me.s);
  else if (me.view === 'side') { p.legs = u > 0.02 ? 'walk' : 'stand'; p.stride = ((p.stride || 0) + (d * me.face) / (2.2 * me.s) + ROUND_STEPS) % ROUND_STEPS; }
  else p.legs = u > 0.02 ? (Math.floor(f.walked / 3) % 2 ? 'walkA' : 'walkB') : 'stand';
  return d;
}

// The two eye each other and go for the distance each of them wants, all the time: one that fights up close stays just out
// of the other's reach, or goes after one that shoots; one that shoots backs off, slower than it is followed. In the
// breath after an exchange both give each other room. Now and then a feint. Until there's something to do.
async function measure(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), near = rangeOf(me) === 'near', shoots = rangeOf(foe) === 'far', S = env.S;
  const t0 = clockNow();
  let v = 0, last = t0, nextTry = t0 + rand(300, 900);
  me.rotAround = 'feet';
  while (clockNow() - t0 < 4000) {
    await tick(g);
    const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), toward = Math.sign(foe.x - me.x) || 1;
    last = now;
    face(me, foe);
    if (!me.anchor || foe.alpha < 0.5 || o.heldBy || caught(D, me) || mayAttack(D, me) || mayFollow(D, me)) return;
    const same = level(me, foe) && !!foe.anchor, gap = gapBetween(me, foe) / S, calm = now < D.calm, sway = Math.sin(now / 340 + f.sway) * 4.5;
    const coming = !!o.attack && now > (o.attack.answerAt ?? 0) - 450, under = !!o.attack && near && shoots;
    // How far apart it wants to be. (One further off than it can shoot comes closer; on another surface it stays about where it is.)
    const want = near ? (shoots && (!calm || under) ? 6 : (calm ? 24 : MEASURE) + f.wide + sway) : (calm ? 46 : 38) + 2 * f.wide + 2 * sway;
    // (With an attack about to reach it, it stands its ground; with the other still at drawing its bow, one that fights up close
    // comes on. On two surfaces they go to and fro.)
    const err = coming || (o.attack && !under && same) ? 0 : same ? gap - want : gap < 14 && !near ? gap - 18 : apart(me, foe) / S > 120 && !near ? 30 : 16 * Math.sin(now / 520 + f.sway), pace = f.quick * S;
    const goes = Math.abs(err) < 1.2 ? 0 : clamp(err * 4, -(calm ? 30 : 20), near && shoots ? 34 : 26) * pace;
    v += clamp(goes - v, -190 * pace * dt, 190 * pace * dt);
    const went = step(D, me, toward * v * dt);
    if (Math.abs(went) < Math.abs(v * dt) * 0.5) v = 0;
    // It leans the way it goes; standing, it bounces on its toes a little.
    const lean = toward * clamp(v / (30 * S), -1, 1) * 0.07;
    me.rot += (lean - me.rot) * Math.min(1, dt * 14);
    hover(D, me, dt);
    if (!f.flies && Math.abs(v) < S) me.bob = Math.floor((now + 97 * f.sway) / 260) % 2 ? Math.max(1, Math.round(me.s * 0.4)) : 0; else me.bob = 0;
    if (near && !shoots && same && !calm && now > nextTry && gap < MEASURE + 8 && !o.attack) {
      nextTry = now + rand(700, 1400);
      if (chance(f.feints ? 0.12 : 0.4)) { f.feints++; await feint(D, g); last = clockNow(); v = 0; }
    }
  }
}

// One that flies stays up in the air, out of reach, most of the time, and has to come down for a rest and to attack.
function hover(D, me, dt) {
  const f = fighterOf(D, me);
  if (!f.flies) { if (me.design.body.legs?.style !== 'none') me.jump = Math.max(0, me.jump - 60 * me.s * dt); return; }
  const now = clockNow(), up = now > f.high && !f.calm && Math.sin(now / 1500 + f.sway) > -0.55 ? 13 * env.S * (1 - 0.6 * worn(D)) : 1.5 * env.S;
  me.jump += (up - me.jump) * Math.min(1, dt * 5);
}

// It crouches as if to attack, darts in and is out again; the other flinches.
async function feint(D, g) {
  const me = g.me, foe = foeOf(D, me), o = fighterOf(D, foe), toward = Math.sign(foe.x - me.x) || 1, room = Math.max(0, gapBetween(me, foe) / env.S - 5);
  await windUp(g, foe, 170);
  if (o.doing === 'measures' && !o.attack) { o.answer = null; o.flinch = true; cut(D, foe); }
  await dart(D, g, toward * Math.min(8, room) * env.S, 120, 1);
  await dart(D, g, -toward * 11 * env.S, 230, 2);
}

// The wind-up everyone can see: down into a crouch, leaning back from the other, with a glint.
async function windUp(g, foe, ms) {
  const me = g.me, toward = Math.sign(foe.x - me.x) || 1, r0 = me.rot;
  face(me, foe);
  me.shape = { ...(me.view === 'side' ? me.shapes.sideSquash ?? me.shape : me.shapes.squash) }; me.nextMorph = clockNow() + ms;
  me.rotAround = 'feet';
  me.bob = 0;
  fx.star(me.x + toward * bodyHalf(me), me.y - me.jump - height(me) * 0.6, ms + 120);
  await animate(ms, g, t => { me.rot = lerp(r0, -toward * 0.13, easeOut(t)); });
}

// A quick move along what it stands on, straight there: dx in ms, `lift` of its pixels up on the way, leaning into it.
async function dart(D, g, dx, ms, lift = 0) {
  const me = g.me, x0 = me.x, r0 = me.rot, j0 = me.jump, dir = Math.sign(dx) || 1;
  me.rotAround = 'feet';
  let done = 0;
  await animate(ms, g, t => {
    const k = easeOut(t) * dx;
    step(D, me, k - done); done = k;
    me.rot = lerp(r0, dir * 0.16, Math.min(1, t * 3)) * (t > 0.7 ? (1 - t) / 0.3 : 1);
    me.jump = j0 * (1 - t) + 4 * lift * me.s * t * (1 - t);
  });
  me.rot = 0; me.jump = 0;
  me.pose.legs = 'stand';
  return me.x - x0;
}

// Facing the other, ready, for ms.
async function guard(D, g, ms) {
  const me = g.me, foe = foeOf(D, me), t0 = clockNow(), f = fighterOf(D, me);
  let last = t0;
  if (f.flinch) { f.flinch = false; me.pose.eyes = 'wide'; await dart(D, g, (Math.sign(me.x - foe.x) || 1) * 6 * env.S, 190, 2); }
  while (clockNow() - t0 < ms) {
    await tick(g);
    const now = clockNow();
    face(me, foe);
    hover(D, me, Math.min(0.05, (now - last) / 1000)); last = now;
    if (!f.flies) me.bob = Math.floor((now + 97 * f.sway) / 260) % 2 ? Math.max(1, Math.round(me.s * 0.4)) : 0;
  }
  me.bob = 0;
}

// ---------- an attack ----------
// What an attack does and how long it takes (fight-times.js): its first blow after `first` ms and all of it after `all`, at its
// own pace; whether it goes over to the other by itself (goes), comes along the ground (low) or is several shots one after the
// other (more). One that somebody drew takes as long as its pictures do, and keeps its own pace (drawn).
function timesOf(me, m, gap = 0) {
  if (m?.blow) { const first = typeof m.blow.first === 'function' ? m.blow.first(gap) : m.blow.first; return { first, all: first + 500, goes: true }; }
  const own = (!m || m.own) && !movesOf(me) ? playsFor(me.design) : null, play = own?.playNow(me, 'attack'), time = play && own.attackTime(me, play);
  if (time) return { first: time[0], all: time[1], drawn: true };
  const move = m && !m.own ? m.id : null, style = attackStyle(me.design), [first, all, how = ''] = TIMES[move ? `${style}.${move}` : style] ?? [900, 2000];
  return { first, all, goes: how.includes('g'), low: how.includes('l'), more: how.includes('s') };
}

// How the other will take it: whether it gets out of the way depends on how quick it is, on whether it's open just now, on
// having room to go, and on how tired both are. The first blow of a duel misses more often: they try each other out.
function fateOf(D, me, foe, S, quick) {
  const o = fighterOf(D, foe), now = clockNow();
  if (o.calm) return 'hit';
  const away = Math.sign(foe.x - me.x) || 1, busy = !!o.attack || now < o.open;
  let p = 0.5 * o.quick + 0.1;
  if (busy) p *= 0.12;
  if (quick) p *= 0.75;
  if (!D.hits) p += 0.15;
  if (now - (o.hitAt ?? -Infinity) < 2500) p += 0.25;                      // (just hit, it's on its guard)
  if (rangeOf(me) === 'near' && !canLeap(foe) && !o.flies && roomToward(foe, away, D) < 12 * env.S) p *= 0.3;   // cornered
  return chance(clamp(p * (1 - 0.55 * worn(D)), 0.04, 0.82)) ? 'out' : 'hit';
}

// It attacks: a wind-up everyone can see, over to the other if the attack doesn't go there by itself, and then its own attack
// (abilities/, or the move picked of several) or a plain blow (blows.js), aimed at a stand-in for the other. Right after the other's miss it's
// quick; the one that decides the duel is its biggest, and it gathers itself for it. An attack that went past the other leaves it open.
async function attackIt(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), pays = f.counter; f.counter = null;
  const S = standIn(D, me, foe), quick = !!pays || !!o.attack;
  S.fate = fateOf(D, me, foe, S, quick);
  const deciding = S.fate === 'hit' && !o.calm && foe !== D.favor?.winner, m = pickMove(D, me, foe, null, quick ? 'quick' : deciding && o.hp <= Math.max(...(movesOn(me) ?? [{ own: true }]).map(powerOf)) ? 'big' : null);
  if (deciding && o.hp <= powerOf(m)) S.final = true;
  if (S.final && !D.favor && f.ultra && !D.ultra && chance(0.4)) { if (!D.gods) return unleash(D, g); D.gods.due = true; return; }
  if (!quick && !S.final && rangeOf(me) === 'near' && rangeOf(foe) === 'near' && !f.flies && !o.flies && o.doing === 'measures' && chance(0.12)) return clash(D, g);
  await strike(D, g, m, S, quick ? 'quick' : S.final ? 'big' : null);
}
// One that shoots, with the other right on it: a push, and off it is while that one is still on its heels.
async function pushOff(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), S = standIn(D, me, foe), away = Math.sign(me.x - foe.x) || 1;
  S.fate = fateOf(D, me, foe, S, true);
  f.runAt = clockNow() + 1400;
  await strike(D, g, { id: push.id, blow: push }, S);
  if (roomToward(me, away, D) > 18 * env.S) await backflip(D, g, away * Math.min(roomToward(me, away, D), 26 * env.S));
  f.next = clockNow() + rand(0, 250);
}

// (m: which of its moves, or a plain blow.)
async function strike(D, g, m, S, how = null) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), o = fighterOf(D, foe), toward = Math.sign(foe.x - me.x) || 1, near = rangeOf(me) === 'near', { blow } = m;
  const S0 = env.S, gap = gapBetween(me, foe), T = timesOf(me, m, gap / S0), k = blow && kitOf(D, g, S, toward);
  Object.assign(S, { reach: m.reach, power: powerOf(m), hits: blow?.hits, ways: blow?.ways, low: T.low, more: T.more, close: blow ? !blow.far : near });
  // (Nowhere to go: it lands.)
  if (S.fate === 'out' && !(S.way = wayOut(D, foe, S))) S.fate = 'hit';
  S.baits = !!blow?.baits && S.fate === 'hit' && !o.flies;
  // Its pace: the first blow comes about so soon, and the quick ones sooner.
  const tempo = D.began || blow || T.drawn ? 1 : clamp((how === 'quick' ? 480 : how === 'big' ? 1100 : 760) / T.first, 0.45, f.tempo < 1 ? f.tempo : 1);
  const over = near && !T.goes && !D.began && gap > (STRIKE_GAP + 1) * S0 && !(m.reach && gap <= m.reach * 0.8 * S0);
  const gathers = how === 'big' ? 620 : S.final ? 340 : 0, winds = blow ? blow.wind * (how === 'quick' ? 0.5 : clamp(1 / f.quick, 0.85, 1.3)) : 0;
  const ready = blow ? gathers + winds : gathers || (how === 'quick' ? 110 : rand(230, 330)), dash = over ? clamp(gap / S0 * 8, 90, 230) : 0;
  const blowAt = clockNow() + ready + dash + T.first * tempo;
  S.overAt = blowAt + (T.all - T.first) * Math.max(1, tempo) + OVERDUE;
  S.answerAt = S.baits ? blowAt - T.first + 60 : S.fate === 'hit' ? blowAt - 430 : blowAt - LEAD[S.way];
  S.id = m.id; f.attack = S; f.lastMove = m.id; f.moves.push(m.id); f.doing = `${how ? how + ': ' : ''}${blow?.label ?? m.move.label ?? attackStyle(me.design)}, ${S.way ?? S.fate ?? ''}`;
  try {
    if (blow) {
      if (gathers) await gather(g, foe, gathers);
      if (S.joint) {
        await both(withHelper(D, token => sideBlow(D, token, T.first)), (async () => {
          await blow.ready(k, winds);
          await blow.strike(k, T.first);
        })());
      } else {
        await blow.ready(k, winds);
        D.began?.({ S, at: clockNow(), tempo });
        await blow.strike(k, T.first);
      }
    } else {
      if (S.final) await gather(g, foe, ready); else await windUp(g, foe, ready);
      if (over) await dart(D, g, toward * Math.max(0, Math.min(gapBetween(me, foe), gap) - STRIKE_GAP * S0), dash, 1.5);
      if (me.jump > 2 * S0 && near) { const j0 = me.jump; await animate(130, g, t => { me.jump = j0 * (1 - t * t); }); }   // (one that flies swoops down)
      // (An attack begins as it does with a pest: facing you, standing there.)
      Object.assign(me, { rot: 0, jump: 0, bob: 0 });
      resetPose(me);
      setShape(me, 'normal', 'front'); snapShape(me);
      lookAt(me, foe);
      D.began?.({ S, at: clockNow(), tempo });
      g.tempo = tempo;
      await m.move.attack(g, S);
    }
  } finally {
    g.tempo = 1;
    S.done = true;
    if (k) settled(k);
    if (f.attack === S) f.attack = null;
    const now = clockNow(), missed = !S.connected;
    f.open = missed ? now + 420 / f.quick : 0;
    f.next = now + rand(500, 1300) / f.bold;
    f.high = now + 500;
    if (missed) D.calm = Math.max(D.calm, now + rand(300, 700));
    o.next = Math.min(o.next, now + rand(200, 800));                      // (now it's rather the other's go)
    // Two that shoot don't stay where they are: after a shot or two it's off to another place to shoot from.
    if (!near && rangeOf(foe) === 'far' && D.live() && now - f.leftAt > 3000 && chance(0.55)) {
      const spot = spotAround(me, foe, D, 34 * S0, 100 * S0, false), pt = spot && spotPoint(me, spot);
      if (pt && Math.hypot(pt.x - me.x, pt.y - me.y) > 20 * S0) Object.assign(f, { leaves: spot, leftAt: now });
    }
  }
  if (!S.connected && !D.peace) await overreach(g, toward);
}
// What a plain blow is given (blows.js).
function kitOf(D, g, S, dir, foe = foeOf(D, g.me), feet) {
  const { me } = g, p = me.pose;
  return { g, me, foe, S, dir, weight: weightOf(me), get way() { return S.fate === 'out' ? S.way : null; }, gap: () => gapBetween(me, foe) / env.S,
    air: () => { const now = clockNow(), P = outline(me, now), Q = outline(foe, now); return (dir > 0 ? airBeside(P, Q) : airBeside(Q, P)) / env.S; },
    go(dx, walks = false) { const { legs, stride } = p, { jump } = me; step(D, me, dx * env.S, feet); if (!walks) { Object.assign(p, { legs, stride }); me.jump = jump; } } };
}

// It went past: a stumble the way it struck, and a look round.
async function overreach(g, toward) {
  const me = g.me;
  me.rotAround = 'feet';
  me.pose.eyes = 'wide';
  await animate(300, g, t => { me.rot = toward * 0.16 * Math.sin(Math.PI * t); });
  me.rot = 0;
}

// Before the blow that decides it: it draws itself together, longer than ever before, and gold gathers round it.
async function gather(g, foe, ms) {
  const me = g.me, s = me.s, toward = Math.sign(foe.x - me.x) || 1;
  face(me, foe);
  me.rotAround = 'feet';
  let next = 0;
  await animate(ms, g, t => {
    me.rot = -toward * 0.16 * easeOut(t) + (t > 0.35 ? (Math.floor(t * 26) % 2 ? 1 : -1) * 0.018 : 0);
    me.shape = { ...(me.view === 'side' ? me.shapes.sideSquash ?? me.shape : me.shapes.squash) }; me.nextMorph = clockNow() + 60;
    if (t * ms < next) return;
    next += 26;
    const a = rand(0, 2 * Math.PI), r = rand(9, 13) * s, y = me.y - height(me) / 2;
    fx.emit({ kind: 'square', x: me.x + Math.cos(a) * r, y: y + Math.sin(a) * r, vx: -Math.cos(a) * r / 0.3, vy: -Math.sin(a) * r / 0.3, life: 300, size: 0.8, color: pick(GOLD), fade: 1 });
  });
}

// What it does: its own attack, or one of the moves that is made of (its "moves": its special and big ones much more often than its
// plain one, by each move's "duel" weight; the ones that take long rather to end it), or a plain blow (blows.js). Never the same twice
// running, and from afar only one that reaches that far ("reach"; all of a ranged attack's do). One with a single attack of its own
// keeps that for a special moment: not at once, twice a duel at the most and never twice running, and rather when it decides the duel.
// id: the one that was asked for (attackOnce): 'own', or a move or a blow by its name. how: 'quick' for the ones whose blow comes soonest,
// 'big' for the strongest.
export const plains = (me, far) => blowsOf(me, weightOf(me), far).map(({ blow, w }) => ({ id: blow.id, blow, duel: w }));
const ALL_BLOWS = [...BLOWS, ...SHOTS, push].map(blow => ({ id: blow.id, blow }));
const powerOf = m => m.power ?? (m.blow ? PLAIN : m.own ? OWN : 1);
function pickMove(D, me, foe, id = null, how = null) {
  const f = fighterOf(D, me), moves = movesOn(me), far = rangeOf(me) === 'far', own = moves ?? [{ id: 'own', own: true, move: { attack: attackOf(me) } }];
  const asked = id && [...own, ...plains(me, far), ...ALL_BLOWS].find(m => m.id === id);
  if (asked) return asked;
  const gap = gapBetween(me, foe) / env.S, soon = m => timesOf(me, m, gap).first, last = m => m.id === f.lastMove;
  let ok = own.filter(m => far || gap <= Math.max(DASH + 6, m.reach ?? 0));
  if (how === 'quick') ok = ok.filter(m => soon(m) <= Math.max(900, Math.min(...ok.map(soon)) * 1.4));
  if (how === 'big' && moves) { const most = Math.max(...ok.map(m => m.power ?? 1)); ok = ok.filter(m => (m.power ?? 1) === most); }
  const used = f.moves.filter(m => m === 'own').length, weigh = m => (last(m) ? 0 : (f.moves.at(-2) === m.id ? 0.35 : 1) * (m.duel ?? 1) / (how === 'big' ? 1 : Math.max(1, soon(m) / 1000) ** 2));
  const plain = plains(me, far).filter(m => !last(m)), sum = list => list.reduce((n, m) => n + weigh(m), 0);
  // How much of the time it's its own: one with many moves of its own mostly uses those, and an archer never throws a ball instead. A single
  // one is the special moment: it comes twice at most, but at the latest as the third thing (the fourth, when there's no time for it) or
  // when it's about to lose, or nobody would ever see it.
  const share = !sum(ok) ? 0 : id || !plain.length ? 1 : moves ? (moves.length > 3 ? (far ? 1 : 0.88) : how === 'big' ? 0.85 : 0.66)
    : used >= 2 ? 0 : !used && (f.moves.length >= (how === 'quick' ? 3 : 2) || (f.hp <= OWN && how !== 'quick')) ? 1 : how === 'big' ? 0.8 : !f.moves.length || how === 'quick' ? 0.12 : used ? 0.35 : 0.5;
  const m = chance(share) ? weighted(ok, weigh) : weighted(plain, weigh);
  return m ?? plain[0] ?? own[0];
}

// Both go for it at the same moment: they meet in the middle, sparks fly, and both are thrown back.
async function clash(D, g) {
  const me = g.me, foe = foeOf(D, me), o = fighterOf(D, foe), C = { at: (me.x + foe.x) / 2, met: false };
  D.calm = clockNow() + 1700;
  o.clash = C; cut(D, foe);
  await clashing(D, g, C);
}
async function clashing(D, g, C) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), toward = Math.sign(foe.x - me.x) || 1, back = 13 / clamp(weightOf(me), 0.7, 1.5);
  f.doing = 'clash';
  await windUp(g, foe, 260);
  await dart(D, g, toward * Math.max(0, Math.abs(C.at - me.x) - half(me)), 130, 1);
  if (!C.met) {
    C.met = true;
    const y = me.y - height(me) * 0.5;
    bang(C.at, y, me.s * 1.3);
    fx.burst(C.at, y, me.s, SPARK, 18, 15, 0, 380);
  }
  me.pose.eyes = 'closed';
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(90, g);
  await dart(D, g, -toward * back * env.S, 300, 3);
  dust(me, -toward);
  f.next = clockNow() + rand(500, 1400);
}

// ---------- the ultra ----------
// Losing, with an ultra it hasn't used and the heart for a last stand: down to its last hit (landed), or not ahead as the
// time runs out. (One ultra a duel. Most often it's how one that has it ends a duel it's winning: attackIt.)
function losing(D, me) {
  const f = fighterOf(D, me), o = fighterOf(D, foeOf(D, me));
  return !D.favor && !!f.ultra && f.stands && !D.ultra && ((f.hp <= 1 && f.hp < o.hp) || (clockNow() > D.endAt - 8000 && f.hp <= o.hp));
}

// Its ultra (an ability with ultra(g, targets, strike)): the other stands in awe, nothing else
// lands, and it's aimed at the other, or now and then (1 in 3) at everyone watching too. The
// ability calls strike(target) as its blast hits each one: a flash, and it goes down (and comes back
// a little later: beaten). An ultra that runs to its end delivers any strikes still due.
async function unleash(D, g) {
  const me = g.me, foe = foeOf(D, me), all = !D.alone && chance(1 / 3) ? [...D.watchers].filter(o => o.alpha >= 0.5) : [];
  const runs = new Map(all.filter(o => o !== D.help?.me).map(o => [o, D.watchRuns.get(o)]));
  if (helping(D)) runs.set(D.help.me, D.help.g);
  const U = D.ultra = { by: me, targets: [foe, ...runs.keys()], runs, struck: new Set(), on: true };
  const pending = new Set(U.targets);
  cut(D, foe);
  const strike = target => {
    if (!D.live() || !isCurrent(g) || !pending.delete(target)) return;
    if (target !== foe && (!isCurrent(runs.get(target)) || (target !== D.help?.me && !D.watchers.has(target)))) return;
    if (target === foe && foe.design.id === 'aphrodite' && askForHelp(D, foe)) {
      D.favor.lastHit = true;
      fighterOf(D, foe).hp = 1;
      return;
    }
    U.struck.add(target);
    target.tint = litUp(target, 400);
    if (target === D.help?.me) D.help.tint = target.tint;
    bang(target.x, target.y - height(target) / 2, target.s);
    fx.burst(target.x, target.y - height(target) / 2, target.s, SPARK, 16, 14, 0, 420);
    if (target === foe) { Object.assign(fighterOf(D, foe), { hp: 0, struck: true }); cut(D, foe); }
  };
  setShape(me, 'normal', 'front');
  try {
    await ability(fighterOf(D, me).ultra).ultra(g, U.targets, strike);
    pending.forEach(strike);
  } finally { U.on = false; }
}

// The other while one goes off: eyes wide, its arms up, it backs away step by step, trembling.
async function awe(D, g) {
  const me = g.me, by = D.ultra.by, away = Math.sign(me.x - by.x) || 1, x0 = me.x, t0 = clockNow();
  resetPose(me);
  setShape(me, 'normal', 'front');
  me.rotAround = 'feet';
  me.jump = 0;
  try {
    while (D.ultra.on && !D.ultra.struck.has(me)) {
      await tick(g);
      const t = clockNow() - t0, back = away * 9 * env.S * easeOut(Math.min(1, t / 2600));
      Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
      step(D, me, x0 + back - me.x, me === D.help?.me ? D.help : fighterOf(D, me));
      me.rot = away * 0.05 + (Math.floor(t / 45) % 2 ? 0.02 : -0.02);
    }
  } finally { me.rot = 0; }
}

// ---------- answers ----------
// How it gets out of the way, and how long before the blow it has to begin: back out of reach, over the attacker's head, up
// (one that flies), forward over a shot (one that wants to get close), down under it.
function wayOut(D, me, S) {
  const from = S.from, f = fighterOf(D, me), away = Math.sign(me.x - from.x) || 1, room = roomToward(me, away, D) / env.S, gap = gapBetween(me, from) / env.S;
  // (What fits a plain blow is said there: blows.js. Up into the air is out of the way of everything but one that jumps on it.)
  const fits = S.ways ?? (S.close ? { back: 0.7, over: 0.4 } : { through: S.more ? 0 : 2, hop: 0.7, under: S.low ? 0 : 0.4 });
  if (f.flies && !fits.through) return 'up';
  // (One that comes at it along the ground, or flies over it, needs somewhere to go behind it.)
  const past = !S.close || roomToward(me, away, D) > half(me) + 2 * half(from) + 4 * env.S ? 1 : 0;
  const can = {
    back: room < 8 ? 0 : room < 16 ? 0.15 : 1,
    over: canLeap(me) && weightOf(me) < 1.3 && level(me, from) && roomToward(from, -away, D) > 2 * half(me) + 8 * env.S ? 1 : 0,
    through: level(me, from) && gap > 12 && (S.close ? roomToward(from, -away, D) > 4 * env.S : rangeOf(me) === 'near') ? 1 : 0,
    hop: 1, under: past, vault: f.flies ? 0 : past,
  };
  return f.lastWay = weighted(Object.entries(fits), ([way, w]) => w * can[way] * (way === f.lastWay ? 0.3 : 1))?.[0] ?? null;   // (not the same one all the time)
}
const LEAD = { back: 300, over: 430, up: 330, through: 330, under: 330, hop: 320, vault: 300 };

async function dodge(D, g, S) {
  const me = g.me, f = fighterOf(D, me), from = S.from, away = Math.sign(me.x - from.x) || 1, near = S.close;
  f.dodging = true;
  f.doing = S.way;
  if (S.way !== 'under') S.freeze(S.reach || !near ? undefined : { x: S.x, y: S.y });
  try {
    if (S.way === 'under') await duck(g, S);
    else if (S.way === 'over') await leapOver(D, g);
    else if (S.way === 'up') {
      const j0 = me.jump, x0 = me.x, by = clamp(roomToward(me, away, D), 0, 9 * env.S) * away;
      let done = 0;
      await animate(330, g, t => { me.jump = lerp(j0, 19 * env.S, easeOut(t)); const k = by * easeOut(t); step(D, me, k - done); done = k; me.rot = away * 0.18 * Math.sin(Math.PI * t); });
      me.rot = 0; f.high = 0;
      if (Math.abs(me.x - x0) < 1) await wait(120, g);
    } else if (S.way === 'vault') {
      // Straight up, knees to its chest, over the one that comes along the ground.
      await hopAside(D, g, 0, (height(from) * 1.05 + 4 * env.S) / me.s, 600);
    } else if (S.way === 'through' && near) {
      // Under the one in the air, to where that came from.
      await dart(D, g, -away * (Math.abs(me.x - from.x) + 5 * env.S), 330, 0);
    } else if (S.way === 'hop' && near) {
      await hopAside(D, g, 0, 11, 460);
    } else {
      // Back, with a hop; or forward over a shot, and closer; or either way for one that shoots itself.
      const gap = gapBetween(me, from), room = roomToward(me, away, D), aside = (S.hits?.flat ? 17 : 11) * env.S;   // (what comes down on it needs more of it)
      const dx = S.way === 'through' ? -away * clamp(gap - 7 * env.S, 6 * env.S, 20 * env.S)
        : near ? away * Math.min(room, Math.max((REACH + 9) * env.S, S.hits?.flat ? half(me) + half(from) + 8 * env.S : 0))   // (one that comes down there needs room)
          : room > aside ? away * aside : -away * clamp(gap - 20 * env.S, 0, aside);
      await hopAside(D, g, dx, near ? 5 : 11, near ? 300 : 440);
    }
    f.counter = S;
  } finally { f.dodging = false; }
}

// A hop over there, `high` of its pixels up, turned a little into it, and down with a puff of dust.
async function hopAside(D, g, dx, high, ms) {
  const me = g.me, p = me.pose, dir = Math.sign(dx) || 1, j0 = me.jump;
  let done = 0;
  Object.assign(p, { armL: 'up', armR: 'up' });
  me.rotAround = 'center';
  await animate(ms, g, t => {
    const k = dx * (1 - (1 - t) ** 1.7);
    step(D, me, k - done); done = k;
    p.legs = me.view === 'side' ? 'walk' : 'spread';
    me.jump = j0 * (1 - t) + 4 * high * me.s * t * (1 - t);
    me.rot = dir * 0.14 * Math.sin(Math.PI * t);
  });
  Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  dust(me, dir);
}

// A puff of dust where it lands or slides.
function dust(me, way) {
  for (let k = 0; k < 4; k++) fx.emit({ kind: 'square', x: me.x + way * bodyHalf(me) * 0.6, y: me.y - k * 0.4 * me.s, vx: way * (4 + 4 * k) * me.s, vy: -1.5 * k * me.s, life: 280, size: 0.8, color: DUST[k % 2], shrink: true, fade: 0.9 });
}

// It sees it coming and doesn't get away any more: rooted to the spot, eyes wide, leaning back from it.
async function tooLate(D, g, S) {
  const me = g.me, away = Math.sign(me.x - S.from.x) || 1, j0 = me.jump, t0 = clockNow();
  face(me, S.from);
  Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
  me.rotAround = 'feet';
  while (!S.done && !S.missed && clockNow() - t0 < 2600) {
    await tick(g);
    const t = clockNow() - t0;
    me.rot = away * 0.15 * Math.min(1, t / 160);
    me.jump = j0 * Math.max(0, 1 - t / 260);
  }
  me.rot = 0;
}

// It sees it coming and jumps, and the other hasn't thrown yet: down it comes, and there it is.
async function tooEarly(D, g, S) {
  await hopAside(D, g, 0, 11, 420);
  await tooLate(D, g, S);
}

// Down low, its arms over its head, while the shot goes over; or at once into a look of its own for
// ducking, at that look's size ("duck" in its variants).
async function duck(g, S) {
  const me = g.me, p = me.pose, sh = me.shapes.normal, t0 = clockNow(), low = me.design.body.variants?.duck?.art;
  S.freeze({ x: S.x, y: me.y - height(me) * 1.05 });
  setShape(me, 'normal', 'front'); snapShape(me);
  if (low) {
    me.shape = { bw: low[0].length, bh: low.length, leg: 0 };
    me.target = { ...me.shape, view: me.view, face: me.face };
    Object.assign(p, { variant: 'duck', armL: 'none', armR: 'none' });
  } else {
    me.target = { ...sh, bh: Math.max(2, sh.bh - Math.ceil(sh.bh / 3)), leg: Math.max(0, sh.leg - 1), view: 'front', face: me.face };
    Object.assign(p, { eyes: 'closed', armL: 'up', armR: 'up' });
  }
  try {
    while (!S.done && (!S.missed || !S.close) && clockNow() - t0 < 1000) await tick(g);   // (more shots may come)
    await wait(120, g);
  } finally { if (low) { p.variant = null; me.shape = { ...sh }; me.target = { ...sh, view: me.view, face: me.face }; } }   // (back up at once, even cut short)
  Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
  setShape(me, 'normal', 'front');
}

// Hit: thrown back out of the other's reach, a heavy one less far, the more the heavier the other is; down on its feet with
// a slide, a shake of its head, and it's on its guard again. how: what a plain blow does to it (its "hits": blows.js).
async function knocked(D, g, { from, power, how = null }) {
  const me = g.me, s = me.s, f = fighterOf(D, me), away = Math.sign(me.x - from.x) || 1, k = clamp((weightOf(from) / weightOf(me)) ** 0.5, 0.65, 1.4);
  const far = (how?.far ?? 12 + 4 * power) * k * env.S, high = (how?.high ?? 4 + 2 * power) * k;
  Object.assign(f, { counter: null, answer: null, open: 0, hitAt: clockNow(), high: clockNow() + 1200 });
  Object.assign(me.pose, { eyes: 'closed', armL: 'up', armR: 'up' });
  const j0 = me.jump, r = away * 0.42 * k;
  let done = 0;
  const flies = t => { const x = away * far * easeOut(t); step(D, me, x - done); done = x; };
  if (how) await wait(60, g);                                               // (for a moment everything stands still)
  if (how?.flat) {
    // Flat as a pancake, and up again.
    const sh = me.shapes.normal, low = me.design.shapes ? me.shapes.squash : { bw: sh.bw + 3, bh: Math.max(3, Math.round(sh.bh * 0.5)), leg: Math.min(1, sh.leg) };
    setShape(me, 'normal', 'front'); snapShape(me);
    Object.assign(me, { rot: 0, jump: 0 });
    for (const t0 = clockNow(); clockNow() - t0 < 230;) { me.shape = { ...low }; me.nextMorph = clockNow() + 60; await tick(g); }
    me.shape = { ...me.shapes.stretch };
  }
  me.rotAround = 'center';
  if (how?.slide) {
    // Pushed along on its heels.
    me.rotAround = 'feet';
    let next = 0;
    await animate(430, g, t => { flies(t); me.pose.legs = 'stand'; me.jump = j0 * Math.max(0, 1 - 3 * t); me.rot = away * 0.27 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.75 * t)); if (t > next && t < 0.7) { next += 0.12; dust(me, -away); } });
  } else if (how?.trips) {
    // Its feet go from under it: it falls over onto its back, lies there, and jumps up again.
    const lie = t => { me.rot = -away * Math.PI / 2 * t; me.jump = groundLift(me, me.rot) * s; me.pose.legs = me.view === 'side' ? 'walk' : 'spread'; };
    await animate(300, g, t => { flies(t); lie(Math.min(1, 1.25 * t)); me.jump += 4 * high * s * t * (1 - t); });
    dust(me, away); dust(me, -away);
    await wait(190, g);
    await animate(230, g, t => { lie(1 - t); me.jump += 4 * 4 * s * t * (1 - t); });
  } else {
    const turns = how?.turns && weightOf(me) < 1.5 ? how.turns : 0;
    let flips = 0;
    await animate(turns ? 520 : 330, g, t => {
      flies(t);
      me.pose.legs = me.view === 'side' ? 'walk' : 'spread';
      me.jump = j0 * (1 - t) + 4 * high * s * t * (1 - t);
      me.rot = turns ? away * 2 * Math.PI * turns * t : r * Math.sin(Math.PI * Math.min(1, t * 1.15));
      if (how?.twirls && t * 4 > flips) { flips++; if (sideways(me)) { setShape(me, 'side', 'side', flips % 2 ? away : -away); snapShape(me); step(D, me, 0); } }   // (spun round)
    });
    if (how?.twirls) face(me, from);
  }
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  if (how?.stars) for (let i = 0; i < 7; i++) circling(me, i, me.y - height(me), clamp(bodyHalf(me), 4 * s, 8 * s), 90 * i);
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand' });
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  dust(me, away);
  await animate(320, g, t => { me.rot = 0.09 * Math.sin(t * Math.PI * 4) * (1 - t); });
  me.rot = 0;
  face(me, from);
  f.next = clockNow() + rand(150, 700);
  // Hit with its back to the end of what it stands on, or now and then anyway: off to somewhere else, for some air.
  const now = clockNow();
  if (D.goes || now - f.leftAt < 9000 || !chance(roomToward(me, away, D) < 16 * env.S ? 0.5 : 0.12)) return;
  const spot = spotAround(me, from, D, 24 * env.S, 110 * env.S, true);
  if (spot && baseOf(spot).id !== baseUnder(me)?.id) Object.assign(f, { leaves: spot, leftAt: now });
}

// The blow that decided it: off its feet in a high arc with a somersault, down with a bounce, and there it sits, stars going
// round its head, until the other has had its moment (beaten).
async function downed(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), away = Math.sign(me.x - foe.x) || 1, s = me.s;
  me.pose.eyes = 'closed';
  for (const t0 = clockNow(); clockNow() - t0 < 140 && !f.heldBy;) await tick(g);   // (struck; an attack that takes hold of it does so now)
  if (f.heldBy) await inGrip(D, me);
  f.down = true;
  const held = !!f.back;                                                // (it was thrown about already)
  if (held) { const S = f.back; f.back = null; if (me.alpha < 0.5) popBack(me, S.home && spotPoint(me, S.home) ? offOf(me, S.home, S.from, D) : null, D); }
  resetPose(me);
  me.tint = litUp(me, 420);
  const fell = standsOn(me, D) ? 0 : await drop(D, g, true);
  if (!held) {
    Object.assign(me.pose, { eyes: 'closed', armL: 'up', armR: 'up' });
    me.rotAround = 'center';
    const j0 = me.jump;
    let done = 0;
    for (const [far, high, ms, turn] of fell > 6 * s ? [[9, 4, 280, 0]] : [[26, 13, 560, 1], [7, 3, 240, 0]]) {   // (from up in the air: only the bounce)
      done = 0;
      await animate(ms, g, t => {
        const x = away * far * env.S * t;
        step(D, me, x - done); done = x;
        me.jump = (turn ? j0 * (1 - t) : 0) + 4 * high * s * t * (1 - t);
        me.rot = turn * away * 2 * Math.PI * t;
      });
      dust(me, away); dust(me, -away);
    }
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  }
  await dazed(D, g, () => D.rest);
}

// It sits there, eyes shut, little stars circling over its head, until then.
async function dazed(D, g, until) {
  const me = g.me, s = me.s, sh = me.shapes.normal, low = me.design.body.variants?.duck?.art, t0 = clockNow();
  if (!me.pose.sit && me.pose.variant !== 'duck') {
    const flat = low ? { bw: low[0].length, bh: low.length, leg: 0 } : { bw: sh.bw + 1, bh: Math.max(2, sh.bh - Math.ceil(sh.bh / 5)), leg: 0 }, arm = low ? 'none' : 'side';
    Object.assign(me, { view: 'front', shape: { ...flat }, target: { ...(low ? flat : { bw: sh.bw, bh: Math.max(2, sh.bh - 1), leg: 0 }), view: 'front', face: me.face }, nextMorph: clockNow() + 80 });
    Object.assign(me.pose, { sit: true, legs: 'none', eyes: 'closed', armL: arm, armR: arm, variant: low ? 'duck' : null });
  }
  let stars = 0;
  while (!until() && clockNow() - t0 < 10000) {
    circling(me, stars++, me.y - (sh.bh + 1) * s, clamp(bodyHalf(me), 4 * s, 8 * s));
    await wait(80, g);
  }
}
// One of the little stars that go round over its head (the k-th of them).
function circling(me, k, top, wide, more = 0) {
  const a = k * 1.1, s = me.s;
  fx.emit({ kind: 'sprite', art: STAR, x: me.x + Math.cos(a) * wide, y: top - 2 * s + Math.sin(a) * 1.5 * s, life: 260 + more, scale: Math.max(1, Math.round(s * 0.7)) });
}

// In the other's grip (thrown about, reeled in, swallowed, mailed away): arms up, legs kicking,
// eyes wide, tumbling when it's thrown, until the attack lets go of it; then it gets back on its
// feet (comeBack, its next move). An attack that holds it still (`still` on the stand-in: turned to
// stone) leaves it as it was.
async function inGrip(D, me) {
  const f = fighterOf(D, me), S = f.heldBy;
  f.doing = 'held';
  try {
    while (!S.done) {
      await tick(f.g);
      me.moving = true;
      if (me.alpha < 0.5 || S.still) continue;
      Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'kick', eyes: 'wide' });
      if (S.air) { me.rotAround = 'center'; me.rot = S.foeSide * ((clockNow() - S.heldAt) / 1000) * Math.PI * 2 * 0.8; }
    }
  } finally { f.heldBy = null; f.hurt = null; }
  f.back = S;
  f.hitAt = clockNow(); f.high = clockNow() + 1200;
}

// Let go of: back on its feet at its own size, down to the surface under it, or (taken away)
// back where it was with a puff after a moment, a little dizzy.
async function comeBack(D, g, S) {
  const me = g.me, f = fighterOf(D, me);
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
  resetPose(me);
  D.calm = Math.max(D.calm, clockNow() + rand(...BREATH) + 500);
  f.next = clockNow() + rand(700, 1300);
  // (Set down at the height of the ground, as a pest is, its middle is there: it's let go across the edge, and stands on it.)
  if (me.alpha >= 0.5) { me.anchor = null; await drop(D, g); return; }
  if (f.hp <= 0) return;                                  // beaten in there: the end takes it from here
  await wait(rand(150, 350), g);
  popBack(me, S.home && spotPoint(me, S.home) ? offOf(me, S.home, S.from, D) : null, D);
  await dizzy(g);
}

// ---------- getting away, going after it ----------
// One that shoots, with the other right on it: a big leap back while there's room, over the other's head when it's cornered,
// or off to somewhere else in range, its own way. Then it turns round, and shoots.
async function getAway(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), away = Math.sign(me.x - foe.x) || 1, room = roomToward(me, away, D) / env.S, now = clockNow();
  f.runAt = now + 1400;
  const spot = now - f.leftAt > 5000 && (room < 26 || chance(0.35)) ? spotAround(me, foe, D, 24 * env.S, 110 * env.S, true) : null;
  if (spot && baseOf(spot).id !== baseUnder(me)?.id) { f.leftAt = now; await onItsWay(D, g, spot); }
  else if (room >= 20) await backflip(D, g, away * Math.min(room, rand(28, 36)) * env.S);
  else if (canLeap(me) && roomToward(foe, -away, D) > 2 * half(me) + 20 * env.S) { await leapOver(D, g); await dart(D, g, -away * 20 * env.S, 320, 2); }
  else { f.runAt = now + 500; await guard(D, g, 150); }
  face(me, foe);
  f.next = clockNow() + rand(0, 250);
  D.calm = Math.min(D.calm, clockNow());
}

// Backwards in a high somersault, and down facing the other.
async function backflip(D, g, dx) {
  const me = g.me, dir = Math.sign(dx) || 1;
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(70, g);
  me.rotAround = 'center';
  const spins = canLeap(me) && weightOf(me) < 1.4;
  let done = 0;
  await animate(460, g, t => {
    const x = dx * t;
    step(D, me, x - done); done = x;
    me.jump = 4 * 9 * me.s * t * (1 - t);
    me.rot = spins ? dir * 2 * Math.PI * t : dir * 0.25 * Math.sin(Math.PI * t);
  });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
  me.pose.legs = 'stand';
  dust(me, dir);
}

// After the other, onto its surface: down a little way off from it, on the side where there's more room, not on top of it.
async function follow(D, g) {
  const me = g.me, f = fighterOf(D, me), foe = foeOf(D, me), base = baseUnder(foe), sp = span(me, base, D);
  if (!sp) return guard(D, g, 300);
  const want = half(foe) + half(me) + (rangeOf(me) === 'near' ? 20 : 40) * env.S, from = Math.sign(me.x - foe.x) || 1;
  const x = [from, -from].map(k => foe.x + k * want).find(c => c >= sp.lo && c <= sp.hi) ?? (foe.x - sp.lo > sp.hi - foe.x ? sp.lo : sp.hi);
  D.goes = me;
  try { await onItsWay(D, g, { ledge: base, dx: x - sp.g.x1, rest: 'stand' }); } finally { D.goes = null; }
  f.next = clockNow() + rand(200, 600);
}

// To another surface: mostly in one big leap, when that's near enough; now and then its own way, or a general one, quickly.
async function onItsWay(D, g, spot) {
  const me = g.me, to = spotPoint(me, spot);
  if (!to) return;
  if (Math.hypot(to.x - me.x, to.y - me.y) < LEAP * env.S && me.y - to.y < 90 * env.S && !chance(0.2)) return bound(g, spot);
  me.hurry = true;
  g.tempo = 0.5;
  // (No way takes for ever: after so long it breaks off and comes down where it is.)
  const end = clockNow() + LONG_WAY, trip = Object.create(g, { n: { get: () => (clockNow() > end ? NaN : g.n) } });
  try { await travelTo(spot, trip, fastWay(me, spot) ?? undefined); } catch (e) {
    if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
    tidy(D, me);
    if (!me.anchor) await drop(D, g);
  } finally { me.hurry = false; g.tempo = 1; }
}
// One big leap onto another surface, turning over on the way if it's light on its feet.
async function bound(g, spot) {
  const me = g.me, x0 = me.x, y0 = me.y, j0 = me.jump, S = env.S, to = spotPoint(me, spot), dir = Math.sign(to.x - x0) || 1, far = Math.hypot(to.x - x0, to.y - y0);
  const high = arcHeight(to.y - y0, clamp(far * 0.16, 10 * S, 24 * S)), spins = canLeap(me) && weightOf(me) < 1.4;
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(100, g);
  dust(me, -dir);
  Object.assign(me, { moving: true, anchor: null, dest: spot, rotAround: 'center' });
  Object.assign(me.pose, { armL: 'up', armR: 'up', legs: me.view === 'side' ? 'walk' : 'spread' });
  try {
    await animate(clamp(far / S * 7, 440, 860), g, t => {
      const end = spotPoint(me, spot) ?? to;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = j0 * (1 - t) + 4 * high * t * (1 - t);
      me.rot = spins ? dir * 2 * Math.PI * t * t * (3 - 2 * t) : dir * 0.2 * Math.sin(Math.PI * t);
    });
  } catch (e) { me.y -= me.jump; throw e; } finally { Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); }   // (cut short: it falls from there)
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand' });
  arrive(me, spot);
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  dust(me, -1); dust(me, 1);
  await wait(90, g);
}

// Its fast way to a spot: its own (flying, burrowing...) or a general one (a hook, the jetpack, now
// and then a wormhole; a hook only to another surface); null now and then, and when it has none.
const FAST = { hook: 2, jetpack: 1.5, wormhole: 0.8 }, LONG_WAY = 7000, LEAP = 150;   // (so far it leaps at once: pixels at screen size)
function fastWay(me, spot) {
  const across = baseOf(spot).id !== baseUnder(me)?.id;
  const own = ownTravel(me.design).filter(w => can(me, w) && ability(w)?.travel && !ability(w).down);
  const ways = [...own.map(w => [w, 3]), ...Object.entries(FAST).filter(([w]) => can(me, w) && (across || w !== 'hook'))];
  return chance(0.85) ? weighted(ways, w => w[1])?.[0] || null : null;
}

// A quick move along its surface by dx, in a little arc `lift` of its pixels high, over ms.
async function nudge(g, dx, lift, ms, D) {
  const me = g.me, a = me.anchor, base = a && baseOf(a), sp = base && span(me, base, D);
  if (!sp || a.rest === 'lean') return;
  const x0 = me.x, x1 = clamp(x0 + dx, sp.lo, sp.hi);
  me.moving = true; me.anchor = null;
  try {
    await animate(ms, g, t => {
      const q = base.geom() || sp.g;
      me.x = lerp(x0, x1, easeOut(t)); me.y = q.y;
      me.jump = 4 * lift * me.s * t * (1 - t);
    });
  } finally { me.jump = 0; me.moving = false; }
  const q = base.geom() || sp.g;
  arrive(me, { ledge: base, dx: me.x - q.x1, rest: 'stand' });
}

// How far it could move along its surface in direction `way`.
function roomToward(me, way, D) {
  const sp = baseUnder(me) && span(me, baseUnder(me), D);
  return !sp || me.anchor.rest === 'lean' ? 0 : Math.max(0, way > 0 ? sp.hi - me.x : me.x - sp.lo);
}

// A spot on its surface dx from where it is.
const along = (me, dx) => { const base = baseUnder(me), g = base.geom(); return { ledge: base, dx: me.x + dx - g.x1, rest: 'stand' }; };

// A spot along its surface in direction `way`, between lo and hi of its pixels away and not on
// top of anyone, or null.
function freeAlong(me, way, lo, hi, D) {
  const room = roomToward(me, way, D);
  for (let i = 0; i < 4; i++) {
    const d = Math.min(room, rand(lo, hi) * me.s);
    if (d > 6 * me.s && !crowded(me, me.x + way * d, me.y)) return along(me, way * d);
  }
  return null;
}

// To a spot: another surface its own way (a route of hops, or its far ways: travel.js); along its
// own surface it runs, or takes a fast way when it's far.
async function goTo(g, spot) {
  const me = g.me, pt = spotPoint(me, spot);
  if (!pt) return;
  if (!me.anchor || baseOf(me.anchor).id !== baseOf(spot).id) { await travelTo(spot, g); return; }
  const way = Math.abs(pt.x - me.x) > 60 * env.S && fastWay(me, spot);
  if (way) { await travelTo(spot, g, way); return; }
  me.hurry = true;
  try { await travelTo(spot, g, 'walk'); } finally { me.hurry = false; }
}

// Would it stand right on top of another companion there?
const crowded = (me, x, y) => cast.some(o => o !== me && o.alpha > 0.5 && Math.abs(o.y - y) < 10 * env.S && Math.abs(o.x - x) < half(o) + half(me) + 2 * env.S);

// A spot on any surface between lo and hi from the other (from where it's going, if it's on its
// way), not on top of anyone: getting away (away), further than now and rather on another
// surface; else rather on its own. Two that shoot rather don't share one.
function spotAround(me, foe, D, lo, hi, away) {
  const to = goal(foe), now = apart(me, to), wins = windowList(), cands = [], shootout = rangeOf(me) === 'far' && rangeOf(foe) === 'far';
  for (const l of D.ledges()) {
    if (l.kind !== 'edge' && l.kind !== 'floor') continue;
    const sp = span(me, l, D);
    if (!sp || sp.g.y < height(me) + 6 * env.S) continue;                 // all of it on screen
    if (wins.some(w => w.id === l.ownerId && sp.g.y > w.t + 2 * env.S)) continue;   // (a bar in the middle of a window: they fight on top of things)
    // (Right over or under where the other stands isn't away from it: a window's bars.)
    const close = away && l !== baseUnder(foe) && Math.abs(sp.g.y - to.y) < 1.6 * Math.max(height(me), height(foe));
    for (let i = 0; i < 5; i++) {
      const x = rand(sp.lo, sp.hi), d = Math.hypot(x - to.x, sp.g.y - to.y);
      if (d < lo || d > hi || (away && d <= now) || (close && Math.abs(x - to.x) < half(me) + half(foe) + 30 * env.S) || crowded(me, x, sp.g.y) || !visibleOn(l, x, sp.g.y, me.s)) continue;
      cands.push({ spot: { ledge: l, dx: x - sp.g.x1, rest: 'stand' }, w: ((l === baseUnder(me)) === away ? 1 : 2) * (shootout && l === baseUnder(foe) ? 0.3 : 1) });
    }
  }
  return weighted(cands, c => c.w)?.spot || null;
}

// A leap right over the other with a somersault, with air between its feet and the other's head, landing behind it (if
// there's room there): up first, then across, then down.
async function leapOver(D, g) {
  const me = g.me, foe = foeOf(D, me), side = Math.sign(foe.x - me.x) || 1, base = baseUnder(me), sp = span(me, base, D);
  const x0 = me.x, x1 = foe.x + side * (half(foe) + half(me) + STRIKE_GAP * env.S);
  if (!sp || x1 < sp.lo || x1 > sp.hi || !level(me, foe) || me.anchor.rest === 'lean') return guard(D, g, 200);
  const high = height(foe) + Math.max(0, foe.jump) + 5 * env.S + Math.max(0, half(me) - height(me) / 2);   // (turned on its side it reaches lower)
  Object.assign(me, { moving: true, anchor: null, rotAround: 'center' });
  try {
    await animate(clamp(Math.abs(x1 - x0) / env.S * 11, 420, 620), g, t => {
      const q = base.geom() || sp.g;
      me.x = lerp(x0, x1, t * t * (3 - 2 * t)); me.y = q.y;
      me.jump = high * (1 - (2 * t - 1) ** 4);
      me.rot = side * 2 * Math.PI * clamp((t - 0.12) / 0.76, 0, 1);
    });
  } finally { Object.assign(me, { jump: 0, moving: false, rot: 0, rotAround: 'feet' }); }
  const q = base.geom() || sp.g;
  arrive(me, { ledge: base, dx: me.x - q.x1, rest: 'stand' });
  lookAt(me, foe);
}

// The spot, moved beside A if it would be right on it.
function offOf(me, spot, A, D) {
  const pt = spotPoint(me, spot), need = half(A) + half(me) + 2 * env.S, sp = span(me, baseOf(spot), D);
  if (!pt || !sp || spot.dx === undefined || Math.abs(pt.x - A.x) >= need || Math.abs(pt.y - A.y) > 10 * env.S) return spot;
  const side = Math.sign(pt.x - A.x) || 1, x = [side, -side].map(k => A.x + k * need).find(c => c >= sp.lo && c <= sp.hi);
  return x === undefined ? spot : { ...spot, dx: x - sp.g.x1 };
}

// Back on screen with a puff, at the spot (or on what's under it), at its own size.
function popBack(me, spot, D) {
  if (spot) arrive(me, spot);
  else { me.anchor = null; landHere(me, D); }
  snapShape(me);
  me.alpha = 1;
  fx.puff(me.x, me.y - height(me) / 2, me.s);
}

// It stands on whatever is under it, right away.
function landHere(me, D) {
  const below = surfaceBelow(me.x, me.y - 1), sp = span(me, below.ledge, D);
  arrive(me, { ledge: below.ledge, dx: (sp ? clamp(me.x, sp.lo, sp.hi) : me.x) - below.g.x1, rest: 'stand' });
}

// Struck or let go of up in the air: straight down onto what is under it, whatever way down it has otherwise (a sled, a
// parachute); tumbling, once round, if that's asked for. An edge across its body is nearer: up onto that. How far it fell.
async function drop(D, g, tumbling = false) {
  const me = g.me, s = me.s, x0 = me.x, y0 = me.y, lands = l => landsOn(me, l), across = surfaceAcross(x0, y0 - height(me), y0, undefined, undefined, lands);
  let below = surfaceBelow(x0, y0 - 1, undefined, undefined, lands);
  if (across && y0 - across.g.y < Math.abs(below.g.y - y0)) below = across;
  const sp = span(me, below.ledge, D), high = below.g.y - y0;
  const spot = { ledge: below.ledge, dx: (sp ? clamp(x0, sp.lo, sp.hi) : x0) - below.g.x1, rest: 'stand' };
  const turn = tumbling && high > 6 * s ? Math.sign(me.x - foeOf(D, me).x) || 1 : 0;
  Object.assign(me, { moving: true, dest: spot, anchor: null, rotAround: turn ? 'center' : 'feet' });
  if (high > 1) {
    Object.assign(me.pose, { legs: me.view === 'side' ? 'walk' : 'spread', armL: 'up', armR: 'up', eyes: tumbling ? 'closed' : 'wide' });
    try {
      await animate(Math.sqrt(2 * high / (300 * s)) * 1000, g, t => {
        const to = spotPoint(me, spot) ?? { x: x0, y: y0 + high };
        me.x = lerp(x0, to.x, t); me.y = y0 + (to.y - y0) * t * t;
        me.rot = turn * 2 * Math.PI * t;
      });
    } finally { Object.assign(me, { rot: 0, rotAround: 'feet' }); }
    Object.assign(me.pose, { legs: 'stand', armL: 'side', armR: 'side' });
    pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
    dust(me, -1); dust(me, 1);
  } else if (high < -1) await animate(120, g, t => { me.y = y0 + high * t; });
  arrive(me, spot);
  return Math.max(0, high);
}

// A little dizzy: stars around its head, eyes shut, a shake of the head.
async function dizzy(g) {
  const me = g.me, s = me.s, p = me.pose, top = me.y - height(me);
  for (let k = 0; k < 3; k++) fx.star(me.x + (k - 1) * 4 * s, top - rand(1, 3) * s, 500 + k * 150);
  p.eyes = 'closed';
  me.rotAround = 'feet';
  try { await animate(520, g, t => { me.rot = 0.1 * Math.sin(t * Math.PI * 4) * (1 - t); }); } finally { me.rot = 0; }
  p.eyes = 'center';
}

// One attack of A's on B as in a duel, outside one (the gallery shows every attack this way): B
// just stands there and takes it. It's over once B is there again and on its feet (thrown about,
// swallowed). move: which of A's moves it is (the id in its attack's "moves"), however far apart
// they are, or a plain blow's (blows.js); without one, or when A has no such move, it's as A would choose. fate: 'out' if B
// gets out of its way. after: how long B has then for what it did to it (ms). began: told of the attack as it begins, which
// is then as it is by itself, without going over first and at its own pace (tools/fights/times.mjs). Returns how many blows landed.
export async function attackOnce(gA, gB, { move = null, area = null, ledges = null, began = null, fate = 'hit', after = 0 } = {}) {
  const D = Object.assign(newDuel(gA, gB, { hits: [9, 9], area, ledges }), { began }), [A, B] = D.fighters, f = fighterOf(D, B);
  f.calm = true;
  const away = () => f.heldBy || f.back || !B.anchor || B.alpha < 0.5;
  const blow = async () => {
    await perform(D, A, 'attacks', g => strike(D, g, pickMove(D, A, B, move ?? 'any'), Object.assign(standIn(D, A, B), { fate })), true);
    while (fighting(D) && away()) await tick(gA);
    if (after) await wait(after, gA);
  };
  // (A plain blow never brings one over the other: they're kept apart as in a duel. Another attack may take hold of B.)
  if (ALL_BLOWS.some(m => m.id === move)) duelBegins(D);
  try { await both(blow().finally(() => { D.stop = true; }), fighter(D, B)); } finally { duelEnds(D); }
  return D.hits;
}

// A's ultra on B by itself (a Show me): a bow, A is as good as beaten and lets it loose at once, and B goes down and is helped up again. It strikes nobody
// else (alone), and they are friends for that long, evil or not, so nobody is beaten.
export function ultraOnce(gA, gB, opts = {}) {
  const D = Object.assign(newDuel(gA, gB, { ...opts, hits: [1, 9] }), { alone: true, friendly: true });
  fighterOf(D, gA.me).stands = true;
  return fightOut(D);
}

// Two gods' ultras meeting, by themselves, and how it ends (for pictures): A has more hits left, so B goes first.
export async function clashOnce(gA, gB, opts = {}) {
  const D = newDuel(gA, gB, { hits: [2, 1], ...opts });
  Object.assign(D, { gods: godsIn(D), stop: true });
  duelBegins(D);
  try { await finish(D); } finally { duelEnds(D); }
  return D;
}

// ---------- two gods ----------
// Who is going to lose is clear by now (fewer hits left), and goes first: its ultra comes at the other one, which watches it come and gets ready. Right
// before it lands the other's goes through it: the first one goes to pieces (it never strikes), and the second one goes on to whoever began, and hits
// (godsclash.js has what the two know of each other). That one is knocked back and goes down on one knee, the other stands there in a small glow. No
// D.ultra: nobody who watches is struck, and nobody has no hits left. True once it has come to its end.
const ROOM = 70;               // so far apart they are for it, if there's room (pixels at screen size)
const READY = 350;             // so many ms before the first one is there the other one gets ready
async function clashOfGods(D) {
  const [A, B] = D.fighters, all = fn => both(...D.fighters.map(theirs(me => fn(me, fighterOf(D, me).g))));
  await all(me => readyToFinish(D, me));
  if (!D.live()) return false;
  const left = me => fighterOf(D, me).hp, winner = left(A) === left(B) ? D.gods.last ?? A : left(A) > left(B) ? A : B, loser = foeOf(D, winner);
  D.settled = { winner, loser, clash: true, ...(loser.evil && { ko: true }) };
  await all((me, g) => stepsBack(D, g));
  let lit = null;
  const { clash: how, lands } = meetsOf(loser), M = how.meeting(), ultraOf = me => ability(fighterOf(D, me).ultra);
  // (Once, and only while both are still in it.)
  const hit = (at, way) => {
    if (M.blow || !D.live()) return;
    M.lands({ way: Math.sign(way[0]) || Math.sign(loser.x - winner.x) || 1 });
    D.hits++; D.gods.met = clockNow();
    bang(at.x, at.y, loser.s * 2);
    fx.burst(at.x, at.y, loser.s, SPARK, 22, 22, 0, 480);
  };
  const failed = e => { if (!(e instanceof Cancelled)) D.over = true; throw e; };             // (one of them failed: over for the other one, too)
  const does = theirs((me, name, move) => perform(D, me, name, move, true).catch(failed));
  try {
    await both(
      does(loser, 'goes first', async g => {
        await ultraOf(loser).comes(g, winner, M.hold);
        loser.tint = lit = litUp(loser, 420);
        if (M.hold.unarmed) loser.pose.grip = 'none';
        await thrownBack(D, g, M.blow.way);
        await kneels(D, g, how, !M.hold.unarmed);
      }),
      does(winner, 'answers', async g => {
        await seesItCome(D, g, clockNow() + lands - READY);
        await ultraOf(winner).through(g, M.from, loser, hit);
        hit(how.middle(loser), [Math.sign(loser.x - winner.x), 0]);                         // (it ends without a blow: it lands now)
        await honored(D, g, how);
      }),
    );
  } finally {
    M.clear();
    if (lit && loser.tint === lit) loser.tint = null;
    // (Called off because the other one left the screen: its own run is over, too, before `ending`, and it comes down from where it was seen last.)
    for (const me of D.fighters) if (!isCurrent(D.raw.get(me)) && !me.held && me.alpha >= 0.5 && me.anchor && fighterOf(D, me).feet < me.y - 2) Object.assign(me, { anchor: null, y: fighterOf(D, me).feet, jump: 0 });
  }
  return D.live();
}

// Room for it, before it begins: a leap back.
async function stepsBack(D, g) {
  const me = g.me, foe = foeOf(D, me), away = Math.sign(me.x - foe.x) || 1, room = Math.min(roomToward(me, away, D), (ROOM * env.S - gapBetween(me, foe)) / 2);
  if (level(me, foe) && room > 6 * env.S) await backflip(D, g, away * room);
  face(me, foe);
}

// It watches the other's big attack come: it stands its ground, its eyes on it, wider the nearer it is.
async function seesItCome(D, g, until) {
  const me = g.me, foe = foeOf(D, me), t0 = clockNow();
  while (clockNow() < until) {
    await tick(g);
    const t = clamp((clockNow() - t0) / (until - t0), 0, 1), toward = Math.sign(foe.x - me.x) || 1;
    face(me, foe);
    if (t > 0.6) me.pose.eyes = 'wide';
    me.rotAround = 'feet'; me.rot = -toward * 0.05 * easeOut(t);
  }
  me.rot = 0;
}

// Struck by it: thrown back in a high arc, once round, the way the blow went, from wherever it was; down on its feet, a long slide, and it sways.
async function thrownBack(D, g, way) {
  const me = g.me, s = me.s, S = env.S;
  if (!me.anchor) await drop(D, g);
  const far = 40 * S, high = 13 * s, j0 = me.jump;
  let done = 0;
  const goes = x => { step(D, me, x - done); done = x; };
  setShape(me, 'normal', 'front'); snapShape(me);
  Object.assign(me, { rotAround: 'center' });
  Object.assign(me.pose, { eyes: 'closed', armL: 'up', armR: 'up' });
  await animate(clamp(620 + j0 / S * 2, 620, 950), g, t => {
    goes(way * far * easeOut(t));
    me.pose.legs = 'spread';
    me.jump = j0 * (1 - t * t) + 4 * high * t * (1 - t);
    me.rot = way * 2 * Math.PI * t;
  });
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, tint: null });
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'closed' });
  face(me, foeOf(D, me));
  me.pose.eyes = 'closed';
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  dust(me, 1); dust(me, -1);
  let next = 0;
  const slid = done;
  await animate(420, g, t => {
    goes(slid + way * 12 * S * easeOut(t));
    me.pose.legs = 'stand'; me.jump = 0;
    me.rot = way * -0.2 * Math.sin(Math.PI * Math.min(1, 0.3 + 0.7 * t));
    if (t > next && t < 0.8) { next += 0.1; dust(me, -way); }
  });
  await animate(300, g, t => { me.rot = 0.1 * Math.sin(t * Math.PI * 2) * (1 - t); });
  me.rot = 0;
}

// Beaten by an equal: down on one knee, its weapon (if it still has it) in the ground before it and its hand on that, its head low, until the other has
// bowed to it. One that is evil goes down as ever, afterwards (ending).
async function kneels(D, g, how, has) {
  const me = g.me, foe = foeOf(D, me), p = me.pose, toward = Math.sign(foe.x - me.x) || 1, armed = has && sideways(me) && me.design.body.arms?.grip;
  face(me, foe);
  const knee = how.knee(me, toward, armed);
  try {
    me.target = { ...me.shapes[me.view === 'side' ? 'sideSquash' : 'normal'], leg: 0, view: me.view, face: me.face };
    p.eyes = 'closed'; me.rotAround = 'feet';
    if (armed) p.grip = 'none';
    const down = k => { knee.k = k; me.rot = toward * knee.leans * k; me.bob = -Math.round(knee.lift * k * me.s); if (armed) p.armR = 1.25 * k; };
    await animate(380, g, t => down(t * t));
    dust(me, toward); dust(me, -toward);
    D.knelt = true;
    for (const t0 = clockNow(); !D.bowed && clockNow() - t0 < 6000;) await tick(g);
    await wait(300, g);
    setShape(me, me.view === 'side' ? 'side' : 'normal', me.view, me.face);
    p.eyes = 'center';
    await animate(380, g, t => down(1 - easeOut(t)));
  } finally { props.delete(knee); }
  Object.assign(p, { grip: null, armR: 'side' });
  Object.assign(me, { rot: 0, bob: 0 });
}
// The one that has won waits until the other is down there. Then it stands upright, its arms up, in a small glow of gold, and lowers its head to it.
async function honored(D, g, how) {
  const me = g.me, s = me.s, foe = foeOf(D, me);
  face(me, foe);
  for (const t0 = clockNow(); !D.knelt && clockNow() - t0 < 4000;) await tick(g);
  const glow = how.glow(me);
  try {
    setShape(me, 'normal', 'front');
    pulse(me, 'stretch');
    Object.assign(me.pose, { armL: 'up', armR: 'up' });
    let next = 0;
    await animate(1300, g, t => {
      glow.k = clamp(Math.min(t * 6, (1 - t) * 5), 0, 1);
      if (t > next && t < 0.8) { next += 0.16; fx.star(me.x + rand(-9, 9) * s, me.y - rand(4, 20) * s, 480, { color: GOLD[1], core: '#FFFFFF', unit: Math.max(1, Math.round(s * 0.5)) }); }
    });
  } finally { props.delete(glow); }
  Object.assign(me.pose, { armL: 'side', armR: 'side' });
  face(me, foe);
  await bow(g, foe);
  D.bowed = true;
}

// A place behind the opponent. Leave the approach clear for the blow too.
// A moving window or a throw can change the answer before the fighters recover.
function wayIn(D, me, god) {
  const ledge = groundOf(god), sp = span(me, ledge, D);
  if (!sp || !landsOn(me, ledge) || !me.anchor || !spotPoint(me, me.anchor)) return null;
  const side = Math.sign(god.x - foeOf(D, god).x) || -1, S = env.S;
  const s = spotScale(me, { ledge }), wide = half(me) * s / me.s;
  const x = god.x + side * (half(god) + wide + ASIDE * S), y = sp.g.y;
  const spot = { ledge, dx: x - sp.g.x1, rest: 'stand' };
  const far = Math.hypot(me.x - x, me.y - y), ms = Math.max(260, far / S * 7);
  if (ms > 1500 || x < sp.lo || x > sp.hi || x < wide || x > env.W - wide ||
      !visibleOn(ledge, x, y, s) || !showsWholeAt(me, spot)) return null;
  const across = o => (o.x - me.x) * (o.x - x) < 0 && Math.abs(o.y - y) < height(o);
  for (const o of cast) {
    if (o === me || o.alpha < .5 || o === god || Math.abs(o.y - y) >= Math.max(height(me), height(o))) continue;
    if (Math.abs(o.x - x) < half(o) + wide + (D.fighters.includes(o) ? ASIDE : 2) * S) return null;
  }
  // Even on the same ledge it has to jump over anyone in its way.
  const leap = baseUnder(me).id !== ledge.id || cast.some(o => o !== me && o.alpha >= .5 && across(o));
  return { spot, leap, ms, side };
}

const helping = D => D.help?.g && !D.help.closed && isCurrent(D.help.g);
function askForHelp(D, target) {
  if (D.help || !D.runHelper || !D.live()) return false;
  const rescue = target?.design.id === 'aphrodite', f = D.favor;
  if (!rescue && (!f || f.checked)) return false;
  const god = rescue ? foeOf(D, target) : f.god, other = foeOf(D, god);
  const roll = rescue ? { help: true, small: true } : helpRoll(f.roll, f.wins);
  if (!rescue) f.checked = true;
  if (!roll.help) return false;
  const friends = rescue ? ['ares'] : friendsOf(other.design.id);
  const options = [];
  for (const me of cast) {
    const watching = D.watchRuns?.get(me), friend = friends.includes(me.design.id);
    if (D.fighters.includes(me) || (rescue ? !friend : me.design.fight?.god || (!friend && (f.wins < 3 || !watching)))) continue;
    if (!(watching ? isCurrent(watching) : me.idle) || me.moving || me.evil || me.held || me.sleeping || me.atHome ||
        me.dancing || me.riding || me.alpha < .5 || me.anchor?.rest === 'hang' || !can(me, 'fight.duel') || D.canHelp?.(me) === false) continue;
    const route = wayIn(D, me, god);
    if (route) options.push({ me, friend, route, distance: apart(me, other) });
  }
  const h = options.sort((a, b) => b.friend - a.friend || a.distance - b.distance)[0];
  if (!h) return false;
  const { me } = h;
  if (rescue) { D.gods = null; D.favor = { god, checked: true }; }
  Object.assign(D.favor, { helper: me, winner: roll.small ? other : god });
  D.help = h;
  h.together = roll.together;
  h.flies = floats(me);
  h.apart = D.fighters.map(o => keeper(o, me, { room: (who, way) => who === o ? 0 : who.anchor ? roomToward(me, way, D) : Infinity }));
  // Reserve it now. The runtime first waits for watch's finally, and waits for
  // our last move's cleanup in turn before handing it to its next action.
  D.runHelper(me, async raw => {
    h.g = stoppable(raw, () => !D.live() || h.closed || me.sleeping || me.held || me.atHome);
    try { while (isCurrent(h.g)) await tick(raw); }
    finally {
      h.closed = true;
      try { await h.work; }
      finally { if (h.tint && me.tint === h.tint) me.tint = null; }
    }
  });
  h.booked = { me, n: me.gen };
  return true;
}

// The helper can go away at any frame without cancelling the two fighters.
async function withHelper(D, move) {
  if (!helping(D)) return;
  const h = D.help;
  h.work = move(h.g).catch(e => { if (!(e instanceof Cancelled)) throw e; });
  await h.work;
}

// The last exchange starts only once the old runs (including watch) have let go.
async function comeToHelp(D, g) {
  const h = D.help, { me } = g, { god } = D.favor;
  const route = wayIn(D, me, god);
  if (!route) { h.closed = true; return; }
  const { spot, leap, ms, side } = route;
  standHere(me);
  mark(me, BANG);
  pulse(me, 'stretch');
  face(me, spotPoint(me, spot));
  await wait(160, g);
  if (!spotPoint(me, spot)) { h.closed = true; return; }
  if (leap) await bound(g, spot);
  else {
    const start = me.anchor.dx;
    await animate(ms, g, t => {
      if (baseUnder(me)?.id !== spot.ledge.id) { h.closed = true; throw new Cancelled(); }
      step(D, me, lerp(start, spot.dx, t) - me.anchor.dx, h);
    });
    me.jump = 0;
    me.pose.legs = 'stand';
  }
  if (baseUnder(me)?.id !== baseUnder(god)?.id || (me.x - god.x) * side <= 0 || !inReach(me, god, ASIDE + 6)) {
    h.closed = true; return;
  }
  face(me, god);
  snapShape(me);
  await ability(me.design.fight?.ultra)?.shield?.(g);
  await sideBlow(D, g);
  if (!helping(D)) return;
  if (D.favor.winner === god) {
    // He shakes off the blow. The helper takes one step back, still on its feet.
    const x = me.x;
    pulse(god, 'stretch');
    await animate(230, g, t => {
      step(D, me, x + side * easeOut(t) * 9 * env.S - me.x, h);
      me.jump = 10 * me.s * t * (1 - t);
    });
    me.pose.legs = 'stand';
  }
}

// No stand-in, no hold and no damage. Even with two simultaneous blows only
// the fighter's counter can take the last hit.
async function sideBlow(D, g, together = 0) {
  const { me } = g, { god } = D.favor, h = D.help, dir = Math.sign(god.x - me.x) || 1;
  const blow = together ? SHOTS[0] : plains(me, false).find(m => m.id !== 'jump').blow;
  const S = {
    get x() { return god.x - dir * bodyHalf(god); }, get y() { return god.y - height(god) / 2; },
    set hit(value) {
      if (!value || this.connected || !isCurrent(g) || god.alpha < .5 || !inReach(me, god, together ? DASH : REACH)) return;
      this.connected = true;
      if (together) { h.secondAt = clockNow(); return; }
      h.hit = true;
      god.tint = litUp(god, 300);
      pulse(god, 'squash');
      face(god, me);
      god.pose.eyes = 'wide';
      bang(this.x, this.y, god.s);
      fx.burst(this.x, this.y, god.s, SPARK, 14, 14, 0, 340);
    },
  };
  const k = kitOf(D, g, S, dir, god, h);
  try {
    await blow.ready(k, blow.wind / 2);
    await blow.strike(k, together || timesOf(me, { blow }, k.gap()).first);
  } finally {
    settled(k);
    if (isCurrent(g)) me.jump = 0;
  }
}

// ---------- the end ----------
// React while the attack plays out, including a hold that began after its first blow.
async function recoverForReply(D, me, waitForAttack = false) {
  const f = fighterOf(D, me), other = fighterOf(D, foeOf(D, me));
  while (D.live() && !D.peace) {
    if (f.heldBy) await inGrip(D, me);
    else if (f.back) {
      const held = f.back;
      f.back = null;
      await perform(D, me, 'comes back', g => comeBack(D, g, held), true);
    } else if (!me.anchor) {
      f.hurt = null;
      await perform(D, me, 'comes down', g => landForReply(D, g), true);
    } else if (f.hurt) {
      const hurt = f.hurt;
      f.hurt = null;
      await perform(D, me, 'is hit', async g => {
        if (hurt.how?.flat && me.jump > 0) await landForReply(D, g);
        await knocked(D, g, hurt);
      }, true);
    } else if (waitForAttack && other.attack) await perform(D, me, 'waits', g => guard(D, g, 120), true);
    else return;
  }
}

async function landForReply(D, g) {
  const me = g.me;
  if (me.jump > 0 || !standsOn(me, D)) {
    me.y -= me.jump;
    me.jump = 0;
    await drop(D, g);
  }
}

async function readyToFinish(D, me) {
  await recoverForReply(D, me);
  if (!D.live()) return;
  await landForReply(D, fighterOf(D, me).g);
  Object.assign(me, { rot: 0, bob: 0 });
}

async function lastCounter(D, g) {
  const { me } = g, foe = foeOf(D, me), f = fighterOf(D, me), o = fighterOf(D, foe);
  const near = rangeOf(me) === 'near';
  const canClose = () => me.anchor && level(me, foe) && baseUnder(me)?.id === baseUnder(foe)?.id && gapBetween(me, foe) <= DASH * env.S;
  const joint = helping(D) && D.help.together;
  if (near && !canClose() && !D.help) await follow(D, g);
  const counter = async move => {
    const S = Object.assign(standIn(D, me, foe), { fate: 'hit', final: true, joint });
    await strike(D, g, { ...move, power: o.hp }, S, 'quick');
    return S.connected;
  };
  if (near && !joint && canClose()) {
    const blows = plains(me, false);
    const plain = blows.find(m => m.id !== f.lastMove) ?? blows[0];
    if (plain && await counter(plain)) return;
  }
  await counter(ALL_BLOWS.find(m => m.id === 'flick'));
}

async function helpedExchange(D) {
  const { god, winner } = D.favor, other = foeOf(D, god), loser = foeOf(D, winner), h = D.help;
  const by = fighterOf(D, god).g, small = fighterOf(D, other).g;
  // Ares may have come at the very impact of a big attack on Aphrodite.
  if (D.ultra) D.ultra = null;
  face(god, other);
  face(other, god);
  while (!h.g && isCurrent(h.booked)) await tick(by);
  await withHelper(D, g => comeToHelp(D, g));
  if (!D.live()) return false;
  if (winner === god) {
    face(god, other);
    const struck = async g => {
      await awe(D, g);
      if (D.ultra.struck.has(g.me)) await dazed(D, g, () => !D.ultra.on);
    };
    await both(perform(D, god, 'last stand', g => unleash(D, g), true), struck(small), withHelper(D, struck));
    if (!D.live()) return false;
    await withHelper(D, g => liftFriend(D, g, other));
    if (!D.live()) return false;
    resetPose(other);
    standHere(other);
    pulse(other, 'stretch');
    await both(happyHop(small, 1), withHelper(D, g => happyHop(g, 1)), happyHop(by, 1));
  } else {
    await perform(D, other, 'counter', g => lastCounter(D, g), true);
    if (!D.live() || fighterOf(D, god).hp > 0) return false;
    const cheer = async (g, friend) => {
      const me = g.me;
      face(me, friend);
      Object.assign(me.pose, { armL: 'up', armR: 'up' });
      fx.burst(me.x, me.y - height(me), me.s, GOLD, 15, 11, 24, 680);
      await happyHop(g, 2);
      resetPose(me);
    };
    const how = meetsOf(god)?.clash;
    D.bowed = true;
    await both(how ? kneels(D, by, how, true) : bow(by, other),
      cheer(small, helping(D) ? h.me : god), withHelper(D, g => { h.cheered = true; return cheer(g, other); }));
  }
  D.settled = { winner, loser, assisted: true, ...(loser.evil && { ko: true }) };
  return D.live() && fighterOf(D, loser).hp <= 0;
}

// First up, the helper goes to its friend's free side and offers a hand.
async function liftFriend(D, g, other) {
  const { me } = g, base = baseUnder(other), sp = span(me, base, D);
  resetPose(me);
  setShape(me, 'normal', 'front');
  me.tint = null;
  pulse(me, 'stretch');
  const want = half(me) + half(other) + 4 * env.S, side = Math.sign(other.x - D.favor.god.x) || 1;
  const x = [side, -side].map(d => other.x + want * d).find(x => sp && x >= sp.lo && x <= sp.hi &&
    !crowded(me, x, sp.g.y) && visibleOn(base, x, sp.g.y, me.s));
  if (x !== undefined) await bound(g, { ledge: base, dx: x - sp.g.x1, rest: 'stand' });
  D.help.up = true;
  face(me, other);
  lookAt(other, me);
  me.pose[other.x > me.x ? 'armR' : 'armL'] = 'forward';
  await animate(380, g, t => {
    me.rot = Math.sign(other.x - me.x) * .32 * Math.sin(t * Math.PI);
    if (t > .6) other.pose.sit = false;
  });
  fx.heart(me.x, me.y - height(me), me.s);
}

async function lastExchange(D) {
  const { god, winner } = D.favor, loser = foeOf(D, winner), f = fighterOf(D, loser);
  await both(...D.fighters.map(theirs(me => readyToFinish(D, me))));
  if (!D.live()) return;
  D.favor.lastHit = false;
  D.rest = false;
  if (D.help) return helpedExchange(D);
  const takeIt = async () => {
    try {
      if (winner === god) await awe(D, f.g);
      else {
        f.high = Infinity;
        while (!D.rest && f.hp > 0) {
          if (noticed(D, loser)) {
            const S = f.answer;
            f.answer = null;
            await perform(D, loser, 'too late', g => tooLate(D, g, S), true);
          } else await guard(D, f.g, 80);
        }
      }
      await reactToLoss(D, f);
    } finally { if (!isCurrent(D.raw.get(loser))) loser.tint = null; }   // (taken away, it doesn't show the blow any more)
  };
  const reply = async g => {
    if (winner === god) return unleash(D, g);
    await lastCounter(D, g);
    if (D.friendly && f.hp <= 0) {
      const by = clockNow() + 2600;
      while (!loser.pose.sit && clockNow() < by) await guard(D, g, 80);
      await guard(D, g, 160);
    }
  };
  await both(
    theirs(me => perform(D, me, winner === god ? 'last stand' : 'counter', reply, true))(winner).finally(() => { D.rest = true; }),
    theirs(takeIt)(loser),
  );
  return f.hp <= 0;
}

// Beaten (no hits left): it sits there dazed until the winner has had its moment and helps it up (one that's evil, or struck
// by an ultra, goes down and pops). Made peace: they make friends. Run out of time: the one with more hits left wins (or it's a draw). Called
// off (the other one went): it looks around, puzzled. Then everyone left gets on with its life.
async function finish(D) {
  const [A, B] = D.fighters, left = me => fighterOf(D, me).hp;
  let settled = true;
  if (D.live() && !D.peace && D.favor && left(A) > 0 && left(B) > 0) askForHelp(D);
  const { winner, lastHit } = D.favor ?? {}, last = D.gods ? clashOfGods : winner && (D.help || lastHit || left(winner) <= left(foeOf(D, winner))) ? lastExchange : null;
  if (D.live() && !D.peace && last) {
    try { settled = await last(D); }
    catch (e) {
      if (!(e instanceof Cancelled)) { D.over = true; D.result = { off: true }; throw e; }
      settled = false;
    }
  }
  const here = D.fighters.filter(me => isCurrent(D.raw.get(me)));
  if (here.length < 2 || !settled) D.result = { off: true };
  else if (D.settled) D.result = D.settled;
  else if (!left(A) || !left(B)) D.result = { ko: true, loser: left(A) ? B : A, winner: left(A) ? A : B };
  else if (D.peace) D.result = { peace: true, by: D.peace.by };
  else if (left(A) === left(B)) D.result = { draw: true };
  else D.result = { winner: left(A) > left(B) ? A : B, loser: left(A) > left(B) ? B : A };
  D.over = true;
  if (D.result.winner) D.favor?.onGodResult?.(D.result.winner === D.favor.god);
  await both(...here.map(theirs(me => ending(D.raw.get(me), D))));
}

async function ending(g, D) {
  const me = g.me, R = D.result;
  if (me === R.loser && fighterOf(D, me).down) { await helpedUp(g, D); return; }
  clearProps(me);
  Object.assign(me, { tint: null, rot: 0, rotAround: 'feet', jump: 0, bob: 0, sink: 0, chute: 0, moving: false });
  if (R.off && me.alpha >= 0.5 && fighterOf(D, me).feet < me.y) me.y = fighterOf(D, me).feet;      // (the other one went while it was up in the air: it comes down from there)
  if (me === R.loser && R.ko) { await beaten(g, D, R.winner); return; }
  if (me.alpha < 0.5) popBack(me, null, D);
  else if (!standsOn(me, D)) { me.anchor = null; await fallDown(g, { dropped: true }); }
  standHere(me);
  resetPose(me);
  if (R.off) { mark(me, HUH); await lookAround(g); }
  else if (R.assisted) return;                        // (both have already stood up or cheered)
  else if (R.peace) await befriend(g, D);
  else if (R.clash) { lookAt(me, foeOf(D, me)); await wait(500, g); me.pose.eyes = 'center'; }
  else if (me === R.winner) await victory(g, D);
  else if (R.draw) { lookAt(me, foeOf(D, me)); await wait(300, g); await happyHop(g, 1); }
  else { me.pose.eyes = 'down'; pulse(me, 'squash'); await wait(900, g); me.pose.eyes = 'center'; }
}

// No hits left (or struck by an ultra): it goes down, or, taken away on its last hit, it's simply
// gone. A little later it's back somewhere else on screen, a little dizzy, and not evil any more.
async function beaten(g, D, from) {
  const me = g.me;
  if (me.alpha >= 0.5) await defeat(g, D, from);
  Object.assign(me, { alpha: 0, rot: 0, evil: null });
  await wait(rand(2800, 4200), g);
  popBack(me, respawnSpot(me, D), D);
  await dizzy(g);
  await lookAround(g);
}

// Down on the ground first, if it was knocked into the air; then it goes down its own way ("fall"
// in its design's "fight"), or the way they all do (goDown).
export async function defeat(g, D, from) {
  const me = g.me, pt = me.anchor && spotPoint(me, me.anchor);
  resetPose(me);
  const fall = ability(me.design.fight?.fall)?.fall;
  try {
    me.tint = litUp(me, 260);                            // (the last blow still shows)
    if ((!pt || Math.hypot(pt.x - me.x, pt.y - me.y) > 2) && !standsOn(me, D)) { me.anchor = null; await fallDown(g, { dropped: true }); }
    if (fall) await fall(g, from); else await goDown(g);
  } finally { me.tint = null; }
  Object.assign(me, { alpha: 0, rot: 0 });
}

// Beaten: it reels from foot to foot, its eyes going round and little stars circling over its head,
// sits down with a bump, and with a hiccup it pops like a bubble, into its own colors. Then it's
// gone (alpha 0).
const ROUND = ['left', 'up', 'right', 'down'];
export async function goDown(g) {
  const me = g.me, s = me.s, p = me.pose, sh = me.shapes.normal, low = me.design.body.variants?.duck?.art;   // (its own look for down low: Glyph's)
  const flat = low ? { bw: low[0].length, bh: low.length } : { bw: sh.bw + 2, bh: Math.max(2, sh.bh - Math.ceil(sh.bh / 4)) };
  const rest = low ? flat : { bw: sh.bw, bh: Math.max(2, sh.bh - 1) };
  const top = me.bbox ? me.bbox.t : me.y - height(me), wide = clamp(bodyHalf(me), 4 * s, 8 * s);
  const t0 = clockNow();
  let stars = 0;
  // One star after another over its head, each a bit further round the circle.
  const circle = () => {
    if (clockNow() - t0 < stars * 65) return;
    const a = stars++ * 1.1;
    fx.emit({ kind: 'sprite', art: STAR, x: me.x + Math.cos(a) * wide, y: top - 2 * s + Math.sin(a) * 1.5 * s, life: 260, scale: Math.max(1, Math.round(s * 0.7)) });
  };
  setShape(me, 'normal', 'front');
  me.rotAround = 'feet';
  try {
    await animate(340, g, t => {
      me.rot = 0.17 * Math.sin(t * Math.PI * 3);
      me.jump = Math.abs(Math.sin(me.rot)) * bodyHalf(me) * 0.7;      // up on the foot it leans on
      Object.assign(p, { eyes: ROUND[Math.floor(t * 8) % 4], ...inTurn((me.look.design || me.design).body, me.rot > 0) });
      circle();
    });
    // Bump.
    Object.assign(me, { rot: 0, jump: 0, view: 'front', shape: { ...flat, leg: 0 }, target: { ...rest, leg: 0, view: 'front', face: me.face }, nextMorph: clockNow() + 80 });
    Object.assign(p, { sit: true, legs: 'none', eyes: 'closed', armL: low ? 'none' : 'side', armR: low ? 'none' : 'side', variant: low ? 'duck' : null });
    for (const way of [-1, 1]) for (let k = 0; k < 3; k++) {
      fx.emit({ kind: 'square', x: me.x + way * bodyHalf(me), y: me.y - k * 0.6 * s, vx: way * (6 + 4 * k) * s, vy: -2 * k * s, life: 300, size: 0.8, color: DUST[k % 2], shrink: true, fade: 0.9 });
    }
    await animate(230, g, circle);
    // Hic!
    if (!low) me.shape = { bw: Math.max(4, sh.bw - 1), bh: sh.bh + 1, leg: 0 };
    p.eyes = 'wide';
    await animate(110, g, t => { me.jump = 3 * s * easeOut(t); });
    popped(me);
    me.alpha = 0;
  } finally {
    Object.assign(me, { rot: 0, jump: 0 });
    resetPose(me);
    setShape(me, 'normal', 'front');
  }
}

// Pop: a ring as big as its body, of the colors it's drawn in, that spreads and drops, and two stars.
function popped(me) {
  const s = me.s, rx = bodyHalf(me), ry = (me.shape.bh / 2) * s, y = me.y - me.jump - ry, now = clockNow();
  const own = (me.rig?.px || []).map(([c, r, tag, ink]) => colorOf(tag, c, r, now, me.look, ink)).filter(c => !(c.length === 9 && c.endsWith('00')));
  const n = clamp(Math.round((rx + ry) / s * 1.6), 18, 36), size = s / env.S;
  for (let i = 0; i < n; i++) {
    const a = ((i + rand(-0.2, 0.2)) / n) * Math.PI * 2, far = i % 2 ? 1 : 0.65, v = rand(8, 11) * far * s;
    fx.emit({ kind: 'square', x: me.x + Math.cos(a) * rx * far, y: y + Math.sin(a) * ry * far, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2 * s, g: 16 * s,
      life: rand(420, 600), size: (i % 2 ? 1.4 : 2.4) * size, color: own.length ? pick(own) : PALE, shrink: true, fade: 1 });
  }
  for (const way of [-1, 1]) fx.emit({ kind: 'sprite', art: STAR, x: me.x + way * rx * 0.5, y: y - ry, vx: way * 7 * s, vy: -14 * s, g: 40 * s, life: 700, scale: Math.max(1, Math.round(s * 0.7)) });
}

// Where a beaten companion comes back: anywhere on screen it can stand (in the gallery, in the picture).
function respawnSpot(me, D) {
  if (D.area) {
    const sp = span(me, FLOOR, D), xs = sp ? Array.from({ length: 6 }, () => rand(sp.lo, sp.hi)) : [];
    const x = xs.find(c => !crowded(me, c, sp.g.y)) ?? xs[0];
    return sp && { ledge: FLOOR, dx: x - sp.g.x1, rest: 'stand' };
  }
  const spot = chooseSpot(me, { only: chance(0.5) ? 'edge' : 'floor' }) || chooseSpot(me, { only: 'floor' });
  return spot && { ...spot, rest: 'stand' };
}

// The winner: arms up, eyes shut, a little shower of gold and sparkles, two happy hops. Then it helps the other up, or
// waits for it to come back and waves to it.
async function victory(g, D) {
  const me = g.me, s = me.s, p = me.pose, loser = D.result.loser, down = !!loser && fighterOf(D, loser).down;
  if (!down) await wait(500, g);
  Object.assign(p, { eyes: 'closed', armL: 'up', armR: 'up' });
  const top = me.y - height(me);
  fx.burst(me.x, top - 2 * s, s, GOLD, 16, 11, 30, 750);
  for (let k = 0; k < 3; k++) fx.star(me.x + rand(-7, 7) * s, top - rand(1, 6) * s, 500 + k * 140);
  await happyHop(g, down ? 1 : 2);
  Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
  if (!loser) return;
  if (down) { await helpsUp(g, D, loser); return; }
  const t0 = clockNow(), back = () => loser.alpha >= 0.5 && isCurrent(D.raw.get(loser));
  while (!back() && isCurrent(D.raw.get(loser)) && clockNow() - t0 < 6000) await wait(100, g);
  if (!back()) return;
  await wait(500, g);
  lookAt(me, loser);
  await wave(g);
  p.eyes = 'center';
}

// Friends after all: the winner goes over to the one on the ground, which gets up, and both jump and clap hands. (D.met: it's
// there; false: it can't get there, and waves.)
async function helpsUp(g, D, loser) {
  const me = g.me, S = env.S, here = () => isCurrent(D.raw.get(loser)) && !!loser.anchor && !!baseUnder(loser)?.geom();
  if (!here()) { D.met = false; lookAt(me, loser); await wave(g); return; }
  const base = baseUnder(loser), side = Math.sign(me.x - loser.x) || 1, want = half(loser) + half(me) + 4 * S, sp = span(me, base, D);
  const x = [side, -side].map(k => loser.x + k * want).find(c => sp && c >= sp.lo && c <= sp.hi), same = baseUnder(me)?.id === base.id;
  if (x !== undefined && (!same || gapBetween(me, loser) > 5 * S)) {
    const spot = { ledge: base, dx: x - base.geom().x1, rest: 'stand' };
    me.hurry = true;
    try { await (same && gapBetween(me, loser) < 24 * S ? travelTo(spot, g, 'walk') : same ? bound(g, spot) : onItsWay(D, g, spot)); } finally { me.hurry = false; }
  }
  const there = () => here() && level(me, loser);
  D.met = !!there();
  if (D.met) await together(g, loser);
  else { lookAt(me, loser); await wave(g); }
}
async function helpedUp(g, D) {
  const me = g.me, winner = D.result.winner;
  me.tint = null;
  await dazed(D, g, () => D.met !== undefined || !isCurrent(D.raw.get(winner)));
  resetPose(me);
  standHere(me);
  setShape(me, 'normal', 'front');
  if (D.met) await together(g, winner);
}
// Side by side, both hop up and clap hands: a star between them, and a heart.
async function together(g, o) {
  const me = g.me, p = me.pose, arm = o.x > me.x ? 'armR' : 'armL';
  setShape(me, 'normal', 'front');
  lookAt(me, o);
  await wait(260, g);
  let clapped = false;
  await animate(360, g, t => {
    p[arm] = t > 0.25 ? 'up' : 'side';
    me.jump = 4 * 5 * env.S * t * (1 - t);
    if (clapped || t < 0.5) return;
    clapped = true;
    if (arm === 'armL') return;                                          // (one star for both)
    const x = (me.x + o.x) / 2, y = me.y - me.jump - Math.min(height(me), height(o)) * 0.8;
    bang(x, y, me.s);
    fx.burst(x, y, me.s, GOLD, 10, 9, 20, 500);
    fx.heart(x, y - 4 * me.s, me.s);
  });
  Object.assign(me, { jump: 0 });
  p[arm] = 'side';
  p.eyes = 'closed';
  await happyHop(g, 1);
  lookAt(me, o);
  await wait(300, g);
  p.eyes = 'center';
}

// Peace: it turns to the other, friendly again (an evil one is itself again, with a sparkle as when
// it calms down), little hearts float from each toward the other, and both hop for joy.
async function befriend(g, D) {
  const me = g.me, s = me.s, p = me.pose, other = foeOf(D, me), toward = Math.sign(other.x - me.x) || 1, top = me.y - height(me);
  lookAt(me, other);
  if (me.evil) {
    me.evil = null;
    fx.burst(me.x, top + 3 * s, s, CALM, 12, 8, 0, 500);
    fx.star(me.x, top - s, 500);
  }
  await wait(300, g);
  const scale = Math.max(1, Math.round(s * 0.8));
  for (let k = 0; k < 2; k++) {
    fx.emit({ kind: 'sprite', art: HEART, x: me.x + toward * 3 * s, y: top - k * 2 * s, vx: toward * rand(5, 8) * s, vy: -rand(5, 7) * s, life: 1200, scale });
    await wait(220, g);
  }
  p.eyes = 'closed';
  await happyHop(g, 2);
  lookAt(me, other);
  await wait(300, g);
  p.eyes = 'center';
}

// ---------- watching ----------
// Someone else on screen watches a duel: it looks at the fighters, starts at every hit, leaves them the ground
// they need (outOfTheWay), cheers now and then, and cheers for the winner at the end.
// Struck by an ultra, it's beaten like a fighter.
export async function watch(g, D) {
  const me = g.me, p = me.pose, struck = () => D.ultra?.runs.get(me) === g && D.ultra.struck.has(me);
  (D.watchRuns ??= new Map()).set(me, g);
  D.watchers.add(me);
  mark(me, BANG);
  pulse(me, 'stretch');
  let hits = D.hits, cheerAt = clockNow() + rand(1500, 4500), stuck = 0;
  try {
    while (!D.result && !struck()) {
      await tick(g);
      const [A, B] = D.fighters, mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
      const close = me.anchor && D.fighters.find(o => level(o, me) && Math.abs(o.x - me.x) < half(o) + half(me) + ASIDE * env.S);
      if (close && clockNow() > stuck) { if (!(await outOfTheWay(g, D, close))) stuck = clockNow() + 1500; continue; }
      p.eyes = mid.x < me.x - 8 * me.s ? 'left' : mid.x > me.x + 8 * me.s ? 'right' : mid.y < me.y - 20 * me.s ? 'up' : 'center';
      if (D.hits !== hits) { hits = D.hits; pulse(me, 'squash'); p.eyes = 'wide'; await wait(260, g); }
      if (clockNow() > cheerAt) {
        cheerAt = clockNow() + rand(3000, 6500);
        p.armL = p.armR = 'up';
        await happyHop(g, 1);
        p.armL = p.armR = 'side';
      }
    }
  } finally {
    if (D.watchRuns.get(me) === g) { D.watchers.delete(me); D.watchRuns.delete(me); }
    if (!isCurrent(g) && struck()) me.tint = null;
  }
  if (struck()) { await beaten(g, D, D.ultra.by); return; }
  if (!D.result?.winner && !D.result?.peace) return;      // (a winner, or peace: it cheers)
  await wait(400, g);
  Object.assign(p, { eyes: 'closed', armL: 'up', armR: 'up' });
  fx.heart(me.x, me.y - height(me) - 2 * me.s, me.s);
  await happyHop(g, 2);
  Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
}

// One that watches leaves the two their ground: further off along what it stands on, on the side it's on, or off to another
// surface when that ends there. False when there's nowhere to go.
const ASIDE = 24;              // so much between it and either of them (pixels at screen size)
async function outOfTheWay(g, D, close) {
  const me = g.me, away = Math.sign(me.x - close.x) || 1, there = freeAlong(me, away, 14, 30, D);
  const spot = there ?? chooseSpot(me, { filter: l => (l.kind === 'edge' || l.kind === 'floor') && !D.fighters.some(o => groundOf(o)?.id === l.id) });
  if (!spot) return false;
  await goTo(g, { ...spot, rest: 'stand' });
  return true;
}

// ---------- evil ----------
// It shivers, dark smoke curling off it, and its eyes light up (me.evil: drawn with glowing eyes,
// see evilLook in skins.js); an evil little laugh of three quick hops. It stays evil for ms.
export async function turnEvil(g, ms = rand(55000, 85000)) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'closed';
  me.rotAround = 'feet';
  try {
    await animate(800, g, t => {
      me.rot = (Math.floor(t * 30) % 2 ? 1 : -1) * 0.05 * t;
      if (chance(0.4)) smoke(me);
    });
  } finally { me.rot = 0; }
  me.evil = { until: clockNow() + ms, chased: new Set(), calmDown };
  p.eyes = 'center';
  fx.burst(me.x, me.y - height(me) * 0.7, s, ['#FF2A2A', '#FF8A8A', '#8E1B2C'], 14, 9, 0, 500);
  pulse(me, 'stretch');
  await wait(250, g);
  for (let k = 0; k < 3; k++) await animate(170, g, t => { me.jump = 4 * 1.3 * s * t * (1 - t); });
  me.jump = 0;
  await wait(300, g);
}

// A wisp of dark smoke off it.
function smoke(me) {
  const s = me.s;
  fx.emit({ kind: 'square', x: me.x + rand(-1, 1) * half(me), y: me.y - rand(0.2, 1) * height(me), vx: rand(-2, 2) * s, vy: -rand(4, 9) * s,
    life: rand(400, 700), size: rand(0.5, 0.9), color: pick(EVIL_SMOKE), shrink: true, fade: 0.8 });
}

// An evil one goes after the next one (victims: the companions it could go after now): over to it,
// its own way. One that fights it has a duel with it (duelWith); the rest run (scare) while it
// stomps and glares. With nobody to go after it prowls about; when its time is up it calms down.
// area: stay inside it (the gallery's picture).
export async function hunt(g, { victims = [], duelWith, scare, area = null }) {
  const me = g.me, E = me.evil, D = { area };
  if (!E) return;
  if (clockNow() > E.until) { await calmDown(g); return; }
  const left = victims.filter(o => o !== me && !E.chased.has(o));
  if (!left.length) { await prowl(g, D); return; }
  const T = left.reduce((a, b) => (apart(me, a) < apart(me, b) ? a : b));
  E.chased.add(T);
  E.target = T;                                           // (the others leave it be: it's after this one)
  lookAt(me, T);
  mark(me, ANGER);
  await wait(400, g);
  const sp = span(me, baseUnder(T), D);
  if (sp && apart(me, T) > 30 * env.S) {
    const side = Math.sign(me.x - T.x) || 1, want = half(T) + half(me) + 10 * env.S;
    const x = [side, -side].map(k => T.x + k * want).find(c => c >= sp.lo && c <= sp.hi) ?? clamp(T.x + side * want, sp.lo, sp.hi);
    await goTo(g, { ledge: baseUnder(T), dx: x - sp.g.x1, rest: 'stand' });
  }
  if (can(T, 'fight.duel')) {
    duelWith(me, T);
    await tick(g);                   // a duel took over: this run stops here (else T was busy: it glares)
  } else scare(T, me);
  await menace(g, T);
}

// It stomps at the one running away, a puff of dust each time, and glares after it.
async function menace(g, T) {
  const me = g.me, s = me.s;
  lookAt(me, T);
  for (let k = 0; k < 2; k++) {
    await animate(200, g, t => { me.jump = 4 * 1.5 * s * t * (1 - t); });
    me.jump = 0;
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, DUST, 6, 6, 10, 320);
    await wait(160, g);
  }
  for (let k = 0; k < 10; k++) { lookAt(me, T); await wait(120, g); }
}

// Nobody to go after just now: a few steps about, glaring, smoke curling off it.
async function prowl(g, D) {
  const me = g.me, dir = chance(0.5) ? 1 : -1, room = roomToward(me, dir, D);
  if (room > 8 * me.s) await nudge(g, dir * Math.min(room, rand(8, 20) * me.s), 1, 700, D);
  for (let k = 0; k < 12; k++) { if (chance(0.3)) smoke(me); await wait(180, g); }
}

// Its time is up: it stops and shakes its head, and it's itself again (a little embarrassed).
export async function calmDown(g) {
  const me = g.me, s = me.s, p = me.pose;
  if (!me.evil) return;
  standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = 'closed';
  me.rotAround = 'feet';
  try { await animate(700, g, t => { me.rot = 0.12 * Math.sin(t * Math.PI * 6) * (1 - t); }); } finally { me.rot = 0; }
  me.evil = null;
  const top = me.y - height(me);
  fx.burst(me.x, top + 3 * s, s, CALM, 12, 8, 0, 500);
  fx.star(me.x, top - s, 500);
  p.eyes = 'down';
  await wait(800, g);
  fx.heart(me.x, top - 2 * s, s);
  p.eyes = 'center';
  await wait(300, g);
}

// One that doesn't fight runs from an evil one: three "!", and away along its surface (or off to
// somewhere else, cornered), then a look back.
export async function runFrom(g, from, area = null) {
  const me = g.me, s = me.s, away = Math.sign(me.x - from.x) || 1;
  for (let k = 0; k < 3; k++) fx.emit({ kind: 'sprite', art: BANG, x: me.x + (k - 1) * 3 * s, y: (me.bbox ? me.bbox.t : me.y - height(me)) - 4 * s, vy: -4 * s, life: 600, scale: Math.max(1, Math.round(s * 0.8)) });
  me.pose.eyes = away > 0 ? 'right' : 'left';
  pulse(me, 'stretch');
  await wait(200, g);
  const there = freeAlong(me, away, 25, 55, { area });
  if (there) {
    me.hurry = true;
    try { await travelTo(there, g, 'walk'); } finally { me.hurry = false; }
  } else {
    const spot = chooseSpot(me, { filter: l => l.id !== baseUnder(me)?.id });
    if (spot) await travelTo(spot, g);
  }
  lookAt(me, from);
  await wait(600, g);
}

// Wary of an evil one close by: it keeps an eye on it and backs off a few steps.
export async function keepAway(g, from) {
  const me = g.me, there = freeAlong(me, Math.sign(me.x - from.x) || 1, 14, 26, null);
  lookAt(me, from);
  if (there) await travelTo(there, g, 'walk');
  lookAt(me, from);
  await wait(rand(800, 1500), g);
}
