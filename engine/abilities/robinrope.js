// How Robin Hood gets anywhere: an arrow with a rope on it, and the rope stays. Up to something not much higher he walks along it, his bow
// across his chest for balance (it wobbles). Up something steep he climbs it, hand over hand. Down he hangs his bow over it, and off he
// goes, legs in the air, until his heels are on the ground. Then he pulls the arrow out, and the rope drops.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, easeOut, easeInOut, rand, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, tripLength, pulse, handPoint } from '../companion.js';
import { hopTo } from '../travel.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned, EMPTY } from './weapons.js';
import { putAway } from './archery.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { shoots, flies, arc, sticks, endOf, bareArrow, ropeProp, timeFor } from './robinparts.js';

const SHORT = 22;                // nearer than this he just hops (his pixels)
const STEEP = 0.75;              // radians up: from there on he climbs
const HANG = 10;                 // from the rope down to his feet when he hangs from it
const SKID = 9;                  // how far before the spot his heels are down (his pixels)
const DUST = ['#E9E2D8', '#D8CFC2'];
const FREE = { holdArm: 'L', grip: EMPTY };      // (the hand that always has the bow has nothing)

// His bow in both hands, not on his arm: for a pole, and over the rope to hang from.
const WOOD = { V: '@V', B: '@B', z: '@z' };
const POLE = sprite(`
VzzzzzzzzzzzzzzzV
.VV...........VV.
...VVVVVBVVVVV...
`, WOOD, -8, 0);
const HANGER = sprite(`
...VVVVVBVVVVV...
.VV...........VV.
V...............V
`, WOOD, -8, 0);
// at(): where its middle is, turned by angle().
function bowAcross(me, px, front, at, angle) {
  const paint = now => { const q = at(); drawTurned(px, q.x, q.y, me.s, angle(), me.look, now); };
  const o = { kind: 'bow', owner: me, alpha: 1, [front ? 'drawFront' : 'draw']: paint };
  props.add(o);
  return o;
}

// (`end`: where the spot was when it was last seen. It can be gone at any look.)
async function byRope(spot, end, g, start) {
  const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
  const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || me.face || 1;
  const goal = () => (end = spotPoint(me, spot) || end);
  // It strikes just behind where he is going.
  const mark = () => { const q = goal(); return { x: q.x + dir * 4 * s1, y: q.y }; };
  const slope = Math.atan2(me.y - mark().y, Math.abs(mark().x - me.x)), down = slope < 0, steep = slope > STEEP;
  let arrow = null, rope = null, bow = null, peg = null;
  // The size he has on the way: small steps, whole pixels.
  const size = t => { me.s = Math.round(lerp(s0, s1, t)); };
  try {
    await settingOff(g, start, from, async g => {
      arrow = await shoots(g, mark, { dir, draw: 170, aim: 160 });
      const tail = () => endOf(me, arrow);
      rope = ropeProp(me, from, tail, { sag: 7 * s0 });
      await flies(g, arrow, arc(arrow, mark, down ? 0 : 5 * s0), timeFor(arrow, mark, s0, 200), t => { rope.sag = 7 * s0 * (1 - t); });
      sticks(me, arrow, mark, dir * (down ? 2.45 : 2.1));
      putAway(me);
      // (Down it goes from a second one, beside him in the ground.)
      if (down) {
        peg = sticks(me, bareArrow(me, { ...from(), angle: Math.PI }), from, Math.PI - dir * 0.3);
        rope.a = () => endOf(me, peg);
      }
      // A pull, whether it holds.
      p.armR = 'reach';
      await animate(260, g, t => { rope.sag = -s0 * 1.2 * Math.sin(Math.PI * 2 * t) * (1 - t); });
      rope.sag = 0;
    });
    if (down) await slides(); else if (steep) await climbs(); else await balances();
    Object.assign(me, { s: s1, rot: 0, bob: 0, jump: 0 });
    const there = onSpot(g, spot);
    Object.assign(p, { legs: 'stand', stride: 0, armL: 'side', armR: 'side', holdArm: 'R', grip: null, eyes: dir > 0 ? 'right' : 'left', sit: false });
    if (bow) { props.delete(bow); bow = null; }
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    // Out with the arrow, and down comes the rope.
    p[dir > 0 ? 'armR' : 'armL'] = 'reach';
    await wait(180, there);
    const loose = rope.b(), q0 = mark();
    let fall = 0;
    rope.b = () => { const q = mark(); return { x: q.x + loose.x - q0.x, y: q.y + loose.y - q0.y + fall }; };
    props.delete(arrow); arrow = null;
    fx.burst(q0.x, q0.y, s1, DUST, 5, 6, 20, 260);
    await animate(300, there, t => { fall = 30 * s1 * t * t; rope.sag = 10 * s1 * t; rope.alpha = 1 - t * t; if (peg) peg.alpha = rope.alpha; });
    p.armL = p.armR = 'side'; p.eyes = 'center';
    await wait(160, there);
  } finally {
    for (const o of [arrow, rope, bow, peg]) if (o) props.delete(o);
    if (isCurrent(g)) {
      putAway(me);
      Object.assign(me, { rot: 0, rotAround: 'feet', bob: 0, jump: 0 });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', holdArm: 'R', stride: 0, eyes: 'center', sit: false });
      setShape(me, 'normal', 'front');
    }
  }

  // From where he is now to the spot itself, over a small jump, for the last bit of all three.
  async function lands(ms, high) {
    const a = { x: me.x, y: me.y, rot: me.rot };
    await animate(ms, g, t => { const q = goal(); size(1); me.x = lerp(a.x, q.x, t); me.y = lerp(a.y, q.y, t) - 4 * high * s1 * t * (1 - t); me.rot = a.rot * (1 - t); });
  }

  // Under the rope, by his bow.
  async function slides() {
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'wide', ...FREE });
    const far = Math.hypot(mark().x - me.x, mark().y - me.y) / s0;
    bow = bowAcross(me, HANGER, false, () => { const a = handPoint(me, 'L'), b = handPoint(me, 'R'); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - me.s }; }, () => me.rot);
    pulse(me, 'stretch');
    const a = { x: me.x, y: me.y }, on = 0.1;
    // Off he goes: first a hop up to it, then faster and faster.
    me.rotAround = 'top';
    let skid = false;
    const wide = () => Math.abs(mark().x - a.x);
    await animate(clamp(far * 8, 650, 1500), g, t => {
      size(t);
      const s = me.s, k = on + (1 - on) * (0.35 * t + 0.65 * t * t), stop = 1 - (4 * s1) / Math.max(wide(), 5 * s1), u = Math.min(k, wide() > 12 * s1 ? stop : 1), at = rope.point(u), q = goal();
      const hang = at.y + HANG * s, early = Math.min(1, t / 0.14);
      // (As soon as his heels reach the ground he's going to, they stay on it.)
      const low = Math.min(hang, q.y), x = Math.abs(at.x - q.x) < Math.abs(at.x - a.x) || wide() > 12 * s1 ? at.x : lerp(a.x, q.x, k);
      me.x = lerp(a.x, x, early);
      me.y = lerp(a.y, low, easeInOut(early)) - 3 * s * Math.sin(Math.PI * early);
      const touch = hang >= q.y && Math.abs(q.x - me.x) < SKID * 3 * s1;
      p.legs = touch ? 'stand' : 'kick';
      me.rot = touch ? 0.12 * dir : -0.22 * dir * Math.min(1, t * 3) * (wide() > 12 * s1 ? 1 : 0.2);
      if (touch && !skid) { skid = true; p.eyes = 'closed'; }
      if (touch && Math.random() < 0.6) fx.emit({ kind: 'square', x: me.x, y: q.y - rand(0, 1.5) * s, vx: -dir * rand(2, 8) * s, vy: -rand(1, 5) * s, g: 12 * s, life: rand(260, 460), size: rand(0.5, 0.9), color: DUST[Math.random() < 0.5 ? 0 : 1], fade: 0.9 });
      else if (Math.random() < 0.3) fx.emit({ kind: 'square', x: at.x, y: at.y, vx: -dir * 3 * s, vy: 2 * s, life: 260, size: 0.4, color: '#D9CBB6', fade: 0.9 });
    });
    me.rotAround = 'feet';
    await lands(200, 0.6);
  }

  // Up it, side-on, hand over hand.
  async function climbs() {
    setShape(me, 'side', 'side', dir);
    p.variant = null;
    const a = { x: me.x, y: me.y }, far = Math.hypot(mark().x - a.x, mark().y - a.y) / s0, pulls = clamp(Math.round(far / 11), 3, 14);
    // (He hangs beside the rope: his hands on it, his feet some way below them, and over the edge at the end.)
    const upTo = 1 - Math.min(0.4, 6 / far);
    for (let k = 0; k < pulls; k++) {
      p.armR = k % 2 ? 2.7 : 1.9; p.armL = k % 2 ? 'reach' : 'up';
      p.legs = k % 2 ? 'walkA' : 'walkB';
      await animate(k ? 135 : 200, g, t => {
        const u = upTo * (k + easeOut(t)) / pulls, at = rope.point(u), hold = Math.min(1, u * pulls);
        size(u);
        me.x = lerp(a.x, at.x - dir * 4 * me.s, hold); me.y = lerp(a.y, at.y + 8 * me.s, hold);
        me.rot = -0.1 * dir * Math.sin(Math.PI * t);
        rope.sag = 0.8 * me.s * Math.sin(Math.PI * t);
      });
      await wait(45, g);
    }
    rope.sag = 0;
    Object.assign(p, { armR: 'up', armL: 'side', legs: 'kick' });
    await lands(300, 4);
  }

  // Along it, with his bow for a pole.
  async function balances() {
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 1.35, armR: 1.35, eyes: 'down', ...FREE });
    bow = bowAcross(me, POLE, true, () => ({ x: me.x, y: me.y - me.jump + me.bob - 5 * me.s }), () => me.rot * 2.2);
    const a = { x: me.x, y: me.y }, far = Math.hypot(mark().x - a.x, mark().y - a.y) / s0, t0 = clockNow(), upTo = 1 - Math.min(0.4, 5 / far);
    let oops = false;
    await animate(clamp(far * 22, 900, 3400), g, t => {
      size(t);
      const s = me.s, k = t < 0.55 ? t : t < 0.7 ? 0.55 : 0.55 + (t - 0.7) * 1.5, u = upTo * k, at = rope.point(u), now = clockNow() - t0;
      const stuck = t >= 0.55 && t < 0.7, weight = 4 * u * (1 - u);
      rope.sag = 3 * s * weight;
      me.x = at.x; me.y = rope.point(u).y;
      me.rotAround = 'feet';
      // Halfway he nearly comes off.
      me.rot = stuck ? 0.3 * Math.sin((t - 0.55) / 0.15 * Math.PI * 3) : 0.07 * Math.sin(now / 170);
      if (stuck !== oops) { oops = stuck; p.eyes = stuck ? 'wide' : dir > 0 ? 'right' : 'left'; }
      const step = Math.floor(u * far / 2.2);
      p.legs = stuck ? 'kick' : step % 2 ? 'walkA' : 'walkB';
      me.bob = !stuck && step % 2 ? -s : 0;
    });
    me.bob = 0; rope.sag = 0;
    await lands(240, 2);
  }
}

export default {
  label: 'Rope and arrow',
  size: 'big',
  goes: (me, spot) => tripLength(me, spot) >= SHORT,
  async travel(spot, g, start) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    await byRope(spot, end, g, start);
  },
};
