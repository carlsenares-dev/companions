// The bow of the player skins, taller than they are: wrapped in strips of its own cloth, a cord for a string. What it shoots is a
// sewing needle as long as an arm, with two bits of cloth for feathers and a thread through its eye. It draws, and the needle is
// off, its thread behind it; it stays in what it hits for a moment, trembling, and the thread sinks down. The longer it was drawn,
// the further back the other one is thrown; it is one hit all the same.
//
// With room it stands there and draws all the way. With the other one close by it leaps back first and shoots from up there. And it
// shoots over to another window.

import { env, clamp, lerp, rand, animate, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import { surfaceBelow } from '../world.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';
import { STEEL, WOOD, AIR, LIT, SHADE, inHand, hold, comesOut, putAway, paint, thread, hanging, threadOf, turned, press, pound, high, smooth, part, roomOf } from './playersewing.js';
import { lastSeen } from './miss.js';

const AHEAD = 3;                 // how far ahead of its hand the bow is, its pixels: it holds it by a grip
const TALL = 9;                  // from its hand to either end of the bow, its pixels
const LONG = 15;                 // how long the needle is
const CORD = 24;                 // and its thread
const CLOSE = 24;                // with the other one this near it leaps back first (screen-size pixels)
const STAYS = 620;               // ms the needle stays in what it hit

// ---------- the bow ----------
// How far ahead of its hand a place on the bow is (i: -TALL to TALL), drawn so far (0 to 1).
const bend = (i, pull) => AHEAD - ((i / TALL) ** 2) * (3.2 + 2.8 * pull) + (Math.abs(i) > TALL - 1.5 ? 0.9 : 0);
export function drawBow(me, x, y, angle, u, pull, shakes) {
  const main = ownColor(me, 'main'), second = ownColor(me, 'second'), bright = ownColor(me, 'bright'), cord = threadOf(me);
  // (Its front ahead: what points up in the hand points to the other one.)
  paint(x, y, angle - Math.PI / 2, u, box => {
    const end = bend(TALL, pull), nock = lerp(end, end - 6.5, pull) + shakes;
    // The string, from one end over the hand that draws it to the other.
    for (const side of [-1, 1]) {
      const n = Math.ceil(2 * Math.hypot(nock - end, TALL));
      for (let i = 0; i <= n; i++) box(lerp(end, nock, i / n) - 0.35, side * TALL * (1 - i / n) - 0.35, 0.7, 0.7, cord[Math.floor(i / 4) % 2]);
    }
    // Its grip; then the bow itself, wood with strips of cloth wound round it, and steel at its ends.
    box(-1, -1.1, AHEAD, 2.2, main); box(-1, 0.4, AHEAD, 0.7, SHADE);
    for (let i = -TALL; i <= TALL; i += 0.5) {
      const from = Math.abs(i), wide = from < 1.6 ? 2.6 : lerp(2.2, 1.4, from / TALL), at = bend(i, pull) - wide / 2;
      box(at, i - 0.35, wide, 0.8, from > TALL - 1.2 ? STEEL[1] : from < 1.6 ? main : from > 3 && from < 4.6 ? bright : from > 5.8 && from < 7 ? second : WOOD[0]);
      box(at, i - 0.35, 0.7, 0.8, SHADE); box(at + wide - 0.7, i - 0.35, 0.7, 0.8, LIT);
    }
  });
  return { back: lerp(bend(TALL, pull), bend(TALL, pull) - 6.5, pull) };
}
// The needle, its point at (x, y), flying toward `angle`.
export function drawNeedle(me, x, y, angle, u) {
  const bright = ownColor(me, 'bright');
  paint(x, y, angle, u, box => {
    box(-0.35, 0, 0.7, 1.4, STEEL[0]); box(-0.75, 1.2, 1.5, LONG - 4.4, STEEL[1]); box(-0.75, 1.2, 0.55, LONG - 4.4, STEEL[0]); box(0.3, 1.4, 0.45, LONG - 4.6, STEEL[2]);
    for (const side of [-1, 1]) { box(side > 0 ? 0.7 : -2.7, LONG - 6.4, 2, 3, bright); box(side > 0 ? 0.7 : -2, LONG - 7.2, 1.3, 1, bright); box(side > 0 ? 0.7 : -2.7, LONG - 4, 2, 0.6, SHADE); }
    box(-1.2, LONG - 3.4, 2.4, 0.8, STEEL[1]); box(-1.2, LONG - 0.8, 2.4, 0.8, STEEL[2]); box(-1.2, LONG - 3.4, 0.8, 3.2, STEEL[0]); box(0.4, LONG - 3.4, 0.8, 3.2, STEEL[2]);
  });
}
const eyeOf = (me, { x, y, angle }) => ({ x: x - Math.sin(angle) * (LONG - 2) * me.s, y: y + Math.cos(angle) * (LONG - 2) * me.s });

// ---------- the needle on its way ----------
// It clears itself away once it has stuck there for a while. at(): where what it sticks in is now (it goes along with that).
function needleOf(me) {
  const s = me.s;
  const q = { kind: 'needle', owner: me, x: me.x, y: me.y, alpha: 1, angle: 0, flown: 0, on: null, since: 0, left: null, drawFront(now) {
    let sag = 1, wave = 0.7 * s, end;
    if (q.on) {
      const at = q.on(), age = now - q.since;
      if (!at || age > STAYS) { props.delete(q); fx.burst(q.x, q.y, s, [STEEL[0], ownColor(me, 'bright')], 6, 7, 20, 300); return; }
      Object.assign(q, { x: at.x, y: at.y, angle: q.into + 0.16 * Math.sin(age / 17) * Math.exp(-age / 150) });
      sag = 2; wave = 0;
    }
    const eye = eyeOf(me, q), dir = Math.sin(q.angle) > 0 ? 1 : -1, len = Math.min(CORD * s, q.flown);
    if (!q.on) end = { x: eye.x - Math.sin(q.angle) * len, y: eye.y + Math.cos(q.angle) * len };
    else {
      // It has come to rest, and its thread sinks down to the ground.
      const down = part(now - q.since, 0, 420), low = q.floor() - 0.5 * s, far = lerp(CORD, CORD * 0.45, smooth(down)) * s;
      end = { x: eye.x - dir * far, y: Math.min(low, lerp(eye.y, low, down * down * 1.4)) };
      wave = 2.2 * s * (1 - down) ** 2;
    }
    const p = hanging(eye, end, q.on ? sag * s * 1.5 : 0, wave, 1.5), low = q.floor ? q.floor() - 0.5 * s : Infinity;
    if (len > s) thread(t => { const at = p(t); return { x: at.x, y: Math.min(at.y, low) }; }, 0.9 * s, threadOf(me));
    drawNeedle(me, q.x, q.y, q.angle, s);
  } };
  props.add(q);
  return q;
}
function sticks(q, on, floor) { Object.assign(q, { on, floor, since: clockNow(), into: q.angle }); }

// ---------- the shot ----------
// Where its hand is while it aims, and which way: on the other one.
function aims(k, held, out = null) {
  const { me, S } = k, y = me.y - me.jump - high(me) * 0.45, up = Math.atan2(y - S.y, Math.abs(S.x - me.x) || 1), at = clamp(up, -1.1, 1.1);
  hold(me, held, out ?? Math.PI / 2 + at, Math.PI / 2 - at);
}
function bowOf(k) {
  const { me, g } = k, held = inHand(g, (hand, angle, u) => {
    const now = clockNow(), rings = held.shot ? 1.6 * Math.sin((now - held.shot) / 9) * Math.exp(-(now - held.shot) / 90) : 0;
    const { back } = drawBow(me, hand.x, hand.y, angle, u, held.pull, rings);
    if (!held.arrow) return;
    // On the string: its eye at the string, its point past the hand.
    const far = (LONG + back) * u, x = hand.x + Math.sin(angle) * far, y = hand.y - Math.cos(angle) * far;
    Object.assign(held, { tip: { x, y, angle } });
    const eye = eyeOf(me, held.tip), dir = k.dir;
    thread(hanging(eye, { x: me.x - dir * 3 * me.s, y: me.y - me.jump - 0.4 * high(me) }, 4 * me.s), 0.9 * me.s, threadOf(me));
    drawNeedle(me, x, y, angle, u);
  });
  return Object.assign(held, { pull: 0, arrow: false, shot: 0, tip: null });
}

async function flies(k, held, ms) {
  const { me, S, g, dir } = k, U = env.S, s = me.s, from = held.tip ?? { x: me.x, y: me.y - high(me) / 2, angle: dir * Math.PI / 2 }, q = k.needle = needleOf(me), seen = lastSeen(k.foe);
  Object.assign(held, { arrow: false, shot: clockNow() });
  // (Cushions held up against it are that much nearer.)
  const wall = k.way === 'block' ? dir * 9 * s : 0, x0 = from.x, y0 = from.y, far = Math.abs(S.x - x0), arch = clamp(far * 0.045, 0, 7 * U), at = t => ({ x: lerp(x0, S.x - wall, t), y: lerp(y0, S.y, t) - 4 * arch * t * (1 - t) });
  Object.assign(q, from);
  const letsGo = animate(150, g, t => { held.pull = Math.max(0, 1 - 6 * t); }).catch(() => {});
  let was = from;
  await animate(ms, g, t => {
    const p = at(t);
    if (t > 0.05) q.angle = Math.atan2(p.x - was.x, was.y - p.y);
    q.flown += Math.hypot(p.x - q.x, p.y - q.y);
    Object.assign(q, p); was = t > 0.05 ? p : was;
    if (t < 0.9) fx.emit({ kind: 'square', x: p.x - dir * LONG * s * 0.5, y: p.y + rand(-1, 1) * s, life: 150, size: 0.6, color: AIR[1], fade: 0.8 });
  });
  await letsGo;
  const foe = k.foe, dx = q.x - foe.x + dir * 3 * s, dy = q.y - foe.y;
  S.at = { x: q.x, y: q.y };
  S.hit = 1;
  // (In the other one it stays only as long as that one is there: not in somebody's hand.)
  const floor = () => seen().y;
  if (S.connected) return sticks(q, () => { const { x, y, jump, alpha, here } = seen(); return here && alpha > 0.5 ? { x: x + dx, y: y - jump + dy } : null; }, floor);
  if (wall) { const { x, y } = q, t0 = clockNow(); return sticks(q, () => ({ x: x - dir * 8 * s * part(clockNow() - t0, 90, 400), y: Math.min(floor() - s, y + 90 * s * Math.max(0, (clockNow() - t0 - 90) / 1000) ** 2) }), floor); }
  // Past it, on and down, until it sticks in the ground (or is gone at the end of it).
  const v = (Math.abs(S.x - x0) / ms) * 1000, y1 = q.y, x1 = q.x, ground = foe.y, drop = Math.max(0, ground - y1), fall = 0.12 + Math.sqrt(2 * drop / (900 * U)), end = x1 + dir * Math.min(v, 520 * U) * fall * 0.5;
  const on = surfaceBelow(end, ground - 2).g, there = Math.abs(on.y - ground) < 2 * s;
  await animate(fall * 1000, g, t => {
    const x = lerp(x1, end, t), y = y1 + drop * t * t;
    if (t > 0.02) q.angle = Math.atan2(x - q.x, q.y - y);
    q.flown += Math.hypot(x - q.x, y - q.y);
    Object.assign(q, { x, y });
    if (!there) q.alpha = 1 - t;
  });
  if (!there) { props.delete(q); return; }
  const p = { x: q.x + Math.sin(q.angle) * 2 * s, y: q.y };
  pound(q.x, ground, s, 0.4);
  sticks(q, () => p, floor);
}

export default {
  id: 'bow', label: 'Shoots with the bow', far: true, wind: 520, first: gap => 40 + clamp((gap < CLOSE ? gap + 20 : gap) * 3, 90, 420), ways: { under: 1, hop: 0.9, through: 0.6 }, hits: { far: 16, high: 5 },
  async ready(k, ms) {
    const { me, S, g, dir } = k, held = k.held = bowOf(k), quick = ms < 340;
    turned(k);
    comesOut(g, held, 130).catch(() => {});
    k.leaps = k.gap() < CLOSE && roomOf(me, -dir) > 12;
    const drawn = k.leaps ? 0.65 : quick ? 0.5 : 1;
    // (Drawn all the way it throws the other one twice as far.)
    S.hits = { far: Math.round(lerp(8, 24, drawn)), high: Math.round(lerp(3, 8, drawn)), ...(drawn === 1 && { turns: 1 }) };
    let gone = 0;
    if (k.leaps) {
      press(me, 3);
      pound(me.x, me.y, me.s, 0.5);
      await animate(Math.min(ms, 420), g, t => {
        const back = 22 * easeOut(t);
        k.go(-dir * (back - gone)); gone = back;
        press(me, t < 0.12 ? 3 : 0);
        me.jump = 13 * me.s * Math.sin(Math.PI / 2 * Math.min(1, 1.15 * t));
        me.rot = -dir * 0.3 * Math.sin(Math.PI / 2 * t);
        me.pose.legs = 'spread';
        if (t > 0.25) held.arrow = true;
        held.pull = drawn * smooth(part(t, 0.3, 0.95));
        aims(k, held);
        held.tilt += 0.3 * Math.sin(Math.PI / 2 * t);
      });
      return;
    }
    // A step back into its stand, up with the bow, and it draws, trembling at the end.
    await animate(ms, g, t => {
      const back = 5 * smooth(part(t, 0, 0.3)), up = smooth(part(t, 0.05, 0.35));
      k.go(-dir * (back - gone), true); gone = back;
      if (t > 0.3) me.pose.legs = 'spread';
      if (t > 0.3) held.arrow = true;
      held.pull = drawn * smooth(part(t, 0.38, 0.9));
      aims(k, held);
      me.pose.armR = lerp(0.6, me.pose.armR, up); held.tilt = lerp(held.tilt + 0.9, held.tilt, up);
      press(me, Math.round(2 * smooth(part(t, 0.3, 0.6))));
      me.rot = -dir * 0.13 * smooth(part(t, 0.35, 0.8)) + (t > 0.85 ? 0.012 * Math.sin(90 * t) : 0);
      held.tilt += 0.13 * smooth(part(t, 0.35, 0.8));
    });
  },
  async strike(k, ms) {
    const { me, g, dir, held } = k, s = me.s, h0 = me.jump, r0 = me.rot;
    try {
      if (k.leaps) {
        const down = animate(330, g, t => { me.jump = h0 * (1 - t * t); me.rot = lerp(r0, 0, t); }).then(() => { me.jump = 0; press(me, 3); pound(me.x, me.y, s, 0.5); });
        down.catch(() => {});
        await flies(k, held, ms);
        await down;
      } else {
        const back = animate(200, g, t => { me.rot = lerp(r0, dir * 0.06, easeOut(t)); press(me, 0); });
        back.catch(() => {});
        await flies(k, held, ms);
        await back;
      }
      // It looks after it, the bow coming down.
      const out = me.pose.armR, tilt = held.tilt;
      await animate(170, g, t => { hold(me, held, lerp(out, 0.5, t), lerp(tilt, 2.2, t)); me.rot *= 1 - t; press(me, t < 0.4 && k.leaps ? 2 : 0); });
      await putAway(g, held);
    } finally {
      props.delete(held);
      if (k.needle && !k.needle.on) props.delete(k.needle);   // (cut short while it was still on its way)
    }
  },
};
