// "Are you a robot?" It has to ask, that's what it's for. Whoever is asked says no, and blinks when told to: too even. Again: too
// slow. So that's a robot, and gets a sign that says so. Until the friend gives it the sign back.
//
// Only a real robot passes at once. They know each other.
//
// With nobody about it checks itself, and that doesn't go any better.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its size, its eyes).
// ask() is the scene with their run tokens, its own first.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, lerp, easeInOut, easeOut, isCurrent, still } from '../core.js';
import { cast, setShape, snapShape, heightOf, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, spoken } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { drawPill } from './badge.js';
import { RED, aerial, duck, no, raise, think, yes } from './notaparts.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)
export const ROBOTS = new Set(['robot', 'android', 'kratt']);   // those of ours who are one

// The sign over somebody it has found out. over: 0 over the friend, 1 over itself (it flies across); up: how far up its aerial lifts
// it there (its pixels).
function signOver(me, F) {
  const o = { kind: 'notasign', owner: me, alpha: 1, k: 0, rot: 0, over: 0, up: 0 };
  o.drawFront = () => {
    if (!F.bbox || !me.bbox) return;
    const ctx = env.ctx, t = o.over, y = lerp(F.bbox.t - 2 * F.s, me.y - heightOf(me) - (1 + o.up) * me.s, t) - 14 * me.s * 4 * t * (1 - t);
    ctx.save();
    ctx.translate(Math.round(lerp(F.x, me.x - 3 * me.s, t)), Math.round(y)); ctx.rotate(o.rot * (1 - 2 * t));
    drawPill(ctx, { x: 0, y: 0, u: Math.max(1, Math.round(env.S * 0.6)), color: RED, text: spoken('Robot'), k: o.k });
    ctx.restore();
  };
  props.add(o);
  return o;
}

// It blinks, `ms` with its eyes shut.
async function blink(gF, ms, times = 1) {
  const p = gF.me.pose;
  for (let k = 0; k < times; k++) { p.eyes = 'closed'; await wait(ms, gF); p.eyes = 'center'; await wait(220, gF); }
}

export async function ask([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose;
  let sign = null, a = null;
  try {
    standHere(me); standHere(F);
    const next = beside(F, Math.sign(me.x - F.x) || 1, me);
    if (next) await travelTo(next, g, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front'); snapShape(me);
    const to = F.x > me.x ? 'right' : 'left', back = to === 'left' ? 'right' : 'left';
    p.eyes = to; q.eyes = back; p.variant = 'empty';
    await say(g, 'Are you a robot?', 1100);
    if (ROBOTS.has(F.design.id)) {
      await say(gF, 'Yes.', 700);
      await think(g, 420);
      await yes(g);
      a = aerial(me); await raise(g, a, 260);
      fx.heart((me.x + F.x) / 2, me.y - Math.max(heightOf(me), heightOf(F)) - 2 * me.s, me.s);
      await blink(gF, 160, 2);
      p.eyes = 'closed'; await wait(700, g); p.eyes = to; await wait(500, g);
      await duck(g, a, 240); a = null;
      return;
    }
    await say(gF, 'No.', 650);
    await say(g, 'Blink.', 600);
    await blink(gF, 110, 2);
    q.eyes = back;
    await think(g, 700);
    await no(g);
    p.variant = 'empty'; p.eyes = to;
    await say(g, 'Too even.', 850);
    await wait(150, g);
    await blink(gF, 900);
    q.eyes = back;
    await think(g, 700);
    await no(g);
    p.variant = 'empty'; p.eyes = to;
    await say(g, 'Too slow.', 850);
    // So it's a robot.
    sign = signOver(me, F);
    await animate(180, g, t => { sign.k = 1.25 * easeOut(t); });
    sign.k = 1; sign.rot = -0.12;
    p.variant = null;
    q.eyes = 'up'; await wait(900, g);
    q.eyes = 'center'; await wait(400, g);
    // "And you?" says the friend, and it has the sign itself.
    q.eyes = back;
    pulse(F, 'squash');
    await animate(480, g, t => { sign.over = easeInOut(t); });
    p.eyes = 'up';
    await say(gF, 'And you?', 800);
    // Well.
    p.variant = 'empty'; p.eyes = 'wide';
    a = aerial(me); raise(g, a, 200).catch(() => {});
    await animate(200, g, t => { sign.up = 8 * t; });
    await wait(900, g);
    p.eyes = 'up'; await wait(420, g);
    duck(g, a, 90).catch(() => {});
    await animate(150, g, t => { sign.up = 8 * (1 - t * t); });
    a = null; pulse(me, 'squash');
    p.eyes = back; await wait(450, g);
    await animate(200, g, t => { sign.k = 1 - t; });
    props.delete(sign); sign = null;
    p.eyes = 'center'; await yes(g);
    q.eyes = 'closed'; await wait(420, g); q.eyes = back;
    p.eyes = to; await wait(700, g);
  } finally {
    if (sign) props.delete(sign);
    if (a) props.delete(a);
    if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    if (isCurrent(gF)) q.eyes = 'center';
  }
}

// Alone: twice it finds out what it is, and then it ticks itself off all the same.
export async function checkItself(g) {
  const me = g.me, p = me.pose;
  let a = null;
  try {
    setShape(me, 'normal', 'front');
    p.variant = 'empty'; p.eyes = 'up'; await wait(500, g);
    await think(g, 1300);
    await no(g);
    await wait(350, g);
    p.variant = 'empty'; p.eyes = 'wide'; await wait(420, g);
    for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(380, g); }
    // Once more. There must be some mistake.
    await think(g, 1500);
    p.variant = 'cross'; a = aerial(me); await raise(g, a, 220);
    await no(g);
    await wait(500, g);
    await duck(g, a); a = null;
    p.variant = 'empty'; p.eyes = 'left'; await wait(420, g); p.eyes = 'right'; await wait(420, g);
    p.eyes = 'center';
    await yes(g);
    await happyHop(g, 1);
  } finally {
    if (a) props.delete(a);
    if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Robot test',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], ask)) { me.metAt = clockNow(); return; }
    }
    await checkItself(g);
  },
};
