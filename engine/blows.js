// The plain blows of a fight (fights.js): what everybody can do beside the attack that is its own, and what anybody
// understands who has never seen the two before. A shove, a butt with the head, a kick, a jump onto the other, a sweep at its
// feet, a charge, a swipe with the arm; for one that shoots a ball thrown in four ways, and a push for when it's caught.
//
// Which ones a companion has goes by its body (blowsOf): long arms swipe, hooves kick out backwards, a tail lashes at the
// feet, a ball rolls into the other, one that flies swoops down on it, a heavy one shoves and stomps, a light one kicks and
// jumps. Four at most, so that two companions rarely have the same ones, and none that looks like its own attack (LIKE).
//
// A blow is a wind-up of its own (ready), so that one sees what is coming, and what follows it (strike):
//   ways     how the other can get out of its way, and how likely (fights.js: wayOut). What fits it: a sweep is jumped over,
//            a jump is stepped out from under, a shove is met by going back
//   wind     how long it winds up (ms), first: how long after that the blow comes, for a gap of so many pixels
//   hits     what it does to the other (fights.js: knocked): how far it's thrown and how high, and whether it slides along on
//            its heels, is turned over, is squashed flat, falls over its feet, is spun round or sees stars
//   far      it flies there: a ball
// Both are given the fight as it is for the one that strikes (k, from fights.js): g, me, foe; S, the stand-in the blow is aimed at; dir, the
// way to the other; way, how the other will get out of it, or null: it will land; gap(), how far apart they are; air(), how much air there is between them as they are drawn;
// go(dx, walks), along the surface, its legs going with it or not; weight, how heavy it is. Distances in pixels at screen size.
import { clockNow } from './clock.js';
import { env, clamp, lerp, rand, hash, easeOut, wait, animate, tick } from './core.js';
import { setShape, snapShape, resetPose, isRound, groundLift } from './companion.js';
import { attackStyle, walkStyle, ownTravel } from './catalog.js';
import { props } from './stage.js';
import { blendHex } from './color.js';
import * as fx from './particles.js';

const DUST = ['#E9E2D8', '#D8CFC2'], AIR = ['#FFFFFF', '#DCE3EA', '#BFD0E0'];
const TAU = 2 * Math.PI, easeIn = t => t * t, high = me => (me.shape.bh + me.shape.leg) * me.s;

// ---------- a body in a blow ----------
// It leans over its feet, or lies in the air turned around its middle: just so high that nothing of it goes into the ground,
// and `up` (screen pixels) higher.
function lean(me, rot, up = 0) {
  const sin = Math.sin(rot), cos = Math.cos(rot);
  let low = 0;
  for (const [c, r] of me.rig?.px ?? []) low = Math.max(low, Math.max(c * sin, (c + 1) * sin) + (r + 1) * cos);
  Object.assign(me, { rotAround: 'feet', rot, jump: Math.min(low, 6) * me.s + up });
}
function lay(me, rot, up = 0) { Object.assign(me, { rotAround: 'center', rot, jump: groundLift(me, rot) * me.s + up }); }
// So many pixels lower and wider, at once (below 0: taller), and it stays like that.
function press(me, k) {
  const base = me.view === 'side' ? me.shapes.side : me.shapes.normal;
  if (me.design.shapes) k = clamp(k, -1, 1);
  me.shape = { bw: Math.max(4, base.bw + Math.round(k * 0.6)), bh: Math.max(3, base.bh - k), leg: base.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
// Turned to the other (way 1) or its back to it (-1), side-on if it has a side to show, at once.
function turned(k, way = 1) {
  const { me } = k, sideways = !!me.design.body.side?.art;
  setShape(me, sideways ? 'side' : 'normal', sideways ? 'side' : 'front', k.dir * way);
  snapShape(me);
  k.go(0);                                                               // (from the side it can be wider, and it stands at the end of something)
  me.pose.eyes = k.dir * way > 0 ? 'right' : 'left';
}
// To the other, until there's only so much air left between them; or, when the other gets out of the way, so far on from where it stood,
// but never up to one that stepped back or stands beside it, or it would look like a blow that landed.
const SHORT = { back: 3, hop: 2, block: 12 };
async function closeIn(k, ms, each, { left = -1, past = 0, ease = t => t, walks = false } = {}) {
  // (After one that goes back it comes as after one that it hits, only not all the way: right in front of it.)
  const after = !k.way || k.way === 'back';
  if (k.way === 'back') left = SHORT.back;
  const air = k.air(), from = (Number.isFinite(air) ? air : k.gap()) - left;
  let done = 0;
  await animate(ms, k.g, t => {
    if (!after) {
      const x = (from + past) * ease(t), now = k.air(), free = SHORT[k.way] ?? 0, on = free && Number.isFinite(now) ? Math.min(x - done, now - free) : x - done;
      if (on > 0) k.go(k.dir * on, walks);
      done = x;
    } else {
      const now = k.air(), over = (Number.isFinite(now) ? now : k.gap()) - left - from * (1 - ease(t));
      if (over > 0) k.go(k.dir * over, walks);
    }
    each?.(t);
  });
}
// So far away from it again (or on: below 0; off cushions held up against it, it bounces back), in ms.
async function off(k, dx, ms, each) {
  if (k.way === 'block' && dx < 0) dx = 6;
  let done = 0;
  await animate(ms, k.g, t => { const x = dx * easeOut(t); k.go(-k.dir * (x - done)); done = x; each?.(t); });
}
// The blow: whether it landed. For a moment everything stands still then.
async function lands(k, at = null, still = 70) {
  k.S.at = at;
  k.S.hit = 1;
  if (k.S.connected) await wait(still, k.g);
  return k.S.connected;
}

// ---------- what one sees of it ----------
// Dust from its feet, thrown that way.
function dust(me, way, n = 4, power = 1) {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + way * rand(1, 4) * me.s, y: me.y - rand(0, 1) * me.s, vx: way * rand(6, 16) * power * me.s, vy: -rand(2, 9) * power * me.s, g: 24 * me.s,
    life: rand(260, 420), size: rand(0.7, 1.2), color: DUST[i % 2], shrink: true, fade: 0.95 });
}
// Clods of it, high up behind one that paws the ground.
function clods(me, way) {
  dust(me, way, 5, 1.5);
  for (let i = 0; i < 9; i++) fx.emit({ kind: 'square', x: me.x + way * rand(0.1, 0.5) * me.shape.bw * me.s, y: me.y - me.s, vx: way * rand(6, 46) * me.s, vy: -rand(10, 42) * me.s, g: 110 * me.s, life: rand(360, 560), size: rand(0.8, 1.5), color: DUST[i % 2], fade: 1 });
}
// The ground shakes under one that comes down on it: dust to both sides, the more the heavier.
function shock(me, power) {
  for (const way of [-1, 1]) for (let i = 0; i < 5 * power; i++) fx.emit({ kind: 'square', x: me.x + way * (2 + i) * me.s, y: me.y - 0.5 * me.s, vx: way * (14 + 5 * i) * me.s, vy: -rand(1, 5) * me.s, g: 14 * me.s,
    life: rand(280, 420), size: 1.1, color: DUST[i % 2], shrink: true, fade: 1 });
}
// Streaks of air it leaves behind as it rushes that way.
function streaks(me, way, n = 2) {
  for (let i = 0; i < n; i++) {
    const y = me.y - me.jump - rand(0.15, 0.9) * high(me), x = me.x - way * me.shape.bw / 2 * me.s;
    for (let j = 0; j < 5; j++) fx.emit({ kind: 'square', x: x - way * j * me.s, y, vx: -way * 4 * me.s, life: 190 - 20 * j, size: 0.6, color: AIR[Math.min(2, j >> 1)], fade: 0.8 });
  }
}
// The trail of something that swings round at a distance of r pixels, from angle a to b (0: to the other, a quarter turn: down),
// flat: along the ground instead of through the air. Thick in the middle, thin at its ends. (t, x, y): how far it has swung, and round what.
function trailOf({ me, dir }, r, a, b, flat = 1) {
  let was = 0, x0 = null, y0 = null;
  return (t1, x1, y1) => {
    const n = Math.ceil(Math.abs(b - a) * (t1 - was) * r * 1.6 + Math.abs(x1 - (x0 ?? x1)) / me.s);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, t = lerp(was, t1, k), at = lerp(a, b, t), wide = Math.ceil(3 * Math.sin(Math.PI * clamp(t, 0.12, 0.88)));
      for (let j = 0; j < wide; j++) {
        const x = lerp(x0 ?? x1, x1, k) + dir * Math.cos(at) * (r - j) * me.s, y = lerp(y0 ?? y1, y1, k) + Math.sin(at) * (r - j) * flat * me.s;
        if (y < me.y - 0.5 * me.s) fx.emit({ kind: 'square', x, y, life: 130 + 90 * t, size: 1, color: AIR[j], fade: 0.95 });
      }
    }
    was = t1; x0 = x1; y0 = y1;
  };
}

// ---------- up close ----------
// Its heel dug in, leaning far back; then its whole weight into the other, which is pushed away on its heels.
const shove = {
  id: 'shove', label: 'Shoves it', wind: 330, first: 130, ways: { back: 1, over: 0.25 }, hits: { far: 23, high: 0, slide: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    let next = 0.25;
    await animate(ms, k.g, t => {
      if (t < 0.5) k.go(-k.dir * 0.35);
      lean(me, -k.dir * 0.36 * easeOut(Math.min(1, 1.5 * t)));
      if (t > next) { next += 0.3; dust(me, -k.dir, 3); }
    });
  },
  async strike(k) {
    const { me } = k;
    dust(me, -k.dir, 4);
    await closeIn(k, this.first, t => { lean(me, k.dir * lerp(-0.36, 0.44, easeIn(t))); streaks(me, k.dir, 1); }, { left: -4 });
    const hit = await lands(k);
    if (hit) await off(k, -6, 150, t => lean(me, k.dir * 0.44));
    await off(k, hit ? 3 : k.way === 'back' ? 0 : -3, 190, t => lean(me, k.dir * 0.44 * (1 - t)));   // (not on into one that got back out of its way)
  },
};
// The same, short, with both hands, of one that shoots and has the other right on it.
export const push = { ...shove, id: 'push', label: 'Pushes it off', wind: 220, ways: { back: 1 }, hits: { far: 27, high: 1, slide: true },
  async strike(k) { k.me.pose.armR = 'forward'; k.me.pose.armL = 'forward'; await shove.strike.call(this, k); } };

// It rears up, stands there on its toes for a moment, and down comes its head.
const headbutt = {
  id: 'headbutt', label: 'Butts it with its head', wind: 380, first: 110, ways: { back: 1 }, hits: { far: 14, high: 4, stars: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    press(me, -2);
    await animate(ms, k.g, t => {
      const up = easeOut(Math.min(1, 1.7 * t));
      lean(me, -k.dir * (0.5 * up + (t > 0.6 ? 0.03 * Math.sin(t * 60) : 0)), 2 * me.s * up);
    });
  },
  async strike(k) {
    const { me, foe } = k;
    press(me, 0);
    me.pose.nod = 1;
    me.pose.eyes = 'closed';
    await closeIn(k, this.first, t => lean(me, k.dir * lerp(-0.5, 0.72, easeIn(t))), { left: -5 });
    await lands(k, { x: foe.x - k.dir * foe.shape.bw / 2 * foe.s, y: foe.y - high(foe) * 0.8 });
    await off(k, 5, 260, t => { lean(me, k.dir * 0.72 * (1 - t), 4 * 2 * me.s * t * (1 - t)); me.pose.nod = 1 - t; });
  },
};

// Down it crouches, and through the air it comes, feet first; it springs back off the other with a somersault. When the
// other ducks it flies on over it.
const kick = {
  id: 'kick', label: 'Kicks it', wind: 270, first: 270, ways: { under: 1, back: 0.7 }, hits: { far: 21, high: 9, turns: 1 },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    await animate(ms, k.g, t => { if (t < 0.6) k.go(-k.dir * 0.4); press(me, Math.round(4 * easeOut(t))); lean(me, k.dir * 0.12 * t); });
  },
  async strike(k) {
    const { me, foe } = k, s = me.s, S = env.S, ducked = k.way === 'under', top = ducked ? Math.max(0, high(foe) * 0.72 - 1 * s) : 0;
    press(me, 0);
    me.pose.legs = 'stand'; me.pose.armL = me.pose.armR = 'up';
    dust(me, -k.dir, 5);
    const flat = 1.36, fly = (t, end) => lay(me, -k.dir * flat * Math.min(1, 1.5 * t), lerp(0, end, easeOut(t)) + 4 * 4 * s * t * (1 - t));
    await closeIn(k, this.first, t => { fly(t, Math.max(3 * s, top)); streaks(me, k.dir, 1); }, { left: -2 });
    const hit = await lands(k), up = me.jump - groundLift(me, me.rot) * s;
    if (ducked) {
      // On over it, and down on its feet behind it.
      const over = 2 * foe.shape.bw / 2 * foe.s / S + me.shape.bh + 6;
      await off(k, -over, 330, t => lay(me, -k.dir * lerp(flat, 0, easeIn(t)), lerp(up, 0, t * t * t)));
    } else if (hit) await off(k, 13, 400, t => lay(me, -k.dir * lerp(flat, TAU, t), lerp(up, 0, t) + 4 * 6 * s * t * (1 - t)));
    else await off(k, 0, 260, t => lay(me, -k.dir * lerp(flat, 0.2, t), up * (1 - t)));
    Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
    me.pose.armL = me.pose.armR = 'side';
    dust(me, k.dir, 3); dust(me, -k.dir, 3);
  },
};
// One with hooves turns its back on it, and out go its hind legs.
const buck = {
  id: 'buck', label: 'Kicks out backwards', wind: 360, first: 170, ways: { back: 1, over: 0.3 }, hits: { far: 21, high: 11, turns: 1 },
  async ready(k, ms) {
    const { me } = k;
    turned(k, -1);
    await animate(ms, k.g, t => { me.pose.nod = 0.8 * easeOut(t); lean(me, k.dir * 0.1 * easeOut(t)); if (t > 0.5 && t < 0.6) dust(me, k.dir, 2); });
  },
  async strike(k) {
    const { me } = k, s = me.s;
    me.pose.legs = 'spread';
    await closeIn(k, this.first, t => lay(me, -k.dir * 0.85 * easeIn(t), 3 * s * t), { left: -3, past: -2 });
    await lands(k);
    dust(me, k.dir, 5);
    await animate(240, k.g, t => lay(me, -k.dir * 0.85 * (1 - t), 3 * s * (1 - t)));
    me.pose.legs = 'stand'; me.pose.nod = 0;
    await wait(90, k.g);
  },
};

// Pressed flat to the ground, looking up; then high into the air and down on the other's head. The ground shakes under a heavy one.
const jump = {
  id: 'jump', label: 'Jumps on it', wind: 340, first: 470, ways: { back: 1, through: 0.7 }, hits: { far: 13, high: 4, flat: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    me.pose.eyes = 'up';
    const deep = Math.max(3, Math.round(me.shapes.normal.bh * 0.36));
    // (One that can't be pressed flat hops up and down on the spot first, twice.)
    if (me.design.shapes) await animate(ms, k.g, t => { press(me, Math.sin(4 * Math.PI * t) > 0 ? -1 : 1); me.jump = 3.5 * me.s * Math.abs(Math.sin(2 * Math.PI * t)); });
    else await animate(ms, k.g, t => { press(me, Math.round(deep * easeOut(Math.min(1, 1.6 * t)))); me.rot = t > 0.6 ? 0.03 * Math.sin(t * 70) : 0; });
  },
  async strike(k) {
    const { me, foe } = k, s = me.s, x1 = foe.x, x0 = me.x, peak = high(foe) + 13 * env.S * (me.leap ?? 1);
    me.rot = 0;
    press(me, -2);
    Object.assign(me.pose, { armL: 'up', armR: 'up', legs: 'stand' });
    dust(me, -1, 4); dust(me, 1, 4);
    const head = () => foe.jump + high(foe);
    let done = 0;
    await animate(this.first, k.g, t => {
      // Up fast, hanging there for a moment, and down faster.
      const x = (x1 - x0) * clamp((t - 0.08) / 0.72, 0, 1), end = k.way ? 0 : head();
      k.go((x - done) / env.S); done = x;
      me.jump = t < 0.55 ? peak * easeOut(t / 0.55) : lerp(peak, end, ((t - 0.55) / 0.45) ** 2);
      if (t > 0.55) { press(me, 0); Object.assign(me.pose, { eyes: 'down', legs: 'spread' }); }
    });
    const hit = await lands(k, { x: foe.x, y: foe.y - head() }, 0), power = clamp(k.weight, 0.7, 1.8);
    if (!hit) {
      me.jump = 0;
      press(me, 4);
      shock(me, 1 + power);
      await wait(110, k.g);
    } else {
      press(me, 2);
      shock(foe, power);
      for (const t0 = clockNow(); clockNow() - t0 < 130;) { await tick(k.g); me.jump = head(); }
      press(me, 0);
      const up = me.jump;
      await off(k, (me.shape.bw + foe.shape.bw) / 2 + 9, 380, t => { me.jump = lerp(up, 0, t * t) + 4 * 5 * s * t * (1 - t); });
      me.jump = 0;
      press(me, 3);
      await wait(60, k.g);
    }
    press(me, 0);
    Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
  },
};

// Down on its back and along the ground, feet first, right at the other's feet, which falls over it. When the other jumps it
// slides through under it.
const slide = {
  id: 'slide', label: 'Slides at its feet', wind: 270, first: 260, ways: { vault: 1, over: 0.3 }, hits: { far: 9, high: 6, trips: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    await animate(ms, k.g, t => { if (t < 0.7) k.go(-k.dir * 0.5); press(me, Math.round(3 * t)); lean(me, k.dir * 0.2 * easeOut(t)); });
  },
  async strike(k) {
    const { me, foe } = k, flat = 1.25, back = t => -k.dir * flat * t;
    press(me, 0);
    me.pose.armL = me.pose.armR = 'up';
    let n = 0;
    const along = () => { if (n++ % 2) dust(me, -k.dir, 1, 0.8); };
    await closeIn(k, this.first, t => { lay(me, back(easeOut(Math.min(1, 2.2 * t)))); along(); }, { left: -3 });
    await lands(k, { x: foe.x - k.dir * foe.shape.bw / 3 * foe.s, y: foe.y - 2 * foe.s });
    if (k.way) await off(k, -(foe.shape.bw + me.shape.bh + 7), 300, t => { lay(me, back(1 - easeIn(t))); along(); });
    else await off(k, 9, 300, t => lay(me, back(1 - t), 4 * 4 * me.s * t * (1 - t)));
    me.pose.armL = me.pose.armR = 'side';
  },
};
// One with a tail turns round and lashes at the other's feet with it.
const lash = {
  id: 'lash', label: 'Lashes its tail at its feet', wind: 330, first: 170, ways: { hop: 1, back: 0.4 }, hits: { far: 9, high: 6, trips: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    await animate(ms, k.g, t => { press(me, Math.round(2 * t)); me.pose.tail = 0.9 * easeOut(t) + 0.12 * Math.sin(t * 30); lean(me, k.dir * 0.14 * easeOut(t)); });
  },
  async strike(k) {
    const { me, foe } = k, trail = trailOf(k, me.shape.bw / 2 + 8, Math.PI * 1.05, -0.35, 0.28);
    turned(k, -1);
    await closeIn(k, this.first, t => {
      me.pose.tail = lerp(1.1, -0.7, t);
      lean(me, k.dir * 0.2 * Math.sin(Math.PI * t));
      trail(t, me.x, me.y - 5 * me.s);
    }, { left: 4 });
    await lands(k, { x: foe.x - k.dir * foe.shape.bw / 3 * foe.s, y: foe.y - 2 * foe.s });
    await animate(200, k.g, t => { me.pose.tail = -0.7 * (1 - t); });
    turned(k);
  },
};
// One that is low and wide lies down flat and shoots along the ground into the other's feet.
const skim = {
  id: 'skim', label: 'Shoots along the ground', wind: 330, first: 170, ways: { vault: 1, over: 0.3 }, hits: { far: 9, high: 6, trips: true },
  async ready(k, ms) {
    const { me } = k, low = Math.max(2, Math.round(me.shapes.normal.bh * 0.45));
    turned(k);
    await animate(ms, k.g, t => { press(me, Math.round(low * easeOut(t))); if (t < 0.6) k.go(-k.dir * 0.4); me.rot = 0; });
  },
  async strike(k) {
    const { me, foe } = k;
    dust(me, -k.dir, 5);
    await closeIn(k, this.first, () => { me.jump = 0; streaks(me, k.dir, 1); }, { left: -2 });
    await lands(k, { x: foe.x - k.dir * foe.shape.bw / 3 * foe.s, y: foe.y - 2 * foe.s });
    if (k.way) await off(k, -(foe.shape.bw + me.shape.bw + 7), 260, () => { me.jump = 0; });
    else await off(k, 6, 220, () => { me.jump = 0; });
    press(me, 0);
  },
};

// Back a little and pawing the ground, twice; then it runs at the other with its head down. One it runs into is thrown up in the air;
// past one that jumps over it, it can't stop so soon.
const charge = {
  id: 'charge', label: 'Charges at it', wind: 620, first: gap => clamp(gap * 11, 240, 420), ways: { over: 1, vault: 0.8 }, hits: { far: 17, high: 13, turns: 1 },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    let gone = 0;
    await animate(ms * 0.4, k.g, t => { const x = 7 * easeOut(t); k.go(-k.dir * (x - gone), true); gone = x; lean(me, -k.dir * 0.16 * Math.sin(Math.PI * t)); });
    // Head down, back up, and one foot tears up the ground behind it.
    press(me, 2);
    for (let n = 0; n < 2; n++) {
      clods(me, -k.dir);
      await animate(ms * 0.3, k.g, t => { me.pose.nod = 1; me.pose.legs = t < 0.5 ? 'walkA' : 'walkB'; lean(me, k.dir * (0.16 + 0.24 * Math.sin(Math.PI * t))); });
    }
    press(me, 0);
  },
  async strike(k, ms) {
    const { me, foe } = k;
    me.pose.nod = 0.8;
    const run = () => { lean(me, k.dir * 0.24, Math.abs(Math.sin(clockNow() / 45)) * me.s); streaks(me, k.dir, 1); if (Math.random() < 0.4) dust(me, -k.dir, 1); };
    await closeIn(k, ms, run, { left: -4, ease: t => t ** 1.4, walks: true });
    await lands(k, null, 90);
    if (k.way) await off(k, -(foe.shape.bw + me.shape.bw + 4), 170, run);
    // Its heels dug in, it slides to a stop.
    me.pose.legs = 'spread'; me.pose.nod = 0;
    await off(k, k.way ? -9 : -3, k.way ? 340 : 220, t => { lean(me, -k.dir * 0.24 * Math.sin(Math.PI * t)); if (Math.random() < 0.5) dust(me, k.dir, 1); });
    me.pose.legs = 'stand';
  },
};
// A ball rolls into it: faster and faster on the spot, until off it goes. (Any other shape goes over its corners.)
const roll = {
  id: 'roll', label: 'Rolls into it', wind: 600, first: gap => clamp(gap * 9, 220, 380), ways: { over: 1, vault: 0.8 }, hits: { far: 17, high: 13, turns: 1 },
  async ready(k, ms) {
    const { me } = k, ball = isRound(me);
    turned(k); setShape(me, 'normal', 'front'); snapShape(me);
    Object.assign(me.pose, { legs: 'none', armL: 'none', armR: 'none' });
    let next = 0.3;
    await animate(ms, k.g, t => {
      if (t < 0.4) k.go(-k.dir * 0.5);
      const rot = k.dir * TAU * (ball ? 2.5 : 1) * t * t * t;
      if (ball) { me.rotAround = 'center'; me.rot = rot; me.jump = 0; } else lay(me, rot);
      if (t > next) { next += 0.1; dust(me, -k.dir, 2, 1.2); }
    });
  },
  async strike(k, ms) {
    const { me, foe } = k, ball = isRound(me), radius = (me.shape.bw + me.shape.bh) / 4 * me.s;
    let last = me.x, rot = me.rot;
    const rolls = () => { rot += (me.x - last) / radius; last = me.x; if (ball) { me.rot = rot; me.jump = 0; } else lay(me, rot); };
    await closeIn(k, ms, () => { rolls(); streaks(me, k.dir, 1); }, { left: -3, ease: t => t ** 1.4 });
    const hit = await lands(k, null, 90);
    if (k.way) await off(k, -(foe.shape.bw + me.shape.bw + 4), 170, rolls);
    // It springs back off the other, or rolls to a stop, and is on its feet again.
    const end = Math.round(rot / TAU) * TAU, from = rot, x = hit ? 8 : -8;
    await off(k, x, 320, t => { const r = lerp(from, end, easeOut(t)); if (ball) { me.rot = r; me.jump = 0; } else lay(me, r); if (hit) me.jump += 4 * 5 * me.s * t * (1 - t); });
    Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
    Object.assign(me.pose, { legs: 'stand', armL: 'side', armR: 'side' });
  },
};
// One that flies goes up and back, and down it comes at the other in a swoop; past one that ducks and up again.
const swoop = {
  id: 'swoop', label: 'Swoops down on it', wind: 380, first: 330, ways: { under: 1, back: 0.6 }, hits: { far: 19, high: 8, turns: 1 },
  async ready(k, ms) {
    const { me } = k, j0 = me.jump;
    turned(k);
    await animate(ms, k.g, t => { if (t < 0.7) k.go(-k.dir * 0.5); me.rotAround = 'center'; me.jump = lerp(j0, 24 * env.S, easeOut(t)); me.rot = -k.dir * 0.3 * Math.sin(Math.PI / 2 * t); });
  },
  async strike(k) {
    const { me, foe } = k, j0 = me.jump, low = k.way === 'under' ? high(foe) * 0.75 : 2.5 * me.s;
    me.rotAround = 'center';
    await closeIn(k, this.first, t => { me.jump = lerp(j0, low, Math.sin(Math.PI / 2 * t)); me.rot = k.dir * 0.6 * Math.sin(Math.PI * t); streaks(me, k.dir, 1); }, { left: -3, ease: easeIn });
    const hit = await lands(k), j1 = me.jump, x = k.way === 'under' ? -(foe.shape.bw + me.shape.bw + 6) : hit ? 12 : 0;
    await off(k, x, 360, t => { me.jump = lerp(j1, 13 * env.S, easeOut(t)); me.rot = (x < 0 ? -k.dir : k.dir) * 0.3 * Math.sin(Math.PI * t); });
    me.rot = 0;
  },
};

// Its arm goes far back over its head, and down in front of it with a swing.
const swipe = {
  id: 'swipe', label: 'Swings at it', wind: 330, first: 110, ways: { back: 1 }, hits: { far: 14, high: 4, twirls: true },
  async ready(k, ms) {
    const { me } = k;
    turned(k);
    await animate(ms, k.g, t => { me.pose.armR = lerp(0, 3.9, easeOut(Math.min(1, 1.6 * t))); lean(me, -k.dir * 0.26 * easeOut(t)); });
  },
  async strike(k) {
    const { me, foe } = k, trail = trailOf(k, 7 + (me.design.body.arms?.length ?? 4), -2.3, 0.75);
    await closeIn(k, this.first, t => {
      me.pose.armR = lerp(3.9, 0.7, easeIn(t));
      lean(me, k.dir * lerp(-0.26, 0.28, t));
      trail(t, me.x + k.dir * 2 * me.s, me.y - me.jump - high(me) * 0.45);
    }, { left: 1 });
    await lands(k, { x: foe.x - k.dir * foe.shape.bw / 2 * foe.s, y: foe.y - high(foe) * 0.65 });
    await animate(200, k.g, t => { me.pose.armR = lerp(0.7, 0, t); lean(me, k.dir * 0.28 * (1 - t)); });
    me.pose.armR = 'side';
  },
};

// ---------- from afar ----------
// A ball of its own color, r pixels big around its middle, with a trail of light.
function ballOf(me, r) {
  const main = me.look.color('@main', 0, 0, clockNow()), own = main[0] === '#' ? main.slice(0, 7) : '#FFD84A';
  const tones = [blendHex(own, '#FFFFFF', 0.7), blendHex(own, '#FFFFFF', 0.15), blendHex(own, '#101018', 0.2)];
  const o = { kind: 'shot', owner: me, x: me.x, y: me.y, r, alpha: 1, tones, drawFront() {
    const n = Math.ceil(o.r), { ctx, S } = env, X = Math.round(o.x), Y = Math.round(o.y);
    ctx.globalAlpha = o.alpha;
    for (let b = -n; b < n; b++) for (let a = -n; a < n; a++) {
      const x = a + 0.5, y = b + 0.5;
      if (x * x + y * y > o.r * o.r) continue;
      ctx.fillStyle = x + y < -0.6 * o.r ? tones[0] : x + y > 0.9 * o.r ? tones[2] : tones[1];
      ctx.fillRect(X + a * S, Y + b * S, S, S);
    }
    ctx.globalAlpha = 1;
  } };
  props.add(o);
  return o;
}
const glow = o => fx.emit({ kind: 'square', x: o.x + rand(-1, 1) * env.S, y: o.y + rand(-1, 1) * env.S, life: 240, size: 1.5, color: o.tones[0], shrink: true, fade: 0.55 });
// It bursts on the ground, to both sides, and leaves a flat bit of itself there for a moment.
function shatter(o, y) {
  for (let i = 0; i < 14; i++) fx.emit({ kind: 'square', x: o.x, y: y + 2 * env.S, vx: (i % 2 ? 1 : -1) * rand(4, 26) * env.S, vy: -rand(4, 22) * env.S, g: 80 * env.S, life: rand(300, 460), size: rand(0.8, 1.6), color: o.tones[i % 3], shrink: true, fade: 1 });
}
const BALL = 3;
// It grows in front of it, or over its head, as it winds up.
async function gathers(k, ms, over, each) {
  const { me } = k, ball = k.ball = ballOf(me, 0.6);
  turned(k);
  await animate(ms, k.g, t => { each?.(t); ball.r = lerp(0.6, BALL, easeOut(t)); Object.assign(ball, held(k, over)); });
}
const held = ({ me, dir }, over) => (over ? { x: me.x, y: me.y - me.jump - high(me) - (BALL + 1) * env.S } : { x: me.x + dir * (me.shape.bw / 2 + 1) * me.s, y: me.y - me.jump - high(me) * 0.6 });
// It flies from where it is to the other, `arch` pixels high on its way, and bursts there; one that has missed goes on, or bursts on the ground.
async function flies(k, ms, arch) {
  const { foe, S } = k, ball = k.ball, x0 = ball.x, y0 = ball.y;
  // Over one that ducks; one that jumps has it burst on the ground under it, or where it stood.
  const ground = foe.y - BALL * env.S, y1 = k.way && k.way !== 'under' ? ground : null, to = () => ({ x: S.x, y: y1 ?? S.y - (arch > 20 ? high(foe) * 0.4 : 0) });
  try {
    await animate(ms, k.g, t => { const q = to(); ball.x = lerp(x0, q.x, t); ball.y = lerp(y0, q.y, t) - 4 * arch * env.S * t * (1 - t); glow(ball); });
    if (await lands(k, { x: ball.x, y: ball.y }, 0)) {
      fx.burst(ball.x, ball.y, env.S, ball.tones, 16, 14, 40, 420);
      return;
    }
    // Past it: straight on and gone, or it bursts on the ground.
    const x = ball.x, y = ball.y, vx = (x - x0) / ms;
    if (k.way !== 'under') shatter(ball, ground);
    else await animate(230, k.g, t => { ball.x = x + vx * 230 * t; ball.y = y; ball.alpha = 1 - t * t; glow(ball); });
  } finally { props.delete(ball); }
}
// A quick one, flat.
const flick = {
  id: 'flick', label: 'Throws a quick one', far: true, wind: 240, first: gap => clamp(gap * 5, 170, 420), ways: { under: 1, hop: 0.7, through: 1 }, hits: { far: 13, high: 4 },
  ready: (k, ms) => gathers(k, ms, false, t => lean(k.me, -k.dir * 0.24 * easeOut(t))),
  async strike(k, ms) {
    lean(k.me, k.dir * 0.2);
    const up = animate(220, k.g, t => lean(k.me, k.dir * 0.2 * (1 - t))).catch(() => {});
    await flies(k, ms, 1);
    await up;
  },
};
// A high one, that comes down on it. (Whoever leaps forward under one from high up leaps right into it: back, then, or aside.)
const lob = {
  id: 'lob', label: 'Throws one high up', far: true, wind: 330, first: gap => clamp(gap * 6 + 480, 620, 900), ways: { back: 1 }, hits: { far: 10, high: 4, flat: true },
  ready: (k, ms) => gathers(k, ms, true, t => { press(k.me, Math.round(3 * easeOut(t))); k.me.pose.eyes = 'up'; k.me.rot = 0; }),
  async strike(k, ms) {
    const { me } = k;
    press(me, -1);
    me.pose.armL = me.pose.armR = 'up';
    dust(me, -1, 2); dust(me, 1, 2);
    const up = animate(300, k.g, t => { me.jump = 4 * 3 * me.s * t * (1 - t); if (t === 1) press(me, 0); }).catch(() => {});
    await flies(k, ms, 44);
    await up;
    me.pose.armL = me.pose.armR = 'side';
  },
};
// It leaps up and throws from up there, down at the other.
const spike = {
  id: 'spike', label: 'Throws from the leap', far: true, wind: 240, first: gap => 330 + clamp(gap * 5, 180, 400), ways: { hop: 1 }, hits: { far: 13, high: 4 },
  ready: (k, ms) => gathers(k, ms, false, t => { press(k.me, Math.round(4 * easeOut(t))); k.me.rot = 0; }),
  async strike(k, ms) {
    const { me } = k, top = 21 * env.S;
    press(me, -1);
    dust(me, -1, 3); dust(me, 1, 3);
    me.rotAround = 'center';
    await animate(330, k.g, t => { me.jump = top * easeOut(Math.min(1, 1.25 * t)); me.rot = -k.dir * 0.5 * Math.sin(Math.PI / 2 * t); Object.assign(k.ball, held(k, false)); });
    press(me, 0);
    const down = animate(380, k.g, t => { me.rot = k.dir * lerp(0.35, 0, t); me.jump = top * (1 - Math.max(0, (t - 0.25) / 0.75) ** 2); }).catch(() => {});
    await flies(k, ms - 330, 0);
    await down;
    Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
    dust(me, -1, 2); dust(me, 1, 2);
  },
};
// It makes as if to throw, and the other jumps too soon; it throws as that one comes down.
const hold = {
  id: 'hold', label: 'Waits for it to come down', far: true, wind: 330, first: gap => 420 + clamp(gap * 5, 170, 400), ways: {}, baits: true, hits: { far: 13, high: 4 },
  ready: (k, ms) => gathers(k, ms, false, t => lean(k.me, -k.dir * 0.24 * easeOut(t))),
  async strike(k, ms) {
    const { me } = k;
    // The arm goes forward, and stops; back, and then.
    await animate(140, k.g, t => { lean(me, k.dir * lerp(-0.24, 0.16, t)); Object.assign(k.ball, held(k, false)); });
    await animate(280, k.g, t => { lean(me, k.dir * lerp(0.16, -0.24, easeOut(Math.min(1, 2 * t)))); Object.assign(k.ball, held(k, false)); });
    lean(me, k.dir * 0.2);
    const up = animate(220, k.g, t => lean(me, k.dir * 0.2 * (1 - t))).catch(() => {});
    await flies(k, ms - 420, 1);
    await up;
  },
};

// ---------- who has which ----------
export const BLOWS = [shove, headbutt, kick, buck, jump, slide, lash, skim, charge, roll, swoop, swipe], SHOTS = [flick, lob, spike, hold];
// Own attacks that look like one of these (attack: the blows it leaves out).
const LIKE = { pixelfight: 'jump', todofight: 'jump', dinostomp: 'jump', bellyflop: 'jump', pounce: 'jump', firepounce: 'jump', sockstomp: 'jump', snowdive: 'jump', gloop: 'jump', stingdive: 'swoop', horncharge: 'charge headbutt', unicornhorn: 'charge',
  spikeball: 'roll', ricochet: 'roll swoop', burrow: 'jump', tailswish: 'lash', tailslam: 'lash', tailspring: 'lash', henpeck: 'headbutt', peck: 'headbutt', patpat: 'swipe', slowswipe: 'swipe', stickyslap: 'swipe', dukegc: 'slide', nosepoke: 'headbutt', timber: 'jump' };
const ROLLS = ['roll', 'wheelroll', 'spikeroll', 'bowlroll', 'tumble'], CURLS = ['curlroll', 'hamsterball', 'pumpkinroll', 'fireroll', 'somersault', 'snowroll'], HOPS = ['hop', 'bunnyhop', 'stiffhop', 'hopalong', 'pumpkinhop', 'gambol'], RUNS = ['runner'];
const UPRIGHT = [...RUNS, 'waddle', 'slither', 'gridwalk'];                  // (none of them would tumble over)

// How well each blow suits it, by how it is built. weight: how heavy it is (1: an ordinary one). (What hangs straight down its back is
// a cape, no tail; one longer than high from the side goes on all fours.)
function suits(me, weight) {
  const { body, moves = {} } = me.design, n = me.shapes.normal, m = me.shapes.side, walk = walkStyle(me.design), arms = body.arms?.style === 'block' ? body.arms.length ?? 4 : 0;
  const feet = body.legs?.style === 'none' ? 0 : body.legs?.cols?.length ?? 4, tail = (body.side?.tail?.angle ?? 0) >= 30, neck = !!body.side?.neck, slow = (moves.pace ?? 1) < 0.7;
  const flies = ['fly', 'none'].includes(walk), heavy = weight > 1.2, light = weight < 0.95, flat = n.bw > 1.5 * (n.bh + n.leg), hooves = neck && tail && !arms, round = isRound(me), fours = m.bw > 1.2 * m.bh;
  const rolls = ROLLS.includes(walk) || ownTravel(me.design).some(way => CURLS.includes(way)) || round, hops = HOPS.includes(walk);
  if (flies) return { swoop: 3, jump: 1.6, headbutt: 1.2, shove: heavy ? 1 : 0.5 };
  return {
    shove: 1 + (heavy ? 1.8 : 0) + (!arms && !feet ? 0.6 : 0) - (light ? 0.5 : 0),
    headbutt: neck ? 2.6 : flat ? 0.3 : hops ? 0.8 : fours ? 1.4 : 1.1,
    kick: hooves || fours || slow || feet < 1 || feet > 2 || round ? 0 : light ? 2.4 : heavy ? 0.7 : 1.8,
    buck: hooves ? 2.4 : 0,
    jump: slow ? 0.4 : hops ? 2.4 : fours ? 2 : heavy ? 1.4 : 0.9,
    slide: feet === 2 && !fours && !heavy && !slow && !round ? 1.4 : 0,
    lash: tail && !hooves ? 2.4 : 0,
    skim: flat ? 2.2 : me.design.shapes ? 0 : feet > 2 ? 2.2 : feet ? 0 : 1.1,
    charge: slow || rolls || !(feet || RUNS.includes(walk)) ? 0 : hooves || fours || feet > 2 ? 2 : heavy ? 1.7 : 1,
    roll: rolls ? 3 : !feet && !flat && !slow && !hops && !arms && !neck && !UPRIGHT.includes(walk) ? 1.2 : 0,
    swipe: arms >= 3 && arms < 9 ? 2.3 + (arms > 4 ? 1 : 0) : 0,
  };
}
// Its plain blows, [{ blow, w }]: the four that suit it best, by its name a little more the one or the other; always the same for the
// same design. Those of one that shoots: its shots.
const kept = new WeakMap(), MOST = 4;
export function blowsOf(me, weight, far) {
  let own = kept.get(me.design);
  if (!own) {
    const not = (LIKE[attackStyle(me.design)] ?? '').split(' '), fit = suits(me, weight), id = [...String(me.design.id ?? me.design.name)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) | 0, 7);
    own = BLOWS.map((blow, i) => ({ blow, w: not.includes(blow.id) ? 0 : (fit[blow.id] ?? 0) * (0.7 + 0.6 * hash(id, i, 5)) })).filter(q => q.w > 0).sort((a, b) => b.w - a.w).slice(0, MOST);
    kept.set(me.design, own);
  }
  return far ? SHOTS.map(blow => ({ blow, w: blow === hold ? 0.8 : 1 })) : own;
}
// The end of a blow, however it ended: nothing of it stays.
export function settled(k) {
  const { me } = k;
  if (k.ball) props.delete(k.ball);
  resetPose(me);
  Object.assign(me, { rot: 0, rotAround: 'feet' });
}
