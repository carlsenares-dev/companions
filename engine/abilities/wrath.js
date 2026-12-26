// The wrath of Ares, his last resort when he's losing a fight (fights.js calls ultra). He gathers
// his power, spear raised, eyes and armor glowing, the ground trembling under him. He rises
// slowly into the air while a storm of ash and fire gathers around him and darkens the sky, red
// lightning flickering in it. His war god form towers up out of the clouds behind him, a giant of
// fire in his own image, and hurls a burning spear at each of his foes wherever they are, one
// after another; each lands in a roaring pillar of fire. Then the storm clears, the giant fades,
// and he floats back down and lands in a crouch.
//
// ultra(g, targets, strike): targets are the companions it's aimed at (its opponent, or everyone
// else on screen); strike(target) is called as the blow lands on each (fights.js does the rest).
// It needs block arms and a spear among its own items (weapons.js); the fire is its outfit's
// (fire.js), and the giant wears its outfit too.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { makeCompanion, drawCompanion, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, drawTurned } from './weapons.js';
import { fireOf, flame, pillar } from './fire.js';
import { slam } from './warleap.js';

const RISE = 36;                       // how high it rises, its pixels (less under the top of the screen)
const GIANT = 3;                       // how much bigger its war god form is
const RAISED = 2.25, UP = 0.3;         // its arm raised high and the spear pointing up (radians), as when it summons
const ASH = ['#2A2226', '#3D3337', '#54484C', '#76686C'];   // the storm's clouds, dark to light
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

// A glow over everything it's drawn in: its colors turned toward the fire, k of the way.
const glow = (color, k) => c => (c[0] === '#' ? blendHex(c.slice(0, 7), color, k) : color);

// The storm around (x, y) (where it hangs in the air), `k` of the way built (0..1, set as it
// goes): the sky darkened, big billowing banks of ash cloud lit from below by its fire, a storm
// ceiling over it and banks on both sides, red lightning flickering through them, ash drifting
// down and embers rising. Its war god form (giant) stands among them, rising out of the low banks
// in front of it. Drawn behind the companions; a strike makes the sky flash (flash = now).
const CLOUD = 2;                       // the clouds' pixels are this many of its own across
const speckle = (c, r) => { const h = hash(c, r, 11); return h < 0.12 ? 2 : h < 0.55 ? 1 : 0; };   // the texture of the ash
function storm(me, x, y, fire) {
  const s = me.s, t0 = clockNow(), u = CLOUD * s;
  // The puffs that make up the banks, in cloud pixels from (x, y): [dx, dy, radius, front].
  const puffs = [];
  for (let i = 0; i < 17; i++) puffs.push([lerp(-48, 48, i / 16) + rand(-2, 2), -18 + 3 * Math.abs(lerp(-1, 1, i / 16)) + rand(-1.5, 1.5), rand(4, 6.5), false]);   // the ceiling
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) puffs.push([side * lerp(34, 44, i / 3) + rand(-1.5, 1.5), lerp(-13, -2, i / 3), rand(4, 5.5), false]);   // hanging down either side
  for (let i = 0; i < 9; i++) puffs.push([lerp(-22, 22, i / 8) + rand(-1, 1), rand(10.5, 12), rand(3, 4.2), true]);                                            // a low bank in front of the giant
  const grow = puffs.map(() => rand(0, 0.4)), ph = puffs.map(() => rand(0, 6));
  // A bank of cloud as one mass: dark ash, lighter along its top, glowing with fire along its underside.
  const bank = (front, now, k, age) => {
    const cells = new Map();
    puffs.forEach(([dx, dy, r0, f], i) => {
      if (f !== front) return;
      const r = r0 * clamp((k - grow[i]) / (1 - grow[i]), 0, 1), cx = Math.round(dx + Math.sin(age * 0.6 + ph[i]) * 1.2), cy = Math.round(dy + Math.cos(age * 0.4 + ph[i]) * 0.6);
      for (let j = -Math.ceil(r); j <= r; j++) for (let c = -Math.ceil(r); c <= r; c++) if (c * c + j * j * 1.6 <= r * r) cells.set(`${cx + c},${cy + j}`, [cx + c, cy + j]);
    });
    const has = (c, r) => cells.has(`${c},${r}`);
    return [...cells.values()].map(([c, r]) => [c, r, !has(c, r + 1) ? flame(fire, c, r, now, 1.4) : !has(c, r + 2) ? flame(fire, c, r, now, 2.8)
      : !has(c, r - 1) ? ASH[3] : ASH[speckle(c, r)]]);
  };
  const sky = { kind: 'storm', owner: me, alpha: 1, k: 0, giant: null, bolt: null, nextBolt: 0, flash: -Infinity, draw(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, k = sky.k, age = (now - t0) / 1000, lit = Math.max(0, 1 - (now - sky.flash) / 160);
    if (k <= 0) return;
    ctx.globalAlpha = a * 0.32 * k;                                // the sky darkens...
    ctx.fillStyle = '#1A0608';
    ctx.fillRect(0, 0, env.W, env.H);
    if (lit > 0) { ctx.globalAlpha = a * 0.16 * lit; ctx.fillStyle = fire[0]; ctx.fillRect(0, 0, env.W, env.H); }   // ...and flashes at a strike
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    blit(bank(false, now, k, age), x - u / 2, y - u / 2, u, now, null);
    ctx.globalAlpha = a;
    if (k > 0.5 && now > sky.nextBolt) {                           // red lightning through them
      sky.nextBolt = now + rand(260, 520);
      let c = Math.round(rand(-90, 90)), r = Math.round(rand(-44, -30));
      const line = [];
      for (let n = 0; n < 6; n++) { const c1 = c + Math.round(rand(-7, 7)), r1 = r + Math.round(rand(3, 6)); line.push(...linePx(c, r, c1, r1, '')); c = c1; r = r1; }
      sky.bolt = { line, until: now + 110 };
    }
    if (sky.bolt && now < sky.bolt.until) blit(sky.bolt.line.map(([c, r], n) => [c, r, n % 3 ? '#FF3B1F' : '#FFE0C8']), x - s / 2, y - s / 2, s, now, null);
    if (sky.giant) drawCompanion(sky.giant, now);                  // its war god form, among the clouds
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    blit(bank(true, now, k, age), x - u / 2, y - u / 2, u, now, null);
    ctx.globalAlpha = a;
    if (Math.random() < 0.5 * k) fx.emit({ kind: 'square', x: x + rand(-90, 90) * s, y: y + rand(-30, 10) * s, vx: rand(-3, 3) * s, vy: rand(4, 10) * s,
      life: rand(600, 1000), size: rand(0.4, 0.7), color: pick(ASH.slice(1)), fade: 0.8 });
    if (Math.random() < 0.6 * k) fx.emit({ kind: 'square', x: x + rand(-80, 80) * s, y: y + rand(-10, 30) * s, vx: rand(-4, 4) * s, vy: -rand(8, 18) * s,
      life: rand(400, 800), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
  } };
  props.add(sky);
  return sky;
}

// Its burning spear, as big as `scale` times its own, its point at (0, 0) pointing up.
function burningSpear(me, weapon, fire, now) {
  const px = itemPx(me, weapon), reach = reachOf(px);
  return px.map(([c, r]) => { const k = r + reach; return [c, k, k < 3 ? fire[0] : flame(fire, c, k, now, k < 6 ? 1 : 1.8)]; });
}

export default {
  label: 'Wrath of Ares',
  async ultra(g, targets, strike) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), a0 = carryAngle(me);
    const foes = targets.filter(Boolean), dirTo = t => Math.sign(t.x - me.x) || me.face || 1;
    let dir = foes.length ? dirTo(foes[0]) : me.face || 1;
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    const high = clamp((me.bbox ? me.bbox.t : me.y - 24 * s) - 6 * s, 10 * s, RISE * s);
    const sky = storm(me, me.x, me.y - high - 10 * s, fire);
    let flights = [];
    try {
      // It gathers its power: spear raised, eyes and armor glowing, the ground trembling.
      Object.assign(p, { grip: weapon, eyes: 'wide' });
      await animate(1000, g, t => {
        const k = easeInOut(Math.min(1, t * 2));
        holdAt(me, lerp(0, RAISED, k), lerp(a0, UP, k));
        me.tint = glow(fire[1], t * (0.25 + 0.15 * Math.sin(t * 30)));
        me.rot = Math.sin(t * 70) * 0.025 * t;
        sky.k = t * 0.2;
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-40, 40) * s, y: me.y - rand(0, 1) * s, vy: -rand(4, 12) * s, vx: rand(-3, 3) * s, g: 50 * s,
          life: rand(300, 500), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.8 });
        if (Math.random() < 0.6) { const q = along(me, fist(me), gripAngle(me), rand(0, reachOf(itemPx(me, weapon)))); fx.emit({ kind: 'square', x: q.x, y: q.y, vy: -rand(4, 10) * s, life: rand(200, 360), size: rand(0.35, 0.6), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 }); }
      });
      me.rot = 0;
      slam(me, me.x, me.y, 1, true);
      // It rises, slowly, as the storm gathers around it.
      me.moving = true;
      await animate(1800, g, t => {
        me.jump = high * easeInOut(t);
        sky.k = lerp(0.2, 1, t);
        p.tail = 0.6 + 0.6 * t + Math.sin(t * 9) * 0.15;
        me.tint = glow(fire[1], 0.25 + 0.12 * Math.sin(t * 14));
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - me.jump + rand(-2, 2) * s, vx: rand(-2, 2) * s, vy: rand(6, 14) * s,
          life: rand(300, 500), size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 0.9 });
      });
      // Its war god form rises out of the clouds behind it: a giant of fire in its image.
      const big = Math.max(2, s * GIANT), giant = makeCompanion(me.design, big), feet = me.y - me.jump + 14 * s;
      Object.assign(giant, { look: me.look, view: 'side', face: dir, alpha: 0, x: me.x - dir * 12 * s, y: feet + 30 * s });
      giant.shape = { ...giant.shapes.side };
      giant.pose.grip = weapon;
      holdAt(giant, RAISED, UP);
      giant.tint = glow(fire[1], 0.45);
      sky.giant = giant;
      const hover = () => {
        const now = clockNow();
        me.jump = high + Math.sin(now / 300) * 0.8 * s;
        if (giant.alpha > 0.5) {
          giant.alpha = 0.74 + Math.sin(now / 70) * 0.06;            // it flickers like fire, flames licking off it
          const b = giant.bbox;
          if (b) for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: rand(b.l, b.r), y: rand(b.t, b.b), vx: rand(-4, 4) * s, vy: -rand(10, 22) * s,
            life: rand(300, 520), size: rand(0.7, 1.3), color: pick(fire.slice(0, 4)), shrink: true, fade: 0.8 });
        }
      };
      await animate(700, g, t => { hover(); giant.alpha = 0.5 * easeOut(t); giant.y = feet + 30 * s * (1 - easeOut(t)); });
      giant.alpha = 0.74;
      // It hurls a burning spear at each of them, one after another, as Ares points his at them.
      const greach = reachOf(itemPx(giant, weapon));
      for (const foe of foes) {
        dir = dirTo(foe);
        if (dir !== me.face) setShape(me, 'side', 'side', dir);
        giant.face = dir; giant.x = me.x - dir * 12 * s;
        const aimAt = from => clamp(Math.atan2((foe.x - from.x) * dir, -((foe.y - height(foe) / 2) - from.y)), 0.2, Math.PI - 0.2);
        // Drawn back...
        await animate(260, g, t => {
          hover();
          holdAt(giant, lerp(RAISED, 3.3, easeOut(t)), lerp(UP, -0.3, easeOut(t)));
          const a = aimAt(fist(me));
          holdAt(me, lerp(RAISED, clamp(Math.PI - a, 0.4, 2), t), lerp(UP, a, t));
        });
        // ...and thrown.
        const angle = aimAt(fist(giant));
        await animate(110, g, t => { hover(); holdAt(giant, lerp(3.3, 1.15, t * t), lerp(-0.3, angle, t * t)); });
        const from = along(giant, fist(giant), gripAngle(giant), greach), ss = Math.max(2, s * 2);
        fx.burst(from.x, from.y, s, fire.slice(0, 3), 10, 10, 0, 300);
        const spear = { kind: 'burningSpear', owner: me, alpha: 1, x: from.x, y: from.y, angle: 0 };
        spear.drawFront = now => drawTurned(burningSpear(me, weapon, fire, now), spear.x, spear.y, ss, spear.angle, me.look, now);
        props.add(spear);
        const goal = () => ({ x: foe.x, y: foe.y - height(foe) / 2 }), dist = Math.hypot(goal().x - from.x, goal().y - from.y);
        flights.push(animate(clamp(dist / 1400, 0.22, 0.7) * 1000, g, t => {
          const q = goal(), x = lerp(from.x, q.x, t), y = lerp(from.y, q.y, t) - Math.sin(Math.PI * t) * 8 * s;
          if (Math.hypot(x - spear.x, y - spear.y) > 0.5) spear.angle = Math.atan2(x - spear.x, -(y - spear.y));
          Object.assign(spear, { x, y });
          for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: x - Math.sin(spear.angle) * rand(4, 16) * ss, y: y + Math.cos(spear.angle) * rand(4, 16) * ss,
            vx: rand(-4, 4) * s, vy: rand(-4, 2) * s, life: rand(200, 380), size: rand(0.5, 0.9), color: pick(fire), shrink: true, fade: 0.9 });
        }).then(() => {
          // It lands: a roaring pillar of fire, and the foe is struck.
          props.delete(spear);
          fx.burst(foe.x, foe.y - height(foe) / 2, s, ['#FFFFFF', ...fire.slice(0, 3)], 22, 18, 10, 560);
          fx.star(foe.x, foe.y - height(foe), 520);
          sky.flash = clockNow();
          pillar(me, foe.x, foe.y, fire, { w: 3, h: 26, ms: 1000 });
          slam(me, foe.x, foe.y, 1.4, true);
          strike(foe);
        }, () => props.delete(spear)));
        await animate(foes.length > 2 ? 160 : 300, g, t => { hover(); holdAt(giant, lerp(1.15, RAISED, t), lerp(angle, UP, t)); });
      }
      await Promise.all(flights); flights = [];
      await animate(300, g, () => hover());
      // The storm clears and the giant fades; it floats back down and lands in a crouch.
      const shown = giant.alpha;
      await animate(700, g, t => { me.jump = high + Math.sin(clockNow() / 300) * 0.8 * s; sky.k = 1 - t; giant.alpha = shown * (1 - t); me.tint = glow(fire[1], 0.25 * (1 - t)); });
      sky.giant = null; me.tint = null;
      const from = me.jump;
      await animate(1100, g, t => {
        me.jump = from * (1 - easeInOut(t));
        holdAt(me, lerp(p.armR, 0.7, 0.08), lerp(gripAngle(me) * me.face, Math.PI / 2, 0.08));
        p.tail = lerp(1.2, 0.4, t);
      });
      me.jump = 0;
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      Object.assign(p, { legs: 'spread', tail: 0.3 });
      slam(me, me.x, me.y, 0.8);
      await wait(500, g);
      // Up, the spear back as it carries it.
      Object.assign(p, { legs: 'stand', tail: 0 });
      setShape(me, 'side', 'side', dir);
      await animate(260, g, t => holdAt(me, lerp(0.7, 0, t), lerp(Math.PI / 2, a0, t)));
    } finally {
      props.delete(sky);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', tail: 0, eyes: 'center' });
      Object.assign(me, { tint: null, rot: 0, jump: 0, moving: false });
    }
    setShape(me, 'normal', 'front');
    pulse(me, 'stretch');
    await wait(200, g);
  },
};

const height = c => (c.shape.bh + c.shape.leg) * c.s;
