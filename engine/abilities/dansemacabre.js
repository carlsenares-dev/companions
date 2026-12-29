// The midnight dance (a skeleton with the other night folk on screen: the ghost, the jack-o'-lantern,
// the zombie, the slime): it calls them over, plays its ribs, and they all dance to it, swaying, hopping on the
// beat, stepping left and right together, and one great jump at the end. Then it takes a bow, and the
// others think it was lovely.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and of the others only what
// every companion has: where it is, a jump, a turn, its eyes. danse() is the dance itself, with
// every run token (its own first), for the gallery.

import { during } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, tick, still, isCurrent, easeOut } from '../core.js';
import { cast, setShape, fits, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { note } from './bonepieces.js';
import ribtune, { strike, handsDown } from './ribtune.js';

const FRIENDS = ['ghost', 'jack-o-lantern', 'zombie', 'slime'];
const AGAIN = 4 * 60000;         // at most once in this long (ms), at normal activity
const MOST = 3;                  // how many it asks
const GAP = 21;                  // from one dancer to the next (its pixels)
const ON_ITS_WAY = 6000;         // ms it waits for a friend to get there when asked to
const BEAT = 440, BARS_LONG = 5; // ms a beat; how many bars of four they dance
const TUNE = [3, 1, 2, 1, 0, 1, 2, 3];

// Places on its surface for n dancers, one side and the other by turns, those that have room.
function places(me, n) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q) return [];
  const lo = q.x1 + 9 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, out = [];
  for (let k = 1; k <= n && out.length < n; k++) for (const side of [1, -1]) {
    const x = me.x + side * k * GAP * s;
    if (x >= lo && x <= hi && out.length < n) out.push({ ledge: base, dx: x - q.x1, rest: 'stand' });
  }
  return out;
}

// One dancer, from beat to beat: what everyone does in each bar.
function step(o, bar, f, n, x0) {
  const s = o.s, beat = n + f, hop = Math.sin(Math.PI * f), sway = Math.sin(Math.PI * beat);
  o.rotAround = 'feet';
  if (bar === 0) { o.rot = 0.1 * sway; o.jump = 0; }                                         // swaying
  else if (bar === 1) { o.rot = 0; o.jump = 2.4 * s * hop; }                                  // hopping
  else if (bar === 2) { o.x = x0 + 4 * s * Math.sin(Math.PI * beat / 2); o.jump = 1.2 * s * hop; o.rot = 0.05 * Math.cos(Math.PI * beat / 2); }   // left and right
  else if (bar === 3) { o.rot = 0.12 * sway; o.jump = 1.8 * s * hop; }                         // both
  else { o.rot = 0; o.jump = n % 4 === 3 ? 7 * s * hop : 0.8 * s * hop; }                      // and the jump
}

export async function danse(tokens) {
  const [g, ...guests] = tokens, me = g.me, s = me.s, here = () => guests.filter(isCurrent);
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  try {
    // Knock, knock, knock on its own ribs: come over!
    for (let k = 0; k < 3; k++) { await strike(g, 0, k % 2 ? 'R' : 'L', 200); }
    handsDown(me);
    const spots = places(me, guests.length);
    const sorted = here().sort((a, b) => a.me.x - b.me.x), seats = spots.slice(0, sorted.length).sort((a, b) => a.dx - b.dx);
    await Promise.allSettled(sorted.map(async (gg, i) => {
      const o = gg.me;
      o.pose.eyes = o.x < me.x ? 'right' : 'left';
      await wait(200 + i * 160, gg);
      if (seats[i] && fits(o, seats[i].ledge)) await travelTo(seats[i], gg);
      standHere(o);
      setShape(o, 'normal', 'front');
      o.pose.eyes = 'center';
    }));
    await wait(300, g);
    // The dance: it plays, everyone (it too) keeps to its beat.
    const dancers = () => [g, ...here()].filter(t => t.me.anchor && sameSurface(t.me, me));
    const all = dancers(), at = new Map(all.map(t => [t.me, t.me.x]));
    const t0 = clockNow(), total = BARS_LONG * 4;
    for (const t of all) t.me.moving = true;
    const moving = all.slice(1).map(async t => {
      for (;;) {
        await tick(t);
        const beat = (clockNow() - t0) / BEAT, n = Math.floor(beat);
        if (n >= total || !isCurrent(g)) break;
        step(t.me, Math.floor(n / 4), beat - n, n, at.get(t.me));
        t.me.pose.eyes = Math.floor(n / 4) === 3 ? 'closed' : 'center';
      }
    });
    const settled = Promise.allSettled(moving);
    for (let n = 0; n < total; n++) {
      const end = t0 + (n + 1) * BEAT, bar = Math.floor(n / 4);
      me.pose.variant = bar % 2 ? 'sing' : null;
      const body = (async () => { while (clockNow() < end) { await tick(g); const beat = (clockNow() - t0) / BEAT; if (beat < total) step(me, bar, Math.min(1, beat - n), n, at.get(me)); } })();
      body.catch(() => {});
      await strike(g, TUNE[n % TUNE.length], n % 2 ? 'R' : 'L', BEAT * 0.8);
      if (n % 4 === 2) {
        const guestsNow = all.slice(1).filter(isCurrent), o = guestsNow[bar % Math.max(1, guestsNow.length)];
        if (o) note(me, bar, o.me.x, o.me.y - 18 * s);
      }
      await body;
    }
    await settled;
    still(g);
    for (const t of all) if (isCurrent(t)) Object.assign(t.me, { rot: 0, jump: 0, moving: false });
    // A bow; they loved it.
    handsDown(me);
    for (let k = 0; k < 4; k++) note(me, k, me.x + (k - 1.5) * 6 * s, me.y - 19 * s);
    const cheer = Promise.allSettled(here().map(async (gg, i) => {
      const o = gg.me;
      o.pose.eyes = o.x < me.x ? 'right' : 'left';
      await wait(i * 180, gg);
      fx.heart(o.x, (o.bbox?.t ?? o.y - 14 * o.s) - 2 * o.s, o.s);
      await happyHop(gg, 2);
    }));
    me.rotAround = 'feet';
    await animate(280, g, t => { me.pose.armR = -0.8 * easeOut(t); me.pose.armsFront = true; });
    pulse(me, 'squash');
    await say(g, 'Thank you!', 900);
    await cheer;
  } finally {
    handsDown(me);
    for (const t of tokens) {
      const o = t.me;
      if (t !== g && !isCurrent(t)) continue;
      Object.assign(o, { rot: 0, jump: 0, moving: false });
    }
  }
}

// Starts script with friends of its own (ids) that are on screen and free: the nearest `most` of them
// together, or else whichever one may come (in a Show me only the one it was asked to do it with).
// Asked to, it keeps trying for a few seconds, for one still on its way (a visitor walking in).
// True when it has started. (Dollop finds who it has something for this way too: lostfound.js.)
export async function gather(g, ids, most, script) {
  const me = g.me, away = o => Math.hypot(o.x - me.x, o.y - me.y), t0 = clockNow();
  for (;;) {
    const friends = me.anchor ? cast.filter(o => ids.includes(o.design.id) && free(me, o)).sort((a, b) => away(a) - away(b)) : [];
    if ([friends.slice(0, most), ...friends.map(o => [o])].some(them => hooks.playWith?.(me, them, script))) return true;
    const coming = !me.idle && cast.some(o => o !== me && ids.includes(o.design.id));
    if (!hooks.playWith || !coming || clockNow() - t0 > ON_ITS_WAY) return false;
    await tick(g);
  }
}

export default {
  label: 'Night dance',
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  partners: FRIENDS,
  async idle(g) {
    const me = g.me;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.danseAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && await gather(g, FRIENDS, MOST, danse)) { me.danseAt = clockNow(); return; }   // together from here
    await during(g, 'ribtune', () => ribtune.idle(g));
  },
};
