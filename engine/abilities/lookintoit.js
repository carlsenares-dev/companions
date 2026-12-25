// Looking into it for too long (Lull): one or two friends come over to watch the wax. Up it goes, and all eyes
// go up. Down it comes, and all eyes go down. Up. Down. Slower. One after the other they fall asleep where they
// stand. Lull turns down its light for them, and looks at its own wax, up and down, and that's that. Until a
// bubble pops, and everybody wakes with a start and has not been asleep.
//
// With nobody about it only gets itself. The friends need the host's hooks.playWith (runtime/index.js), and only
// what every companion has (walking, its eyes). watching() is the scene with every run token, its own first.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, still } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { takeWax, giveBack, drifting, glassPoint, waxColor, lightDown, lightUp } from './waxwork.js';
import { MID } from './waxblobs.js';

const AGAIN = 4 * 60000;         // friends at most once in this long (ms), at normal activity
const NEAR = 140;                // how far they come for it (its pixels)

// Where one stands to watch, `side` of it, or null when there's no room there.
function seatBeside(me, F, side) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || q.at) return null;
  const x = me.x + side * ((me.shapes.normal.bw + F.shapes.normal.bw * F.s / s) / 2 + 4) * s, edge = Math.max(9, F.shapes.normal.bw / 2 + 2) * s;
  return x >= q.x1 + edge && x <= (base === FLOOR ? castleLeft() : q.x2) - edge ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}

export async function watching([g, ...friends]) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const here = () => friends.filter(isCurrent), look = eyes => { for (const o of here()) o.me.pose.eyes = eyes; };
  let q = null, dark = null;
  try {
    // Over they come, one to each side.
    const sides = friends.map((o, i) => (i ? -1 : 1) * (Math.sign(friends[0].me.x - me.x) || 1));
    await Promise.allSettled(here().map(async (gF, i) => {
      const spot = seatBeside(me, gF.me, sides[friends.indexOf(gF)]);
      if (!spot) return;
      await wait(i * 350, gF);
      await travelTo(spot, gF, 'walk');
      setShape(gF.me, 'side', 'side', Math.sign(me.x - gF.me.x) || 1);
    }));
    still(g);
    q = takeWax(g, { ms: 330 });
    // Its face goes up and down, slower each time.
    let up = false;
    q.aim = (b, i) => (i === 0 ? { ...b, x: MID, y: up ? 8 : 12.2, r: 3.4, w: 1.15 } : i > 1 ? { ...b, y: (up ? 4.4 : 14.4) + (i - 3) * 1.2 } : b);
    dark = lightDown(me);
    p.eyes = 'center'; q.mouth = 'smile';
    const nodding = friends.length ? 6 : 5, gone = new Set();
    const sleepy = gF => { gone.add(gF); const o = gF.me; o.pose.eyes = 'closed'; o.pose.breath = true; if (o.bbox) fx.zed(o.x, o.bbox.t - o.s, o.s); };
    for (let k = 0; k < nodding; k++) {
      up = !up; q.ms = 300 + 90 * k;
      const eyes = up ? 'up' : 'down';
      if (!friends.length) p.eyes = eyes;
      await wait(240, g);
      for (const gF of here()) if (!gone.has(gF)) gF.me.pose.eyes = eyes;
      await wait(650 + 110 * k, g);
      if (friends.length && k >= nodding - 1 - friends.length + 1) { const next = here().find(o => !gone.has(o)); if (next) sleepy(next); }
    }
    for (const gF of here()) if (!gone.has(gF)) sleepy(gF);
    // Shh. It turns its light down for them.
    if (friends.length) { q.mouth = 'oh'; p.eyes = 'left'; await wait(400, g); p.eyes = 'right'; await wait(400, g); p.eyes = 'center'; q.mouth = 'smile'; }
    await animate(900, g, t => { dark.level = 0.6 * t; });
    if (friends.length) for (const eyes of ['up', 'down']) { up = eyes === 'up'; p.eyes = eyes; await wait(900, g); }
    p.eyes = 'closed'; q.mouth = 'oh'; q.ms = 800;
    q.aim = (b, i) => (i === 0 ? { x: MID, y: 12.6, r: 3.2, w: 1.35 } : b);
    for (let k = 0; k < 3; k++) {
      const all = [me, ...here().map(o => o.me)], o = all[k % all.length];
      if (o.bbox) fx.zed(o.x + 3 * o.s, o.bbox.t, o.s);
      await wait(750, g);
    }
    // Plop.
    const at = glassPoint(me, MID, 0);
    fx.burst(at.x, at.y, s, [waxColor(me, 'L'), waxColor(me, 'W'), '#FFFFFF'], 9, 11, 22, 420);
    dark.level = 0; q.ms = 80; q.push = { x: 0, y: -1.6 };
    p.eyes = 'wide'; look('wide');
    for (const o of here()) { o.me.pose.breath = false; pulse(o.me, o.me.view === 'side' ? 'sideSquash' : 'stretch'); }
    await wait(500, g);
    q.push = { x: 0, y: 0 };
    // Nobody was asleep.
    for (const [mine, theirs, ms] of [['center', 'center', 350], ['left', 'up', 550], ['right', 'up', 550]]) { p.eyes = mine; look(theirs); await wait(ms, g); }
    look('center'); p.eyes = 'center';
    await drifting(g, q, 700);
  } finally {
    if (dark) lightUp(me, dark);
    if (q) giveBack(q);
    if (isCurrent(g)) p.eyes = 'center';
    for (const gF of here()) { Object.assign(gF.me.pose, { eyes: 'center', breath: false }); setShape(gF.me, 'normal', 'front'); }
  }
}

export default {
  label: 'Everyone looks into it and gets sleepy',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever some are about.
    const due = !me.idle || clockNow() - (me.watchedAt ?? -Infinity) > AGAIN * gatherings().wait, friends = [];
    if (due && chance(me.idle ? 0.6 : 1)) {
      const near = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x));
      const first = near.find(o => seatBeside(me, o, Math.sign(o.x - me.x) || 1)), side = first ? Math.sign(first.x - me.x) || 1 : 0;
      if (first) friends.push(first);
      const second = first && near.find(o => o !== first && Math.sign(o.x - me.x) === -side && seatBeside(me, o, -side));
      if (second) friends.push(second);
    }
    if (friends.length && hooks.playWith?.(me, friends, watching)) { me.watchedAt = clockNow(); return; }      // together from here
    await watching([g]);
  },
};
