// Plays the animations a person drew for a companion, picture by picture ("plays" in its design; what each has is told in
// play-pictures.js). One plays where the companion would do something by itself: it walks, sleeps, meets a bug, does
// something now and then, dances, or a way of its own carries it through the air. What it would do otherwise stays in its design's
// "moves", so whenever there is no play, or it rests in the skin worn (playNow gives null), that comes.
//
//   playNow(me, as)                      the play for it, or null
//   playHere(me, what, at)               the same (or the one with that name), but only where there is room for it: what whoever chooses asks
//   walkIn(play, ledge, toX, g, options) as an ability's walk (abilities.js)
//   sleepIn(play)                        as an ability's sleep: made anew for each nap
//   attackIn(play)                       as an ability's attack
//   fightMove(D, me, foe, ...)           one of those for a fight as a move of a duel (fights.js), or null: with a blow as blows.js has them
//   danceIn(play)                        one move of a dance (dance in together.js), made anew for each: { frame(me, beat), cutShort(me) }
//   flying(me, trip)                     runs a way of its own with the pictures on it
//   withPlays(design)                    the design as it runs: with the ones for now and then among its "idle" moves, and its
//                                        dances as "dance" and those for a fight as "fight", which no design has in its file
//
// Each begins with its first picture. Only the editor's preview wants another beginning: `me.playFrom` is the number of a
// picture, which somebody just changed, or { ms }, how far into a round. The next one to play takes it, once.
//
// While a picture shows, the companion has the picture's size, and its limbs are those in the picture. However it ends,
// also cut off at any frame, or with the play taken out of the design or the skin changed: the look is off and the
// companion has its own size again at once.

import { clockNow } from './clock.js';
import { animate, chance, clamp, easeInOut, easeOut, env, lerp, pick, tick } from './core.js';
import { canSee } from './clickable.js';
import { baseOf, dressedPose, heightOf, middleRow, reachOf, roomIn, seenBox, setShape, snapShape, spotPoint, spotScale, standHere } from './companion.js';
import { can } from './catalog.js';
import { duelBegins } from './duel.js';
import { unseen } from './cover.js';
import { registerAbilities } from './abilities.js';
import * as fx from './particles.js';
import { killMite, miteTo, pestLeaves } from './pests.js';
import { calm, clearOf, pointerAt } from './pointer.js';
import { chase, eyesOn, halfWidth, spotBeside, target } from './pointer-moves.js';
import { hopHeight } from './travel.js';
import { SWITCHED, isSwitched } from './play-moments.js';
import { edgesOf, mirrors, pictureAt, playName, playNow, playOf, plays, roomOf, roundMs, shapeIn, startOf, staysClose, tipOf, untilNext } from './play-pictures.js';
import { bringPlayer, isPlayName } from './plays-here.js';
import { buildCompanion } from './rig.js';
import { roomHere } from './room-here.js';
export { playNow, playOf, roomOf } from './play-pictures.js';

const PACE = 11;            // its squares per second as it walks, as the walk from the side has it (travel.js)
const TURNED = 700;         // the longest it waits until it is turned, ms
const COMES = 650;          // how long a bug takes to come up to it, ms
const BAR = 4;              // the beats of a bar
const HOP = 1.6;            // how high it hops on each beat of a dance with one picture, in its squares

// ---------- a picture on, and off again ----------
const shown = new WeakMap();                                   // companion -> { look, shape } as the last picture set them
// next: when the one after it comes, on the runtime's clock, where that's known (runtime/steps.js asks).
function show(me, play, i, next = Infinity) {
  const [look] = play.steps[i], shape = shapeIn(me.look.design || me.design, play, i);
  me.pose.variant = look;
  me.shape = shape;
  me.target = { ...shape, view: play.view, face: me.target.face };
  shown.set(me, { look, shape });
  me.nextPicture = next;
}
// How far into its first round it begins, ms.
function beginsAt(me, play) {
  const i = me.playFrom;
  if (i === undefined) return 0;
  me.playFrom = undefined;
  return i.ms ?? startOf(play, i);
}
// Its own drawing and size again, in the view it has. What something else has set since stays.
function takeOff(me) {
  const on = shown.get(me);
  if (!on) return;
  shown.delete(me);
  me.nextPicture = Infinity;
  if (me.pose.variant === on.look) me.pose.variant = null;
  if (me.shape !== on.shape) return;
  setShape(me, me.view === 'side' ? 'side' : 'normal', me.view, me.target.face);
  snapShape(me);
}

// Turns it to a view, and waits until it is turned and has its size there (morph in companion.js does it, a pixel at a
// time). each() is called every frame meanwhile.
async function turnTo(g, view, face = g.me.face, each = () => {}) {
  const me = g.me, turns = view === 'side' || me.design.body.faces === 'right', end = clockNow() + TURNED;
  setShape(me, view === 'side' ? 'side' : 'normal', view, face);
  const there = () => me.view === view && (!turns || me.face === face) && ['bw', 'bh', 'leg'].every(k => me.shape[k] === me.target[k]);
  while (!there() && clockNow() < end) { await tick(g); each(); }
  snapShape(me);
}
async function turnBack(g, each = () => {}) {
  if (g.me.view === 'front') return;
  setShape(g.me, 'normal', 'front');
  await animate(160, g, each);
}

// Shows its pictures for that many ms, or until it doesn't play any more. each(ms) is called with every picture on.
// from: how far into a round it begins, ms.
async function run(g, play, ms, each, from = 0) {
  const me = g.me, start = clockNow();
  try {
    for (let t = 0; t < ms && plays(me, play); t = (clockNow() - start) / (g.tempo ?? 1)) {
      show(me, play, pictureAt(play, from + t), start + (t + untilNext(play, from + t)) * (g.tempo ?? 1));
      each?.(t);
      await tick(g);
    }
  } finally { takeOff(me); }
}

// ---------- walking ----------
// Along the surface at an even pace; which picture shows goes by the distance, so its feet don't slide.
export async function walkIn(play, ledge, toX, g, { stayTurned = false } = {}) {
  const me = g.me, p = me.pose, geo = ledge.geom();
  if (!geo) return false;
  const goal = toX - geo.x1;                                   // (along the surface, which may move meanwhile and takes it along)
  let at = me.x - geo.x1, round = 0;
  const stay = () => { const now = ledge.geom(); if (now) { me.x = now.x1 + at; me.y = now.y; } return !!now; };
  if (Math.abs(goal - at) <= 0.5) return true;
  const dir = Math.sign(goal - at);
  p.eyes = dir < 0 ? 'left' : 'right';
  try {
    await turnTo(g, play.view, dir, stay);
    const from = beginsAt(me, play);
    for (let last = clockNow(); Math.abs(goal - at) > 0.5;) {
      // (Taken out on the way, it glides the rest of it as it is.)
      if (plays(me, play)) show(me, play, pictureAt(play, from + round * roundMs(play))); else takeOff(me);
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const step = Math.min(Math.abs(goal - at), PACE * me.s * (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1) * dt);
      at += dir * step;
      round += step / (play.stride * me.s);
      if (!stay()) return false;
    }
  } finally { takeOff(me); p.eyes = 'center'; }
  if (!stayTurned) await turnBack(g, stay);
  return stay();
}

// ---------- with things in it ----------
// One with things in it ("scene" in its entry) is played, measured and given room by scenes.js, which only a host that keeps a person's
// files loads. That says here what it has:
//   idle(g, play)      plays it
//   room(me, play, place, fault, asked)   whether there is room for it at that place (placeAt). asked: somebody asked for it, so all it needs is
//                      a way for its feet
//   edges(me, play, worn, fault)   how far all that shows goes, with these clothes and this hat on: as edgesOn has it
//   spot(me, play, fault)   where it goes for one somebody asked for (its anchor, where it can stay), or null
let scenes = null;
export const bringScenes = functions => { scenes = functions; };

// ---------- now and then ----------
async function idle(g, name) {
  const me = g.me, play = playOf(me, name);
  if (play?.as !== 'idle') return;                             // (since it was picked it can be gone, or have become a dance)
  if (play.scene) return scenes.idle(g, play);
  standHere(me);
  await turnTo(g, play.view);
  const from = beginsAt(me, play);
  await run(g, play, play.times * roundMs(play) - from, null, from);
  await turnBack(g);
}

// ---------- sleeping ----------
// The nap goes on between these (sleepOn in acts.js), so the look comes off in the two that end it. Taken out meanwhile, it
// sleeps on as it is.
export function sleepIn(play) {
  let start = 0, from = 0;
  return {
    async fallAsleep(g) {
      standHere(g.me);
      await turnTo(g, play.view);
      start = clockNow(); from = beginsAt(g.me, play);
      if (plays(g.me, play)) show(g.me, play, pictureAt(play, from));
    },
    sleeping(me, now) {
      if (!plays(me, play)) { takeOff(me); return; }
      show(me, play, pictureAt(play, from + (now - start)), now + untilNext(play, from + (now - start)));
      me.pose.breath = false;                                  // (it would take the corners off the picture)
    },
    // Above the top of what is drawn.
    zeds: me => ({ x: me.x + (me.view === 'side' ? me.face : 1) * 3 * me.s, y: me.bbox ? me.bbox.t : me.y - (me.shape.bh + me.shape.leg) * me.s }),
    async wakeUp(g) { takeOff(g.me); await turnBack(g); },
    cutShort: takeOff,
  };
}

// ---------- a bug ----------
// The bug comes up to where the widest picture reaches it. In a duel `mite` stands for the other companion, which doesn't
// come (miteTo returns at once), and the one blow counts if it is in reach then (fights.js).
export const attackIn = play => async (g, mite) => {
  const me = g.me, dir = Math.sign(mite.x - me.x) || 1, design = me.look.design || me.design;
  let hit = false;
  const strike = () => { if (!hit) { hit = true; killMite(mite); } };
  standHere(me);
  me.pose.eyes = dir < 0 ? 'left' : 'right';
  await turnTo(g, play.view, dir);
  if (plays(me, play)) {
    const { left, right } = edgesOf(play, design);
    await miteTo(g, mite, me.x + dir * ((dir > 0 || mirrors(play, design) ? right : left) + 1) * me.s, COMES);
  }
  const from = beginsAt(me, play);
  await run(g, play, roundMs(play) - from, t => { if (from + t >= startOf(play, play.hit)) strike(); }, from);
  if (plays(me, play)) strike();                               // (a long frame went past it)
  await turnBack(g);
  // Cut before the hit, with another skin on or the play taken out: nothing hit the bug, and it goes by itself.
  if (!hit && !mite.foe) await pestLeaves(g, mite);
};

// For a duel, where the other answers in time: [ms until it hits, ms altogether].
const TURNS = 160;
const attackTime = (me, play) => [TURNS + startOf(play, play.hit), 2 * TURNS + roundMs(play)];

// ---------- a duel ----------
// One for a fight is a blow of a duel (ready and strike, as blows.js has them), so whatever a duel does about a blow holds for it too: the
// other one sees it coming, gets out of its way or doesn't, and it is broken off when that one is gone. It draws itself together, goes over
// until the picture that hits touches the other one, and shows its pictures at their own pace. The blow is judged by that picture: it lands
// where that is at the other one as both are drawn then, else it goes past in front of it. For a picture that reaches less far than its body
// does as it stands there (a jump on the spot) it goes in so much closer while that one shows. (The other one flies off then, so there is room again.)
const WIND = 300;               // how long it draws itself together, ms
const LONG = 1200, LONGER = 2400;   // a blow that comes later than this after the first picture costs the other one more, and is easier to get away from: most from LONGER on
const HEAVY = 1.5, SLOW = 0.25; // ... so much more, and so many of those that would have hit don't
const BESIDE = 1, INTO = 1;     // how near they get (pixels at screen size): two that fight are kept so far apart (bodies.js), and the picture that hits goes so far into the other one
const TOUCHES = 2;              // ... and how much air there may be between them at a blow that lands, to the side, above or below: one that hovers goes up and down meanwhile
const SHORT = { back: 3, hop: 2, block: 12 };   // ... and how much is left to one that gets out of its way so, or it would look like a blow that landed (as with the plain ones: blows.js)
const CATCHES_UP = 100, CATCH = 0.2;   // pictures that reach further before that one hold it off, and so does its body: then it goes on up to the other so long (ms), at least so fast (pixels a ms),
const CATCHES = 3;              // ... as far as they held it off, and so much more. Whoever is further off by then isn't hit

// How much air there is between it and the other one as it stands there, and with that picture on (pixels at screen size, Infinity where one is
// over the other). up: so much higher than it is.
function airWith({ me, air }, play, i, up = 0) {
  const { shape, view, jump, pose: { variant } } = me, design = me.look.design || me.design;
  try {
    me.jump += up * env.S;
    Object.assign(me, { view: play.view, shape: { ...me.shapes[play.view === 'side' ? 'side' : 'normal'] } });
    me.pose.variant = null;
    const stands = air();
    me.shape = shapeIn(design, play, i);
    me.pose.variant = play.steps[i][0];
    return [stands, air()];
  } catch { return [Infinity, Infinity]; /* one of them can't be drawn: said where it's drawn (runtime/index.js) */ } finally { Object.assign(me, { shape, view, jump }); me.pose.variant = variant; }
}

function blowOf(play, until) {
  // How much air there is between that picture and the other one, and whether it touches it: also from just above or below, whatever else of it is beside that one.
  // (One that is about to get out of its way is hit only by what is right at it.)
  const airNow = (k, up) => airWith(k, play, play.hit, up)[1];
  const touches = k => (k.way ? [0] : [0, 1, -1, TOUCHES, -TOUCHES]).some(up => airNow(k, up) <= TOUCHES);
  // How far it has to go until that picture is at the other one: never further than right beside it.
  const toGo = k => {
    const [stands, shows] = airWith(k, play, play.hit), left = Math.min(stands - BESIDE, shows + INTO);
    return (Number.isFinite(left) ? left : k.gap()) - (k.way ? INTO + (SHORT[k.way] ?? 0) : 0);
  };
  const comesOver = gap => clamp(gap * 8, 90, 230);
  return {
    id: play.id, label: play.label ?? play.id, wind: WIND, first: gap => comesOver(gap) + until,
    async ready({ me, g, dir, go }, ms) {
      const side = play.view === 'side', j0 = me.jump, low = me.shapes[side ? 'sideSquash' : 'squash'];
      setShape(me, side ? 'side' : 'normal', play.view, dir);
      snapShape(me);
      go(0);                                                   // (from the side it can be wider, and it stands at the end of something)
      Object.assign(me, { rotAround: 'feet', bob: 0, ...(low && { shape: { ...low }, nextMorph: clockNow() + ms }) });
      me.pose.eyes = dir < 0 ? 'left' : 'right';
      fx.star(me.x + dir * me.shape.bw / 2 * me.s, me.y - me.jump - heightOf(me) * 0.6, ms + 120);
      await animate(ms, g, t => { me.rot = -dir * 0.13 * easeOut(t); me.jump = j0 * (1 - t * t); });
    },
    async strike(k, ms) {
      const { me, g, S, dir } = k;
      S.overAt += roundMs(play);                               // (a duel only waits so long for the end of a blow, and there can be more pictures after it)
      Object.assign(me, { rot: 0, jump: 0 });
      snapShape(me);
      if (!plays(me, play)) return;
      await over(k, toGo, ms - until);
      if (!plays(me, play)) return;
      const design = me.look.design || me.design, from = beginsAt(me, play), within = Math.min(play.steps[play.hit][1], CATCHES_UP);
      const [stands, shows] = airWith(k, play, play.hit), inside = Number.isFinite(shows - stands) ? shows - stands : 0;
      let struck = false, first = true, last = clockNow(), left = CATCHES + Math.max(0, inside, ...play.steps.slice(0, play.hit).map((_, i) => BESIDE - airWith(k, play, i)[1]));
      const fast = Math.max(CATCH, 1.5 * left / within);
      const blow = now => {
        const passed = clockNow() - last;
        last = clockNow();
        if (struck) return;
        // (Up to it as long as it can get there: at least once, however long a frame is.)
        const early = now < until + within, may = !k.way && S.mode === 'on', near = () => air > TOUCHES && air - left <= TOUCHES;
        let air = airNow(k);
        if (may && (early || first) && near()) {
          const dx = Math.min(air + INTO, fast * passed, left);
          left -= dx;
          k.go(dir * dx);
          air = airNow(k);
        }
        first = false;
        if (may && early && (near() || !touches(k))) return;
        struck = true;
        const { out, up } = tipOf(play, design, play.hit, dir > 0 || mirrors(play, design)), { foe } = k, y = me.y - up * me.s;
        // (Where the picture touches it, it lands, however high up that one is. How near and how low one has to be for any other blow up close
        // is asked of those with S.close alone: standIn in fights.js.)
        if (S.mode === 'on' && touches(k)) Object.assign(S, { close: false, at: { x: foe.x - dir * foe.shape.bw / 2 * foe.s, y: clamp(y, foe.y - foe.jump - heightOf(foe), foe.y - foe.jump - foe.s) } });
        else S.freeze({ x: me.x + dir * out * me.s, y });
        S.hit = 1;
      };
      await run(g, play, roundMs(play) - from, t => { if (from + t >= until) blow(from + t); else last = clockNow(); }, from);
      if (plays(me, play)) blow(Infinity);                     // (a long frame went past it)
    },
  };
}
// Over to the other one in a low leap, all the way to where that one is by then, or to right in front of one that steps back. When it gets out of
// the way otherwise, on to where it stood. And a step back, where it is too close for what reaches so far.
async function over(k, toGo, ms) {
  const { me, g, S, dir } = k, follows = !k.way || k.way === 'back', goes = toGo(k), from = follows ? goes : Math.max(0, goes), most = Math.max(CATCH, 3 * Math.abs(from) / ms);
  let done = 0, last = clockNow();
  try {
    await animate(ms, g, t => {
      const now = clockNow(), left = toGo(k), x = from * easeOut(t);
      const dx = clamp(follows && S.mode === 'on' ? left - (from - x) : SHORT[k.way] ? Math.min(x - done, left) : x - done, from < 0 ? most * (last - now) : 0, most * (now - last));
      last = now;
      if (dx) k.go(dir * dx, true);
      done += dx;
      me.jump = 4 * 1.5 * me.s * t * (1 - t);
    });
  } finally { me.jump = 0; me.pose.legs = 'stand'; }
}

// All it has for a fight that can play now, as moves: by the name of the switch (playName), with what the blow costs the other one (power).
// until: ms until it hits. reach: the blow judges that itself.
// (Only those for a fight are asked, each by itself: one that throws rests from then on, if fault says so, and the others are there as before.)
const fightMoves = (me, fault) => (me.design.plays ?? []).filter(({ as }) => as === 'fight').flatMap(play => {
  try {
    if (!plays(me, play)) return [];
    const until = startOf(play, play.hit);
    return [{ id: playName(me.design, play), play, blow: blowOf(play, until), until, reach: Infinity, power: until > LONG ? HEAVY : 1 }];
  } catch (error) { if (!fault(me, play, error)) throw error; return []; }
});
// How much easier it is to get away from: so often it doesn't hit where another would.
const slowness = until => SLOW * clamp((until - LONG) / (LONGER - LONG), 0, 1);
// Which of them it begins now in that duel (D: fights.js) against foe, or null:
//   gap    how far off that one is (pixels at screen size). From further off than NEAR none begins, nor at one that stands on something else
//   far    it is one that shoots, which has the other one close only now and then: then it has to be so close that it would push it off
//   id     this one, by its name, also one that is switched off: by itself, outside a duel (attackOnce). 'push': one in the place of the push
//   how    'quick' right after a miss of the other one: then rather one that hits soon. 'big' for the blow that would decide it, which has to
//          cost all the other one has left
//   moves  the attacks of its own that it has, if several
//   other  what it does without a drawn one. Beside several of its own a drawn one has its turn first. A single one, and what is to decide it,
//          keep their place, and it comes in that of a plain blow
// Whoever made one wants to see it: so it comes early in a duel, and as the third thing at the latest. But at most half of what somebody
// begins are drawn ones, and none comes twice running.
const FIRST = [0.45, 0.7], AGAIN = 0.4, SOON = 900;
const NEAR = 34, RIGHT_ON_IT = 13;   // (as far as attacks from up close begin, and as close as one that shoots lets the other one come: fights.js)
function fightMove(D, me, foe, gap, far, id, how, moves, other, fault = () => false) {
  const { moves: did, lastMove } = D.f.get(me), { hp } = D.f.get(foe);
  if (id && id !== 'push') {
    const move = fightMoves(me, fault).find(m => m.id === id) ?? null;
    if (move) duelBegins(D);                                   // (the two are kept apart as in a duel: with a plain blow attackOnce sees to that)
    return move;
  }
  if (!id && other && (moves ? how === 'big' && moves.includes(other) : other.own)) return null;
  const had = did.filter(isPlayName).length, on = ({ anchor }) => anchor && baseOf(anchor).id;
  if (gap > (far ? RIGHT_ON_IT : NEAR) || !on(me) || on(me) !== on(foe) || (had && 2 * (had + 1) > did.length + 1)) return null;
  const ok = fightMoves(me, fault).filter(m => can(me, m.id) && m.id !== lastMove && (how !== 'quick' || !had || m.until <= SOON) && (how !== 'big' || m.power >= hp));
  if (!ok.length || !chance(had ? AGAIN : far ? 1 : FIRST[did.length] ?? 1)) return null;
  const move = pick(ok), slow = slowness(move.until);
  return { ...move, slow, ...(chance(slow) && { S: { fate: 'out' } }) };
}

// ---------- dancing ----------
// Asked for every frame of the dance, since the beat waits for nobody: true while this move is on, false once it's over or the
// animation doesn't play any more, and then no picture of it is on. beat: { n, f, ms }, its number, how far into it (0..1) and how
// long one lasts.
//
// A round takes ¼, ½, 1, 2, 4, 8 or 16 beats (and so on, where a beat is short): whatever is closest by ratio to the time its
// pictures have, so each shows at most 1.4 times as long or as short. The move is one bar, or one round where that's longer. Both
// count from the beginning of the bar, also where the companion turns first: its pictures come in where they are by then.
export function danceIn(play) {
  let began, turned;
  const isTurned = ({ view, face, target, design }) => view === play.view && (face === target.face || !(view === 'side' || design.body.faces === 'right'));
  const end = me => { if (shown.has(me)) me.jump = 0; takeOff(me); return false; };
  return {
    frame(me, { n, f, ms }) {
      if (!plays(me, play)) return end(me);
      const round = roundMs(play), beats = 2 ** Math.round(Math.log2(round / ms)), pace = round / beats;       // (of its own ms, in a beat)
      if (began === undefined) {
        began = n - n % BAR - beginsAt(me, play) / pace;
        turned = clockNow() + TURNED;
        setShape(me, play.view === 'side' ? 'side' : 'normal', play.view);
      }
      const at = n + f - began;
      if (at >= Math.max(BAR, beats)) return end(me);
      if (!isTurned(me)) { if (clockNow() < turned) return true; snapShape(me); }
      show(me, play, pictureAt(play, at * pace), clockNow() + untilNext(play, at * pace) * ms / pace);
      // (With one picture there would be nothing to see of a dance. Its size stays: a squash would squeeze the picture.)
      if (play.steps.every(([look]) => look === play.steps[0][0])) me.jump = HOP * me.s * Math.sin(Math.PI * f);
      return true;
    },
    cutShort: end,
  };
}

// ---------- in the air ----------
// Pictures on a move whose own clock can keep going if they come off.
const playingMoments = new WeakMap();
const settingsChanged = me => playingMoments.get(me)?.();
function movingPictures(me, play, fault = () => false, active = () => true) {
  const skin = me.look.key, from = beginsAt(me, play);
  let on = false, ended = false;
  const end = () => {
    ended = true;
    if (!on) return;
    on = false;
    if (playingMoments.get(me) === current) playingMoments.delete(me);
    takeOff(me);
    setShape(me, 'normal', 'front');
    snapShape(me);
  };
  const failed = error => {
    end();
    if (!fault(me, play, error)) throw error;
    return false;
  };
  const current = () => {
    if (ended) return false;
    try {
      if (me.look.key === skin && active() && plays(me, play)) return true;
      end();
      return false;
    } catch (error) { return failed(error); }
  };
  return Object.assign((ms, face, hold = false) => {
    if (!current()) return false;
    try {
      if (!on) {
        setShape(me, play.view === 'side' ? 'side' : 'normal', play.view, face);
        snapShape(me);
        on = true;
        playingMoments.set(me, current);
      }
      show(me, play, pictureAt(play, from + ms), hold ? Infinity : clockNow() + untilNext(play, from + ms));
      return true;
    } catch (error) { return failed(error); }
  }, { end });
}

function timedPictures(me, play, fault, active) {
  try { return { round: roundMs(play), frame: movingPictures(me, play, fault, active) }; }
  catch (error) { if (!fault?.(me, play, error)) throw error; return null; }
}

// Whole rounds, with a minimum total time where the moment asks for it.
async function wholeIn(play, g, minimum, face, active, fault) {
  const pictures = timedPictures(g.me, play, fault, active);
  if (!pictures) return false;
  const { frame, round } = pictures;
  const duration = Math.max(1, Math.ceil(minimum / round)) * round, start = clockNow();
  try {
    for (let ms = 0; ms < duration; ms = clockNow() - start) {
      if (!frame(ms, face)) return false;
      await tick(g);
    }
    return true;
  } finally { frame.end(); }
}
const winIn = (play, g, face, fault) => wholeIn(play, g, 1500, face, undefined, fault);
const loseIn = (play, g, face, fault) => wholeIn(play, g, 0, face, undefined, fault);

// Where it plays this one with a pointer at p, beside it: the spot, or null where there is no room for the pictures. box: theirs.
function besidePointer(me, play, p, box, fault) {
  const spot = spotBeside(me, p, { reach: Math.max(reachOf(me), box.left, box.right) });
  return spot && hasRoom(me, play, [placeAt(me, spot)], fault) ? spot : null;
}
// Whether it would play one for the pointer where that is now: then it waits until the pointer is close (calls in pointer.js). That is
// asked in every frame, so the answer is kept for a moment.
const SAME = 500;
function pointerHere(me, now, fault) {
  const play = playNow(me, 'pointer'), last = me.pointerRoom;
  if (!play) return false;
  if (last?.play === play && Math.abs(now - last.at) < SAME) return last.is;
  const p = target(me), box = p && boxIn(me, play, fault), is = !!box && !!besidePointer(me, play, p, box, fault);
  me.pointerRoom = { play, at: now, is };
  return is;
}

// A stationary Show me pointer stays where it first appeared while the companion approaches it.
// False where there is no room for the pictures beside the pointer: then it plays with it in the ordinary way. (One that somebody asked
// for plays where it is, too, wherever the pointer is then, on the companion itself as well.)
async function pointerIn(play, g, { shown }, fault) {
  const me = g.me, pretend = shown ? target(me, true) : null, at = () => pointerAt()?.hover ? target(me, shown) : pretend;
  const allowed = () => shown || (calm() && can(me, 'pointer'));
  if (!allowed()) return true;
  const box = boxIn(me, play, fault), reach = box && Math.max(reachOf(me), box.left, box.right);
  if (!box) return false;
  let full = false;
  const find = p => {
    const spot = besidePointer(me, play, p, box, fault);
    full = !spot;
    return spot;
  };
  const reached = await chase(g, { shown, at: () => (allowed() ? at() : null), find, close: 0.5, until: clockNow() + 6000 });
  if (!reached && !shown) return !full;
  const p = at();
  if (!p) return true;
  standHere(me);
  // (Where somebody asked for it and it has come to the pointer, that may be in front of a picture, only not of the companion.)
  const clear = () => {
    const q = at(), wide = Math.max(halfWidth(me), shown ? 0 : reach * me.s);
    if (!allowed() || !q || !(me.anchor && baseOf(me.anchor).geom()) || unseen(me)) return false;
    return !reached || Math.abs(q.x - me.x) + 1 >= wide + clearOf(me);
  };
  if (!clear()) return true;
  eyesOn(me, p);
  const finished = await wholeIn(play, g, 4000, Math.sign(p.x - me.x) || me.face, clear, fault);
  return finished || !clear();
}

// A dazed companion keeps the last picture of its round until it is helped up.
function dazedIn(play, me, face, fault) {
  const pictures = timedPictures(me, play, fault);
  if (!pictures) return null;
  const { frame, round } = pictures, start = clockNow(), last = round - 0.001;
  return Object.assign(() => {
    const ms = clockNow() - start;
    return frame(Math.min(ms, last), face, ms >= last);
  }, { end: frame.end });
}

// A hop has its own clock and arc. The pictures divide that arc in the proportions of their round.
async function hopIn(play, g, arc, fault = () => false) {
  const pictures = timedPictures(g.me, play, fault);
  if (!pictures) return arc();
  const { frame, round } = pictures;
  try { return await arc(Object.assign((t, face) => frame(Math.min(t * round, round - 0.001), face), { end: frame.end })); }
  finally { frame.end(); }
}
// The one for a hop, where there is room for its pictures: all along its arc, and where it lands (end, at that scale, on that surface).
// Only the screen counts until it lands: hopTo doesn't know what it leaves.
function hopHere(me, end, s, onto, fault) {
  if (!end) return null;
  const { x, y } = me, high = hopHeight(me, end), way = t => ({ x: lerp(x, end.x, t), y: lerp(y, end.y, t) - 4 * high * t * (1 - t) });
  return playHere(me, 'hop', [...placesOn(way, me.s, s), { ...end, s, ledge: onto }], fault);
}
// Its scale on a way through the air, t from 0 to 1: it changes in the middle of it (as in hopTo).
const scaleAt = (from, to, t) => Math.round(lerp(from, to, clamp((t - 0.35) / 0.3, 0, 1)));
// The places it comes by on such a way (way(t): where it is), each with the scale it has there: a smaller one is not as high.
const placesOn = (way, from, to) => Array.from({ length: 21 }, (_, i) => ({ ...way(i / 20), s: scaleAt(from, to, i / 20), ledge: null }));

// A soft arc at Spark's pace: how high it goes over the straight way, and where it is after t of its time (0 to 1).
const liftOn = (me, end) => Math.min(7 * me.s, Math.hypot(end.x - me.x, end.y - me.y) * 0.1);
const arcTo = (from, end, lift, t) => ({ x: lerp(from.x, end.x, easeInOut(t)), y: lerp(from.y, end.y, easeInOut(t)) - Math.sin(Math.PI * t) * lift });
// The start (on that surface), the way through the air and the landing must have room for all its pictures.
function travelFits(me, name, spot, start, fault) {
  const end = placeAt(me, spot), { x, y, s } = me;
  return !!end && !!playHere(me, name, [{ x, y, s, ledge: start ?? null }, ...placesOn(t => arcTo({ x, y }, end, liftOn(me, end), t), s, end.s), end], fault);
}

// If the pictures come off, or there is no room for them, keep the same trip and land. start: the surface it leaves.
async function travelIn(spot, g, name, start, fault = () => false) {
  const me = g.me, { x, y, s } = me;
  let end = spotPoint(me, spot);
  if (!end) return;
  const ledge = spot.ledge.geom();
  if (spot.rest !== 'stand' && ledge) {
    const standing = { ...spot, dx: end.x - ledge.x1, rest: 'stand' };
    if (me.dest === spot) me.dest = standing;
    spot = standing;
  }
  const switchedOn = can(me, name), scale = spotScale(me, spot), dist = Math.hypot(end.x - x, end.y - y);
  const ms = clamp(dist / (16 * s), 0.5, 8) * (me.hurry ? 500 : 1000), lift = liftOn(me, end);
  const play = me.design.plays?.find(one => one.as === 'travel' && playName(me.design, one) === name);
  let frame;
  try {
    if (play && travelFits(me, name, spot, start, fault)) frame = movingPictures(me, play, fault, () => !switchedOn || can(me, name));
  } catch (error) { if (!play || !fault(me, play, error)) throw error; }
  const face = Math.sign(end.x - x) || me.face;
  try {
    frame && frame(0, face);
    await animate(ms, g, t => {
      end = spotPoint(me, spot) || end;
      Object.assign(me, arcTo({ x, y }, end, lift, t));
      me.s = scaleAt(s, scale, t);
      if (frame) frame(t * ms, face);
    });
  } finally { if (frame) frame.end(); }
  return spot;
}

// Runs a trip with a way of its own; the pictures only change how it looks on it (artBody in rig.js asks pose.fly). Its
// size, turns and height stay the way's: these pictures have the size of its drawing.
export async function flying(me, trip) {
  const play = playNow(me, 'fly'), start = clockNow();
  if (!play) return trip();
  const from = beginsAt(me, play);
  // (By the clock, not by the time it is drawn for: that stands still with reduced motion, where Show me still plays them.)
  const fly = me.pose.fly = (_, view) => (view === play.view && plays(me, play) ? play.steps[pictureAt(play, from + (clockNow() - start))][0] : null);
  try { return await trip(); } finally { if (me.pose.fly === fly) me.pose.fly = null; }
}

// ---------- how far they reach ----------
// What can be seen of it in these poses, [[pose, now], ...], all of them together: { left, right, up, down }, in squares from the middle of
// its feet. (What hangs from it counts at its widest turn, as in reachOf.)
function seenIn(me, poses, more) {
  const { look } = me, design = look.design || me.design, edges = { left: 0, right: 0, up: 0, down: 0 };
  const add = (left, right, up, down = 0) => { for (const [side, n] of Object.entries({ left, right, up, down })) edges[side] = Math.max(edges[side], n); };
  for (const [pose, now] of poses) {
    const { px, layers, swings = [] } = buildCompanion(design, pose, now), b = seenBox(px, look, now);
    add(-b.c0, b.c1 + 1, -b.r0, b.r1 + 1);
    more?.(layers, add);
    for (const q of swings) if (q.px.some(canSee(look, now))) add(Math.ceil(q.left), Math.ceil(q.right), Math.ceil(q.up));
  }
  return edges;
}
// Worked out when it is first asked for, and kept as long as it has that look. `of`: a play, or the view of its own drawing.
const measured = new WeakMap();                                // look -> of -> what it has on -> the edges, or null where they can't be told
function kept(me, of, { body, head }, measure) {
  if (!measured.has(me.look)) measured.set(me.look, new Map());
  const all = measured.get(me.look), on = `${body} ${head} ${me.pose.form ?? ''}`;
  if (!all.has(of)) all.set(of, new Map());
  if (!all.get(of).has(on)) all.get(of).set(on, measure());
  return all.get(of).get(on);
}

// How far all pictures of a play go with these clothes and this hat on, that is where the head of each picture is. One with a picture that
// can't be drawn is told to `fault`, once, and null: there is room for it nowhere.
const NOTHING = { body: 'none', head: 'none' };
function edgesOn(me, play, worn, fault, scale) {
  if (play.scene) return scenes.edges(me, play, worn, fault, scale?.s, scale?.dpr);
  return kept(me, play, worn, () => {
    try {
      const design = me.look.design || me.design, pose = { ...dressedPose(me), outfit: worn, view: play.view };
      return seenIn(me, play.steps.flatMap(([variant], i) => (play.steps.findIndex(([look]) => look === variant) < i ? [] : [[{ ...pose, ...shapeIn(design, play, i), variant }, 0]])));
    } catch (error) { fault(me, play, error); return null; }
  });
}
// The same of the companion itself as it stands there, in every frame of its idle animation: from the front, and from the side where the
// pictures are.
export function ownEdges(me, { view }) {
  const pose = dressedPose(me);
  return kept(me, view, pose.outfit, () => {
    try {
      return seenIn(me, timesOf(me).flatMap(now => [[pose, now], ...(view === 'side' ? [[{ ...pose, ...me.shapes.side, view }, now]] : [])]));
    } catch { return { left: 0, right: 0, up: 0, down: 0 }; }  // (it can't be drawn: said where it's drawn)
  });
}
// Its own figure alone, turned to the side or not, standing or sitting (its legs hang from it then), with these clothes and this hat on.
// moved: how its limbs are, a list of what is another in its pose then: all of these together, and never kept.
export function figureEdges(me, { side, sit }, worn, moved = null, more) {
  const view = side ? 'side' : 'front', pose = { ...dressedPose(me), ...me.shapes[side ? 'side' : 'normal'], outfit: worn, view, sit: !!sit };
  if (moved) return seenIn(me, timesOf(me).flatMap(now => moved.map(limbs => [{ ...pose, ...limbs }, now])), more);
  return kept(me, `${view} ${sit ? 'sits' : 'stands'}`, worn, () => seenIn(me, timesOf(me).map(now => [pose, now])));
}
// Picture n of a play alone, with these clothes and this hat on.
export function pictureEdges(me, play, n, worn) {
  const [variant] = play.steps[n], pose = { ...dressedPose(me), ...shapeIn(me.look.design || me.design, play, n), outfit: worn, view: play.view, variant };
  return kept(me, `picture ${variant}`, worn, () => seenIn(me, [[pose, 0]]));
}
// How high above its feet the middle of its own figure is that it turns about.
export function figureMiddle(me, { side, sit }) {
  const view = side ? 'side' : 'front', pose = { ...dressedPose(me), ...me.shapes[side ? 'side' : 'normal'], view, sit: !!sit };
  return kept(me, `middle ${view} ${!!sit}`, NOTHING, () => -middleRow(buildCompanion(me.look.design || me.design, pose, 0)));
}
function timesOf(me) { const { cycle } = (me.look.design || me.design).body; return cycle ? cycle.variants.map((_, k) => k * cycle.every) : [0]; }
const unasked = () => false;
// How far the pictures go in the skin it wears, without clothes or a hat (how much one counts for in a mode: mode-rules.js).
export const edgesIn = (me, play, fault = unasked) => edgesOn(me, play, NOTHING, fault);
// The room it takes as the companion is dressed now, whichever way it faces: { left, right, up }, or null where that can't be told.
export function boxIn(me, play, fault = unasked, scale) {
  const edges = edgesOn(me, play, dressedPose(me).outfit, fault, scale);
  return play.scene ? edges : edges && roomOf(play, me.look.design || me.design, edges);
}

// A place as room-here.js has it: a spot it goes to (null when it's gone), and where it is now, on its feet, for whatever begins with
// standing up. Hanging under something it has no such place: what it does there it does hanging.
export function placeAt(me, spot) {
  const at = spotPoint(me, spot);
  return at && { ...at, s: spotScale(me, spot), ledge: roomIn(spot) };
}
function whereItStands(me) {
  if (!me.anchor) return { x: me.x, y: me.y, s: me.s, ledge: null };
  const { rest } = me.anchor;
  return rest === 'hang' ? null : rest === 'stand' ? placeAt(me, me.anchor) : standHere(me, placeAt);
}
// The one that plays instead of what it does by itself ('walk'), or the one with that name, if there is room for it at each of these places;
// else null, and what it does without it comes. A companion's place on a surface is chosen for its body alone, so this is asked each time
// something is chosen, and never while it plays. What somebody asked for (me.askedFor: a Show me) comes also where there is no room.
export function playHere(me, what, at = [whereItStands(me)], fault = unasked) {
  const play = isPlayName(what) ? playOf(me, what) : playNow(me, what);
  if (play?.scene) return at.every(place => place && scenes.room(me, play, place, fault, me.askedFor === what)) ? play : null;
  return !play || me.askedFor === what || hasRoom(me, play, at, fault) ? play : null;
}
// Where it goes for one with things in it that somebody asked for.
const spotToPlay = (me, play, fault = unasked) => scenes.spot(me, play, fault);
// The one for walking, where there is room at both ends of that way. (Beyond the side of the screen it is on its way out or in, and nobody
// stays there: that end isn't asked about.)
const walkHere = (me, ledge, toX, fault) => playHere(me, 'walk', [me.x, toX].filter(x => x >= 0 && x <= env.W).map(x => ({ x, y: me.y, s: me.s, ledge })), fault);
function hasRoom(me, play, at, fault) {
  const box = boxIn(me, play, fault), own = roomOf(play, me.look.design || me.design, ownEdges(me, play));
  return !!box && at.every(place => place && roomHere(box, own, place));
}
// Whether one for now and then can begin where it is. Where room is given, or windows cover it, it has to stay as it is meanwhile: it
// doesn't get up there from a chair or a wall.
function canBegin(me, name, fault) {
  const { rest } = me.anchor ?? {}, room = rest && baseOf(me.anchor).geom()?.room;
  if (rest && (room != null || unseen(me)) && !['stand', 'sit'].includes(rest)) return false;
  return !!playHere(me, name, undefined, fault);
}

// ---------- into its design ----------
// The one place that makes them moves of the companion. What is registered for a name holds no design and no picture: it
// looks for its play each time, so it's never an older one.
export function withPlays(design) {
  const own = (design.plays || []).filter(play => isSwitched(play.as)), moves = { ...design.moves };
  if (!own.length) return design;
  for (const as of SWITCHED) {
    const names = own.filter(play => play.as === as).map(play => playName(design, play));
    if (names.length) moves[as] = [...new Set([...(moves[as] || []), ...names])];
  }
  registerAbilities(Object.fromEntries(own.map(play => {
    const name = playName(design, play);
    const move = play.as === 'travel' ? {
      travel: (spot, g, from, fault) => travelIn(spot, g, name, from, fault),
      goes: (me, spot, from, fault) => travelFits(me, name, spot, from, fault),
    } : play.as === 'fight' ? {} : { idle: g => idle(g, name), room: (me, fault) => canBegin(me, name, fault) };                 // (a duel asks fightMove)
    return [name, { label: play.label, ...move }];
  })));
  return { ...design, moves };
}

// What the engine asks for, of a companion that has some.
bringPlayer({ attackIn, attackTime, boxIn, danceIn, dazedIn, edgesIn, fightMove, flying, hopHere, hopIn, loseIn, playHere, playNow, playOf, pointerHere, pointerIn, roundMs, settingsChanged, sleepIn, spotToPlay, staysClose, walkHere, walkIn, winIn });
