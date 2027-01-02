// The ladder of bread (Kratt), the old way to get rid of one: give it a job that can't be done. It asks a
// friend for work, and the friend, who would like some peace, says: a ladder, of bread. Nothing easier! Loaves
// fly out of its bucket and up the ladder grows, it climbs it, and it climbs through every rung of it. It
// tries to understand that. Smoke comes out of its bucket. It shakes, and falls to pieces, and puts itself
// together again, at first not quite in the right order. The friend has had some peace.
//
// (In the tales the kratt burnt up over it. Ours only smokes.) With nobody about it gives itself the job.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes,
// a hop). impossible() is the scene; the friend's run token may be missing.

import { clockNow } from '../clock.js';
import { wait, animate, chance, lerp, rand, easeInOut, isCurrent, may } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { roomBeside } from './roombeside.js';
import { piecesOf } from './toolpieces.js';
import { collapse, jitter, wrongThenRight } from './fallapart.js';
import { roomierSide } from './endsof.js';

const AGAIN = 4 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 90;                 // how far off a friend may stand (its pixels)
const RUNGS = 6, STEP = 5, WIDE = 14;
const BREAD = { B: '#C07A3A', b: '#94572A', L: '#EBBE7C', c: '#D9934A' };
// Two long loaves standing, a round one across: one rung of it.
const RUNG = sprite(['cB........cB', 'LB........LB', 'cBcLcLLcLccB', 'LBBBBBBBBBLB', 'cb.bbbbbb.cb'].join('\n'), BREAD, -6, -STEP);
const LOAF = RUNG.filter(([c, r]) => c >= -4 && c <= 3 && r >= -3);
const CRUMBS = ['#EBBE7C', '#C07A3A', '#D9934A'], SMOKE = ['#6E6973', '#8D8790', '#B5B0B8'];

const crumbs = (x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-6, 6) * s, y: y + rand(-3, 1) * s, vx: rand(-7, 7) * s, vy: -rand(1, 7) * s, g: 44 * s, life: rand(320, 560), size: rand(0.6, 1.2), color: CRUMBS[i % 3], fade: 1 }); };
const smoke = (me, n = 1) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * me.s, y: me.y - 19 * me.s, vx: rand(-2, 2) * me.s, vy: -rand(6, 13) * me.s, life: rand(500, 1000), size: rand(0.9, 2), color: SMOKE[i % 3], wobble: true, fade: 1 }); };

export async function impossible([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, f = F?.pose, s = me.s, x0 = me.x;
  standHere(me);
  if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const away = F ? Math.sign(me.x - F.x) || 1 : undefined, room = roomBeside(me, WIDE, { gap: 2, prefer: away });
  if (!room) return;
  const dir = room.side, off = room.x - x0, to = away > 0 ? 'right' : 'left', from = away > 0 ? 'left' : 'right';
  const ladder = { kind: 'ladder', owner: me, rungs: [], draw(now) { for (const q of ladder.rungs) blit(RUNG, x0 + off + Math.round(q.x) * s, me.y + Math.round(q.y) * s, s, now, null); } };
  let tools = null;
  props.add(ladder);
  try {
    setShape(me, 'normal', 'front');
    if (F) { setShape(F, 'normal', 'front'); p.eyes = from; f.eyes = to; }
    p.armR = 'up'; p.variant = 'oh';
    await say(g, 'Work?', 900);
    if (F) {
      p.armR = 'side'; p.variant = null;
      f.eyes = 'up'; await wait(700, gF);
      f.eyes = to;
      await say(gF, 'Build a ladder. Out of bread.', 1900);
    }
    p.variant = 'grin'; p.eyes = 'center';
    await happyHop(g, 1);
    p.eyes = dir > 0 ? 'right' : 'left';
    // Loaves out of its bucket, rung on rung.
    for (let i = 0; i < RUNGS; i++) {
      p.armL = p.armR = 'up'; pulse(me, 'squash');
      const q = { x: -off / s, y: -14 }, y = -i * STEP, high = 14 + 3 * i;
      ladder.rungs.push(q);
      await animate(380 - 25 * i, g, t => { q.x = lerp(-off / s, 0, t); q.y = lerp(-14, y, t) - high * t * (1 - t) * 1.6; });
      Object.assign(q, { x: 0, y });
      p.armL = p.armR = 'side';
      crumbs(x0 + off, me.y + y * s, s, 4);
      await wait(70, g);
    }
    p.eyes = 'up';
    if (F) f.eyes = 'wide';
    await wait(450, g);
    // Up it goes, and with every step a rung gives way, and at the bottom of it, there it stands.
    p.legs = 'walk'; p.eyes = 'center';
    me.moving = true;
    await animate(480, g, t => { me.x = lerp(x0, x0 + off, t); p.stride = t * 7; });
    p.stride = 0;
    if (F) f.eyes = to;
    for (let k = 0; k < RUNGS; k++) {
      p.legs = k % 2 ? 'walkA' : 'walkB'; p.armL = k % 2 ? 'up' : 'side'; p.armR = k % 2 ? 'side' : 'up';
      p.eyes = 'up';
      await animate(200, g, t => { me.jump = STEP * s * Math.sin(t * Math.PI / 2); });
      await wait(k ? 60 : 260, g);
      // Crack.
      ladder.rungs.shift();
      crumbs(me.x, me.y - 3 * s, s, 9);
      const was = ladder.rungs.map(q => q.y);
      p.eyes = k < 2 ? 'wide' : 'closed';
      await animate(170, g, t => { me.jump = STEP * s * (1 - t * t); ladder.rungs.forEach((q, i) => { q.y = was[i] + STEP * t * t; }); });
      me.jump = 0;
      ladder.rungs.forEach((q, i) => { q.y = was[i] + STEP; });
      pulse(me, 'squash');
      await wait(k ? 40 : 420, g);
    }
    Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', variant: 'flat' });
    for (const eyes of ['down', 'up', 'down']) { p.eyes = eyes; await wait(330, g); }
    p.legs = 'walk';
    await animate(480, g, t => { me.x = lerp(x0 + off, x0, t); p.stride = t * 7; });
    me.x = x0; me.moving = false; p.legs = 'stand'; p.stride = 0;
    // It tries to understand.
    p.eyes = 'up';
    if (F) f.eyes = to;
    let next = 0;
    const smoking = () => { if (clockNow() > next) { next = clockNow() + 110; smoke(me); } };
    await animate(1500, g, smoking);
    tools = piecesOf(me);
    tools.variant = 'flat'; tools.eyes = 'wide';
    await jitter(g, tools, 1700, 2, smoking);
    smoke(me, 8);
    if (F) f.eyes = 'wide';
    tools.variant = 'oh';
    await collapse(g, tools);
    if (F) f.eyes = to;
    await wrongThenRight(g, tools);
    tools.done(); tools = null;
    p.eyes = 'center'; p.variant = null;
    if (F) {
      p.eyes = from;
      if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
      await happyHop(gF, 1);
    }
    await wait(400, g);
  } finally {
    props.delete(ladder);
    if (tools) tools.done();
    if (isCurrent(g)) { me.x = x0; me.jump = 0; me.moving = false; Object.assign(p, { legs: 'stand', stride: 0, armL: 'side', armR: 'side', variant: null, eyes: 'center' }); }
    if (F && isCurrent(gF)) f.eyes = 'center';
  }
}

// Two loaves come out of its bucket and stack at its feet, then go back one at a time.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target } = me, { armL, armR, eyes, variant } = p;
  const side = 5 * roomierSide(me), arm = side > 0 ? 'armR' : 'armL';
  const ladder = { kind: 'ladder', owner: me, rungs: [], drawFront(now) {
    for (const q of ladder.rungs) blit(LOAF, me.x + Math.round(q.x) * me.s, me.y + Math.round(q.y) * me.s, me.s, now, null);
  } };
  const move = (q, x, y, reach, ms) => {
    const from = { ...q }, angle = typeof p[arm] === 'number' ? p[arm] : 0;
    return animate(ms, g, t => {
      const k = easeInOut(t);
      q.x = lerp(from.x, x, k); q.y = lerp(from.y, y, k);
      p[arm] = lerp(angle, reach, k);
    });
  };
  const loaves = [{ x: 0, y: -4 }, { x: 0, y: -4 }];
  try {
    setShape(me, 'normal', 'front');
    props.add(ladder);
    p.eyes = 'down';
    await wait(650, g);
    for (const [i, loaf] of loaves.entries()) {
      ladder.rungs.push(loaf);
      await move(loaf, side, -8, 1.25, 1000);
      await wait(i ? 350 : 850, g);
      await move(loaf, side, -3 * i, 0, 1000);
      if (!i) await wait(550, g);
    }
    p.eyes = 'up'; p.variant = 'grin';
    await wait(900, g);
    p.eyes = 'down';
    await wait(2400, g);
    for (const loaf of loaves.reverse()) {
      await move(loaf, side, -8, 1.25, 850);
      await move(loaf, 0, -4, 0, 800);
      ladder.rungs.pop();
    }
  } finally {
    props.delete(ladder);
    Object.assign(p, { armL, armR, eyes, variant });
    me.target = target;
  }
}

export default {
  label: 'Bread ladder',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.ladderAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s && Math.abs(o.x - me.x) > ((o.shapes.normal.bw * o.s + me.shapes.normal.bw * me.s) / 2) + 2 * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], impossible)) { me.ladderAt = clockNow(); return; }     // together from here
    await impossible([g]);
  },
};
