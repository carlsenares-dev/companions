// Time stands still for a moment (Ticki). A friend hops about; Ticki presses the button between its bells, click, and
// the friend hangs there in the air, quite still, a little gray, with the dust under their feet. Ticki walks over, looks
// at that from below, and turns them upside down. It walks back to where it was and looks at the sky. Click. By itself
// it tries it in the middle of its own hop: now it hangs up there itself, and can't move an arm to press the button
// again. So it wobbles, until its own hammer hits it.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (a hop, its eyes, a
// tint). halted() is the scene with both run tokens (its own first).

import { env, wait, animate, lerp, chance, clockNow, isCurrent, easeOut, rand } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { baseOf, travelTo } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { friendNear, nextTo } from './gentlefive.js';
import { placeOn } from './footing.js';

const AGAIN = 3 * 60000;                               // a friend at most once in this long (ms), at normal activity
const ALONE = 4 * 60000;                               // and by itself
const HIGH = 6;                                        // how high they hang (their pixels)

// A color with most of its color gone, a little blue.
const faded = new Map();
function still(c) {
  if (!/^#[\da-f]{6}/i.test(c)) return c;
  if (!faded.has(c)) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), l = 0.3 * r + 0.59 * g + 0.11 * b;
    faded.set(c, '#' + [[r, 150], [g, 160], [b, 178]].map(([v, to]) => Math.round(0.7 * (0.8 * l + 0.2 * to) + 0.3 * v).toString(16).padStart(2, '0')).join('') + c.slice(7));
  }
  return faded.get(c);
}

// Someone hangs there as they are: gray, no blinking, the dust still in the air under them. free() lets them go.
function halt(o) {
  const at = [-3, 0, 3].map(c => placeOn(o.anchor && baseOf(o.anchor), o.x + (c + rand(-0.6, 0.6)) * o.s, o.y - rand(0.8, 3) * o.s));
  const dust = { kind: 'stillDust', owner: o, draw() {
    env.ctx.fillStyle = '#C9C2B6';
    for (const q of at.map(where => where())) env.ctx.fillRect(Math.round(q.x), Math.round(q.y), o.s, o.s);
  } };
  o.tint = still;
  o.nextBlink = Infinity;
  props.add(dust);
  return { free() {
    props.delete(dust);
    if (o.tint === still) o.tint = null;
    if (o.nextBlink === Infinity) o.nextBlink = clockNow() + 600;
  } };
}

// Its button: the hammer between its bells. Click: rings go out from it (or, time going on, back into it).
async function click(g, on = true) {
  const me = g.me, p = me.pose, s = me.s;
  p.armR = 'head';
  await wait(150, g);
  pulse(me, 'squash');
  const q = pointOf(me, [6, 0]), ring = { kind: 'clickRing', owner: me, t: 0, drawFront() {
    const ctx = env.ctx, r = (on ? ring.t : 1 - ring.t) * 26 * s + 2 * s, n = Math.max(10, Math.round(r * 0.9 / s));
    ctx.save();
    ctx.globalAlpha *= 0.75 * (1 - ring.t);
    ctx.fillStyle = on ? '#A9BBD6' : '#FFD25A';
    for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI; ctx.fillRect(Math.round(q.x + Math.cos(a) * r - s / 2), Math.round(q.y + Math.sin(a) * r - s / 2), s, s); }
    ctx.restore();
  } };
  fx.star(q.x, q.y - s, 260);
  props.add(ring);
  const out = animate(420, g, t => { ring.t = t; }).finally(() => props.delete(ring));
  out.catch(() => {});
  await wait(130, g);
  p.armR = 'side';
  return out;
}

const toward = (me, x) => (x < me.x ? 'left' : 'right');

export async function halted([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  setShape(me, 'normal', 'front');
  let held = null;
  const high = HIGH * F.s;
  try {
    p.eyes = toward(me, F.x);
    f.eyes = 'closed'; f.armL = f.armR = 'up';
    await happyHop(gF, 2);
    f.armL = f.armR = 'up';
    // Up again, and
    pulse(F, 'squash');
    const press = click(g);
    press.catch(() => {});
    await wait(110, gF);
    f.eyes = 'closed'; f.legs = 'spread';
    await animate(190, gF, t => { F.jump = high * easeOut(t); });
    F.jump = high;
    held = halt(F);
    await press;
    p.eyes = 'center';
    await wait(520, g);
    p.eyes = toward(me, F.x);
    await wait(350, g);
    // Over there, and a look at it from below.
    const home = me.anchor && { ...me.anchor };
    if (!(await nextTo(g, F))) return;
    setShape(me, 'normal', 'front');
    p.eyes = toward(me, F.x); await wait(420, g);
    p.eyes = 'up'; await wait(420, g);
    // They stay as they are.
    const dir = Math.sign(F.x - me.x) || 1, arm = dir > 0 ? 'armR' : 'armL';
    p[arm] = 'up';
    await wait(200, g);
    F.rotAround = 'center';
    for (let k = 1; k <= 3; k++) { await animate(150, gF, t => { F.rot = dir * (k - 1 + easeOut(t)) * Math.PI / 3; }); await wait(k === 3 ? 0 : 150, g); }
    F.rot = dir * Math.PI;
    p[arm] = 'side';
    await wait(300, g);
    p.eyes = 'closed';
    await wait(450, g);
    // Back to where it was, and it's been there all the time.
    if (home && baseOf(home).geom()) await travelTo({ ...home, rest: 'stand' }, g, 'walk');
    setShape(me, 'normal', 'front');
    p.eyes = toward(me, F.x);
    await wait(250, g);
    await click(g, false);
    held.free(); held = null;
    p.eyes = 'up';
    f.eyes = 'wide'; f.legs = 'kick';
    // Down they come, the wrong way up.
    await animate(170, gF, t => { F.jump = high * (1 - t * t); });
    F.jump = 0;
    fx.burst(F.x, F.y, F.s, ['#E9E2D8', '#D8CFC2'], 8, 8, 0, 320);
    await animate(520, gF, t => { F.rot = dir * (Math.PI + 0.22 * Math.sin(t * 17) * (1 - t)); });
    f.eyes = 'left'; await wait(300, gF);
    f.eyes = 'right'; await wait(300, gF);
    // Over, onto their feet.
    await animate(400, gF, t => { F.rot = dir * (Math.PI + Math.PI * t); F.jump = 4 * 6 * F.s * t * (1 - t); });
    Object.assign(F, { rot: 0, rotAround: 'feet', jump: 0 });
    Object.assign(f, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'down' });
    pulse(F, 'squash');
    await wait(450, gF);
    f.eyes = toward(F, me.x);
    await wait(700, g);
    p.eyes = toward(me, F.x); await wait(230, g);
    p.eyes = 'up';
    await wait(700, g);
    p.eyes = f.eyes = 'closed';
    await happyHop(gF, 1);
    await wait(350, g);
  } finally {
    held?.free();
    if (isCurrent(g)) { Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) {
      Object.assign(F, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(f, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
      setShape(F, 'normal', 'front');
    }
  }
}

// By itself: in the middle of its own hop.
async function itself(g) {
  const me = g.me, p = me.pose, s = me.s, high = 8 * s, looks = me.design.body.variants || {};
  setShape(me, 'normal', 'front');
  let held = null;
  try {
    await happyHop(g, 2);
    pulse(me, 'squash');
    await wait(110, g);
    p.legs = 'spread';
    const press = click(g);
    press.catch(() => {});
    await animate(250, g, t => { me.jump = high * easeOut(t); });
    me.jump = high;
    held = halt(me);
    p.eyes = 'closed'; p.armL = 'up';
    await press;
    p.armR = 'up';
    await wait(750, g);
    // Hm.
    p.eyes = 'wide'; await wait(650, g);
    p.eyes = 'down'; await wait(550, g);
    p.eyes = 'left'; await wait(330, g);
    p.eyes = 'right'; await wait(330, g);
    p.eyes = 'up'; await wait(500, g);
    // An arm? No.
    p.eyes = 'closed';
    await animate(520, g, () => { me.bob = Math.floor(clockNow() / 45) % 2 ? Math.max(1, Math.round(s * 0.3)) : 0; });
    me.bob = 0;
    await wait(300, g);
    p.eyes = 'up';
    // It wobbles, more and more, and its hammer with it.
    me.rotAround = 'center';
    let ding = 0;
    await animate(1500, g, t => {
      const a = Math.sin(t * t * 34);
      me.rot = lerp(0.02, 0.3, t) * a;
      const look = Math.abs(a) < 0.55 || t < 0.35 ? null : a > 0 ? 'ringL' : 'ringR';
      p.variant = look && looks[look] ? look : null;
      if (look && clockNow() > ding) { ding = clockNow() + 170; const q = pointOf(me, [a > 0 ? 3 : 9, 0]); fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-6, 6) * s, vy: -8 * s, life: 240, size: 0.6, color: '#FFC93C', shrink: true }); }
    });
    me.rot = 0; p.variant = null;
    const q = pointOf(me, [6, 0]);
    fx.star(q.x, q.y - s, 380);
    held.free(); held = null;
    p.eyes = 'wide'; p.legs = 'stand';
    await wait(90, g);
    await animate(200, g, t => { me.jump = high * (1 - t * t); });
    me.jump = 0; me.rotAround = 'feet';
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 10, 9, 0, 340);
    p.armL = p.armR = 'side';
    await wait(480, g);
    p.eyes = 'up'; await wait(550, g);
    p.eyes = 'closed'; await wait(400, g);
  } finally {
    held?.free();
    if (isCurrent(g)) {
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', variant: null });
      setShape(me, 'normal', 'front');
    }
  }
}

export default {
  label: 'Stops time',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.haltedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], halted)) { me.haltedAt = clockNow(); return; }   // together from here
    if (me.idle && clockNow() - (me.hungAt ?? -Infinity) < ALONE) return;
    me.hungAt = clockNow();
    await itself(g);
  },
};
