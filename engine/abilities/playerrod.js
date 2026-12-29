// The fishing rod of the player skins: a spool of its own thread on a stick, and a steel hook as big as a hand. The hook goes round
// over its head and off it flies. If it catches the other one's clothes, one pull, and there they stand, face to face, for as long
// as it takes to blink; then comes a plain blow. One that is much heavier stays where it is, and it is the rod that pulls its
// owner over there, feet first.
//
// Catching nothing it pulls all the same, with all its might: down it goes on its bottom, and the hook comes back and lands on its
// own head. From one that holds a cushion up it gets the cushion, in its face.

import { env, clamp, lerp, rand, animate, wait, easeOut, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { ownColor, drawBlock, burst } from './playerblocks.js';
import { STEEL, WOOD, AIR, LIT, SHADE, TAU, gone, inHand, hold, comesOut, putAway, paint, thread, hanging, threadOf, turned, press, sits, getsUp, sitsThere, pound, cloud, rush, high, easeIn, smooth, part } from './playersewing.js';

const STICK = 17;                // from its hand to the rod's tip, its pixels
const HEAVY = 1.6;               // so many times as heavy as itself: it isn't pulled over
const FACE = 3;                  // how much air there is between the two, face to face (screen-size pixels)

// ---------- the rod ----------
export function drawRod(me, x, y, angle, u, bent, spin) {
  const main = ownColor(me, 'main'), bright = ownColor(me, 'bright'), second = ownColor(me, 'second');
  paint(x, y, angle, u, box => {
    // The stick gives, the more the nearer to its tip.
    for (let i = -2; i < STICK; i += 0.5) { const w = lerp(2, 1, clamp(i / STICK, 0, 1)), at = bent * (Math.max(0, i) / STICK) ** 2; box(at - w / 2, -i - 0.5, w, 0.7, i < 4 && i > 1 ? second : WOOD[0]); box(at, -i - 0.5, w / 2, 0.7, SHADE); }
    box(bent - 1, -STICK - 0.4, 2, 1.1, STEEL[1]);
    // The spool with its thread, wound round it.
    box(-3.6, -9, 5, 1.1, WOOD[1]); box(-3.6, -4.4, 5, 1.1, WOOD[2]); box(-3.2, -7.9, 4.2, 3.5, main);
    for (let r = 0; r < 3; r++) box(-3.2 + ((spin + r * 1.4) % 4.2), -7.9 + r * 1.15, Math.min(1.4, 4.2 - ((spin + r * 1.4) % 4.2)), 1, bright);
    box(-3.2, -7.9, 0.8, 3.5, LIT); box(0.2, -7.9, 0.8, 3.5, SHADE);
  });
}
// Down the shank, round the bend and up to the point, thinner and thinner: [x, y, how thick], from the ring it hangs on.
const BEND = 2.6, HOOK = [...Array(10).keys()].map(i => [0, i * 0.5, 1.2]).concat([...Array(16).keys()].map(i => [BEND * (1 - Math.cos(Math.PI * i / 15)), 4.6 + BEND * Math.sin(Math.PI * i / 15), 1.2 - 0.02 * i]), [[2 * BEND, 4, 0.8], [2 * BEND, 3.4, 0.6], [2 * BEND, 2.9, 0.4]]);
export function drawHook(x, y, angle, u) {
  paint(x, y, angle, u, box => {
    for (const [dx, dy, color] of [[0.25, 0.25, STEEL[2]], [0, 0, STEEL[1]]]) {
      box(-1.1 + dx, -2 + dy, 2.2, 0.7, color); box(-1.1 + dx, -2 + dy, 0.7, 2.2, color); box(0.4 + dx, -2 + dy, 0.7, 2.2, color);
      for (const [l, t, w] of HOOK) box(l - w / 2 + dx, t - w / 2 + dy, w, w, color);
      box(2 * BEND - 1.4 + dx, 3.9 + dy, 1.4, 0.7, color);           // (its barb)
    }
    for (const [l, t, w] of HOOK) box(l - w / 2, t - w / 2, w * 0.4, w * 0.5, STEEL[0]);
  });
}
// The rod in its hand with all that hangs on it: the hook at `hook` on screen ({ x, y, angle }), a cushion on it or not.
function rodOf(k) {
  const { me, dir, g } = k, s = me.s, held = inHand(g, (hand, angle, u) => {
    drawRod(me, hand.x, hand.y, angle, u, held.bent * dir, held.spin);
    const off = held.bent * dir * u, tip = { x: hand.x + Math.sin(angle) * STICK * u + Math.cos(angle) * off, y: hand.y - Math.cos(angle) * STICK * u + Math.sin(angle) * off };
    held.tip = tip;
    const at = held.hook ?? { x: tip.x, y: tip.y + 5 * u, angle: 0 };
    const far = Math.hypot(at.x - tip.x, at.y - tip.y), p = hanging(tip, at, held.slack * far * 0.16, held.wave * u, 2);
    thread(t => { const q = p(t); return { x: q.x, y: Math.min(q.y, held.floor ?? Infinity) }; }, 0.85 * s, threadOf(me));
    drawHook(at.x, at.y, at.angle ?? 0, u * 1.15);
    if (held.cushion) drawBlock(k.foe, at.x, at.y + 6 * s, { rot: clockNow() / 90 * dir, mood: 'falls' });
  });
  return Object.assign(held, { bent: 0, spin: 0, slack: 1, wave: 0, hook: null, tip: null, cushion: false, floor: null });
}

// ---------- it has the other one ----------
async function pulls(k, held) {
  const { me, foe, S, g, dir } = k, s = me.s, U = env.S, wide = o => (o.shape.bw / 2) * o.s, y0 = S.y, x0 = S.x;
  const on = () => { held.hook = { x: S.x - dir * 1.5 * s, y: S.y - 3 * foe.s, angle: dir > 0 ? 0.5 : -0.5 }; };
  const digs = t => { me.rot = -dir * lerp(0.05, 0.42, t); hold(me, held, lerp(1.5, 2.7, t), lerp(1.5, -0.35, t)); };
  // It has hold: the thread goes tight, and the other one notices.
  fx.burst(S.x, S.y, s, [STEEL[0], '#FFE38A'], 7, 8, 0, 240);
  await animate(120, g, t => { on(); held.slack = 1 - t; held.wave = 0.8 * (1 - t); held.bent = 3 * t; digs(0.25 * t); });
  const heavy = k.weight * HEAVY < (foe.shapes.normal.bw * (foe.shapes.normal.bh + foe.shapes.normal.leg)) / 170;
  if (heavy) await flown(k, held, on);
  else {
    // One pull. Over it comes, through the air, and lands right in front of it.
    pound(me.x, me.y, s, 0.5);
    const x1 = me.x + dir * (wide(me) + wide(foe) + FACE * U) - dir * Math.max(0, foe.shape.bw / 2 - 2) * foe.s, ground = me.y - Math.max(0, (foe.shape.bh + foe.shape.leg) / 2 - 2) * foe.s, high1 = clamp(Math.abs(x1 - x0) * 0.22, 6 * U, 16 * U);
    await animate(clamp(Math.abs(x1 - x0) / U * 5, 230, 340), g, t => {
      const e = t * (0.45 + 0.55 * t);
      S.x = lerp(x0, x1, e); S.y = lerp(y0, ground, e) - 4 * high1 * t * (1 - t);
      foe.rotAround = 'center'; foe.rot = -dir * 0.5 * Math.sin(Math.PI * t);
      on(); held.bent = 3.5 * (1 - 0.6 * t); held.spin += 0.9; digs(0.25 + 0.75 * easeOut(t));
      rush(foe.x + dir * (wide(foe) + s), foe.y - foe.jump - high(foe) * 0.5, foe.s, 0, 4, -dir, 0);
    });
    foe.rot = 0;
    pound(foe.x, me.y, s, 0.5);
    // Face to face.
    held.slack = 1; held.bent = 0;
    Object.assign(foe.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: dir > 0 ? 'left' : 'right' });
    S.still = true;
    held.shown = false;
    turned(k);
    await animate(170, g, t => { me.rot = -dir * lerp(0.42, 0.3, easeOut(t)); me.pose.armR = lerp(2.7, -0.9, easeOut(Math.min(1, 1.5 * t))); if (t > 0.45) foe.pose.eyes = 'wide'; });
    S.still = false;
  }
  await strikes(k);
}
// The other one doesn't budge, and it is pulled over there itself, feet first.
async function flown(k, held, on) {
  const { me, foe, S, g, dir } = k, s = me.s;
  S.still = true;
  await animate(130, g, t => { on(); held.bent = 5 * t; me.rot = -dir * (0.4 - 0.75 * t); me.pose.legs = 'walk'; });
  me.rotAround = 'center';
  const from = k.gap();
  let went = 0;
  await animate(clamp(from * 6, 170, 300), g, t => {
    const x = (from - 1) * easeIn(t);
    k.go(dir * (x - went)); went = x;
    me.jump = 4 * 6 * s * t * (1 - t) + 3 * s * t; me.rot = -dir * 1.2 * smooth(t);
    on(); held.spin += 1.2; held.bent = 5 * (1 - t); hold(me, held, 2.2, 0.4);
    rush(me.x - dir * 9 * s, me.y - me.jump - high(me) * 0.45, s, 0, 4, dir, 0);
  });
  held.shown = false;
}
// The plain blow after it: a punch with everything it has, and off the other one goes.
async function strikes(k) {
  const { me, foe, S, g, dir } = k, U = env.S, x0 = S.x, y0 = S.y, kicked = me.jump > 0, r0 = me.rot;
  if (!kicked) await animate(80, g, t => { me.pose.armR = lerp(-0.9, 1.65, easeIn(t)); me.rot = lerp(r0, dir * 0.3, t); });
  S.at = { x: foe.x - dir * (foe.shape.bw / 2) * foe.s, y: foe.y - foe.jump - high(foe) * 0.6 };
  S.hit = 1;
  await wait(60, g);
  // (It has hold of it still: it is thrown.)
  const far = (kicked ? 9 : 24) * U, h1 = (kicked ? 1 : 9) * U, j0 = me.jump, r1 = me.rot;
  foe.rotAround = 'center';
  await animate(kicked ? 330 : 430, g, t => {
    foe.rot = kicked ? dir * 0.2 * Math.sin(Math.PI * t) : dir * TAU * easeOut(t);
    S.x = clamp(x0 + dir * far * easeOut(t), 6 * foe.s, env.W - 6 * foe.s); S.y = y0 - 4 * h1 * t * (1 - t);
    if (kicked) { me.jump = j0 * (1 - t) + 4 * 7 * me.s * t * (1 - t); me.rot = lerp(r1, -dir * TAU, t); k.go(-dir * 0.6); } else { me.rot = r1 * (1 - easeOut(Math.min(1, 1.6 * t))); me.pose.armR = lerp(1.65, 0, easeOut(Math.max(0, 2 * t - 1))); }
  });
  Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
}

// ---------- it has nothing ----------
async function empty(k, held) {
  const { me, foe, S, g, dir } = k, s = me.s, U = env.S, low = me.y - 0.6 * s, blocked = gone(k) === 'block', from = { ...held.hook };
  S.fell = true;
  if (blocked) { S.hooked = true; held.cushion = true; }
  else {
    // Past the other one, and down behind it.
    const x1 = from.x + dir * 16 * U;
    await animate(200, g, t => { held.hook = { x: lerp(from.x, x1, t), y: lerp(from.y, low - 5 * s, t * t), angle: from.angle + dir * 2.5 * t }; held.slack = 0.6 * t; });
  }
  // It has felt something. It digs its heels in and pulls, with all its might...
  const at = { ...held.hook };
  me.pose.eyes = 'closed';
  await animate(150, g, t => { me.rot = -dir * 0.3 * easeOut(t); hold(me, held, lerp(1.4, 2.5, t), lerp(1.45, 0.2, t)); held.bent = 4 * t; held.slack = 0.6 * (1 - t); press(me, Math.round(2 * t)); });
  pound(me.x, me.y, s, 0.4);
  // ... and there was nothing on it: over it goes, and the hook comes back on its own.
  const head = () => ({ x: me.x + dir * 0.5 * s, y: me.y - me.jump - high(me) - 4 * s });
  let went = 0, sat = false;
  await animate(430, g, t => {
    const back = 8 * easeOut(Math.min(1, 2 * t)), to = head();
    if (!sat) { k.go(-dir * (back - went)); went = back; }
    held.hook = { x: lerp(at.x, to.x, t), y: lerp(at.y, to.y, easeIn(t)) - 4 * 17 * U * t * (1 - t), angle: at.angle - dir * 9 * t };
    held.slack = 0; held.bent = 4 * (1 - Math.min(1, 3 * t)); held.spin += 1;
    if (t < 0.4) { me.rot = -dir * lerp(0.3, 1.1, t / 0.4); me.jump = 4 * 2 * s * (t / 0.4) * (1 - t / 0.4) + 3 * s * (t / 0.4); me.pose.legs = 'spread'; hold(me, held, 2.6, 0.2); }
    else if (!sat) { sat = true; held.shown = true; sits(me); me.jump = 0; pound(me.x, me.y, s, 0.7); cloud(me.x, me.y, s, 12, 10); }
    if (sat) hold(me, held, 0.9, 1.25);
  });
  // On its own head.
  const top = head();
  fx.burst(top.x, top.y + 3 * s, s, [STEEL[0], '#FFD84A'], 9, 9, 20, 300);
  if (blocked) { held.cushion = false; burst(foe, { x: top.x, y: top.y + 6 * s }, 9); burst(foe, { x: top.x, y: top.y + 6 * s }, 9); }
  held.floor = low; held.slack = 2.2;
  await sitsThere(g, 760, t => {
    me.shape.bh = me.shapes.normal.bh - (t < 0.1 ? 4 : 2);
    const h = head();
    held.hook = { x: h.x, y: h.y + (2 - 7 * Math.abs(Math.sin(Math.PI * Math.min(1, 3 * t))) * (t < 0.33 ? 1 : 0)) * s, angle: dir * 0.25 };
    hold(me, held, 0.9, 1.25);
  });
  held.shown = false;
  getsUp(me);
}

export default {
  id: 'rod', label: 'Casts its fishing rod', far: true, wind: 560, first: gap => 90 + clamp(gap * 4.5, 130, 340), ways: { under: 1, hop: 0.8, back: 0.5 },
  // The rod back over its shoulder, and the hook goes round over its head, once, twice.
  async ready(k, ms) {
    const { me, g, dir } = k, held = k.held = rodOf(k), s = me.s;
    turned(k);
    comesOut(g, held, 130).catch(() => {});
    let went = 0;
    await animate(ms, g, t => {
      const back = 4 * smooth(part(t, 0, 0.35)), a = dir * TAU * (0.2 + 1.9 * t * (0.5 + 0.5 * t)), r = lerp(4, 9, smooth(part(t, 0, 0.5))) * s;
      k.go(-dir * (back - went), true); went = back;
      hold(me, held, lerp(1.6, 3.3, smooth(part(t, 0, 0.35))), lerp(1.2, -0.25, smooth(part(t, 0, 0.35))) + 0.16 * Math.sin(a));
      me.rot = -dir * 0.15 * smooth(part(t, 0.2, 0.8));
      if (held.tip) held.hook = { x: held.tip.x + Math.cos(a) * r, y: held.tip.y - 2 * s + Math.sin(a) * r * 0.35, angle: a };
      held.slack = 0; held.wave = 0.5;
      if (held.hook && t > 0.35) fx.emit({ kind: 'square', x: held.hook.x, y: held.hook.y + 3 * s, life: 150, size: 0.7, color: AIR[1], fade: 0.8 });
    });
  },
  async strike(k, ms) {
    const { me, S, g, dir, held } = k, s = me.s;
    try {
      // The whip, and off flies the hook, the thread running off the spool.
      const from = { ...(held.hook ?? { x: me.x, y: me.y - 1.6 * high(me), angle: 0 }) };
      await animate(ms, g, t => {
        const whip = easeOut(Math.min(1, t * ms / 110)), e = part(t * ms, 45, ms), to = { x: S.x - dir * 1.5 * s, y: S.y - 3 * s };
        hold(me, held, lerp(3.3, 1.45, whip), lerp(-0.25, 1.5, whip)); me.rot = dir * lerp(-0.15, 0.2, whip);
        held.bent = -5 * Math.sin(Math.PI * Math.min(1, t * ms / 130)); held.spin += 1.5; held.wave = 1.6 * (1 - e);
        const x = lerp(from.x, to.x, e), y = lerp(from.y, to.y, easeInOut(e)) - 4 * 3 * s * e * (1 - e);
        held.hook = { x, y, angle: from.angle + dir * TAU * 1.5 * e };
        if (e > 0) fx.emit({ kind: 'square', x, y: y + rand(0, 3) * s, life: 140, size: 0.7, color: AIR[1], fade: 0.8 });
      });
      held.hook.angle = dir * 0.5;
      const x = S.x;
      if (S.mode === 'on') S.x = x;                      // (it takes hold, if the other one is still there)
      if (S.mode === 'held') await pulls(k, held);
      else { S.hit = 1; if (!S.connected) await empty(k, held); }
      if (held.shown) await putAway(g, held);
    } finally { props.delete(held); }
  },
};
