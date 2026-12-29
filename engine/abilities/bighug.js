// A big hug with all its arms (an octopus has eight to give). Now and then it goes over to a friend
// standing about, right up close, and wraps tentacle after tentacle round them, curling at the
// tips; it squeezes twice, hearts float up, they both shut their eyes, and it lets go and they hop
// for joy. With nobody about, it gives itself a hug instead.
//
// Playing with the others needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, its box, walking, a pose, hopping); hug() is the meeting itself.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, lerp } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { tentacleProp, rootOf, reachOut, pullBack } from './tentacle.js';

const AGAIN = 3 * 60000;         // on its own, at most one hug in this long (ms), at normal activity
// Where its tentacles wrap round the one it hugs: shares of its box across (from the near side) and
// down, and how much each one bends.
const WRAPS = [[0.55, 0.3, 0.35], [0.85, 0.5, 0.25], [0.7, 0.7, 0.3], [0.45, 0.88, 0.2], [0.95, 0.75, 0.15]];

// Tentacles out of its side `dir`, wrapping round `o` (o's box, read live), one after another.
async function wrapRound(g, o, dir) {
  const me = g.me, arms = [];
  for (const [across, down, bend] of WRAPS) {
    const at = () => {
      const b = o.bbox || { l: o.x - 6 * o.s, r: o.x + 6 * o.s, t: o.y - 14 * o.s, b: o.y };
      return { x: dir > 0 ? lerp(b.l, b.r, across) : lerp(b.r, b.l, across), y: lerp(b.t, b.b, down) };
    };
    const arm = tentacleProp(me, { from: () => rootOf(me, dir), to: at, bend: -dir * bend, front: true });
    arms.push(arm);
    await reachOut(g, arm, 160);
    arm.curl = 1.2;
  }
  return arms;
}

// gH's octopus hugs gF's companion: right up beside it, all its arms round it, two squeezes, hearts.
export async function hug(gH, gF) {
  const H = gH.me, F = gF.me, s = H.s;
  const gap = Math.ceil((H.shapes.normal.bw + F.shapes.normal.bw) / 2 + 3);
  if (!(await comeBeside(gH, gF, gap)) && !(await comeBeside(gF, gH, gap))) return;   // it goes over, or calls them over
  const dir = Math.sign(F.x - H.x) || 1;
  H.pose.eyes = dir > 0 ? 'right' : 'left';
  F.pose.eyes = dir > 0 ? 'left' : 'right';
  let arms = [];
  try {
    arms = await wrapRound(gH, F, dir);
    // Squeeze, squeeze: both shut their eyes, and hearts float up.
    H.pose.eyes = 'closed'; F.pose.eyes = 'closed';
    for (let k = 0; k < 2; k++) {
      pulse(H, 'squash'); pulse(F, 'squash');
      fx.heart((H.x + F.x) / 2 + rand(-3, 3) * s, Math.min(H.y, F.y) - (H.shapes.normal.bh + 2) * s, s);
      await wait(520, gH);
    }
    fx.heart(F.x, F.y - (F.shapes.normal.bh + 4) * F.s, F.s);
    await wait(500, gH);
    // It lets go, one arm after another.
    for (const arm of [...arms].reverse()) await pullBack(gH, arm, 110);
    arms = [];
    H.pose.eyes = 'center'; F.pose.eyes = 'center';
    await Promise.all([happyHop(gH, 1), happyHop(gF, 1)]);
  } finally {
    for (const arm of arms) props.delete(arm);
    H.pose.eyes = 'center'; F.pose.eyes = 'center';
  }
}

// Nobody about: it wraps two arms round its middle, under its face, a long happy squeeze.
async function selfHug(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  const arms = [];
  try {
    for (const dir of [-1, 1]) {
      const at = () => ({ x: me.x - dir * 3 * s, y: me.y - (dir < 0 ? 3 : 4) * s });
      const arm = tentacleProp(me, { from: () => rootOf(me, dir), to: at, bend: -dir * 0.3, front: true });   // (bulging down, clear of its mouth)
      arms.push(arm);
      await reachOut(g, arm, 180);
      arm.curl = 1;
    }
    p.eyes = 'closed';
    pulse(me, 'squash');
    for (let k = 0; k < 2; k++) { fx.heart(me.x + rand(-4, 4) * s, me.y - (me.shapes.normal.bh + 2) * s, s); await wait(600, g); }
    for (const arm of [...arms].reverse()) await pullBack(g, arm, 120);
    p.eyes = 'center';
  } finally {
    for (const arm of arms) props.delete(arm);
    p.eyes = 'center';
  }
}

export default {
  label: 'Big hug',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, now = clockNow();
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.hugAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o)) : [];
    if (friends.length) {
      const friend = pick(friends);
      if (canMeet(me, friend, Math.ceil((me.shapes.normal.bw + friend.shapes.normal.bw) / 2) + 3) && hooks.playWith?.(me, [friend], ([gH, gF]) => hug(gH, gF))) { me.hugAt = now; return; }   // together from here
    }
    await selfHug(g);
  },
};
