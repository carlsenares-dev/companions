// Pegasus, the winged horse that, in Hesiod, lives in the halls of Zeus and carries his thunder
// and lightning. It turns to the pest and points its thunderbolt at the sky; lightning flashes up
// there and Pegasus comes galloping down out of it on the air, white wings beating, its mane and
// tail and hooves shining with the lightning it carries. It wheels round over the pest and rears,
// lightning gathering on its hooves, then stamps down on the air: lightning crashes from its hooves
// onto the pest. It rears once more, and gallops off up into the sky.
//
// Its mane, tail and hooves take its master's lightning (lightning.js); it needs block arms and a
// thunderbolt it carries (weapons.js).

import { env, wait, animate, lerp, clamp, rand, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, drawTurned, groundOf } from './weapons.js';
import { lightningOf, bolt, flash, zap, scorch, crackle } from './lightning.js';
import { boltTip } from './thunderbolt.js';

// The horse facing right without its legs and wings (they're drawn turned): its white coat (K,
// with a sheen k and shade j), its eye E and nose n, and its mane (M, m) and tail (T, t), which
// shine with the lightning.
const BODY = [
  '................MM.kk..',
  '..............MMMkKKk..',
  '.............MMMkKKKKK.',
  '............MMmkKKEKKKK',
  '...........MMmkKKK..KKn',
  '.tT.......MMmkKKK....Kk',
  'TTTkkkkkkkkkKKKK.......',
  'TtkKKKKKKKKKKKKK.......',
  'TtkjKKKKKKKKKKKK.......',
  '.tkjjjjjKKKKKKK........',
  '..jjjjjjjjjjjjj........',
  '...jjjjjjjjjjj.........',
];
const MID = [11, 7];                                       // its middle, where it's placed and turns
const HIPS = [[3.5, 11.5], [4.5, 11.5], [12.5, 11.5], [13.5, 11.5]];   // where each leg turns (hind far, hind near, fore far, fore near)
const LEG = 5;                                             // its legs' length; the last pixel is its shining hoof
const WITHERS = [10.5, 5.5];                               // where its wings join
// A wing pointing up from its root (its last row's middle), feathers along its back edge.
export const WING = [
  '......W',
  '.....WW',
  '....WWw',
  '...WWwW',
  '..WWwWv',
  '.WWwWwv',
  'WWwWwv.',
  'WWWwv..',
  'WWWv...',
  '.WWv...',
  '..Wv...',
];
const COAT = { K: '#FFFFFF', k: '#E4E9F2', j: '#C3CBDA', E: '#1E2433', n: '#F2B8A8', W: '#FFFFFF', w: '#D6DDEA', v: '#AEB8CC' };
const FAR = { K: '#D3D9E5', k: '#C3CBDA', j: '#A9B2C4', W: '#DCE2EC', w: '#BCC5D6', v: '#98A3B9' };
const SPAN = { l: -16, r: 16, t: -22, b: 12 };             // what's drawn lies within these, its pixels around its middle

const px = (rows, colors, [c0, r0]) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - c0, r - r0, colors[ch]]])));
const WING_PX = { near: px(WING, COAT, [3, 10]), far: px(WING, FAR, [3, 10]) };

// The horse facing right, its middle at (x, y), into the current canvas: the far wing and legs,
// its body, the near legs and wing. h: { phase (gallop), wing (the wings' turn), rear (0..1: its
// fore legs up), fire (its lightning) }.
function drawHorse(h, x, y, s, now) {
  const at = ([c, r]) => ({ x: x + (c - MID[0]) * s, y: y + (r - MID[1]) * s }), f = h.fire;
  const leg = i => {
    const fore = i >= 2, far = i % 2 === 0;
    let a = (fore ? 0.75 : 0.6) * Math.sin(h.phase + (fore ? 0 : Math.PI * 0.85) + (far ? 0.5 : 0)) + (fore ? 0.2 : -0.15);
    if (fore) a = lerp(a, -1.5 - (far ? 0.25 : 0) + 0.3 * Math.sin(h.phase * 1.5), h.rear);   // rearing: its fore legs pawing high
    const pxs = Array.from({ length: LEG }, (_, k) => [0, k, k === LEG - 1 ? f[k % 2 ? 2 : 3] : far ? FAR.j : COAT.k]);
    const hip = at(HIPS[i]);
    drawTurned(pxs, hip.x, hip.y, s, -a, null, now);
  };
  const wing = (which, turn) => { const w = at(WITHERS); drawTurned(WING_PX[which], w.x, w.y, s, turn, null, now); };
  wing('far', h.wing + 0.35);
  leg(0); leg(2);
  const colors = { ...COAT, M: f[1], m: f[2], T: f[1], t: f[2] };
  blit(px(BODY, colors, [0, 0]), x - MID[0] * s - s / 2, y - MID[1] * s - s / 2, s, now, null);
  leg(1); leg(3);
  wing('near', h.wing);
}

// Pegasus as a prop, drawn in front of everyone: at (x, y) (its middle), facing dir, pitched
// (a smooth turn of the whole drawing: rearing), galloping and beating its wings all the while.
const spare = document.createElement('canvas');
function pegasusProp(me, fire) {
  const h = { kind: 'pegasus', owner: me, x: 0, y: 0, dir: 1, pitch: 0, rear: 0, phase: 0, wing: -0.5, alpha: 1, s: me.s, fire, last: null };
  h.drawFront = now => {
    const dt = h.last === null ? 0 : Math.min(0.05, (now - h.last) / 1000), s = h.s, ctx = env.ctx, dpr = window.devicePixelRatio || 1;
    h.last = now;
    h.phase += dt * 14;
    h.wing = -0.45 - 0.75 * (0.5 + 0.5 * Math.sin(now / 95));          // its wings beating, from raised to swept down
    if (Math.random() < 0.5) {                                          // its hooves and mane shed sparks of lightning
      fx.emit({ kind: 'square', x: h.x + rand(-6, 6) * s, y: h.y + rand(2, 9) * s, vx: -h.dir * rand(4, 10) * s, vy: rand(-2, 3) * s, life: rand(200, 360), size: rand(0.35, 0.6), color: fire[Math.floor(rand(0, 4))], shrink: true, fade: 1 });
    }
    const w = (SPAN.r - SPAN.l) * s, hh = (SPAN.b - SPAN.t) * s;
    spare.width = Math.ceil(w * dpr); spare.height = Math.ceil(hh * dpr);
    const sc = spare.getContext('2d');
    sc.setTransform(dpr, 0, 0, dpr, 0, 0);
    sc.clearRect(0, 0, w, hh);
    env.ctx = sc;
    try { drawHorse(h, -SPAN.l * s, -SPAN.t * s, s, now); } finally { env.ctx = ctx; }
    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y));
    ctx.rotate(h.pitch * h.dir);
    ctx.scale(h.dir, 1);
    ctx.imageSmoothingEnabled = Math.abs(h.pitch) > 0.002;
    ctx.drawImage(spare, SPAN.l * s, SPAN.t * s, w, hh);
    ctx.restore();
  };
  props.add(h);
  return h;
}
// Where its fore hooves are on screen now (where the lightning comes from).
function hooves(h) {
  const s = h.s, c = (HIPS[3][0] - MID[0]) * s, r = (HIPS[3][1] - MID[1] + LEG - 1) * s, a = h.pitch * h.dir;
  const X = h.dir * c, cos = Math.cos(a), sin = Math.sin(a);
  return { x: h.x + X * cos - r * sin, y: h.y + X * sin + r * cos };
}

const curve = (a, b, c, t) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * b.x + t * t * c.x, y: u * u * a.y + 2 * u * t * b.y + t * t * c.y }; };

export default {
  label: 'Pegasus',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, colors = lightningOf(me), tempo = g.tempo ?? 1, a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
    const over = () => ({ x: mite.x - dir * 3 * s, y: Math.max(14 * s, ground() - 26 * s) });   // where it rears, over the pest
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    let h = null, charge = null;
    try {
      // The bolt pointed at the sky, and lightning flashes up there.
      p.grip = weaponOf(me); p.eyes = 'up';
      await animate(360, g, t => { const k = easeOut(t); holdAt(me, lerp(0, 2.8, k), lerp(a0, 0.3, k)); me.rot = -dir * 0.04 * k; });
      const sky = { x: me.x - dir * 50 * s, y: Math.max(-14 * s, me.y - 70 * s) };
      bolt(me, () => boltTip(me), () => ({ x: sky.x + dir * 20 * s, y: sky.y + 12 * s }), { grow: 70, hold: 140, fade: 180, forks: 1, width: 1, jag: 2.5, step: 4, colors, tempo });
      await wait(80, g);
      flash(me, sky.x + dir * 20 * s, sky.y + 12 * s, 9, 300, colors);
      // Down out of the sky it gallops, on the air, and wheels round over the pest.
      h = pegasusProp(me, colors);
      Object.assign(h, { x: sky.x, y: sky.y, dir });
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(1500, g, t => {
        const q = over(), bend = { x: q.x + dir * 22 * s, y: lerp(sky.y, q.y, 0.75) }, k = easeInOut(t), last = { x: h.x, y: h.y };
        Object.assign(h, curve(sky, bend, q, k));
        if (Math.abs(h.x - last.x) > 0.3) h.dir = Math.sign(h.x - last.x);
        h.pitch = clamp(Math.atan2(h.y - last.y, Math.abs(h.x - last.x) + 0.01) * 0.6, -0.3, 0.35);
        holdAt(me, lerp(2.8, 1.9, t), lerp(0.3, 0.9, t));
      });
      h.dir = Math.sign(mite.x - h.x) || h.dir;
      // It rears, lightning gathering on its hooves...
      charge = crackle(me, () => hooves(h), { r: 3.5, every: 50, colors, sparks: 0.8 });
      await animate(560, g, t => { const q = over(); h.x = q.x; h.y = q.y + Math.sin(t * Math.PI) * -3 * s; h.rear = easeOut(Math.min(1, t * 1.6)); h.pitch = -0.45 * h.rear; });
      // ...and stamps down on the air: lightning crashes from its hooves onto the pest.
      await animate(120, g, t => { h.pitch = lerp(-0.45, 0.12, t * t); h.rear = 1 - t; });
      charge.stop(); charge = null;
      const from = hooves(h), beside = k => ({ x: mite.x + (k ? -1 : 1) * rand(4, 8) * s, y: ground() });
      bolt(me, () => from, target, { grow: 60, hold: 300, fade: 260, forks: 2, width: 2, jag: 2.5, step: 4, forkTo: beside, colors, tempo });
      await wait(60, g);
      const hit = target();
      flash(me, hit.x, hit.y, 11, 320, colors);
      zap(me, hit.x, hit.y, 16, 22, colors);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 30, 360);
      fx.star(hit.x, hit.y - 3 * s, 420);
      scorch(me, hit.x, ground(), { wide: 4 });
      mite.hit = 1;
      killMite(mite);
      // It rears once more, and gallops off up into the sky.
      await animate(420, g, t => { h.rear = Math.sin(Math.PI * t); h.pitch = lerp(0.12, -0.35, Math.sin(Math.PI * t)); });
      const off = { x: h.x, y: h.y }, away = -dir;
      h.dir = away;
      await animate(1100, g, t => {
        h.x = off.x + away * 70 * s * t; h.y = off.y - 60 * s * t * t;
        h.pitch = -0.25; h.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
        holdAt(me, lerp(1.9, 0.6, t), lerp(0.9, Math.PI / 2, t));
      });
      props.delete(h); h = null;
      await animate(260, g, t => holdAt(me, lerp(0.6, 0, easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))));
    } finally {
      charge?.stop();
      if (h) props.delete(h);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
