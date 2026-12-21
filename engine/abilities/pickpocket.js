// "Borrowing" something from a friend (the raccoon): it tiptoes up beside a friend standing about,
// looking the other way, and quick as a wink its little hand dips in: out comes the friend's hat if
// it wears one, or something small and shiny from somewhere about it (a coin, a key, a spoon). It
// tiptoes back a step, hides it behind its back (or wears the hat, very pleased) and looks innocent.
// The friend pats itself, looks about ("?"), and then right at it. Caught: the raccoon's eyes go to
// its feet, and it hands it back, a little sheepish; a heart, and they hop together. With nobody
// about it looks round for someone.
//
// Playing together needs the host's hooks.playWith (runtime/index.js), and only what every companion
// has (where it is, a pose, its hat); borrow() is the meeting itself, for the gallery.

import { clockNow } from '../clock.js';
import { tick, wait, animate, lerp, pick, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { comeBeside } from './gatherflowers.js';
import { coinPx } from './goldcoin.js';
import { shove } from './weapons.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity
const REACH = 1.3;               // its arm out to the friend (radians out from hanging down)
const UP = 2.6;                  // ...and held up high, to look at what it got
const SHINY = {
  coin: coinPx(0),
  key: sprite(['YY...', 'Y.YYY', 'YY.Y.'].join('\n'), { Y: '#E8C04A' }, -2, -1),
  spoon: sprite(['.WW.', 'WwwW', '.WW.', '..W.', '..W.'].join('\n'), { W: '#D7DCE2', w: '#B5BDC6' }, -2, -2),
};

// What it borrows from the friend: its hat (an outfit's, not a skin's), or a shiny thing.
const loot = F => (F.outfit.head !== 'none' ? { hat: F.outfit.head } : { shiny: pick(Object.keys(SHINY)) });

// The meeting, with both run tokens (the raccoon's first).
export async function borrow(gR, gF) {
  const R = gR.me, F = gF.me, s = R.s;
  // The friend looks the other way, and up it tiptoes.
  F.pose.eyes = R.x < F.x ? 'right' : 'left';
  const side = await comeBeside(gR, gF, Math.ceil((R.shapes.normal.bw + F.shapes.normal.bw) / 2) + 2);
  if (!side) return;
  F.pose.eyes = side > 0 ? 'left' : 'right';               // (still looking away)
  const arm = side > 0 ? 'armL' : 'armR', hand = side > 0 ? 'L' : 'R', got = loot(F), keepR = R.outfit.head;
  let held = null;
  try {
    // Quick as a wink: a hand in...
    R.pose.eyes = side > 0 ? 'left' : 'right';
    await animate(220, gR, t => { R.pose[arm] = REACH * easeOut(t); });
    if (got.hat) {
      R.restoreHead = keepR; F.restoreHead = got.hat;      // (put back if this is cut short)
      F.outfit = { ...F.outfit, head: 'none' };
      R.outfit = { ...R.outfit, head: got.hat };
    } else {
      held = { kind: 'shiny', owner: R, x: 0, y: 0, hidden: false, art: SHINY[got.shiny] };
      held.drawFront = now => { if (held.hidden) return; const q = held.free ? held : handPoint(R, hand); blit(held.art, q.x, q.y, s, now, null); };
      props.add(held);
    }
    fx.star(F.x - side * 4 * s, F.y - 8 * s, 360);
    await animate(220, gR, t => { R.pose[arm] = REACH * (1 - t); });
    R.pose[arm] = 'side';
    // ...a step back, a gleeful look at it (or it's on its head), and it's behind its back.
    await shove(gR, R.x + side * 4 * s, 300, easeOut);
    if (held) {
      await animate(200, gR, t => { R.pose[arm] = UP * easeOut(t); });
      const h = handPoint(R, hand);
      fx.star(h.x + s, h.y - 2 * s, 420);
      await wait(500, gR);
      await animate(200, gR, t => { R.pose[arm] = UP * (1 - t); });
      R.pose[arm] = 'side';
      held.hidden = true;
    }
    R.pose.eyes = 'closed';
    for (let k = 0; k < 2; k++) {
      fx.emit({ kind: 'sprite', art: NOTES[k].map(([c, r]) => [c, r, '#8E8BA0']), x: R.x + side * 5 * s, y: R.y - 15 * s, vx: side * 2 * s, vy: -7 * s,
        life: 1000, scale: Math.max(1, Math.round(s * 0.5)), wobble: true });
      await wait(380, gR);
    }
    // The friend misses it: a look about, "?", and then right at the raccoon.
    for (const e of ['left', 'right']) { F.pose.eyes = e; await wait(320, gF); }
    await say(gF, '?', 800);
    F.pose.eyes = side > 0 ? 'left' : 'right';
    pulse(F, 'stretch');
    R.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(500, gR);
    // Caught. Eyes down, and it hands it back.
    R.pose.eyes = 'down';
    await wait(500, gR);
    await shove(gR, R.x - side * 4 * s, 300, easeOut);
    await animate(220, gR, t => { R.pose[arm] = REACH * easeOut(t); });
    if (got.hat) {
      R.outfit = { ...R.outfit, head: keepR };
      F.outfit = { ...F.outfit, head: got.hat };
      delete R.restoreHead; delete F.restoreHead;
    } else {
      held.hidden = false;
      const from = handPoint(R, hand), to = { x: F.x, y: F.y - 6 * F.s };
      held.free = true;
      await animate(260, gR, t => { held.x = lerp(from.x, to.x, t); held.y = lerp(from.y, to.y, t) - 4 * s * Math.sin(Math.PI * t); });
      props.delete(held); held = null;
    }
    fx.star(F.x, F.y - 10 * F.s, 380);
    await animate(220, gR, t => { R.pose[arm] = REACH * (1 - t); });
    R.pose[arm] = 'side';
    // All friends: a heart, and a hop together.
    F.pose.eyes = 'closed';
    fx.heart((R.x + F.x) / 2, Math.min(R.y, F.y) - 16 * s, s);
    await Promise.all([[gR, R], [gF, F]].map(([g, o]) => animate(280, g, t => { o.jump = 4 * 2 * o.s * t * (1 - t); }).then(() => { o.jump = 0; })));
    await wait(300, gR);
  } finally {
    if (held) props.delete(held);
    if ('restoreHead' in R) { R.outfit = { ...R.outfit, head: R.restoreHead }; delete R.restoreHead; }
    if ('restoreHead' in F) { F.outfit = { ...F.outfit, head: F.restoreHead }; delete F.restoreHead; }
    Object.assign(R.pose, { eyes: 'center', armL: 'side', armR: 'side' });
    F.pose.eyes = 'center';
    setShape(R, 'normal', 'front');
  }
}

// The nearest friend standing about, or null. Asked to (a Show me), it waits a few seconds for one.
async function anyFriend(g) {
  const me = g.me, find = () => cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] || null;
  for (const t0 = clockNow(); !find() && !me.idle && clockNow() - t0 < 6000;) await tick(g);
  return find();
}

export default {
  label: 'Borrows something from a friend',
  async idle(g) {
    const me = g.me;
    standHere(me);
    const due = !me.idle || clockNow() - (me.borrowedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && (await anyFriend(g));
    if (friend && hooks.playWith?.(me, [friend], ([gR, gF]) => borrow(gR, gF))) { me.borrowedAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
