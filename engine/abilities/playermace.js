// The mace of the player skins: a pincushion as big as a head, stuck full of pins, on a short stick, and so heavy that it takes a
// wind to get it off the ground. Up it goes with it, high over the other one, turns over up there and comes down head first, the
// pincushion ahead. Dust flies as if a sack had come down, and all the air that was pressed out under it throws it up again, over
// once more, and down it comes a second time, and a third. Each time the other one has had a moment to see it coming.
//
// Where it comes down beside the other one the pincushion sticks fast in the ground: it stands on its hands up there for a moment,
// topples over, and sits in its own dust.
//
// Every landing is a blow of its own, with its own way out of it for the other one (k.again: engine/fights.js).

import { env, clamp, lerp, animate, easeOut } from '../core.js';
import { arrive, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ownColor } from './playerblocks.js';
import { STEEL, WOOD, AIR, LIT, SHADE, DARK, TAU, gone, inHand, hold, comesOut, putAway, pointing, paint, turned, press, sits, getsUp, sitsThere, pound, cloud, gust, swirl, rush, high, tall, easeIn, smooth, part } from './playersewing.js';

// How often, of a hundred, the second landing hits where the first did, and the third where the second did.
export const RISE = { odds: [0.4, 0.25] };
const STICK = 9, BALL = 9;       // from its hand to the pincushion, and how thick that is, its pixels
const UNDER = 9;                 // how much of all that is under it as it comes down head first (its arms are beside its head)
const PEAK = 34;                 // how high over the other one's head it turns over (screen-size pixels)
const FIRST = 1000, AGAIN = 1320; // ms from the leap to the landing, and from one landing to the next
const DEEP = 70;                 // from a window at least so much higher it counts double (screen-size pixels)

// ---------- the pincushion ----------
const WIDTHS = [7, 9, 11, 11, 11, 11, 11, 9, 7], PINS = [-116, -80, -44, 44, 80, 116];
// Its handle at (x, y), pointing at `angle`; flat: pressed so much flatter (0 to 1); floor: nothing of it goes further down than that.
function drawMace(me, x, y, angle, u, flat, floor) {
  const main = ownColor(me, 'main'), bright = ownColor(me, 'bright'), second = ownColor(me, 'second'), { ctx } = env;
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 1e4, floor - 2e4, 2e4, 2e4); ctx.clip();
  paint(x, y, angle, u, box => {
    box(-1, -STICK, 2, STICK + 2, WOOD[0]); box(0, -STICK, 1, STICK + 2, WOOD[1]);
    box(-1.5, 1.6, 3, 1.4, STEEL[1]); box(-1.5, 2.4, 3, 0.6, STEEL[2]);
    ctx.translate(0, -STICK * u); ctx.scale(1 + 0.32 * flat, 1 - 0.34 * flat); ctx.translate(0, STICK * u);
    // The pins, stuck in all around, each with its head.
    PINS.forEach((a, i) => {
      ctx.save();
      ctx.translate(0, (-STICK - BALL / 2) * u); ctx.rotate(a * Math.PI / 180);
      box(-0.4, -BALL / 2 - 3.4, 0.8, 4, STEEL[1]);
      box(-1.1, -BALL / 2 - 4.9, 2.2, 2.2, i % 2 ? second : bright); box(-1.1, -BALL / 2 - 4.9, 1, 1, LIT); box(0.1, -BALL / 2 - 3.7, 1, 1, SHADE);
      ctx.restore();
    });
    // The cushion, its seams from top to bottom like the slices of a tomato, and the knot at the top.
    WIDTHS.forEach((w, r) => { box(-w / 2, -STICK - BALL + r, w, 1.05, main); });
    WIDTHS.forEach((w, r) => {
      const t = -STICK - BALL + r, low = r > 5;
      if (!low) box(-w / 2 + 1, t, r < 2 ? w * 0.5 : 2, 1.05, LIT);
      box(w / 2 - (low ? 3.5 : 2), t, low ? 3.5 : 2, 1.05, SHADE);
      for (const seam of [-0.27, 0.27]) box(w * seam - 0.4, t, 0.8, 1.05, DARK);
    });
    box(-1.5, -STICK - BALL - 0.6, 3, 1.4, bright); box(-1.5, -STICK - BALL + 0.4, 3, 0.4, SHADE);
    box(-2, -STICK - 0.8, 4, 1.4, STEEL[1]); box(0, -STICK - 0.8, 2, 1.4, STEEL[2]);
  });
  ctx.restore();
}
function maceOf(g) {
  const { me } = g, held = inHand(g, (hand, angle, u) => {
    const at = held.stuck ?? { ...hand, angle };
    Object.assign(held, { x: at.x, y: at.y });
    drawMace(me, at.x, at.y, at.angle, u, held.flat, me.y + 0.5 * me.s);
  });
  return Object.assign(held, { flat: 0, stuck: null });
}

// ---------- up and down ----------
// (Cut short up there it falls from where it is seen.)
async function flight(g, me, ms, each) {
  let done = false;
  try { await animate(ms, g, each); done = true; } finally { if (!done) Object.assign(me, { y: me.y - me.jump, jump: 0, dest: null }); }
}
// It stands on its surface there.
function lands(me, base, x) {
  const q = base?.geom(), at = q ? clamp(x, q.x1 + 6 * me.s, q.x2 - 6 * me.s) : x;
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, moving: false });
  if (q) arrive(me, { ledge: base, dx: at - q.x1, rest: 'stand' });
}

// How far beside the place it was to come down on it does come down, so that it isn't on top of one that got out of the way but had no
// room to go far.
function beside({ foe, S, way, dir }, s) {
  const at = S.foe.x, need = (foe.shape.bw / 2) * foe.s + BALL * s;
  return way === 'block' || Math.abs(at - foe.x) >= need ? 0 : foe.x + (way === 'through' ? dir : -dir) * need - at;
}
// From where it is onto the other one, or onto the place where that one was when it got out of the way. n: the how manyeth landing.
async function comesDown(k, held, ms, n) {
  const { me, foe, S, g, dir } = k, s = me.s, U = env.S, p = me.pose;
  const base = held.base = foe.anchor ? baseOf(foe.anchor) : held.base, there = () => S.foe, ground = () => base?.geom()?.y ?? there().y;
  // (Over one that holds a cushion over its head it stays up there; where nobody is any more it goes down to the ground.)
  const top = () => (gone(k) === 'block' ? high(foe) + 6 * s : gone(k) ? 0 : foe.jump + high(foe));
  // (From here on it is over the ground the other one stands on, however high up it begins.)
  const x0 = me.x, r0 = me.rot, h0 = me.jump + ground() - me.y, room = ground() - tall(me) - 2 * s;
  // (With too little sky over them to come down from it goes right out of the top of the screen, and out of there it comes down.)
  const wanted = Math.max(h0 + 8 * U, high(foe) + UNDER * s + (PEAK * held.leap + 6 * n) * U), low = tall(foe) + UNDER * s + 14 * U;
  const peak = wanted <= room ? wanted : room >= low ? Math.max(h0, room) : Math.max(wanted, ground() + (UNDER + 6) * s);
  const turn = n ? r0 + me.face * TAU : me.face * Math.PI, up = n ? 0.4 : 0.44, hangs = 0.62;
  let left = null;                                         // (since when nobody has been under it)
  Object.assign(me, { y: ground(), jump: h0, anchor: null, moving: true, dest: base && { ledge: base, dx: there().x - (base.geom()?.x1 ?? 0), rest: 'stand' }, rotAround: 'center' });
  await flight(g, me, ms, t => {
    if (gone(k)) left ??= t;
    me.x = lerp(x0, there().x - dir * s, smooth(part(t, 0.04, 0.72))) + (left === null ? 0 : beside(k, s) * smooth(part(t, left, left + 0.2)));
    me.y = ground();
    me.jump = t < up ? lerp(h0, peak, easeOut(t / up)) : t < hangs ? peak + 2 * U * Math.sin(Math.PI * part(t, up, hangs)) : lerp(peak, top() + UNDER * s, easeIn(part(t, hangs, 1)));
    me.rot = lerp(r0, turn, smooth(part(t, n ? 0.04 : 0.26, 0.66)));
    p.legs = t < up ? 'walk' : 'spread'; p.eyes = t < 0.5 && n ? 'wide' : me.face > 0 ? 'right' : 'left';
    hold(me, held, lerp(n ? Math.PI : 3.4, Math.PI, part(t, 0, 0.5)), -(n ? 1.1 : 0.7) * Math.sin(Math.PI * part(t, 0, 0.7)));
    press(me, t > 0.7 ? -1 : 0);
    // (Beside it and behind it, never across it.)
    if (t < up * 0.7) { if (n) rush(me.x, me.y - me.jump, s, 11, 14, 0, -1); else rush(me.x, me.y - me.jump + 2 * s, s, 0, 4, 0, -1); }
    else if (t > 0.7) { rush(me.x, me.y - me.jump + UNDER * s, s, 11, 14); rush(me.x, me.y - me.jump - high(me) - 2 * s, s, 0, 4); }
  });
  me.rot = turn % TAU;
  const down = ground();
  S.at = { x: there().x, y: down - top() };
  S.hit = 1;
  const x = S.connected ? there().x : me.x + dir * s;
  pound(x, down, s, clamp((peak - me.jump) / (24 * U), 0.8, 2.2));
  held.flat = 1;
  if (!S.connected) return misses(k, held, base, x);
  // Down through the other one, as flat as that goes; and the air throws it up again.
  cloud(x, down, s, 12, 12);
  await flight(g, me, 130, t => { me.y = ground(); me.jump = foe.jump + high(foe) + (UNDER - 1.5 * Math.sin(Math.PI * t)) * s; held.flat = 1 - 0.5 * t; });
  held.flat = 0;
  const again = { ...mace, first: AGAIN, wind: 0,
    async ready() { gust(me, x, down - high(foe), 1.15); fx.burst(x, down - high(foe), s, AIR, 10, 14, 0, 320); },
    strike: (q, T) => comesDown(q, held, T, n + 1) };
  if (RISE.odds[n] === undefined || !await k.again(again, RISE.odds[n])) await springsOff(k, held, base);
}

// Off the other one in a somersault, and down on its feet beside it, the mace over its shoulder.
async function springsOff(k, held, base) {
  const { me, foe, g, dir } = k, s = me.s, x0 = me.x, h0 = me.jump, r0 = me.rot, q = base?.geom(), x1 = foe.x - dir * ((me.shape.bw + foe.shape.bw) / 2 + 10) * s, to = q ? clamp(x1, q.x1 + 6 * s, q.x2 - 6 * s) : x1;
  gust(me, x0, me.y - h0 + UNDER * s, 0.8);
  await flight(g, me, 440, t => {
    me.x = lerp(x0, to, t); me.jump = lerp(h0, 0, t * t) + 4 * 8 * s * t * (1 - t); me.rot = lerp(r0, r0 - dir * 3 * Math.PI, smooth(t));
    me.pose.legs = 'walk'; held.tilt = -0.6 * Math.sin(Math.PI * t);
  });
  lands(me, base, to);
  turned(k);
  press(me, 3);
  pound(me.x, me.y, s, 0.6);
  await animate(120, g, t => hold(me, held, lerp(Math.PI, 3.7, t), -0.9 * t));
  press(me, 0);
  await putAway(g, held);
}

// Into the ground beside the other one, and stuck: on its hands up there, over it goes, and there it sits. (Off a cushion the other
// one holds over its head it goes at once.)
async function misses(k, held, base, x) {
  const { me, foe, g, dir } = k, s = me.s, r0 = me.rot, h0 = me.jump, q = base?.geom(), angle = pointing(me, held.tilt);
  k.S.fell = true;
  lands(me, base, x);
  turned(k);
  // (Over it goes away from the other one, if there is something to land on.)
  const away = Math.sign(me.x - foe.x) || -dir, to = me.x + away * 14 * s, back = q && (to < q.x1 + 6 * s || to > q.x2 - 6 * s) ? -away : away;
  Object.assign(me, { jump: h0, rot: r0, rotAround: 'center' });
  if (gone(k) !== 'block') {
    cloud(x, me.y, s, 17, 30);
    held.stuck = { x, y: me.y - (STICK + BALL - 2.5) * s, angle };
    await animate(270, g, t => {
      Object.assign(me.pose, { legs: 'kick', eyes: 'wide' });
      me.jump = h0 - 0.5 * s * easeOut(Math.min(1, 4 * t));
      me.rot = r0 + back * 0.16 * Math.sin(3 * Math.PI * t) * (0.4 + t);
      held.flat = 1 - t; held.stuck.angle = angle + 0.05 * Math.sin(40 * t) * (1 - t);
    });
  }
  const h1 = me.jump, r1 = me.rot;
  let back1 = 0;
  await animate(300, g, t => {
    const far = back * (held.stuck ? 13 * easeIn(t) : 18 * t), up = held.stuck ? 0 : 20 * s * t * (1 - t);   // (thrown off a cushion, in an arc)
    k.go((far - back1) * s / env.S); back1 = far;
    me.jump = h1 * Math.cos(Math.PI / 2 * t) + up; me.rot = lerp(r1, r0 + back * Math.PI, easeIn(t));
  });
  if (!held.stuck) held.shown = false;
  sits(me);
  me.jump = 0;
  pound(me.x, me.y, s, 0.7);
  cloud(me.x, me.y, s, 14, 16);
  await sitsThere(g, 820, t => { me.shape.bh = me.shapes.normal.bh - (t < 0.08 ? 4 : 2); });
  getsUp(me);
  if (!held.stuck) return;
  // One pull, and it has it out again.
  turned(k, -back * dir);
  await animate(170, g, t => { me.pose.armR = 1.2 + 0.4 * Math.sin(Math.PI * t); held.stuck.angle = angle + 0.12 * Math.sin(30 * t); held.size = 1 - 0.7 * easeIn(t); });
  pound(held.x, me.y, s, 0.4);
  held.shown = false;
}

const mace = {
  id: 'mace', label: 'Comes down with the mace', wind: 600, first: FIRST, ways: { back: 1, through: 0.7 }, hits: { far: 9, high: 3, flat: true, tops: true },
  // It heaves it up over its head, and it is so heavy that it pulls it two steps back; down it sinks under it, looks up, and a wind
  // gets up round its feet.
  async ready(k, ms) {
    // (How high it will go is settled now, whatever ends meanwhile: me.leap.)
    const { me, g, dir, S } = k, held = k.held = Object.assign(maceOf(g), { leap: me.leap ?? 1 }), s = me.s;
    turned(k);
    if (S.foe.y - me.y > DEEP * env.S) S.power = 2;
    comesOut(g, held, 140).catch(() => {});
    let next = 0.5, went = 0;
    await animate(ms, g, t => {
      const heaved = easeOut(part(t, 0, 0.3)), pulled = Math.sin(Math.PI * part(t, 0.12, 0.62)), low = smooth(part(t, 0.52, 0.78)), back = 4 * smooth(part(t, 0.2, 0.5));
      hold(me, held, lerp(1.9, 3.4, heaved), lerp(1.1, 0, heaved) - 0.8 * pulled);
      k.go(-dir * (back - went), true); went = back;
      press(me, Math.round(4 * low));
      me.rot = -dir * 0.24 * pulled + (t > 0.8 ? 0.02 * Math.sin(80 * t) : 0);
      me.pose.eyes = t > 0.5 ? 'up' : dir > 0 ? 'right' : 'left';
      if (t > 0.45) swirl(me, part(t, 0.45, 1));
      if (t > next) { next += 0.2; pound(me.x, me.y, s, 0.25); }
    });
  },
  async strike(k, ms) {
    const { me, held } = k;
    me.rot = 0;
    pound(me.x, me.y, me.s, 0.8);
    gust(me, me.x, me.y, 0.8);
    try { await comesDown(k, held, ms, 0); } finally { props.delete(held); }
  },
};
export default mace;
