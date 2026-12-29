// The honey heist (the raccoon, with the bee on screen): the bee's honey jar turns up beside it and
// it hovers there humming with its eyes shut. Up tiptoes the raccoon, picks the jar up in both hands
// and tiptoes off with it... The bee opens its eyes, finds it gone ("?"), and spots the raccoon,
// which freezes, caught. But the bee only comes over, sets the jar down between them ("Honey?") and
// they share it, a sip and a paw in by turns, hearts, until it's all gone.
//
// heist() is the meeting itself, with both run tokens (the raccoon's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { friendNow } from './bitride.js';
import { roomBeside } from './roombeside.js';
import { shove } from './weapons.js';
import { restingX } from './anybody.js';
import { turnTo } from './jump.js';
import { jarProp, drips, JAR_W, JAR_H } from './honeyjar.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity
const HOLD = -1.1;               // both hands in front, holding the jar (radians out from hanging down)
const DIP = 1.05, LICK = -1.9;   // the raccoon's paw into the jar beside it, and up to its mouth
const LEAN = 0.3;                // how far the bee leans over to the jar (radians)

// A note from the bee's hum.
function note(B, k) {
  const s = B.s, art = NOTES[k % 2].map(([c, r]) => [c, r, k % 2 ? '#E2AA58' : '#F5BC2F']);
  fx.emit({ kind: 'sprite', art, x: B.x + (k % 2 ? 5 : -5) * s, y: B.y - 14 * s, vx: (k % 2 ? 3 : -3) * s, vy: -9 * s, life: 1200,
    scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
}

// The meeting, with both run tokens (the raccoon's first).
export async function heist(gR, gB) {
  const R = gR.me, B = gB.me, s = B.s;
  standHere(R); standHere(B);
  const side = Math.sign(R.x - B.x) || 1, room = roomBeside(B, JAR_W, { gap: 0, prefer: side });
  if (!room) return;
  const base = room.ledge, ground = () => base.geom()?.y ?? B.y;
  const at = { x: room.x, y: ground() }, jar = jarProp(B, () => at, { behind: true });
  const toward = Math.sign(room.x - B.x);
  let carried = null, shared = null;
  try {
    // The bee's jar, and the bee humming with its eyes shut.
    fx.star(at.x + 2 * s, at.y - (JAR_H + 1) * s, 400);
    setShape(B, 'normal', 'front');
    B.pose.eyes = 'closed';
    let humming = true, k = 0;
    const hum = (async () => { while (humming) { note(B, k++); await wait(520, gB); } })();
    hum.catch(() => {});
    // Up tiptoes the raccoon, round to the far side of the jar.
    const q = base.geom();
    await travelTo({ ledge: base, dx: at.x + toward * 10 * s - q.x1, rest: 'stand' }, gR);
    if (!R.anchor || baseOf(R.anchor).id !== base.id) { humming = false; return; }
    turnTo(R, -toward);
    await wait(300, gR);
    // It picks the jar up in both hands...
    setShape(R, 'normal', 'front');
    Object.assign(R.pose, { armsFront: true, armL: HOLD, armR: HOLD, eyes: 'down' });
    const from = { ...at };
    await animate(260, gR, t => { at.x = lerp(from.x, R.x, t); at.y = lerp(from.y, R.y - 2 * s, t); });
    props.delete(jar);
    carried = jarProp(B, () => ({ x: R.x, y: R.y - s }));
    // ...and tiptoes off with it.
    R.pose.eyes = toward > 0 ? 'right' : 'left';
    for (let n = 0; n < 3; n++) {
      await shove(gR, restingX(R, base, R.x + toward * 4 * s), 260, easeInOut, t => { R.jump = Math.sin(Math.PI * t) * s; });
      R.jump = 0;
      await wait(120, gR);
    }
    // The bee opens its eyes: no jar.
    humming = false;
    await hum;
    B.pose.eyes = toward > 0 ? 'right' : 'left';
    await wait(400, gB);
    await say(gB, '?', 800);
    B.pose.eyes = toward > 0 ? 'right' : 'left';
    R.pose.eyes = 'wide';
    pulse(R, 'stretch');
    await wait(600, gR);
    R.pose.eyes = 'down';
    // The bee comes over...
    await travelTo({ ledge: base, dx: R.x - toward * 20 * s - base.geom().x1, rest: 'stand' }, gB);
    turnTo(B, toward); setShape(B, 'normal', 'front');
    // ...and the jar goes down between them: "Honey?"
    const mid = (R.x + B.x) / 2;
    props.delete(carried);
    shared = jarProp(B, () => ({ x: mid, y: ground() }), { behind: true });
    Object.assign(R.pose, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
    await say(gB, 'Honey?', 900);
    fx.heart(mid, ground() - 18 * s, s);
    // By turns: the bee leans over and has a sip, the raccoon puts a paw in and licks it.
    const hand = toward > 0 ? 'L' : 'R', arm = 'arm' + hand;
    R.pose.armsFront = true;
    B.rotAround = 'feet';
    for (let n = 0; n < 3; n++) {
      B.pose.eyes = 'closed';
      await animate(260, gB, t => { B.rot = toward * LEAN * easeOut(t); });
      drips({ x: mid, y: ground() - JAR_H * s }, s);
      await wait(240, gB);
      await animate(260, gB, t => { B.rot = toward * LEAN * (1 - easeOut(t)); });
      B.rot = 0; B.pose.eyes = 'center';
      pulse(B, 'squash');
      await animate(240, gR, t => { R.pose[arm] = DIP * easeOut(t); });
      drips(handPoint(R, hand), s);
      await animate(280, gR, t => { R.pose[arm] = lerp(DIP, LICK, t); });
      Object.assign(R.pose, { variant: 'munch', eyes: 'closed' });
      pulse(R, 'squash');
      await wait(260, gR);
      Object.assign(R.pose, { variant: null, eyes: 'center', [arm]: 'side' });
      if (n === 1) fx.heart(mid + Math.sin(n) * 3 * s, ground() - 20 * s, s);
    }
    // All gone.
    shared.level = 0;
    R.pose.armsFront = false;
    R.pose.eyes = B.pose.eyes = 'closed';
    fx.heart(mid, ground() - 22 * s, s);
    await Promise.all([[gR, R], [gB, B]].map(([g, o]) => animate(280, g, t => { o.jump = 4 * 2 * o.s * t * (1 - t); }).then(() => { o.jump = 0; })));
    await wait(400, gR);
    fx.star(mid + 2 * s, ground() - (JAR_H + 1) * s, 400);
    props.delete(shared);
  } finally {
    for (const o of [jar, carried, shared]) props.delete(o);
    Object.assign(R.pose, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
    B.pose.eyes = 'center';
    B.rot = 0;
    R.jump = B.jump = 0;
  }
}

export default {
  label: 'Steals honey',
  size: [null, 'medium'],
  partners: ['bee'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    const due = !me.idle || clockNow() - (me.heistAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bee = due && (await friendNow(g, 'bee'));
    if (bee && hooks.playWith?.(me, [bee], ([gR, gB]) => heist(gR, gB))) { me.heistAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
