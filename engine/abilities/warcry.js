// A war cry, the god of war's: it plants its feet, raises its weapon high and roars "ALALA!" (Alala,
// the war cry itself, goes with Ares in the myths). Rings of red and gold burst out of its helmet,
// a wave of dust rolls along the ground both ways, and out of its mouth come its sons Phobos and Deimos,
// Fear and Dread (warsons.js): they ride on the front of the wave and go for whoever it is for. A pest
// is blown off its feet and is gone; done just for show, everyone on screen nearby jumps.

import { bystander } from '../records.js';
import { glance, standingBy } from './recipient.js';
import { clockNow, later } from '../clock.js';
import { env, wait, tick, clamp, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, cast, pointOf } from '../companion.js';
import { BANG } from '../props.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { killMite, miteTo } from '../acts.js';
import { sonsProp, sonPuff } from './warsons.js';

const RING = { edge: '#FF5236', light: '#FFD54A' };
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const SPARKS = ['#FFE680', '#FFA024', '#FF5236', '#FFFFFF'];

// Where son i is at `age` ms into a cry of `ms`, out of its mouth at `from`. Just for show each goes off to its own side: up beside
// him, a scream, and away with the wave, thinning out.
function sonAt(i, age, ms, from, s, far) {
  const k = age / ms, side = i ? -1 : 1, up = easeOut(Math.min(1, k / 0.25)), off = Math.max(0, (k - 0.42) / 0.63);
  return { x: from.x + side * lerp(lerp(0, 13, up), far * 1.3, off * off) * s, y: from.y + (lerp(0, -5, up) + off * off * 5) * s, side, form: age / 130, alpha: 1 - off * off * off };
}
// With a prey ({ x, y, hit: when it was hit, if it was, feet: how far down it reaches }) both go there on the front of the wave (`reach` of its pixels from
// him), Phobos over Deimos. There they blow up to twice their size: Deimos rams it with his horns, Phobos screams down at it from
// above, and they are gone with the shout.
const BLOW = 380;
function sonToward(i, now, age, ms, from, s, reach, { x, y, hit, feet }) {
  const way = Math.sign(x - from.x) || 1, form = age / 110, look = [way, 0];
  if (hit) {
    const t = (now - hit) / BLOW;
    if (t >= 1) return null;
    const at = i ? [-6 + 10 * easeOut(t), 9] : [13 + 3 * t, 4 * t + Math.max(22, (feet - y) / s + 15)];        // (how far past the middle of it and above its feet)
    return { x: clamp(x + way * at[0] * s, 9 * s, env.W - 9 * s), y: Math.max(feet - at[1] * s, 14 * s), form, alpha: 1 - t * t * t, fray: t * t, look: [i ? way : 0, i ? 0 : 1], big: 2, bare: true };
  }
  const d = Math.max(0, reach + 1 - i * 2), t = Math.min(1, d * s / Math.max(1, Math.abs(x - from.x))), ground = Math.max(from.y + 8 * s, feet);
  return { x: from.x + way * d * s, y: Math.min(lerp(from.y, y, t) + (i ? 3 : -9) * Math.min(1, age / 150) * s, ground - 4 * s), form, bare: true, alpha: clamp((1.06 - age / ms) / 0.1, 0, 1), look, ground };
}

// A ring of radius r (its pixels) as pixels around (0, 0): a red edge with a gold line inside.
const rings = new Map();
function ringArt(r) {
  if (!rings.has(r)) {
    const px = [], R = Math.ceil(r) + 1;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const d = Math.hypot(x, y);
      if (Math.abs(d - r) <= 0.5) px.push([x, y, RING.edge]);
      else if (r >= 3 && Math.abs(d - (r - 1)) <= 0.4) px.push([x, y, RING.light]);
    }
    rings.set(r, px);
  }
  return rings.get(r);
}

// Where the cry comes from: the middle of its face (its "mouths", or two thirds up its drawing).
function mouth(me) {
  const body = me.design.body, art = body.art;
  return pointOf(me, body.mouths?.[0] || [art[0].length / 2 - 0.5, art.length * 0.45]);
}

// The cry itself: n rings one after another, each growing and fading, behind it (a prop, so they
// burst out around it rather than over its face); dust waves along the ground both ways; it
// shakes with it, and Phobos and Deimos fly (at prey(), or both ways). The wave rolls out `far`
// of its pixels; onWave(x) is told how far it has got. The rings go no further than wall() ({ x, side }: whoever stands in their
// way, on that side), if there is one.
async function roar(g, ms, onWave = () => {}, far = 30, prey = () => null, wall = () => null) {
  const me = g.me, s = me.s, t0 = clockNow(), from = mouth(me), n = 5, life = 520;
  const rings = { kind: 'rings', owner: me, draw(now) {
    const ctx = env.ctx, age = now - t0, w = wall();
    ctx.save();
    if (w) { ctx.beginPath(); ctx.rect(w.side > 0 ? w.x - 1e5 : w.x, -1e5, 1e5, 2e5); ctx.clip(); }
    for (let i = 0; i < n; i++) {
      const t = (age - (i * ms) / n) / life;
      if (t < 0 || t >= 1) continue;
      ctx.globalAlpha = t < 0.4 ? 1 : (1 - t) / 0.6;
      blit(ringArt(Math.round(lerp(2, 15, easeOut(t)) * 2) / 2), from.x - s / 2, from.y - s / 2, s, now, null);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  } };
  const reachAt = age => lerp(4, far, age / ms);
  const sons = sonsProp(me, (i, now) => { const age = now - t0; const to = prey();
    return to?.hit || age <= ms * 1.06 ? (to ? sonToward(i, now, age, ms, from, s, reachAt(age), to) : sonAt(i, age, ms, from, s, far)) : null; });
  props.add(rings);
  let nextDust = 0;
  try {
    for (;;) {
      await tick(g);
      const age = clockNow() - t0;
      if (age > ms + life) break;
      if (age >= ms) { me.rot = 0; continue; }
      me.rot = Math.sin(age / 22) * 0.025;                       // it shakes with the power of it
      if (age > nextDust) {                                       // the dust wave, rolling out both ways
        nextDust = age + 60;
        const reach = reachAt(age) * s;
        for (const side of [-1, 1]) {
          fx.emit({ kind: 'square', x: me.x + side * reach, y: me.y - rand(0, 1.5) * s, vx: side * rand(6, 14) * s, vy: -rand(4, 10) * s, g: 30 * s,
            life: rand(300, 480), size: rand(0.6, 1.1), color: pick(DUST), shrink: true, fade: 0.85 });
        }
        onWave(reach);
      }
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: from.x + rand(-5, 5) * s, y: from.y + rand(-3, 3) * s, vx: rand(-9, 9) * s, vy: -rand(2, 9) * s,
        life: rand(260, 420), size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.9 });
    }
  } finally { me.rot = 0; props.delete(rings); props.delete(sons); }
}

// Up go the weapon and the shield, it draws itself up, and roars (onRoar: as it starts).
async function cry(g, onWave, onRoar = () => {}, far = 30, prey, wall) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { armR: 'up', armL: 'hold', eyes: 'center' });
  setShape(me, 'stretch');
  await wait(380, g);
  p.eyes = 'wide';
  pulse(me, 'squash');
  setShape(me, 'normal');
  onRoar();
  await roar(g, 900, onWave, far, prey, wall);
  p.eyes = 'center';
  await wait(250, g);
  Object.assign(p, { armR: 'side', armL: 'side' });
}

// Everyone on screen near it (within `range` of its pixels) and free jumps: a "!", wide eyes, a
// little start. (Also for a landing that shakes the ground: warleap.js.)
export function startle(me, range = 160) {
  for (const o of cast) {
    if (!standingBy(me, o, o.alpha >= 0.5)) continue;
    if (Math.hypot(o.x - me.x, o.y - me.y) > range * me.s || !bystander(o, 'flinch')) continue;
    later(glance(o, 'wide'), 900);
    pulse(o, 'stretch');
    fx.emit({ kind: 'sprite', art: BANG, x: o.x, y: (o.bbox ? o.bbox.t : o.y - 12 * o.s) - 3 * o.s, vy: -3 * o.s, life: 700, scale: Math.max(1, Math.round(o.s * 0.8)) });
  }
}

export default {
  label: 'Shouts',
  size: 'big',
  range: 'far',
  // The pest is blown off its feet when the wave reaches it, and gone.
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    let blown = null, aim = null;
    const far = Math.max(30, Math.abs(mite.x - me.x) / s + 4);   // the wave rolls out to it, however far
    // (In a duel the rings break on the other one, not behind it: both can be told apart.)
    const wall = () => { const b = !mite.missed && mite.foe?.bbox; return b ? { x: dir > 0 ? b.l - s : b.r + s, side: dir } : null; };
    const prey = () => { const b = mite.foe?.bbox; return aim ?? { x: mite.x, y: b ? (b.t + b.b) / 2 : mite.y - 3 * s, feet: mite.foe?.y ?? mite.y }; };
    await cry(g, reach => {
      if (blown || !mite.alive || Math.abs(mite.x - me.x) > reach + 2 * s) return;
      aim = { ...prey(), hit: clockNow() };                       // (from here on it flies)
      mite.hit = 1;
      for (const i of [0, 1]) sonPuff(me, i, aim.x, aim.y, 14, 26);
      blown = (async () => {
        await miteTo(g, mite, mite.x + dir * 10 * s, 260);
        killMite(mite);
      })();
      blown.catch(() => {});
    }, undefined, far, prey, wall);
    if (blown) await blown;
    if (mite.alive) killMite(mite);                               // (it moved off out of the wave's way)
  },
  // Just for show: "ALALA!" over its head, and everyone near jumps.
  async idle(g) {
    const me = g.me;
    let bubble = null, shouted = false;
    await cry(g, () => { if (!shouted) { shouted = true; startle(me); } }, () => { bubble = say(g, 'ALALA!', 1300); bubble.catch(() => {}); });
    await bubble;
  },
};
