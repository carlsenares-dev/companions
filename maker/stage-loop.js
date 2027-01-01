// How the live preview plays one of a design's own animations ("plays": engine/play-pictures.js) over and over, on the
// floor. stage-show.js says which one and when it's over. Every round is what the engine makes of it on the screen
// (engine/plays.js), with nothing played beside it:
//   now and then  one turn, its `times` counted, then a rest. One with things in it (engine/scenes.js) always begins at the same place, in
//                 the middle of all it takes. It rests where it ended, and then goes back there
//   walking       along the floor, at its end it turns and comes back
//   flying        the companion's own way through the air, the first on which it's seen from the view of its pictures
//                 (ways-seen.js). Some are seen from the front only straight up and down, so there it goes up and down. Many
//                 flights are shorter than a round: each goes on in the pictures where the last one ended, so all of them
//                 come by. (In the app every trip begins with the first.)
//   sleeping      it falls asleep once, and stays so
//   dancing       to the beat of a party, one move after the other, each a bar or a whole round. (There a ready one comes between two)
//   a bug         a fresh one each time, and it stands where there is room for that. The bug hurries, and nobody hops for joy
//                 afterwards, or there would be hardly anything to see of the pictures
//
//   goRound(g, play, at)  → goes on until its run ends (g), or gives a word for why it can't: 'room' or 'unseen' (its own
//                           way of flying hardly ever shows that view, or never)
//
//   lookOn(c, play)       the look of the picture of it that the companion shows now, or null
//
//   at      what holds from one design to the next, kept by stage-show.js: { way } is the end of the floor it goes to
//           (1 right, -1 left). And of this design: seen (whether a picture of it was on the stage), and what went before:
//   at.from { x, y, view, face }: where the design before this one was with the same animation, or null. Then the next round
//           begins there, turned as it is, awake or asleep as it was, and with a picture at once
//   at.over the rows there are above its head on the floor
//   at.room of one with things in it: how much it takes (roomsOf in stage-world.js)
//   at.turn of one with things in it: { began, ms }, when the turn that is on began, or would have from its beginning, and how long its round
//           is. With the next design it goes on from there, if a round of that is as long. paused: when a skin put it to rest
//   at.up   whether it flies straight up and down, for the view and the way in at.flies
//   at.flew how far into a round the last flight ended, in ms
//   at.bug  how the last bug looked: with the next design it's the same one
//
// The first round can begin at another picture than the first: the companion's playFrom (engine/plays.js), set by
// stage-show.js for one that somebody just changed. That one has room to be seen: so near an end of its way that it would
// hardly show, the companion goes the other way. (Straight up and down it's seen well enough wherever it begins.)
import { ability } from '../engine/abilities.js';
import { attackOf, sleep } from '../engine/acts.js';
import { clockNow, frame } from '../engine/clock.js';
import { arrive, marginOn, setShape, snapShape } from '../engine/companion.js';
import { Cancelled, clamp, env, isCurrent, tick, wait, stoppable } from '../engine/core.js';
import { clear, star } from '../engine/particles.js';
import { pestAppears, spawnPest } from '../engine/pestkinds.js';
import { edgesOf, mirrors, playName, plays, roundMs, startOf } from '../engine/play-pictures.js';
import { boxIn, danceIn, playHere } from '../engine/plays.js';
import { isSwitched } from '../engine/play-moments.js';
import { playsFor } from '../engine/plays-here.js';
import { BPM } from '../engine/together.js';
import { fallDown, travelTo, walkOn } from '../engine/travel.js';
import { airSpot } from '../engine/wander.js';
import { discoverLedges, FLOOR } from '../engine/world.js';
import { ownWays, rowsFor } from './stage-world.js';
import { goesUpright, wayFor } from './ways-seen.js';

// Between two turns of one for now and then. (As long as the small moving pictures of the editor rest: films.js. It's long
// enough to tell where a round ends, and short enough to wait for the next.)
export const REST = 700;
const BUG = 30, HURRY = 0.25;                                  // of its pixels beside it: what a bug needs to turn up (spawnPest). And how much of the usual time it takes for that here
const HIGH = [4, 22], CLEAR = 4, SWAYS = 4;                     // how far up those go, in its pixels, what stays free above it, and how far from the ends they are up there: some sway
const SWINGS = { beeline: 6 };                                 // the ways that swing that far past where they begin and end, in its pixels
const STEP = 8;                                                // so little aside, in its pixels, isn't flown: it drifts there, seen from the front (SHORT in waft.js and starfloat.js)
const SEEN = 4, SHARE = 0.25;                                  // the room there is ahead for a picture to begin with: so many of its pixels of a walk, or that much of the way there and back
const LOOKS = 1500, ENOUGH = 0.25;                             // ms a flight gets to show a picture, and how much of it has to show them, before it's tried the other way

export async function goRound(g, play, at) {
  const c = g.me, { from } = at;
  at.from = null;
  at.way ??= c.x < middle() ? 1 : -1;
  Object.assign(at, { tried: false, enough: false, flown: [], flew: 0 });
  // A skin the scene cannot play in has no room measured for it. Keep its place in the round until it can play again.
  if (play.scene && !plays(c, play)) {
    if (at.turn) at.turn.paused ??= clockNow();
  } else if (from) takeUp(c, play.scene ? { ...from, x: beginning(c, at) } : from, play, at);
  if (play.as !== 'fly' && c.anchor?.ledge !== FLOOR) await fallDown(g);
  // (It is asked for here: it plays, and never what the engine would have in its place where there is too little room.)
  const asked = isSwitched(play.as) ? playName(c.design, play) : play.as;
  try {
    for (let first = true; ; first = false) {
      // In a skin it rests in there is nothing to play, for as long as that is worn.
      for (; !plays(c, play); await tick(g)) if (!c.anchor) await fallDown(g);
      if (!from && first && !play.scene) await comesIn(g, play);
      c.askedFor = asked;
      const why = await ROUND[play.as](g, play, at, !!from && first);
      if (why) return why;
    }
  } finally { if (c.askedFor === asked) c.askedFor = null; }
}

// What its playFrom is for that picture, or undefined where the animation has none like that. One with things in it is told by a row and a step
// of that, { row, step }, both from 0, and begins at the time when that step does.
export function beginsWith({ steps, scene }, picture) {
  const isOf = (n, all) => Number.isInteger(n) && n >= 0 && n < all.length;
  if (!scene) return isOf(picture, steps) ? picture : undefined;
  const row = isOf(picture?.row, scene.rows) && scene.rows[picture.row];
  return row && isOf(picture.step, row.steps) ? { ms: row.steps.slice(0, picture.step).reduce((ms, step) => ms + step.ms, 0) } : undefined;
}

// (In the air a look that its way of flying has itself goes before the pictures: artBody in rig.js.)
export function lookOn({ pose, view }, { id }) {
  const look = pose.variant || pose.form || pose.fly?.(clockNow(), view);
  return look?.startsWith(`${id}-`) ? look : null;
}

// ---------- where it is ----------
const middle = () => { const { x1, x2 } = FLOOR.geom(); return (x1 + x2) / 2; };
// From where to where its middle can go on the floor, with this animation of it all in the picture.
export function ends(c, play) {
  const geo = FLOOR.geom(), { left, right } = boxIn(c, play) ?? { left: 0, right: 0 };
  const half = Math.min(Math.max(marginOn(c, geo, c.s), left * c.s, right * c.s), (geo.x2 - geo.x1) / 2);
  return [geo.x1 + half, geo.x2 - half];
}
const onFloor = x => ({ ledge: FLOOR, dx: x - FLOOR.geom().x1, rest: 'stand' });
// Where one with things in it begins: so that all it takes is in the middle of the frame.
const beginning = ({ s }, { room: { left, right } }) => Math.floor((env.W - (left + right) * s) / 2) + left * s;
// From an end of the floor to where there is room for it, as it gets about without it. (One that flies or plays with the pointer finds its
// own place.)
async function comesIn(g, play) {
  const c = g.me, x = clamp(c.x, ...ends(c, play));
  if (['fly', 'pointer'].includes(play.as) || Math.abs(x - c.x) < 1) return;
  await travelTo(onFloor(x), g);
}
// Where the one before it was, turned the same way. (In the air no higher than a flight can begin: each new design begins one
// of its own, and those would go up and up.)
function takeUp(c, { x, y, view, face }, play, at) {
  const ground = FLOOR.geom().y, to = play.scene ? x : clamp(x, ...ends(c, play));
  if (ground - y > 2 && !play.scene) Object.assign(c, { x: to, y: play.as === 'fly' ? Math.max(y, ground - Math.max(0, highest(c, play, at)) * c.s) : y, anchor: null });
  else arrive(c, onFloor(to));
  turned(c, view, face);
}
// Turned that way at once. (The engine takes a while for it, in its usual look.)
function turned(c, view, face) { setShape(c, view === 'side' ? 'side' : 'normal', view, face); snapShape(c); }
// Whether it begins at a picture that is to be seen now, and there is less than that ahead of it.
const tooNear = (c, ahead, needs) => c.playFrom !== undefined && ahead < needs;
// The way it flies here, the first on which these pictures can be seen. (If there is none it's tried all the same.)
function wayOf(c, play) { const ways = ownWays(c); return wayFor(ways, play.view, !!c.design.body.side) ?? ways[0]; }
// How many rows above the floor a flight can begin or turn back. Straight up and down hardly goes higher than its ends; the
// others need what the way takes.
function highest(c, play, at) {
  const way = wayOf(c, play);
  if (at.flies !== play.view + way) Object.assign(at, { flies: play.view + way, up: goesUpright(way, play.view) });
  return at.up ? Math.min(HIGH[1], at.over - CLEAR) : at.over - rowsFor(c, way);
}
// How much of a round picture i takes.
const partOf = (play, i) => (i === undefined ? 0 : play.steps[i][1] / roundMs(play));
// What comes before its first frame takes no time: it doesn't yawn again, or turn where it's turned already.
function atOnce(g) { g.tempo = 0; frame(() => { delete g.tempo; }); }

// The bug is there already, where this one hits it from, and it looks there. (Else it comes that far by itself: attackIn in
// engine/plays.js.)
function meets(c, play, bug) {
  const design = c.look.design || c.design, dir = Math.sign(bug.x - c.x) || 1, { left, right } = edgesOf(play, design);
  turned(c, play.view, dir);
  Object.assign(bug, { x: c.x + dir * ((dir > 0 || mirrors(play, design) ? right : left) + 1) * c.s, ledge: null });
  delete bug.rise;
}

// ---------- one round ----------
const ROUND = {
  async hop(g, play, at) {
    const c = g.me, [left, right] = ends(c, play);
    if (right - left < c.s) return 'room';
    if (Math.abs(c.x - (at.way > 0 ? right : left)) < c.s) at.way *= -1;
    const goal = clamp(c.x + at.way * 24 * c.s, left, right);
    await travelTo(onFloor(goal), g, 'hop', true);
    at.way *= -1;
    await wait(REST, g);
  },

  async travel(g, play, at) {
    const c = g.me, name = playName(c.design, play), [left, right] = ends(c, play);
    const floor = c.anchor?.ledge === FLOOR;
    if (floor) at.way = c.x < middle() ? 1 : -1;
    const shelf = floor && discoverLedges().find(one => one.id === (at.way > 0 ? 'shelf:right' : 'shelf:left'));
    const geo = shelf && shelf.geom();
    const spot = geo ? { ledge: shelf, dx: (geo.x2 - geo.x1) / 2, rest: 'stand' } : onFloor(at.way > 0 ? right : left);
    if (!ability(name)?.goes(c, spot)) return 'room';
    await travelTo(spot, g, name);
    at.way *= -1;
    await wait(REST / 2, g);
  },

  async pointer(g, play) {
    await playsFor(g.me.design).pointerIn(play, g, { shown: true });
    await wait(REST, g);
  },

  async fight(g, play) {
    // One whole round, including the way back. Show me brings the opponent in the list of moves.
    await playsFor(g.me.design).loseIn(play, g, g.me.face);
    await wait(REST, g);
  },

  async win(g, play) {
    await playsFor(g.me.design).winIn(play, g, g.me.face);
    await wait(REST, g);
  },

  async lose(g, play) {
    const c = g.me, picture = playsFor(c.design).dazedIn(play, c, c.face);
    if (!picture) return 'unseen';
    const start = clockNow(), duration = roundMs(play) + REST;
    try {
      let n = 0;
      while (picture() && clockNow() - start < duration) {
        if (clockNow() - start >= n * 80) {
          const angle = n++ * 1.1, wide = clamp(c.shape.bw / 2, 4, 8);
          star(c.x + Math.cos(angle) * wide * c.s, c.y - (c.shape.bh + c.shape.leg + 3 - Math.sin(angle) * 1.5) * c.s, 260);
        }
        await tick(g);
      }
    } finally { picture.end(); clear(); }
    await wait(REST, g);
  },

  async idle(g, play, at, goesOn) {
    if (play.scene) return withThings(g, play, at, goesOn);
    await ability(playName(g.me.design, play)).idle(g);
    await wait(REST, g);
  },

  // (Each has a beat of its own, which begins with its first picture. It may have to turn before that, and one that begins at a later
  // picture is over in the middle of a bar.)
  async dance(g, play) {
    const c = g.me, its = danceIn(play), ms = 60000 / BPM / (c.design.moves?.danceTempo ?? 1);
    let from = 0;
    const beat = () => { if (!lookOn(c, play)) from = clockNow(); const at = (clockNow() - from) / ms, n = Math.floor(at); return { n, f: at - n, ms }; };
    try { while (its.frame(c, beat())) await tick(g); } finally { its.cutShort(c); }
  },

  async walk(g, play, at, goesOn) {
    const c = g.me, [left, right] = ends(c, play), needs = Math.min((right - left) * SHARE, Math.max(SEEN, play.stride * partOf(play, c.playFrom)) * c.s);
    if (right - left < c.s) return 'room';
    const there = () => (at.way > 0 ? right : left), ahead = Math.abs(there() - c.x);
    if (ahead < 1 || tooNear(c, ahead, needs)) at.way = -at.way;
    if (goesOn) turned(c, play.view, at.way);
    Object.assign(c, { moving: true, dest: onFloor(there()), anchor: null });
    if (await walkOn(FLOOR, there(), g, { stayTurned: true })) at.way = -at.way;
  },

  async sleep(g, play, at, goesOn) {
    if (goesOn) atOnce(g);
    await sleep(g, () => false, { minMs: 0, bed: false });
  },

  async attack(g, play, at, goesOn) {
    const c = g.me, [left, right] = ends(c, play), { x1, x2 } = FLOOR.geom(), room = (BUG + 0.5) * c.s;
    if (c.x >= x2 - BUG * c.s && c.x <= x1 + BUG * c.s) {
      const near = [x2 - room, x1 + room].filter(x => x >= left && x <= right).sort((a, b) => Math.abs(a - c.x) - Math.abs(b - c.x))[0];
      if (near === undefined) return 'room';
      await travelTo(onFloor(near), g);
    }
    if (!goesOn) await tick(g);                                // (a round that is over by now puts out no more bugs)
    const bug = spawnPest(g, c.anchor, 'bug');
    // Someone changes its pictures and wants to see them, stroke after stroke: it's the same bug, there already.
    if (goesOn) { clear(); meets(c, play, Object.assign(bug, at.bug)); }
    const { look, seed, colors } = bug;
    at.bug = { look, seed, colors };
    if (!goesOn) {
      g.tempo = HURRY;
      await pestAppears(g, bug);
      delete g.tempo;
    }
    await attackOf(c)(g, bug);
    c.pose.eyes = 'center';
  },

  async fly(g, play, at, goesOn) {
    const c = g.me, way = wayOf(c, play), ground = FLOOR.geom().y, [x1, x2] = ends(c, play), past = (SWINGS[way] ?? 0) * c.s, left = x1 + past, right = x2 - past;
    if (!way) return 'unseen';
    const high = highest(c, play, at);
    if (high < (at.up ? HIGH[0] : 0) || (!at.up && right - left < c.s)) return 'room';
    // One that is nearer to an end than it can begin there goes that little way first. The pictures begin with that already.
    const begin = clamp(c.x, left, right), first = !at.up && Math.abs(begin - c.x) > c.s / 2;
    // The last step can't be seen from the side. (Never more than half of the way: from there it's no nearer to the other end.)
    const there = () => (at.way > 0 ? right : left), ahead = Math.abs(there() - c.x), step = play.view === 'side' ? Math.min(STEP * c.s, (right - left) / 2) : 1;
    if (first) at.way = Math.sign(begin - c.x); else if (!at.up && (ahead <= step || tooNear(c, ahead, (right - left) * SHARE))) at.way = -at.way;
    const over = clamp(c.x, Math.min(x1 + SWAYS * c.s, (x1 + x2) / 2), Math.max(x2 - SWAYS * c.s, (x1 + x2) / 2));
    const spot = first ? onFloor(begin) : !at.up ? onFloor(there()) : ground - c.y > 2 ? onFloor(over) : airSpot(c, over, ground - high * c.s);
    if (goesOn) { atOnce(g); if (!at.up) turned(c, c.view, at.way); }
    c.playFrom ??= { ms: at.flew };
    const from = c.playFrom.ms ?? startOf(play, c.playFrom), until = clockNow() + LOOKS, shown = watch(c, play);
    try { await travelTo(spot, stoppable(g, () => !at.seen && clockNow() > until), way); } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
      c.anchor = null;
    } finally {
      const { on, all, ms } = shown();
      if (!first) at.flown.push([on, all]);
      at.flew = (from + ms) % roundMs(play);
    }
    if (first) return;
    if (!at.up) at.way = -at.way;
    if (at.enough || !plays(c, play)) return;
    // Whether its pictures can be seen this way. Straight up and down that takes both: down one can look otherwise than up.
    if (at.seen && at.flown.length < (at.up ? 2 : 1)) return;
    const [on, all] = at.flown.reduce(([on, all], one) => [on + one[0], all + one[1]], [0, 0]);
    if (on >= all * ENOUGH) { at.enough = true; return; }
    if (at.tried) return 'unseen';
    Object.assign(at, { tried: true, up: !at.up, flown: [] });
  },
};

// One turn of an animation with things in it. (During the rest of the one before there is nothing to go on with.)
async function withThings(g, play, at, goesOn) {
  const c = g.me, name = playName(c.design, play), x = beginning(c, at), all = play.ms * play.times;
  if (c.anchor?.ledge !== FLOOR || Math.abs(c.x - x) >= 1) await travelTo(onFloor(x), g);
  if (!playHere(c, name)) return 'room';
  const passed = goesOn && at.turn?.ms === play.ms ? (at.turn.paused ?? clockNow()) - at.turn.began : all;
  if (passed < all) c.playFrom ??= { ms: passed };
  const from = c.playFrom;
  at.turn = { began: clockNow() - (from?.ms ?? 0), ms: play.ms };
  // (Cut short, it can have been told already where the next one is to begin.)
  try { await ability(name).idle(g); } finally { if (c.playFrom === from) c.playFrom = undefined; }
  await wait(REST, g);
}

// Counts the frames of a flight from now on, and those of them that show it in a picture: shown() ends that and gives
// { on: with one, all, ms: how long the pictures went on until the last that was seen }.
function watch(c, play) {
  let on = 0, all = 0, ms = 0, began = null, going = true;
  const look = () => {
    if (!going) return;
    all++;
    if (c.pose.fly) began ??= clockNow();
    if (lookOn(c, play)) { on++; ms = clockNow() - began; }
    frame(look);
  };
  frame(look);
  return () => { going = false; return { on, all, ms }; };
}
