// Up on a firework (the player skins). It sticks a party rocket in the ground, a paper one in its own
// colors with a pompom and streamers, puts one of its blocks on top (playerblocks.js) and sits on
// that. A match, the fuse burns down, it covers its ears. Nothing. It takes its hands down, looks left
// and right, and hangs over the side to see what's wrong under there. That's when it goes: it's
// carried off upside down, pulls itself up on the way, and over the window the rocket slips out from
// under it and goes off by itself, in every color. It comes down on its cushion, which is still
// smoking and slowly goes flat under it while it watches.
//
// It comes now and then instead of stacking and bridging (playerbridge.js), and only where there's
// room for it: a bit of ground, not too far, and some sky. Where there isn't, it goes its usual way.

import { doing, bystander } from '../records.js';
import { glance } from './recipient.js';
import { clockNow, later } from '../clock.js';
import { env, animate, wait, chance, clamp, lerp, rand, pick, easeInOut, easeOut } from '../core.js';
import { cast, spotPoint, spotScale, setShape, pulse, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { HIGH, blockWork, ownColor } from './playerblocks.js';
import { cross, leap } from './playerbridge.js';
import { free } from './company.js';

const LOW = 24, HIGHEST = 190, FAR = 120;   // how much higher it goes, and how far aside, at most (its pixels)
const STEM = 4, TUBE = 6, HAT = 3;          // the rocket, from the ground up: its stick, the paper tube, the cone
const LIES = STEM + TUBE + HAT - 1;         // where the block lies on it,
const SEAT = LIES + HIGH;                   // and where it sits on that
const ASIDE = 11;                // it sticks the rocket in the ground this far beside itself
const SKY = 46;                  // the sky it needs above where it's going
const HANGS = 2.7;               // how far it's turned over, hanging over the side (radians)
const BURNS = 480, NOTHING = 470, LOOKS = 480;   // ms: the fuse, nothing at all, and looking what's wrong
const CREAM = '#FBE7BE', GOLD = '#FFD25A', WOOD = ['#C99A62', '#A97B48'], FUSE = ['#8E7B66', '#6C5B4A'];
const FIRE = ['#FFF6D0', '#FFD25A', '#FF9B3D', '#F0592E'], SMOKE = ['#E4E1DC', '#C9C5BF', '#AFAAA3'], DUST = ['#E9E2D8', '#D8CFC2'];

const smooth = t => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
const curve = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;

// Where the rocket goes: { x: on its own surface (screen), side: the side of it that's on }, or null
// where there's no room for all this.
export function rocketSpot(me, spot, from) {
  const s = me.s, own = from?.geom?.(), target = baseOf(spot), end = target?.geom?.() && spotPoint(me, spot);
  if (!own || !end || Math.abs(own.y - me.y) > 3 * s) return null;
  const rise = (own.y - end.y) / s, away = (end.x - me.x) / s;
  if (rise < LOW || rise > HIGHEST || Math.abs(away) > FAR || end.y < SKY * s || !visibleOn(target, end.x, end.y, s)) return null;
  const first = Math.sign(away) || 1;
  for (const side of [first, -first]) {
    const x = me.x + side * ASIDE * s;
    if (x - 7 * s < Math.max(0, own.x1) || x + 7 * s > Math.min(env.W, own.x2) || !visibleOn(from, x, own.y, s)) continue;
    return { x, side };
  }
  return null;
}

// ---------- the rocket ----------
// at(): where its stick meets the ground (or would) on screen; it's turned by rot round that. below:
// how much of the stick shows under that point; fuse: how much of the fuse is left (0: none).
function rocketProp(me, side) {
  const strong = (part, instead) => { const c = ownColor(me, part); return c.startsWith('rgba(255') ? instead : c; };   // (one it doesn't have)
  const rocket = { kind: 'partyrocket', owner: me, at: null, rot: 0, size: 1, below: 4, fuse: 0,
    // The place c pixels to the side of its middle and u up along it, on screen.
    point(c, u) { const q = rocket.at(), s = me.s * rocket.size, cos = Math.cos(rocket.rot), sin = Math.sin(rocket.rot); return { x: q.x + (c * cos + u * sin) * s, y: q.y - (u * cos - c * sin) * s }; },
    // The fuse, from the tube (0) in a bow out and up to the hand of whoever sits on it (1).
    onFuse: t => rocket.point(side * curve(2.5, 15, 10, t), curve(STEM + 0.5, STEM - 2, SEAT + 4, t)),
    draw(now) {
      if (!rocket.at) return;
      const ctx = env.ctx, s = me.s, q = rocket.at(), main = ownColor(me, 'main'), bright = strong('bright', main);
      ctx.save();
      ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(rocket.rot); ctx.scale(rocket.size, rocket.size);
      const box = (c, u, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, -(u + h) * s, w * s, h * s); };
      box(-1, -rocket.below, 1, STEM + rocket.below, WOOD[0]); box(0, -rocket.below, 1, STEM + rocket.below, WOOD[1]);
      // Two streamers hang from it, waving.
      for (const [c, color, n] of [[-4, GOLD, 5], [3, bright, 4]]) for (let k = 0; k < n; k++) box(c + Math.round(Math.sin(now / 130 + k * 0.9 + c) * k * 0.3), STEM - 1 - k, 1, 1, color);
      // The tube, striped like a paper straw, with a frill at its end.
      box(-3, STEM, 6, TUBE, CREAM);
      for (let u = 0; u < TUBE; u++) for (let c = 0; c < 6; c++) if ((c + u) % 4 < 2) box(c - 3, STEM + u, 1, 1, main);
      box(-3, STEM, 1, TUBE, 'rgba(255,255,255,0.3)'); box(2, STEM, 1, TUBE, 'rgba(0,0,0,0.18)');
      for (let c = -4; c < 4; c++) box(c, STEM, 1, 1, c % 2 ? GOLD : CREAM);
      // A paper cone with a pompom.
      for (let r = 0; r < HAT; r++) { box(r - 4 + (r > 0), STEM + TUBE + r, 8 - 2 * r - 2 * (r > 0), 1, bright); box(r - 4 + (r > 0), STEM + TUBE + r, 1, 1, 'rgba(255,255,255,0.35)'); }
      box(-1, STEM + TUBE + HAT, 2, 2, GOLD); box(-1, STEM + TUBE + HAT + 1, 1, 1, '#FFF1B8');
      ctx.restore();
      if (rocket.fuse > 0) for (let k = 0; k <= 26 * rocket.fuse; k++) { const f = rocket.onFuse(k / 26); ctx.fillStyle = FUSE[(k >> 1) % 2]; ctx.fillRect(Math.round(f.x - s / 2), Math.round(f.y - s / 2), s, s); }
    } };
  props.add(rocket);
  return rocket;
}

// A match in its hand, burning once it's lit.
function matchProp(me, arm) {
  const match = { kind: 'match', owner: me, lit: false, drawFront(now) {
    const h = handPoint(me, arm), s = me.s, ctx = env.ctx, box = (c, r, w, k, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(h.x + (c - 0.5) * s), Math.round(h.y + (r - 0.5) * s), w * s, k * s); };
    box(0, -3, 1, 3, '#EBCF9E'); box(0, -4, 1, 1, '#C8473A');
    if (match.lit) { const f = Math.floor(now / 70) % 2; box(0, -5, 1, 1, FIRE[1]); box(f ? 0 : -1, -6, 1, 1, FIRE[2]); box(0, -4, 1, 1, FIRE[0]); }
  } };
  props.add(match);
  return match;
}

const spit = (q, s, angle, n, speed = 1) => { for (let k = 0; k < n; k++) { const a = angle + rand(-0.35, 0.35), v = rand(16, 34) * speed * s; fx.emit({ kind: 'square', x: q.x, y: q.y, vx: Math.sin(a) * v, vy: Math.cos(a) * v, g: 20 * s, life: rand(160, 340), size: rand(0.5, 0.95), color: pick(FIRE), shrink: true, fade: 1 }); } };
const smoke = (x, y, s, n = 1, wide = 4) => { for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-wide, wide) * s, y, vx: rand(-2, 2) * s, vy: -rand(3, 8) * s, life: rand(550, 1050), size: rand(1.3, 2.5), color: pick(SMOKE), wobble: true, fade: 0.8 }); };

// Bang: a flower of sparks in every color, each ray a big one with smaller ones behind it, round a
// golden heart, and a twinkle after it.
function flower(x, y, s, event) {
  fx.burst(x, y, s, ['#FFFFFF', '#FFF6D0'], 10, 13, 0, 260);
  const ray = (a, v, size, color, life) => fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v * s, vy: Math.sin(a) * v * s, g: 9 * s, life: life * rand(0.9, 1.1), size, color, shrink: true, fade: 1 });
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2, v = 25 * rand(0.94, 1.06), hue = Math.round((k / 14) * 360);
    ray(a, v, 2.4, `hsl(${hue} 95% 62%)`, 1000); ray(a, v * 0.82, 1.7, `hsl(${hue} 95% 70%)`, 880); ray(a, v * 0.64, 1.1, `hsl(${hue} 95% 78%)`, 760);
  }
  for (let k = 0; k < 9; k++) ray((k / 9) * Math.PI * 2 + 0.3, 9, 1.6, GOLD, 820);
  for (let k = 0; k < 7; k++) { const a = rand(0, Math.PI * 2), d = rand(8, 20) * s; later(() => !event?.over && fx.star(x + Math.cos(a) * d, y + Math.sin(a) * d + 3 * s, 420), 330 + k * 60); }
}
// The others look up at it.
export function lookUp(me, ms = 900) {
  for (const o of cast) if (free(me, o) && bystander(o, 'look') && o.pose.eyes === 'center' && Math.hypot(o.x - me.x, o.y - me.y) < 170 * me.s) later(glance(o, 'up'), ms);
}

// ---------- the trip ----------
// plan: rocketSpot()'s, for whoever has asked already.
export async function blastOff(spot, g, from, plan = rocketSpot(g.me, spot, from)) {
  if (!plan) return cross(spot, g, from);
  const me = g.me, p = me.pose, s = me.s, { side } = plan, near = side > 0 ? 'armR' : 'armL', other = side > 0 ? 'armL' : 'armR', toward = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
  let end = spotPoint(me, spot), foot = { x: plan.x, y: me.y }, match = null, work = null, block = null;
  const dx = plan.x - from.geom().x1, live = () => (end = spotPoint(me, spot) || end);
  const ground = () => { const q = from.geom(); if (q) foot = { x: q.x1 + dx, y: q.y }; return foot; };
  const rocket = rocketProp(me, side);
  // It sits on the block on the rocket, or hangs over its side (over: 0 to 1).
  const ride = (over = 0) => { const q = rocket.point(side * 4 * over, SEAT - work.dip(block)); me.x = q.x; me.y = q.y; me.rot = rocket.rot + side * HANGS * over; };
  try {
    // Out of its pocket and into the ground with it.
    setShape(me, 'normal', 'front');
    p.eyes = toward;
    const hand = () => { const h = handPoint(me, side > 0 ? 'R' : 'L'); return { x: h.x, y: h.y + 2 * s }; };
    rocket.at = hand;
    await animate(270, g, t => { rocket.size = 0.3 + 0.7 * easeOut(t); p[near] = 2.2 * easeOut(t); });
    await wait(70, g);
    const h = hand();
    pulse(me, 'squash');
    await animate(190, g, t => { const q = ground(), k = t * t; const at = { x: lerp(h.x, q.x, easeOut(t)), y: lerp(h.y, q.y, k) }; rocket.at = () => at; rocket.below = lerp(4, 0, k); p[near] = lerp(2.2, 0.8, t); });
    rocket.at = ground;
    for (let k = 0; k < 5; k++) fx.emit({ kind: 'square', x: foot.x + rand(-3, 3) * s, y: foot.y, vx: rand(-9, 9) * s, vy: -rand(3, 8) * s, g: 30 * s, life: rand(200, 320), size: 0.7, color: DUST[k % 2], shrink: true, fade: 0.9 });
    // A block on top, and it on top of that. Careful...
    work = blockWork(me, ground);
    block = work.put(0, HIGH);
    work.place = b => { const q = rocket.point(0, LIES + (HIGH - b.squeezed) / 2), gap = b.squeezed / 2 * s; return { x: q.x + Math.sin(rocket.rot) * gap, y: q.y - Math.cos(rocket.rot) * gap + HIGH / 2 * s, rot: rocket.rot }; };
    await animate(170, g, t => { p[near] = lerp(1.9, 1.2, t); rocket.rot = side * 0.07 * Math.sin(t * 9) * (1 - t); });
    rocket.rot = 0;
    setShape(me, 'side', 'side', side);
    await wait(80, g);
    await leap(g, () => rocket.point(0, SEAT), { over: 9, ms: 330 });
    setShape(me, 'normal', 'front');
    Object.assign(p, { sit: true, eyes: 'center' });
    work.tread(block);
    await animate(330, g, t => { rocket.rot = side * 0.15 * Math.sin(t * 11) * (1 - t); ride(); p.armL = 1.5 + 0.7 * Math.sin(t * 15) * (1 - t); p.armR = 1.5 - 0.7 * Math.sin(t * 15) * (1 - t); });
    rocket.rot = 0;
    // A match. The fuse burns, down and round and in, and it covers its ears.
    rocket.fuse = 1;
    match = matchProp(me, side > 0 ? 'R' : 'L');
    p[other] = 'side'; p.eyes = toward;
    await animate(250, g, t => { ride(); match.lit = t > 0.35; p[near] = lerp(0.6, 1.62, easeOut(t)); });
    await animate(110, g, () => { ride(); spit(rocket.onFuse(1), s, Math.PI, 1, 0.6); });
    props.delete(match);
    Object.assign(p, { armsFront: true, eyes: 'closed' });
    setShape(me, 'squash');
    await animate(BURNS, g, t => {
      ride(); rocket.fuse = 1 - t;
      p.armL = p.armR = lerp(1.6, 2.8, clamp(t * 4, 0, 1));
      const q = rocket.onFuse(rocket.fuse);
      spit(q, s, Math.PI, 2, 0.55); if (chance(0.3)) smoke(q.x, q.y, s, 1, 0.5);
    });
    // Nothing.
    rocket.fuse = 0;
    { const q = rocket.point(0, STEM); smoke(q.x, q.y, s, 2, 1); }
    await animate(NOTHING, g, () => ride());
    setShape(me, 'normal');
    p.eyes = 'center';
    await animate(150, g, t => { ride(); p.armL = p.armR = lerp(2.8, 0.25, t); });
    p.armsFront = false;
    for (const eyes of [back, toward]) { p.eyes = eyes; await animate(190, g, () => ride()); }
    // What's wrong under there? It hangs over the side and taps on it.
    Object.assign(p, { sit: false, legs: 'spread', eyes: 'center' });
    await animate(290, g, t => { ride(easeInOut(t)); p.armL = p.armR = lerp(0.25, 2.3, t); });
    p.eyes = toward;                                         // (upside down, that's toward the rocket)
    await animate(LOOKS, g, t => { rocket.rot = 0.03 * Math.sin(t * 22); ride(1); p[near] = 1.5 + 0.35 * Math.sin(t * 22); });
    // Oh.
    p.eyes = 'wide'; rocket.rot = 0;
    await animate(120, g, () => { ride(1); p.armL = p.armR = 1.6; for (const out of [-1.2, 1.2]) spit(rocket.point(0, STEM), s, out, 2); });

    // Off it goes, slowly and then not slowly at all, with it hanging on; on the way it pulls itself up.
    const start = ground(), high = clamp(live().y / s - 34, 12, 24), over = (end.x - start.x) * 0.62;
    const top = () => ({ x: start.x + over, y: live().y - (high - LIES) * s });
    lookUp(me, 1500);
    let at = start;
    rocket.at = () => at;
    await animate(clamp(480 + (start.y - end.y) / s * 4, 600, 1000), g, t => {
      const q = top(), k = t ** 1.8, dk = 0.02, bow = (n, axis) => curve(start[axis], axis === 'x' ? start.x : lerp(start.y, q.y, 0.65), q[axis], n);
      at = { x: bow(k, 'x'), y: bow(k, 'y') };
      const ahead = clamp(k + dk, dk, 1), behind = ahead - dk, vx = bow(ahead, 'x') - bow(behind, 'x'), vy = bow(ahead, 'y') - bow(behind, 'y');
      rocket.below = Math.min(4, k * 40);
      rocket.rot = clamp(Math.atan2(vx, -vy), -0.7, 0.7) * smooth(t * 2) + 0.09 * Math.sin(t * 26);
      const hangs = 1 - smooth((t - 0.32) / 0.4);
      ride(hangs);
      p.sit = hangs < 0.15; p.legs = hangs < 0.15 ? 'stand' : 'kick';
      const wave = 0.6 * Math.sin(clockNow() / 42);
      p.armL = 1.8 + wave; p.armR = 1.8 - wave;
      const fire = rocket.point(0, STEM - 1), under = rocket.point(0, LIES);
      if (start.y - at.y < 7 * s) for (const out of [-1.35, 1.35]) spit(fire, s, out, 2); else spit(fire, s, -rocket.rot, 4, 1.3);   // (along the ground first)
      if (chance(0.6)) smoke(fire.x, fire.y, s, 1, 2); if (chance(0.5)) smoke(under.x, under.y, s, 1, 4);
    });

    // Over the window the rocket slips out from under it, up and away, and goes off. It comes down on
    // its cushion.
    const from0 = { ...at }, way = Math.sign(end.x - start.x) || side, seat0 = rocket.point(0, LIES), burstAt = { x: from0.x - way * 9 * s, y: Math.max(16 * s, seat0.y - 34 * s) };
    let seat = seat0, tilt = rocket.rot, gone = false;
    const rest = () => { me.x = seat.x + Math.sin(tilt) * (HIGH - block.squeezed) * me.s; me.y = seat.y - (Math.cos(tilt) * (HIGH - block.squeezed) - work.dip(block)) * me.s; me.rot = tilt; };
    work.place = b => { const u = me.s, gap = (HIGH - b.squeezed) / 2; return { x: seat.x + Math.sin(tilt) * gap * u + Math.sin(tilt) * b.squeezed / 2 * u, y: seat.y - Math.cos(tilt) * (gap + b.squeezed / 2) * u + HIGH / 2 * u, rot: tilt }; };
    Object.assign(p, { sit: true, legs: 'stand', eyes: 'center' });
    const scale = spotScale(me, spot), tilt0 = tilt;
    await animate(600, g, t => {
      const e = live(), fly = clamp(t / 0.62, 0, 1);
      if (fly < 1) {
        at = { x: curve(from0.x, from0.x - way * 22 * s, burstAt.x, fly), y: curve(from0.y, from0.y - 4 * s, burstAt.y, fly) };
        rocket.rot = way * lerp(-0.9, 0.35, fly);
        spit(rocket.point(0, STEM - 1), s, -rocket.rot, 3);
      } else if (!gone) { gone = true; props.delete(rocket); flower(burstAt.x, burstAt.y, s, doing(me)?.event); lookUp(me); }
      me.s = Math.round(lerp(s, scale, clamp((t - 0.35) / 0.3, 0, 1)));
      seat = { x: lerp(seat0.x, e.x, t), y: lerp(seat0.y, e.y, t) - 4 * (high * 0.4 + 4) * s * t * (1 - t) };
      tilt = lerp(tilt0, 0, smooth(t * 1.6)) + way * 0.2 * Math.sin(t * 10) * (1 - t);
      rest();
      const wave = 0.5 * Math.sin(clockNow() / 50);
      p.armL = 1.9 + wave; p.armR = 1.9 - wave;
      if (chance(0.5)) smoke(seat.x, seat.y, me.s, 1);
    });
    // Flump. The cushion smokes, and goes flat under it, while it watches the last sparks.
    tilt = 0;
    work.tread(block); pulse(me, 'squash');
    fx.burst(end.x, end.y, me.s, DUST, 7, 9, 0, 320);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'up' });
    await animate(620, g, t => { seat = live(); block.squeezed = 4 * smooth((t - 0.25) / 0.75); rest(); if (chance(0.35)) smoke(seat.x, seat.y - 2 * me.s, me.s, 1, 5); });
    work.letGo();
    const y0 = me.y;
    Object.assign(p, { sit: false, eyes: 'center' });
    await animate(90, g, t => { const e = live(); me.x = e.x; me.y = lerp(y0, e.y, t); });
    pulse(me, 'squash');
    await animate(220, g, () => { const e = live(); me.x = e.x; me.y = e.y; });
  } finally {
    props.delete(rocket);
    if (match) props.delete(match);
    work?.letGo();
    Object.assign(me, { rot: 0, bob: 0, jump: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, sit: false, legs: 'stand', stride: 0, eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Firework ride',
  size: 'big',
  up: true,
  needs: { up: LOW + 2, sky: SKY },
  often: 1,
  // Where there's no room for the rocket it goes another way (blastOff).
  goes: (me, spot, from) => !!rocketSpot(me, spot, from),
  travel: (spot, g, from) => blastOff(spot, g, from),
};
