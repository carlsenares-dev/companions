// How somebody holds on to a window that goes too quickly for them (shake.js says when it does): they lean against the way it goes, with
// their arms out and their feet on the edge. That is a look and no move: it lies over whatever they do, only while they are drawn, so they go on with
// it, and whoever sleeps sleeps on. The whole drawing turns, and each arm at its joint.
//
//   createGrip()              one companion's hold on it: from frame to frame it follows how the window goes, everyone's a little differently
//   holdsOn(grip, dt, goes)   dt ms later: `goes`: how it goes now ({ vx, vy }, points a second), or null once it is slow again. False when nothing is left to see
//   brace(me, grip, now)      makes `me` look like that, and gives what puts it back: right after it was drawn
import { clamp, rand, animate } from './core.js';
import { cast, idleIsHeld } from './companion.js';
import { armsKind } from './arms.js';
import { RULE } from './shake.js';

const TILT = 0.3, LOW = 0.4;                                  // how far they turn, at most; whoever has no arms to hold on with leans lower
const LIFTS = 2.4;                                            // ... and never so far that one end of a wide one comes up by more than so many of its pixels
const STEEP = 0.4;                                            // from which part of the full pace up or down they are pressed down, or lifted
const FLAILS = 0.8, QUARTER = Math.PI / 2;                    // from which part of it on their arms go up and down
const UPRIGHT = 0.2;                                          // turned further than that it is in the middle of something of its own

export const createGrip = () => ({ x: 0, y: 0, hold: 0, tilt: 0, lift: 0, lag: rand(55, 110), beat: rand(0, 4) });

export function holdsOn(grip, dt, goes) {
  const nearer = 1 - Math.exp(-dt / grip.lag), to = (was, now) => was + (now - was) * nearer;
  grip.x = to(grip.x, goes ? clamp(goes.vx / RULE.hard, -1, 1) : 0);
  grip.y = to(grip.y, goes ? clamp(goes.vy / RULE.hard, -1, 1) : 0);
  grip.hold = to(grip.hold, goes ? 1 : 0);
  return !!goes || grip.hold > 0.04;
}

// How far (its pixels) a turn by `angle` around its feet would take some of its body below the line it is on.
function dips(me, angle) {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  let most = 0;
  for (const [c, r] of me.rig?.px ?? []) if (r < 0) most = Math.max(most, (sin > 0 ? c + 1 : c) * sin + (r + 1) * cos);
  return most;
}

export function brace(me, grip, now) {
  const { pose: p, rot, jump, shape } = me, { armL, armR, legs, eyes } = p, { normal, squash, stretch } = me.shapes;
  const hangs = me.anchor?.rest === 'hang', arms = armsKind(me.design.body), awake = !me.sleeping && eyes !== 'sleep', holds = grip.hold > 0.5;
  // (With its back at a wall it stays there, and one with somebody on its head, or on somebody's, keeps still for the other.)
  const rides = me.anchor?.ledge.kind === 'top' || cast.some(o => o.anchor?.ledge.host === me);
  const turns = !rides && me.anchor?.rest !== 'lean' && (hangs || (me.rotAround === 'feet' && Math.abs(rot) < UPRIGHT));
  const most = Math.min(arms === 'none' ? LOW : TILT, 2 * LIFTS / shape.bw), lean = turns ? most * grip.x : 0;
  // What is above its feet stays behind, and so does what hangs below them. It turns over the edge of a foot: none of it goes into what it is on.
  grip.tilt = hangs ? lean : -lean;
  grip.lift = (hangs ? -1 : 1) * dips(me, grip.tilt) * me.s;
  me.rot += grip.tilt; me.jump += grip.lift;
  if (holds && awake) {
    p.eyes = 'wide';
    const up = grip.y > STEEP, flails = Math.abs(grip.x) > FLAILS && !idleIsHeld() ? Math.sin(now / 65 + grip.beat) : 0;
    const out = side => (up ? 'up' : arms === 'block' ? QUARTER * (1 + 0.3 * side * flails) : side * flails > 0 ? 'reach' : 'hold');
    // (Not an arm that has something in its hand, or is in the middle of something.)
    const free = which => ['side', 'down', 'up', 'head', 'hold', 'reach'].includes(p[`arm${which}`]) && !((p.hold || p.grip) && (p.holdArm || 'R') === which);
    if (free('L')) p.armL = out(1);
    if (free('R')) p.armR = out(-1);
    if (!p.sit && !hangs && me.view === 'front' && ['stand', 'walkA', 'walkB'].includes(legs)) p.legs = 'spread';
    const stands = !hangs && me.view === 'front' && ['bw', 'bh', 'leg'].every(key => shape[key] === normal[key]);
    if (stands && up) me.shape = { ...stretch }; else if (stands && (arms === 'none' || grip.y < -STEEP)) me.shape = { ...squash };
  }
  return () => { Object.assign(me, { rot, jump, shape }); Object.assign(p, { armL, armR, legs, eyes }); };
}

// After a landing that nobody asked for: a short shake of the head.
export async function shakesHead(g, ms = 450) {
  const { me } = g;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => { const way = Math.sin(t * 6 * Math.PI); me.pose.eyes = way < 0 ? 'left' : 'right'; me.rot = 0.07 * way * (1 - t); });
  } finally { me.rot = 0; me.pose.eyes = 'center'; }
}
