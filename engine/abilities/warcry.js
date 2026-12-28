// A war cry, the god of war's: it plants its feet, raises its weapon high and roars "ALALA!" (Alala,
// the war cry itself, goes with Ares in the myths). Rings of red and gold burst out of its helmet,
// a wave of dust rolls along the ground both ways, and two little spirits fly out with it, his sons
// Phobos and Deimos (Fear and Terror): they circle it once and streak off with the wave. A pest
// is blown off its feet and is gone; done just for show, everyone on screen nearby jumps.

import { clockNow, later } from '../clock.js';
import { env, wait, tick, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, cast, pointOf } from '../companion.js';
import { BANG } from '../props.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { say } from '../speech.js';
import { killMite, miteTo } from '../acts.js';

const RING = { edge: '#FF5236', light: '#FFD54A' };
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const SPARKS = ['#FFE680', '#FFA024', '#FF5236', '#FFFFFF'];
export const SPIRITS = [{ core: '#FFE2D6', glow: '#FF5A3C' }, { core: '#EFE2FF', glow: '#9A5CFF' }];   // Phobos, Deimos

// Where spirit i is at `age` ms into a cry of ms: out of it and once around its head, then off
// along the ground's wave (way: -1 or 1, or 0 to go both ways), fading: where, how bright, and
// whether it's behind it.
function spiritAt(i, age, ms, from, s, way, far) {
  const k = age / ms, orbit = 0.55;
  if (k < orbit) {
    const a = (i ? Math.PI : 0) + age * 0.012, r = lerp(0, 11, easeOut(Math.min(1, k / 0.25))) * s;
    return { x: from.x + Math.cos(a) * r, y: from.y + Math.sin(a) * r * 0.55, alpha: 1, behind: Math.sin(a) < 0 };
  }
  const t = Math.min(1, (k - orbit) / 0.5), side = way || (i ? 1 : -1), a = (i ? Math.PI : 0) + orbit * ms * 0.012;
  const x0 = from.x + Math.cos(a) * 11 * s, y0 = from.y + Math.sin(a) * 11 * s * 0.55;
  return { x: lerp(x0, from.x + side * far * 0.85 * s, easeOut(t)), y: y0 - Math.sin(Math.PI * t) * 6 * s + t * 6 * s, alpha: 1 - t * t, behind: false };
}

// Spirit i (0: Phobos, 1: Deimos) at (x, y): a bright core in a glow, `alpha` see-through.
export function drawSpirit(i, x, y, s, alpha, now) {
  const ctx = env.ctx, { core, glow } = SPIRITS[i], a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha * 0.45;
  blit([[-1, 0, glow], [2, 0, glow], [0, -1, glow], [1, -1, glow], [0, 2, glow], [1, 2, glow], [-1, 1, glow], [2, 1, glow]], x - s, y - s, s, now, null);
  ctx.globalAlpha = a * alpha;
  blit([[0, 0, core], [1, 0, glow], [0, 1, glow], [1, 1, core]], x - s, y - s, s, now, null);
  ctx.globalAlpha = a;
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
// shakes with it, and Phobos and Deimos fly (toward `way`, or both ways). The wave rolls out `far`
// of its pixels; onWave(x) is told how far it has got. The rings go no further than wall() ({ x, side }: whoever stands in their
// way, on that side), if there is one.
async function roar(g, ms, onWave = () => {}, far = 30, way = 0, wall = () => null) {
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
  // The spirits: behind it while they circle round its back, in front the rest of the time.
  const drawSpirits = front => now => {
    const age = now - t0;
    if (age > ms * 1.05) return;
    SPIRITS.forEach((_, i) => {
      const q = spiritAt(i, age, ms, from, s, way, far);
      if (q.behind !== front) drawSpirit(i, q.x, q.y, s, q.alpha, now);
    });
  };
  const spirits = { kind: 'spirits', owner: me, draw: drawSpirits(false), drawFront: drawSpirits(true) };
  props.add(rings); props.add(spirits);
  let nextDust = 0;
  try {
    for (;;) {
      await tick(g);
      const age = clockNow() - t0;
      if (age > ms + life) break;
      if (age < ms * 1.05) SPIRITS.forEach(({ glow }, i) => {                 // their trails
        const q = spiritAt(i, age, ms, from, s, way, far);
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-1, 1) * s, vy: rand(-1, 1) * s, life: 260, size: 0.45, color: glow, shrink: true, fade: 0.7 * q.alpha });
      });
      if (age >= ms) { me.rot = 0; continue; }
      me.rot = Math.sin(age / 22) * 0.025;                       // it shakes with the power of it
      if (age > nextDust) {                                       // the dust wave, rolling out both ways
        nextDust = age + 60;
        const reach = lerp(4, far, age / ms) * s;
        for (const side of [-1, 1]) {
          fx.emit({ kind: 'square', x: me.x + side * reach, y: me.y - rand(0, 1.5) * s, vx: side * rand(6, 14) * s, vy: -rand(4, 10) * s, g: 30 * s,
            life: rand(300, 480), size: rand(0.6, 1.1), color: pick(DUST), shrink: true, fade: 0.85 });
        }
        onWave(reach);
      }
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: from.x + rand(-5, 5) * s, y: from.y + rand(-3, 3) * s, vx: rand(-9, 9) * s, vy: -rand(2, 9) * s,
        life: rand(260, 420), size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.9 });
    }
  } finally { me.rot = 0; props.delete(rings); props.delete(spirits); }
}

// Up go the weapon and the shield, it draws itself up, and roars (onRoar: as it starts).
async function cry(g, onWave, onRoar = () => {}, far = 30, way = 0, wall) {
  const me = g.me, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { armR: 'up', armL: 'hold', eyes: 'center' });
  setShape(me, 'stretch');
  await wait(380, g);
  p.eyes = 'wide';
  pulse(me, 'squash');
  setShape(me, 'normal');
  onRoar();
  await roar(g, 900, onWave, far, way, wall);
  p.eyes = 'center';
  await wait(250, g);
  Object.assign(p, { armR: 'side', armL: 'side' });
}

// Everyone on screen near it (within `range` of its pixels) and free jumps: a "!", wide eyes, a
// little start. (Also for a landing that shakes the ground: warleap.js.)
export function startle(me, range = 160) {
  for (const o of cast) {
    if (o === me || o.alpha < 0.5 || !o.anchor || o.moving || o.held || o.sleeping || o.atHome || o.dancing) continue;
    if (Math.hypot(o.x - me.x, o.y - me.y) > range * me.s) continue;
    o.pose.eyes = 'wide';
    pulse(o, 'stretch');
    fx.emit({ kind: 'sprite', art: BANG, x: o.x, y: (o.bbox ? o.bbox.t : o.y - 12 * o.s) - 3 * o.s, vy: -3 * o.s, life: 700, scale: Math.max(1, Math.round(o.s * 0.8)) });
    const gen = o.gen;
    later(() => { if (o.gen === gen && o.pose.eyes === 'wide') o.pose.eyes = 'center'; }, 900);
  }
}

export default {
  label: 'Shouts',
  range: 'far',
  // The pest is blown off its feet when the wave reaches it, and gone.
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    let blown = null;
    const far = Math.max(30, Math.abs(mite.x - me.x) / s + 4);   // the wave rolls out to it, however far
    // (In a duel the rings break on the other one, not behind it: both can be told apart.)
    const wall = () => { const b = !mite.missed && mite.foe?.bbox; return b ? { x: dir > 0 ? b.l - s : b.r + s, side: dir } : null; };
    await cry(g, reach => {
      if (blown || !mite.alive || Math.abs(mite.x - me.x) > reach + 2 * s) return;
      mite.hit = 1;
      blown = (async () => {
        await miteTo(g, mite, mite.x + dir * 10 * s, 260);
        killMite(mite);
      })();
      blown.catch(() => {});
    }, undefined, far, dir, wall);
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
