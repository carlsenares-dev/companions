// Where is Pip? (Matryoshka) The big one has shut its eyes for a moment, its lid goes up a crack, and out slips
// Pip, the smallest of its dolls, and up onto the head of a friend who stands there, as still as a hat. "Pip?"
// It looks left, it looks right, it looks inside. The friend is asked, and looks up, and that gives it away. Back
// goes Pip in one long jump. With nobody about Pip stands on its own head, and it looks everywhere but there,
// until it jumps for sheer worry and something lands on it.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes,
// where its top is). lookingFor() is the scene with both run tokens, its own first.

import { clockNow } from '../clock.js';
import { may, wait, animate, chance, isCurrent, still, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { dollsOf, score, PIP } from './dolls.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)

// The way it looks for Pip at home: left, right, and inside, where the next one doesn't know either.
async function lookRound(g, set, first, second) {
  const [big, one] = set.list;
  for (const eyes of [first, second]) { big.eyes = eyes; await wait(430, g); }
  big.eyes = 'down';
  one.eyes = 'up';
  await score(g, [set.lidUp(0, 0, 9, 260)]);
  await wait(320, g);
  for (const eyes of ['left', 'right', 'left']) { one.eyes = eyes; await wait(150, g); }
  one.eyes = 'up'; await wait(260, g);
  await score(g, [set.lidDown(0, 0, 170)]);
}
// Out of it, quietly: a crack, and Pip is through.
const slipOut = async (g, set, x, y, more) => {
  const pip = set.list[PIP];
  Object.assign(pip, { home: false, behind: 0, x: 0, y: -4, eyes: 'center' });
  await score(g, [set.lidUp(0, 0, 8, 260)]);
  await wait(160, g);
  await score(g, [set.leap(PIP, 0, x, y, more), set.lidDown(0, 300, 260)]);
};

export async function lookingFor([g, gF]) {
  const me = g.me, s = me.s, F = gF?.me;
  standHere(me);
  if (!me.anchor) return;
  let set = null;
  try {
    const side = F ? Math.sign(F.x - me.x) || 1 : 1;
    if (F) {
      const spot = beside(F, -side, me);
      if (spot) await travelTo(spot, g, 'walk');
      if (!sameSurface(me, F)) return;
      setShape(F, 'normal', 'front');
    }
    still(g);
    setShape(me, 'normal', 'front');
    me.pose.eyes = 'closed';
    await wait(500, g);
    set = dollsOf(me);
    const [big, , , pip] = set.list, dir = F ? Math.sign(F.x - me.x) || 1 : 1, to = dir > 0 ? 'right' : 'left', away = dir > 0 ? 'left' : 'right';
    big.eyes = 'closed';
    if (F) {
      // The top of the friend's head, from here.
      const top = () => ({ x: (F.x - me.x) / s, y: ((F.bbox?.t ?? F.y - 12 * s) - me.y) / s });
      const up = top();
      await slipOut(g, set, up.x, up.y, { high: 7, ms: 620, spin: dir * Math.PI * 2 });
      pip.rot = 0;
      let on = true;
      const hold = ms => animate(ms, g, () => { if (on) { const q = top(); pip.x = q.x; pip.y = q.y; } });
      F.pose.eyes = 'up'; F.pose.breath = false;
      pulse(F, 'squash');
      await hold(500);
      big.eyes = 'center'; F.pose.eyes = 'center';
      await hold(300);
      // (The friend holds as still as it can.)
      await Promise.all([say(g, 'Pip?', 900), hold(900)]);
      await Promise.all([lookRound(g, set, away, to), hold(2900)]);
      big.eyes = 'wide'; await hold(350);
      big.eyes = to;
      await Promise.all([say(g, 'Pip?', 900), hold(900)]);
      F.pose.eyes = 'up'; await hold(700);
      F.pose.eyes = dir > 0 ? 'left' : 'right'; await hold(450);
      big.eyes = 'wide'; pip.eyes = away;
      await hold(500);
      on = false;
      await score(g, [set.lidUp(0, 0, 15), set.into(PIP, 0, 140, { high: 12, ms: 620 }), set.lidDown(0, 780, 180)]);
      Object.assign(pip, { home: true, behind: null, x: 0, y: 0 });
      F.pose.eyes = 'center'; big.eyes = 'closed';
      pulse(F, 'stretch');
      fx.heart(F.x, (F.bbox?.t ?? F.y) - 2 * s, s);
      await score(g, [set.hops(0, 0, 2, 2, 200)]);
      big.eyes = 'center'; await wait(450, g);
    } else {
      // Up and round, and onto its own head.
      await slipOut(g, set, -9, 0, { high: 14, ms: 420 });
      await score(g, [set.leap(PIP, 120, 0, -15, { high: 5, ms: 480 })]);
      Object.assign(pip, { x: 0, y: 0, on: 0 });
      await wait(260, g);
      big.eyes = 'center'; await wait(500, g);
      await lookRound(g, set, 'left', 'right');         // (Pip goes up with the lid)
      big.eyes = 'wide'; await wait(500, g);
      // It hops for worry, and something lands on it. Clonk.
      for (let k = 0; k < 3; k++) {
        await animate(300, g, t => { me.jump = 4 * (3 + k) * s * t * (1 - t); pip.y = -Math.max(0, 4 * (3 + 3 * k) * t * (1 - t) - 1); });
        me.jump = 0; pip.y = 0;
        await wait(60, g);
      }
      fx.star(me.x, me.y - 16 * s, 320);
      big.eyes = 'up'; await wait(600, g);
      pip.eyes = 'down'; await wait(500, g);
      // Oh. There.
      big.eyes = 'closed';
      const at = set.at(PIP);
      Object.assign(pip, { on: null, x: at.x, y: at.y });
      await score(g, [set.leap(PIP, 0, 0, -35, { high: 1, ms: 330 }), set.lidUp(0, 120, 9, 160)]);
      await score(g, [set.leap(PIP, 0, 10, -18, { high: 2, ms: 200 }), set.lidUp(0, 0, 15, 120), set.into(PIP, 0, 205, { high: 1, ms: 330 }), set.lidDown(0, 560, 170)]);
      Object.assign(pip, { home: true, behind: null, x: 0, y: 0, eyes: 'center' });
      fx.heart(me.x, me.y - 17 * s, s);
      await wait(500, g);
      big.eyes = 'center'; await wait(250, g);
    }
  } finally {
    set?.done();
    if (isCurrent(g)) { me.jump = 0; me.pose.eyes = 'center'; }
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; }
  }
}

// Pip peeks through the gap under her lid, then ducks back inside.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { target } = me;
  if (!me.anchor) return;
  let set = null;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    await wait(750, g);
    set = dollsOf(me, true);
    const [big] = set.list, pip = set.list[PIP];
    big.eyes = 'closed';
    Object.assign(pip, { home: false, behind: 0, y: 0 });
    await animate(1600, g, t => {
      big.lid = 6 * easeInOut(t);
      pip.y = -7 * easeInOut(t);
    });
    for (const look of ['left', 'right', 'center']) {
      pip.eyes = look;
      await wait(950, g);
    }
    await animate(1600, g, t => {
      const left = 1 - easeInOut(t);
      big.lid = 6 * left;
      pip.y = -7 * left;
    });
  } finally {
    set?.done();
    p.eyes = eyes;
    me.target = target;
  }
}

export default {
  label: 'Finds Pip',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // On a friend's head only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.lostPipAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], lookingFor)) { me.lostPipAt = clockNow(); return; }      // together from here
    }
    await lookingFor([g]);
  },
};
