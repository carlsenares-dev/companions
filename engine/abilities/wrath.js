// The wrath of Ares, his last resort when he's losing a fight (fights.js calls ultra). He gathers
// his power, spear raised, eyes and armor glowing, the ground trembling under him. He rises
// slowly into the air while a storm of ash and fire gathers around him and darkens the sky, red
// lightning flickering in it. His war god form towers up out of the clouds behind him, a giant of
// fire in his own image. It leans back, its whole arm behind it, and hurls its burning spear
// straight up, a flash of fire in its hand, and the clouds tear open where it goes through. For a
// breath nothing happens but that the clouds tear open over each of his foes, a light falls on
// them, and a point of bronze comes out. Then down it comes, as tall as the sky: a spear from the
// top of the screen into the ground, through whatever is between, one for each of them. Fire bursts
// up around it and races along the ground both ways, and slabs of rock break out of the ground. It
// stands there trembling, burns away to embers from its end down, the storm clears, the giant
// fades, and he floats back down and lands in a crouch.
//
// ultra(g, targets, strike): targets are the companions it's aimed at (its opponent, or everyone
// else on screen); strike(target) is called as the blow lands on each (fights.js does the rest). One that moves, turns or poses
// a target itself says so once, before it does: strike.claim?.(target). From then on nobody else writes there, until the blow lands.
// It needs block arms and a spear among its own items (weapons.js); the fire is its outfit's
// (fire.js), and the giant and the great spears (skyspear.js) wear its outfit too.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, hash, easeOut, easeInOut } from '../core.js';
import { makeCompanion, drawCompanion, setShape, pointOf, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { blendHex } from '../color.js';
import { EMPTY, weaponOf, itemProp, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, drawTurned } from './weapons.js';
import { fireOf, flame, ballPx } from './fire.js';
import { slam } from './warleap.js';
import { skySpears, thrownSpear, bit, bell, ASH } from './skyspear.js';
import { before, flies, clash } from './godsclash.js';

const RISE = 36;                       // how high it rises, its pixels (less under the top of the screen)
const GIANT = 3;                       // how much bigger its war god form is, and the squares of the great spears, their fire and the rocks
const RAISED = 2.25, UP = 0.3;         // its arm raised high and the spear pointing up (radians), as when it summons
const DRAW = 420, THROW = 150, FLIGHT = 380;   // ms: the giant drawing back, its arm going up, its spear on the way to the top of the screen
const HUSH = 1010, FALL = 170, APART = 230, STAND = 1150, CLEAR = 1500;   // ms: from the throw until they fall, one's fall, from one to the next (less with many), how long they stand, how long it all takes to go
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

// A glow over everything it's drawn in: its colors turned toward the fire, k of the way.
const glow = (color, k) => c => (c[0] === '#' ? blendHex(c.slice(0, 7), color, k) : color);
const speckle = (c, r) => { const h = hash(c, r, 11); return h < 0.12 ? 2 : h < 0.55 ? 1 : 0; };   // the texture of the ash
const height = c => (c.shape.bh + c.shape.leg) * c.s;

// ---------- the storm ----------
const CLOUD = 2;                       // the clouds' pixels are this many of its own across
// A bank of cloud as one mass, of puffs [column, row, radius]: dark ash, lighter along its top, glowing with fire along its
// underside, hot(column) squares deep. It churns slowly, so its picture is kept and made anew only every so often. It can be torn
// open for a while: `torn`, { c: the column, at: when }.
const RIP = 12;                        // how far it opens to either side, its squares
function bank(puffs, fire, hot = () => 2) {
  const least = i => Math.floor(Math.min(...puffs.map(p => p[i] - p[2]))) - 2, most = i => Math.ceil(Math.max(...puffs.map(p => p[i] + p[2]))) + 2;
  const c0 = least(0), r0 = least(1), w = most(0) - c0 + 1, h = most(1) - r0 + 1, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const grow = puffs.map(() => rand(0, 0.4)), ph = puffs.map(() => rand(0, 6)), t0 = clockNow(), deep = new Uint8Array(w * (h + 1));   // (how far each square is above the underside)
  canvas.width = w; canvas.height = h;
  let next = t0 + rand(0, 90);                                     // (not all of them in the same frame)
  let made = 0;
  const churn = (now, k, torn) => {
    const age = (now - t0) / 1000, px = [], open = torn ? RIP * easeOut(clamp((now - torn.at + 70) / 220, 0, 1)) * clamp((torn.at + 1300 - now) / 500, 0, 1) : 0;
    deep.fill(0);
    puffs.forEach(([dx, dy, whole], i) => {
      const r = whole * clamp((k - grow[i]) / (1 - grow[i]), 0, 1), aside = open && Math.sign(dx - torn.c) * open * 0.4 * Math.exp(-Math.abs(dx - torn.c) / 10), cx = Math.round(dx + aside + Math.sin(age * 0.6 + ph[i]) * 1.2) - c0, cy = Math.round(dy + Math.cos(age * 0.4 + ph[i]) * 0.6) - r0;
      for (let j = -Math.ceil(r); j <= r; j++) for (let c = -Math.ceil(r); c <= r; c++) if (r > 0 && c * c + j * j * 1.6 <= r * r) deep[(cy + j) * w + cx + c] = 1;
    });
    for (let i = w * h - 1; i >= 0; i--) if (deep[i]) deep[i] = Math.min(200, deep[i + w] + 1);
    for (let i = 0; i < w * h; i++) if (deep[i]) {
      const c = i % w, r = (i - c) / w, glows = hot(c + c0), edge = open ? Math.abs(c + c0 - torn.c) - open * (0.7 + 0.5 * hash(r >> 1, 1, 8)) : 9;   // (edge: how far from the tear, whose edges burn)
      if (edge > 0) px.push([c, r, edge < 3 ? flame(fire, c, r, now, edge) : deep[i] <= glows ? (glows > 3 ? fire[Math.min(4, Math.floor(4.4 * deep[i] / glows + 0.7 * hash(c, r, 4)))] : flame(fire, c + c0, r + r0, now, 2.8 * deep[i] / glows)) : r && !deep[i - w] ? ASH[3] : ASH[speckle(c + c0, r + r0)]]);
    }
    ctx.clearRect(0, 0, w, h);
    blit(px, 0, 0, 1, now, null, null, ctx);
  };
  return (x, y, u, now, k, torn) => {                              // drawn around (x, y), k of the way grown
    if (now >= next || torn?.at > made) { next = now + 90; made = now; churn(now, k, torn); }
    const to = env.ctx;
    to.save(); to.imageSmoothingEnabled = false;
    to.drawImage(canvas, Math.round(x - u / 2) + c0 * u, Math.round(y - u / 2) + r0 * u, w * u, h * u);
    to.restore();
  };
}

// The storm around (x, y) (where it hangs in the air), `k` of the way built (0..1, set as it
// goes): the sky darkened, big billowing banks of ash cloud lit from below by its fire, a storm
// ceiling over it and banks on both sides, red lightning flickering through them, ash drifting
// down and embers rising. Its war god form (giant) stands among them, rising out of the low banks
// in front of it. Drawn behind the companions; a strike makes the sky flash (flash = now).
function storm(me, x, y, fire) {
  const s = me.s, u = CLOUD * s, puffs = [], low = [];
  for (let i = 0; i < 17; i++) puffs.push([lerp(-48, 48, i / 16) + rand(-2, 2), -18 + 3 * Math.abs(lerp(-1, 1, i / 16)) + rand(-1.5, 1.5), rand(4, 6.5)]);   // the ceiling
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) puffs.push([side * lerp(34, 44, i / 3) + rand(-1.5, 1.5), lerp(-13, -2, i / 3), rand(4, 5.5)]);   // hanging down either side
  for (let i = 0; i < 9; i++) low.push([lerp(-22, 22, i / 8) + rand(-1, 1), rand(10.5, 12), rand(3, 4.2)]);                                               // a low bank in front of the giant
  const back = bank(puffs, fire), front = bank(low, fire);
  const sky = { kind: 'storm', owner: me, alpha: 1, k: 0, giant: null, bolt: null, nextBolt: 0, flash: -Infinity, torn: null, blows: [], draw(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, k = sky.k, lit = Math.max(0, 1 - (now - sky.flash) / 160);
    if (k <= 0) return;
    ctx.globalAlpha = a * 0.32 * k;                                // the sky darkens...
    ctx.fillStyle = '#1A0608';
    ctx.fillRect(0, 0, env.W, env.H);
    if (lit > 0) { ctx.globalAlpha = a * 0.16 * lit; ctx.fillStyle = fire[0]; ctx.fillRect(0, 0, env.W, env.H); }   // ...and flashes at a strike
    for (const blow of sky.blows) blow.light(a);
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    back(x, y, u, now, k, sky.torn);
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
    front(x, y, u, now, k);
    ctx.globalAlpha = a;
    if (Math.random() < 0.5 * k) bit(s, x + rand(-90, 90) * s, y + rand(-30, 10) * s, rand(-3, 3), rand(4, 10), 800, 0.55, ASH.slice(1), { shrink: false, fade: 0.8 });
    if (Math.random() < 0.6 * k) bit(s, x + rand(-80, 80) * s, y + rand(-10, 30) * s, rand(-4, 4), -rand(8, 18), 600, 0.5, fire.slice(0, 3));
  } };
  props.add(sky);
  return sky;
}

// The giant's burning spear, `size` times as big as what it carries. In its hand it leaves a fan of fire behind as the arm swings. Let go
// (loose), it climbs from there to the top of the screen, growing: a flash of fire where the hand was, and a column of fire behind the
// spear that burns out from below.
const RAYS = [[1, 0], [0.7, 0.7], [0, 1], [-0.7, 0.7], [-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7]], BURNS = 310;   // (BURNS: ms a square of the column does)
function burningSpear(me, giant, own, fire) {
  const big = giant.s, reach = reachOf(own), past = [];
  let t0 = null, from = 0;
  const prop = { kind: 'burningSpear', owner: me, alpha: 1, ...fist(giant), size: 1, loose: false, drawFront(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, beat = Math.floor(now / 50);
    const spear = (x, y, angle, size) => drawTurned(own.map(([c, r]) => { const k = r + reach; return [c, r, k < 3 ? fire[0] : flame(fire, c, k, now, k < 6 ? 1 : 1.8)]; }), x, y, Math.round(big * size), angle, null, now);
    if (!prop.loose) {
      Object.assign(prop, fist(giant));
      past.unshift({ x: prop.x, y: prop.y, angle: gripAngle(giant), now });
      while (now - past.at(-1).now > 100 || past.length > 6) past.pop();
      for (let i = past.length - 1; i >= 0; i--) { const p = past[i]; ctx.globalAlpha = a * (i ? 0.55 * (1 - (now - p.now) / 110) : 1); spear(p.x, p.y, p.angle, prop.size); }
      ctx.globalAlpha = a;
      return;
    }
    if (t0 === null) { t0 = now; const hand = fist(giant); prop.x = Math.round(hand.x); from = Math.round(hand.y); }
    const { x } = prop, ms = now - t0, far = from + 2 * reach * big;
    prop.y = from - far * (ms / FLIGHT) ** 1.2;
    for (let i = Math.max(0, Math.floor((from - env.H) / big)); i * big < Math.min(from, from - prop.y); i++) {
      const old = ms - FLIGHT * (i * big / far) ** (1 / 1.2), k = Math.floor(old / 85), c = Math.round(Math.sin(i * 0.8 + now / 90) * old / 170);
      const half = Math.round(3.6 * Math.min(1, 0.3 + old / 70) * (1 - old / BURNS) + 1.8 * (hash(i, beat, 2) - 0.5));
      const row = (half, color) => { ctx.fillStyle = color; ctx.fillRect(x - Math.round(big / 2) + (c - half) * big, from - i * big, (2 * half + 1) * big, big); };
      if (half < 0 || old > BURNS) continue;
      row(half, fire[Math.min(4, k + (hash(i, beat, 5) < 0.4 ? 1 : 2))]);
      if (half > 1 && k < 3) row(half - 1 - (k > 0), fire[k]);
    }
    if (ms < FLIGHT) spear(x, prop.y, 0, lerp(prop.size, prop.size * 1.6, ms / FLIGHT));
    if (ms < 240) {
      const px = ballPx(6 * (1 - ms / 240), fire, now), out = 4 + 13 * easeOut(ms / 240);
      for (const [dx, dy] of RAYS) for (let i = 0; i < 7 * (1 - ms / 300); i++) px.push([Math.round(dx * (out - i)), Math.round(dy * (out - i)), fire[i < 3 ? 0 : 1]]);
      blit(px, x - big / 2, from - big / 2, big, now, null);
    }
  } };
  props.add(prop);
  return prop;
}

// All of it. `hold`: the first one of these foes is another god, whose own big attack goes through this one before it lands (godsclash.js).
async function wrath(g, targets, strike, hold = null) {
  const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), a0 = carryAngle(me);
  const dirTo = t => Math.sign(t.x - me.x) || me.face || 1, foes = targets.filter(Boolean), first = foes.length ? dirTo(foes[0]) : me.face || 1, many = foes.length > 2;
  foes.sort((a, b) => first * (dirTo(b) - dirTo(a)) || Math.abs(a.x - me.x) - Math.abs(b.x - me.x));   // (one side after the other, outward)
  let dir = first, aloft = false;                                // (aloft: it ends up in the air, for whoever goes on from there)
  setShape(me, 'side', 'side', dir);
  await wait(160, g);
  const high = clamp((me.bbox ? me.bbox.t : me.y - 24 * s) - 6 * s, 10 * s, RISE * s);
  const sky = storm(me, me.x, me.y - high - 10 * s, fire), own = itemPx(me, weapon);
  const hung = [];                                               // (the spears)
  let thrown = null;
  try {
    // It gathers its power: spear raised, eyes and armor glowing, the ground trembling.
    Object.assign(p, { grip: weapon, eyes: 'wide' });
    await animate(1000, g, t => {
      const k = easeInOut(Math.min(1, t * 2));
      holdAt(me, lerp(0, RAISED, k), lerp(a0, UP, k));
      me.tint = glow(fire[1], t * (0.25 + 0.15 * Math.sin(t * 30)));
      me.rot = Math.sin(t * 70) * 0.025 * t;
      sky.k = t * 0.2;
      if (Math.random() < 0.5) bit(s, me.x + rand(-40, 40) * s, me.y - rand(0, 1) * s, rand(-3, 3), -rand(4, 12), 400, 0.7, DUST, { g: 50 * s, fade: 0.8 });
      if (Math.random() < 0.6) { const q = along(me, fist(me), gripAngle(me), rand(0, reachOf(own))); bit(s, q.x, q.y, 0, -rand(4, 10), 280, 0.5, fire.slice(0, 3)); }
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
      if (Math.random() < 0.5) bit(s, me.x + rand(-6, 6) * s, me.y - me.jump + rand(-2, 2) * s, rand(-2, 2), rand(6, 14), 400, 0.55, fire.slice(0, 3), { fade: 0.9 });
    });
    // Its war god form rises out of the clouds behind it: a giant of fire in its image.
    const big = Math.max(2, Math.round(s * GIANT)), giant = makeCompanion(me.design, big), feet = me.y - me.jump + 14 * s;
    Object.assign(giant, { look: me.look, view: 'side', face: dir, alpha: 0, x: me.x - dir * 12 * s, y: feet + 30 * s });
    giant.shape = { ...giant.shapes.side };
    giant.pose.grip = weapon;
    holdAt(giant, RAISED, UP);
    giant.tint = glow(fire[1], 0.45);
    sky.giant = giant;
    let solid = 0.74;                                                // (how much of it there is to see: more as it throws)
    const hover = () => {
      const now = clockNow(), b = giant.bbox;
      me.jump = high + Math.sin(now / 300) * 0.8 * s;
      if (giant.alpha <= 0.5) return;
      giant.alpha = solid + Math.sin(now / 70) * 0.05;             // it flickers like fire, flames licking off it
      if (b) for (let k = 0; k < 2; k++) bit(s, rand(b.l, b.r), rand(b.t, b.b), rand(-4, 4), -rand(10, 22), 410, 1, fire.slice(0, 4), { fade: 0.8 });
    };
    await animate(700, g, t => { hover(); giant.alpha = 0.5 * easeOut(t); giant.y = feet + 30 * s * (1 - easeOut(t)); });
    giant.alpha = 0.74;
    const lunge = clamp((giant.bbox?.t ?? Infinity) / big - 1.5, 0, 6);   // (how far up it throws itself, its pixels: less where its head would leave a small picture)
    // It draws back, leaning away and low, its arm far behind it, the spear catching fire in its fist. Ares does as it does.
    const both = (out, angle, lean, lift) => {
      hover(); giant.y = feet - lift * big; giant.rot = dir * lean; me.rot = 0.7 * dir * lean;
      for (const one of [giant, me]) holdAt(one, out, angle);
    };
    giant.pose.grip = EMPTY;
    thrown = burningSpear(me, giant, own, fire);
    const burns = (n, from, to) => { for (let i = 0; i < n; i++) { const q = along(giant, thrown, gripAngle(giant), rand(from, to) * thrown.size); bit(s, q.x + rand(-1, 1) * big, q.y, rand(-3, 3), -rand(6, 26), 330, 2.2, fire.slice(0, 4)); } };
    await animate(DRAW, g, t => {
      const k = easeInOut(Math.min(1, t * 1.2));
      solid = lerp(0.74, 0.95, k); thrown.size = lerp(1, 1.7, k);
      both(lerp(RAISED, -0.7, k), lerp(UP, 1, k), -0.3 * k, 0);
      burns(k > 0.4 ? 3 : 1, 0, reachOf(own));
    });
    // Its whole body goes into it: up through the clouds, the arm swinging all the way round, and it lets go.
    await animate(THROW, g, t => { const k = t * t; both(lerp(-0.7, 2.9, k), lerp(1, -0.16, k), lerp(-0.3, 0.16, k), lunge * k); burns(3, -4, 0); });
    thrown.loose = true;
    sky.flash = clockNow();
    const wide = many ? 17 : 36, thick = many ? 1 : 1.3;
    const clouds = bank(Array.from({ length: 13 }, (_, i) => [lerp(-wide, wide, i / 12) + rand(-1, 1), -4 * Math.abs(i / 6 - 1) + rand(-1, 1), rand(5, 7.5) * thick]), fire, c => 2 + Math.round(6 * bell(c / 8)));
    const spears = skySpears(me, foes, { fire, u: big, many, gate: (x, now, k) => clouds(x, 3 * CLOUD * s, CLOUD * s, now, k) }), { blows } = spears;
    hung.push(...blows);
    sky.blows = blows;
    // It climbs through the clouds and is gone. For a breath nothing happens but that they tear open over each foe too, a light falls on it, and a point comes out.
    const ceiling = me.y - high - 46 * s;
    await animate(HUSH, g, t => {
      const ms = t * HUSH, back = easeInOut(clamp((ms - 200) / 500, 0, 1));
      solid = lerp(0.95, 0.74, back);
      both(2.9, -0.16 * (1 - back), 0.16 * (1 - back), lunge * (1 - back));
      if (ms > FLIGHT + BURNS + 40) props.delete(thrown);
      if (!sky.torn && thrown.y <= ceiling) {                    // through the clouds
        sky.torn = { c: (thrown.x - me.x) / (CLOUD * s), at: clockNow() };
        for (let i = 0; i < 40; i++) bit(s, thrown.x + rand(-6, 6) * s, Math.max(8 * s, ceiling) + rand(-8, 8) * s, rand(-60, 60), rand(-46, 6), 620, 2.2, [...ASH, ...fire.slice(0, 4)], { g: 40 * s, fade: 0.8 });
      }
      for (const blow of blows) {
        blow.k = easeInOut(clamp((ms - 300) / 400, 0, 1)); blow.peek = easeOut(clamp((ms - 620) / 310, 0, 1));
        if (Math.random() < blow.k * (many ? 0.25 : 0.7)) bit(s, blow.x + rand(-1, 1) * spears.half * big, blow.floor - rand(0, 30) * s, 0, -rand(18, 46), 600, 0.65, fire.slice(0, 3), { fade: 0.9 });
      }
    });
    // Down they come, one right after the other, as he brings his arm down on them, and the giant its fist.
    const apart = Math.min(APART, 1100 / foes.length), all = FALL + apart * (foes.length - 1) + 20;
    if (foes.length) await animate(all, g, t => {
      const ms = t * all, foe = foes[Math.min(foes.length - 1, Math.floor(ms / apart))], swing = Math.min(1, ms / FALL) ** 2, hand = fist(me);
      hover();
      dir = dirTo(foe);
      if (dir !== me.face) setShape(me, 'side', 'side', dir);
      giant.face = dir; giant.rot = 0.14 * dir * swing;
      const at = clamp(Math.atan2((foe.x - hand.x) * dir, hand.y - foe.y + height(foe) / 2), 0.2, Math.PI - 0.2);
      holdAt(giant, lerp(2.9, 0.7, swing), 0);
      holdAt(me, lerp(2.9, clamp(Math.PI - at, 0.4, 2), swing), lerp(0, at, swing));
      blows.forEach((blow, i) => {
        blow.fall = clamp((ms - i * apart) / FALL, 0, 1);
        if (hold) return;
        if (blow.fall && !blow.struck && blow.passed()) blow.struck = strike(foes[i]);
        if (blow.fall < 1 || blow.landed !== null) return;
        blow.land();
        if (clockNow() - sky.flash > 450) sky.flash = clockNow();
      });
    });
    // Another god's attack goes through it: the spear breaks, and the storm and the giant are blown out like a flame.
    if (hold) {
      await hold.until(g, blows[0].point, way => {
        const { l, r, t, b } = giant.bbox ?? { l: me.x, r: me.x, t: me.y, b: me.y };
        for (let i = 0; i < 46; i++) bit(s, rand(l, r), rand(t, b), rand(-8, 8) + 26 * way[0], -rand(4, 30), 620, 1.8, i % 3 ? fire.slice(1, 4) : ASH, { fade: 0.9 });
        for (const thing of [sky, thrown, ...hung]) props.delete(thing);
        hold.leaves(spears.broken(way));
        me.tint = null;
      }, hover);
      const up = me.jump, t0 = clockNow();
      Object.assign(p, { eyes: 'wide', tail: 0.3 });
      await hold.struck(g, () => { const t = Math.min(1, (clockNow() - t0) / 200); me.jump = up; me.rot = -dir * 0.12 * t; holdAt(me, lerp(1.4, 0.5, t), a0); });
      aloft = true;
      return;
    }
    // There they stand, trembling, in their fire.
    await animate(STAND, g, () => { hover(); for (const blow of blows) blow.smolder(many ? 0.4 : 1); });
    // They burn away to embers from the end down, the storm clears and the giant fades; it floats back down.
    const shown = giant.alpha, up = me.jump;
    await animate(CLEAR, g, t => {
      const ms = t * CLEAR, clear = Math.max(0, 1 - ms / 750), down = easeInOut(clamp((ms - 350) / (CLEAR - 350), 0, 1));
      spears.burn(ms / 850);
      for (const blow of blows) blow.k = clear;
      sky.k = clear; giant.alpha = shown * clear;
      me.tint = clear ? glow(fire[1], 0.25 * clear) : null;
      me.jump = up * (1 - down);
      holdAt(me, lerp(p.armR, 0.7, 0.08), lerp(gripAngle(me) * me.face, Math.PI / 2, 0.08));
      p.tail = lerp(1.2, 0.4, down);
    });
    me.tint = null; me.jump = 0;
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    me.shape = { ...me.shapes.sideSquash };
    Object.assign(p, { legs: 'spread', tail: 0.3 });
    slam(me, me.x, me.y, 0.8);
    await animate(450, g, t => { for (const blow of blows) blow.sink = t; });   // (and with that the rocks go back into the ground)
    // Up, the spear back as it carries it.
    Object.assign(p, { legs: 'stand', tail: 0 });
    setShape(me, 'side', 'side', dir);
    await animate(260, g, t => holdAt(me, lerp(0.7, 0, t), lerp(Math.PI / 2, a0, t)));
  } finally {
    for (const thing of [sky, thrown, ...hung]) props.delete(thing);   // (nothing thrown yet: null, which isn't in there)
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', tail: 0, eyes: 'center' });
    Object.assign(me, { tint: null, rot: 0, jump: aloft ? me.jump : 0, moving: false });
  }
  setShape(me, 'normal', 'front');
  pulse(me, 'stretch');
  await wait(200, g);
}

// His own through another god's (godsclash.js): his arm back, the spear in it catching fire, and he throws it, as large as those from the sky.
async function throwsThrough(g, from, foe, hit) {
  const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), a0 = carryAngle(me), dir = Math.sign(foe.x - me.x) || me.face || 1, reach = reachOf(itemPx(me, weapon));
  const spear = thrownSpear(me, fire, Math.max(2, Math.round(s * GIANT)));   // (made now, so that no frame waits for it later)
  setShape(me, 'side', 'side', dir);
  try {
    Object.assign(p, { grip: weapon, eyes: 'wide' });
    // How it stands: leaning back, its arm behind it, the spear level and pointing at what comes.
    const ready = k => {
      const aim = clamp(Math.atan2((from.there ? from.x - me.x : foe.x - me.x) * dir, me.y - 8 * s - (from.there ? from.y : me.y - 8 * s)), 0.3, 2.2);
      holdAt(me, lerp(0, -1.1, k), lerp(a0, aim, k));
      me.rot = -dir * 0.16 * k; p.tail = 0.5 * k;
      me.tint = glow(fire[1], k * (0.28 + 0.12 * Math.sin(clockNow() / 60)));
      for (let i = 0; i < 2; i++) { const q = along(me, fist(me), gripAngle(me), rand(reach * 0.3, reach)); bit(s, q.x, q.y, rand(-3, 3), -rand(6, 18), 320, 0.4 + 0.6 * k, fire.slice(0, 3)); }
    };
    await animate(420, g, t => ready(easeOut(t)));
    await from.comes(g, () => ready(1));
    await animate(90, g, t => { holdAt(me, lerp(-1.1, 1.5, t * t), Math.PI / 2); me.rot = dir * lerp(-0.16, 0.16, t); });
    p.grip = EMPTY; me.tint = null;
    await flies(g, fist(me), from, foe, at => spear.to(at), (at, way) => {
      hit(at, way);
      slam(me, foe.x, foe.y, 1);
      for (let i = 0; i < 40; i++) bit(s, at.x, at.y, rand(-50, 50) + 24 * way[0], -rand(-14, 60), 640, 1.8, fire.slice(0, 4), { g: 70 * s });
    });
    await animate(480, g, t => { spear.burn(t); me.rot = dir * 0.16 * (1 - t); holdAt(me, 1.5 * (1 - easeInOut(t)), a0); });
  } finally {
    props.delete(spear);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', tail: 0, eyes: 'center' });
    Object.assign(me, { tint: null, rot: 0 });
  }
}

export default {
  label: 'Wrath of Ares',
  // When he comes to Aphrodite's side, he lifts the shield to his eyes.
  async shield(g) {
    const me = g.me, at = () => pointOf(me, me.design.body.side.shield);
    const shield = itemProp(me, me.design.body.arms.gripL, { ...at(), front: true });
    me.pose.variant = 'noshield';
    try {
      await animate(380, g, t => {
        Object.assign(shield, at());
        shield.y -= me.s * 5 * Math.min(1, t * 3, (1 - t) * 4);
      });
    } finally { props.delete(shield); me.pose.variant = null; }
  },
  meets: { lands: 5470, clash },
  ultra: (g, targets, strike) => wrath(g, targets, strike),
  comes: (g, foe, hold) => wrath(g, [before(foe, g.me)], null, hold),
  through: throwsThrough,
};
