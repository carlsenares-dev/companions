// The war chariot of Ares, drawn by his fire-breathing horses. It raises its spear and calls; fire
// flashes high in the sky and the chariot comes sweeping down out of it, the horses galloping on
// the air with their manes, tails and hooves aflame, and pulls up beside it. It jumps aboard and
// they climb away in a wide, rising arc, the wheel throwing sparks, its cape streaming, the whole
// team pitching with the climb. Past the spot they bank round in a sweeping turn, glide back down
// and rein in over the spot, the horses rearing; it jumps down, and the chariot gallops off up
// into the sky and is gone in a burst of fire.
//
// The chariot is drawn in the companion's own palette letters (bronze, crimson, gold: Ares's "B",
// "R", "G" and their shades), so it takes on its skin. The horses' coats come from letters U, u and
// t of its outfit (white for his bright outfits; black without them) and their fire is its fire
// (fire.js).

import { clockNow } from '../clock.js';
import { env, density, clamp, lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { mixHex } from '../color.js';
import { stepOver } from '../travel.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { fireOf, flame, letterColor } from './fire.js';

// A horse galloping, facing right, without its legs (they're drawn turned, see horse()): its body
// and neck (K, with a sheen k and j), a glowing eye E, and its mane (M) and tail (T), which burn.
const HORSE = [
  '...............MM..kk.',
  '.............MMMMkKKk.',
  '............MMMMkKKKKK',
  '...........MMMMkKKEKKK',
  '..........MMMMkKKK.KKK',
  '.TT......MMMMkKKK...Kk',
  'TTTkkkkkkkkkKKKK......',
  'TTkjjjjjjjjkKKKK......',
  '.TkkjjjjjkkKKKKK......',
  '..KkkkkkkkKKKKK.......',
  '..KKKKKKKKKKKKK.......',
  '...KKKKKKKKKKK........',
];
const HIPS = [[3.5, 11.5], [4.5, 11.5], [12.5, 11.5], [13.5, 11.5]];   // where each leg turns (hind far, hind near, fore far, fore near)
const LEG = 5;                                            // its legs' length; the last pixel is the burning hoof
const BLACK = ['#1C1820', '#2E2836', '#433A4E'];          // a coat without its letters

// The chariot, facing right: a bronze box with a crimson front and side panel and a gold trim,
// open at the back. Row 6 is its floor, where its rider stands; columns are from the rider's middle.
const BOX = [
  '..........HhB.',
  '.........hBRd.',
  '.........BRGd.',
  'hHHHHHHHhBRRd.',
  'bBBBBBBBBRRRdd',
  'bRRRRRRRRRRRd.',
  'dddddddddddddd',
];
const BOX_LEFT = -7, FLOOR = 6;
const WHEEL = { c: [-2, 1], r: 4 };       // the wheel's middle (from the rider's feet) and its radius
const POLE = [[5, 1], [17, -6]];          // from under the box's front up to the horses' chests
const LEAD = [14, -15];                   // the near horse's top-left, from the rider's feet
const FAR = [4, -2];                      // the far horse, further on and a little higher
const REINS = [[4, -6], [18, -9]];        // from the rider's hands (chariotProp's `hands`, if it holds them elsewhere) to the near horse's mouth
const LEATHER = '#3A2414';
const SPAN = { l: -12, r: 46, t: -24, b: 10 };   // what's drawn lies within these, its pixels around the rider's feet

// The wheel's pixels around its middle, its spokes turned by `turn` (radians).
function wheelPx(turn) {
  const px = [], { r } = WHEEL;
  for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
    const d = Math.hypot(x, y);
    if (d > r + 0.5) continue;
    if (d > r - 0.6) { px.push([x, y, '@d']); continue; }                       // the rim
    if (d < 1) { px.push([x, y, '@G']); continue; }                             // the hub
    const a = Math.atan2(y, x) - turn, near = Math.abs(Math.sin(2 * a)) * d;   // four spokes
    if (near < 0.6) px.push([x, y, '@b']);
  }
  return px;
}

// One horse, facing right, its top-left at (x, y), with legs at gallop phase `phase`; its body
// rises a pixel as it pushes off.
function horse(x, y, s, phase, coat, fire, now, look) {
  const shade = { K: coat[0], k: coat[1], j: coat[2], E: fire[1] }, body = [];
  HORSE.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    body.push([c, r, ch === 'M' || ch === 'T' ? flame(fire, c, r, now, ch === 'T' ? 1.6 : 1) : shade[ch]]);
  }));
  const lift = Math.sin(phase * 2) > 0.2 ? s : 0;
  // The legs first (the far ones behind the body), each a rod turning at its hip: a rotary gallop.
  HIPS.forEach(([hc, hr], i) => {
    const fore = i >= 2, far = i % 2 === 0;
    const a = (fore ? 0.75 : 0.6) * Math.sin(phase + (fore ? 0 : Math.PI * 0.85) + (far ? 0.5 : 0)) + (fore ? 0.2 : -0.15);
    const leg = Array.from({ length: LEG }, (_, k) => [0, k, k === LEG - 1 ? flame(fire, i, k, now, 0.6) : far ? coat[0] : coat[1]]);
    drawTurned(leg, x + hc * s, y - lift + hr * s, s, -a, look, now);
  });
  blit(body, x, y - lift, s, now, look);
}

// The whole chariot facing right, its rider's feet at (x, y): the horses and the pole (back), or
// the box and the wheel (front, in front of its rider).
function drawChariot(c, x, y, now, back) {
  const { s, look } = c, at = ([dc, dr]) => ({ x: x + dc * s, y: y + dr * s });
  if (back) {
    const pole = at(POLE[0]), yoke = at(POLE[1]), len = Math.hypot(yoke.x - pole.x, yoke.y - pole.y) / s;
    drawTurned(Array.from({ length: Math.round(len) }, (_, k) => [0, -k, k % 3 ? '@b' : '@d']), pole.x, pole.y, s, Math.atan2(yoke.x - pole.x, pole.y - yoke.y), look, now);
    const lead = at(LEAD);
    horse(lead.x + FAR[0] * s, lead.y + FAR[1] * s, s, c.phase + 1.3, c.far || c.coat.map(k => mixHex(k, 0.72)), c.fire, now, look);
    horse(lead.x, lead.y, s, c.phase, c.coat, c.fire, now, look);
    return;
  }
  if (c.car) c.car(c, x, y, now);                              // another chariot's own car
  else {
    const box = [];
    BOX.forEach((row, r) => [...row].forEach((ch, k) => { if (ch !== '.') box.push([BOX_LEFT + k, r - FLOOR, '@' + ch]); }));
    blit(box, x, y, s, now, look);
    const w = at(WHEEL.c);
    blit(wheelPx(c.turn), w.x - s / 2, w.y - s / 2, s, now, look);
  }
  if (c.reins) {                                                // the reins, from its hands to the bit
    const [c0, r0] = c.hands, [c1, r1] = REINS[1], bob = Math.round(Math.sin(c.phase) * 0.6);
    blit(linePx(c0, r0, c1, r1 + bob, LEATHER), x, y, s, now, null);
  }
}

// A layer of the chariot drawn facing right into its own canvas, then put on the screen at the
// chariot's place: pitched with the climb (a smooth turn of the whole drawing), mirrored to face
// left, and squeezed narrow as it turns round.
const canvases = { back: document.createElement('canvas'), front: document.createElement('canvas') };
function place(c, now, back) {
  const cv = canvases[back ? 'back' : 'front'], cx = cv.getContext('2d'), s = c.s, dpr = density();
  const w = (SPAN.r - SPAN.l) * s, h = (SPAN.b - SPAN.t) * s, ctx = env.ctx;
  cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, w, h);
  env.ctx = cx;
  try { drawChariot(c, -SPAN.l * s, -SPAN.t * s, now, back); } finally { env.ctx = ctx; }
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(c.y));
  ctx.rotate(c.pitch);
  ctx.scale(c.dir * c.squeeze, 1);
  ctx.imageSmoothingEnabled = Math.abs(c.pitch) > 0.002;
  ctx.drawImage(cv, SPAN.l * s, SPAN.t * s, w, h);
  ctx.restore();
}

// Where a point of the chariot ([col, row] from its rider's feet, facing right) is on screen now.
export function pointAt(c, dc, dr) {
  const X = c.dir * c.squeeze * dc * c.s, Y = dr * c.s, cos = Math.cos(c.pitch), sin = Math.sin(c.pitch);
  return { x: c.x + X * cos - Y * sin, y: c.y + X * sin + Y * cos };
}

// The chariot as a prop: horses and pole behind everyone, the box and wheel in front of its rider while there's one in it.
// It gallops all the time it's there (faster with `speed`), its legs and wheel going round.
// (Exported, with ride and roughLength, for other chariots: Hades's out of the earth, Apollo's sun
// chariot.) Another chariot can bring its horses' `coat` ([body, sheen, highlight]; `far` for the far
// horse, else the coat a shade darker), their `fire` and its own `car`: car(c, x, y, now) draws the
// front layer, its rider's feet at (x, y), facing right. hands: where its rider holds the reins.
export function chariotProp(me, x, y, dir, { coat, far = null, fire, car = null, hands = REINS[0] } = {}) {
  coat = coat || ['U', 'u', 't'].map((k, i) => letterColor(me, k) || BLACK[i]);
  const c = { kind: 'chariot', owner: me, x, y, s: me.s, dir, pitch: 0, squeeze: 1, phase: 0, turn: 0, speed: 1, look: me.look,
    coat, far, fire: fire || fireOf(me), car, hands, alpha: 0, last: null, reins: false, inside: false };
  c.draw = now => {
    const dt = c.last === null ? 0 : Math.min(0.05, (now - c.last) / 1000);
    c.last = now;
    c.phase += dt * 15 * c.speed; c.turn += dt * 9 * c.speed;
    if (dt > 0 && c.alpha > 0.3) flamesOff(c, now);
    place(c, now, true);
    if (!c.inside) place(c, now, false);
  };
  c.drawFront = now => { if (c.inside) place(c, now, false); };
  props.add(c);
  return c;
}

// Flames off it as it goes: from the hooves, the manes and the wheel's rim (sparks), and now and
// then a snort of fire from the lead horse's nostrils.
function flamesOff(c, now) {
  const { s, dir, fire } = c;
  if (Math.random() < 0.85) {
    const q = pointAt(c, rand(LEAD[0] + 2, LEAD[0] + 15), LEAD[1] + 16);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * rand(6, 14) * s, vy: rand(-2, 3) * s, life: rand(220, 420), size: rand(0.5, 0.9), color: pick(fire), shrink: true, fade: 0.9 });
  }
  if (Math.random() < 0.5) {
    const q = pointAt(c, LEAD[0] + rand(9, 15), LEAD[1] + rand(0, 4));
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * rand(5, 11) * s, vy: -rand(2, 7) * s, life: rand(200, 360), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
  }
  if (Math.random() < 0.6) {                                 // sparks off the wheel's rim, trailing
    const a = rand(0.2, 1.4), q = pointAt(c, WHEEL.c[0] - Math.cos(a) * WHEEL.r, WHEEL.c[1] + Math.sin(a) * WHEEL.r);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * rand(8, 20) * s, vy: rand(-3, 5) * s, g: 25 * s,
      life: rand(220, 420), size: rand(0.3, 0.55), color: pick([fire[0], '#FFFFFF', fire[1]]), fade: 1 });
  }
  if (now > (c.nextSnort || 0)) {
    c.nextSnort = now + rand(700, 1300);
    const nose = pointAt(c, LEAD[0] + 21.5, LEAD[1] + 5.5);
    for (let k = 0; k < 8; k++) fx.emit({ kind: 'square', x: nose.x, y: nose.y, vx: dir * rand(10, 22) * s, vy: rand(-3, 4) * s, life: rand(220, 380), size: rand(0.6, 1.1), color: pick(fire), shrink: true, fade: 0.9 });
  }
}

// A point on the curve from a to d, bent toward b and c (a cubic Bezier), at t.
function bezier([a, b, c, d], t) {
  const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return { x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x, y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y };
}
export const roughLength = ([a, b, c, d]) => (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y) + Math.hypot(d.x - c.x, d.y - c.y) + Math.hypot(d.x - a.x, d.y - a.y)) / 2;

// The chariot along a curve (curve(): its control points, read live, as the spot may move) over
// ms, pitching with its climb and dive. rider: who rides it (it moves along, leaning with it).
// rear: the horses rear up at the end, reining in. fn(t) runs alongside.
export async function ride(g, c, curve, ms, { ease = easeInOut, rider = null, rear = false, fn = () => {} } = {}) {
  let last = { x: c.x, y: c.y };
  await animate(ms, g, t => {
    const q = bezier(curve(), ease(t)), dx = q.x - last.x, dy = q.y - last.y;
    let want = Math.hypot(dx, dy) > 0.2 ? c.dir * clamp(Math.atan2(dy, Math.abs(dx)), -0.24, 0.24) : c.pitch;
    if (rear && t > 0.72) want = lerp(want, -c.dir * 0.22, Math.min(1, (t - 0.72) / 0.18));
    c.pitch = lerp(c.pitch, want, 0.12);
    c.x = q.x; c.y = q.y; last = q;
    if (rider) { rider.x = c.x; rider.y = c.y; rider.rot = c.pitch; }
    fn(t);
  });
}

const HOVER = 6;   // how far above a surface the chariot hangs, so its wheel stays clear of it
const SPEED = 56;  // its pixels per second through the air, about
const TEAM = 16;   // from its rider to the middle of the team, which it turns round

export default {
  label: 'War chariot',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, W = env.W, dir = Math.sign(end.x - me.x) || (me.x > W / 2 ? -1 : 1);
    // It raises its spear and calls; fire flashes high in the sky.
    p.eyes = 'up';
    p.armR = 'up';
    await wait(380, g);
    const fire = fireOf(me);
    const sky = { x: clamp(me.x - dir * 64 * s, 20 * s, W - 20 * s), y: Math.max(-30 * s, me.y - 80 * s) };
    fx.burst(sky.x, Math.max(10 * s, sky.y + 30 * s), s, fire, 22, 14, 0, 600);
    fx.star(sky.x, Math.max(10 * s, sky.y + 30 * s), 600);
    let c = chariotProp(me, sky.x, sky.y, dir);
    try {
      // Down it sweeps out of the sky and pulls up beside it, the horses rearing.
      const stop = () => ({ x: me.x, y: me.y - HOVER * s });
      c.speed = 1.2;
      await ride(g, c, () => [sky, { x: sky.x + dir * 6 * s, y: stop().y - 8 * s }, { x: stop().x - dir * 34 * s, y: stop().y + 2 * s }, stop()], 1350,
        { ease: easeOut, rear: true, fn: t => { c.alpha = Math.min(1, t * 3); } });
      await animate(220, g, t => { c.pitch = lerp(c.pitch, 0, t); });
      p.armR = 'side'; p.eyes = dir > 0 ? 'right' : 'left';
      // Aboard: a jump up into it, turning to face the way.
      setShape(me, 'side', 'side', dir);
      await stepOver(g, c, true, () => ({ x: c.x, y: c.y }));
      setShape(me, 'side', 'side', dir);                        // (a hop lands facing you)
      me.moving = true;
      c.reins = true;
      Object.assign(p, { tail: 0.9, armR: 'side', eyes: dir > 0 ? 'right' : 'left' });
      const cape = fn => t => { const now = clockNow(); me.bob = Math.round(Math.sin(now / 110) * 0.5 * s); p.tail = 0.8 + Math.sin(now / 130) * 0.15; fn(t); };
      // Where it reins in: above the spot.
      const goal = () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
      const from = { x: c.x, y: c.y }, b0 = goal(), D = Math.abs(b0.x - from.x), charge = !!g.duel;   // in a fight it charges straight there
      const lift = charge ? 14 * s : clamp(D * 0.3 + 12 * s, 26 * s, 60 * s);
      const peak = Math.max(26 * s, Math.min(from.y, b0.y) - lift);   // its cruising height, with room for the horses above
      const over = clamp(D * 0.3, 26 * s, 46 * s), tx = clamp(b0.x + dir * over, 44 * s, W - 44 * s);
      c.speed = charge ? 1.9 : 1.4;
      if (!charge && (tx - b0.x) * dir > 16 * s) {
        // Up and away in a wide, rising arc, out past the spot...
        const climb = [from, { x: from.x + dir * Math.max(D * 0.2, 12 * s), y: lerp(from.y, peak, 0.9) }, { x: tx - dir * over * 1.4, y: peak }, { x: tx, y: peak }];
        await ride(g, c, () => climb, clamp(roughLength(climb) / (SPEED * s), 1.5, 3.4) * 1000, { rider: me, fn: cape(() => {}) });
        // ...a sweeping turn, the whole team swinging round its middle...
        let turned = false;
        const mid = tx + dir * TEAM * s;
        await animate(800, g, cape(t => {
          c.squeeze = Math.max(0.14, Math.abs(Math.cos(Math.PI * t)));
          c.x = mid - c.dir * c.squeeze * TEAM * s; c.y = peak - Math.sin(Math.PI * t) * 5 * s;
          c.pitch = lerp(c.pitch, 0, 0.15);
          if (t >= 0.5 && !turned) { turned = true; c.dir = -dir; setShape(me, 'side', 'side', -dir); p.eyes = -dir > 0 ? 'right' : 'left'; }
          me.x = c.x; me.y = c.y; me.rot = c.pitch;
        }));
        c.squeeze = 1;
        // ...and a long glide back down to the spot, reining in over it.
        const turnedAt = { x: c.x, y: c.y };
        const back = () => { const b = goal(); return [turnedAt, { x: turnedAt.x - dir * over * 1.2, y: peak + 3 * s }, { x: b.x + dir * 20 * s, y: b.y - 8 * s }, b]; };
        await ride(g, c, back, clamp(roughLength(back()) / (SPEED * 0.85 * s), 1.4, 3) * 1000, { rider: me, rear: true, fn: cape(() => {}) });
      } else {
        // No room to sweep round past it (or charging in a fight): one high arc there.
        const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.25), y: peak }, { x: lerp(from.x, b.x, 0.75), y: peak }, b]; };
        const ms = charge ? clamp(roughLength(arc()) / (SPEED * 2 * s), 0.9, 1.8) : clamp(roughLength(arc()) / (SPEED * s), 1.6, 3.6);
        await ride(g, c, arc, ms * 1000, { rider: me, rear: true, fn: cape(() => {}) });
      }
      await animate(200, g, t => { c.pitch = lerp(c.pitch, 0, t); me.rot = c.pitch; });
      me.bob = 0; p.tail = 0; me.rot = 0;
      c.reins = false;
      // Down onto the spot.
      await stepOver(g, c, false, () => spotPoint(me, spot), spotScale(me, spot));
      // The chariot gallops off up into the sky and is gone in a burst of fire.
      const off = { x: c.x, y: c.y }, away = c.dir;
      c.speed = 1.6;
      await ride(g, c, () => [off, { x: off.x + away * 20 * s, y: off.y - 4 * s }, { x: off.x + away * 44 * s, y: off.y - 26 * s }, { x: off.x + away * 60 * s, y: off.y - 56 * s }], 1100,
        { ease: t => t * t, fn: t => { c.alpha = 1 - Math.max(0, (t - 0.65) / 0.35); } });
      fx.burst(c.x + away * 16 * s, c.y - 6 * s, s, fire, 20, 12, -10, 560);
      fx.star(c.x + away * 16 * s, c.y - 8 * s, 500);
      props.delete(c); c = null;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      if (c) props.delete(c);
      Object.assign(p, { tail: 0 });
      me.bob = 0; me.rot = 0;
    }
  },
};
