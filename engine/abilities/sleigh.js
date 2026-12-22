// Santa's flying sleigh, pulled by a pair of reindeer. He raises a hand, and high in the sky there's
// a twinkle and a jingle: it comes gliding down, the reindeer galloping on the air before it, the
// bells on it and on their harness jingling and stardust streaming off its runners. Santa climbs
// aboard and takes the reins, and they climb away in a long arc and glide down over the spot. He
// hops down, and off it flies into the sky again, gone in a twinkle.
//
// The reindeer are deer.js's, in a reindeer's colors.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, chance, wait, animate, easeOut } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, handPoint } from '../companion.js';
import { hopTo } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { mixHex } from '../color.js';
import { NOTES } from '../props.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { ride, roughLength } from './chariot.js';
import { drawDeer, deerPoint } from './deer.js';
import { EMPTY } from './weapons.js';

// The sleigh, facing right: its red body (B, b) with a gold trim (G, g) that curls up into a scroll
// at the front, struts (k) and runners (K) curling up in front. Columns from Santa's middle (LEFT
// is the first), rows from where he sits (TOP is the first).
const SLEIGH = [
  '..........................gGg.....',   // -9
  '.........................gBBBG.....',   // -8
  '........................gBBBBG.....',   // -7
  'G......................BBBBBBG.....',   // -6
  'BG....................BBBBBBG......',   // -5
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBG.......',   // -4  its rim
  'GGGGGGGGGGGGGGGGGGGGGGGGGGG........',   // -3  the gold trim
  'BBBBBBBBBBBBBBBBBBBBBBBBBBb........',   // -2
  'bBBBBBBBBBBBBBBBBBBBBBBBBb....K....',   // -1
  '.bbbbbbbbbbbbbbbbbbbbbbbb......K...',   //  0
  '...k.........k.........k.......K...',   //  1
  '...k.........k.........k......K....',   //  2
  'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKK.....',   //  3  the runner
];
const LEFT = -13, TOP = -9;
const COLORS = { B: '#C8202A', b: '#8E1018', G: '#F2C230', g: '#B8891A', k: '#7A4A26', K: '#4A3020' };
const PX = SLEIGH.flatMap((row, j) => [...row].flatMap((ch, i) => (ch === '.' ? [] : [[LEFT + i, TOP + j, COLORS[ch]]])));
const BELL = ['#FFE27A', '#F2C230', '#B8891A'];
const BELLS = [[16, -5], [14, -3], [11, -3]];    // on the scroll and along the trim
const SPAN = { l: -15, r: 48, t: -18, b: 7 };     // what's drawn lies within these, around where he sits
const FRONT = [16, -4];                           // where the harness starts
const TEAM = [[36, 3], [32, 3]];                  // where each reindeer flies (far, near): the ground under its middle
const NOSE = 44;                                  // how far in front of Santa the team reaches
const HOVER = 4;                                  // how far above a surface it hangs
const SPEED = 60;                                 // its pixels per second through the air, about
const LEATHER = '#6B3A1E', REIN = '#4A2A14';
const DUST = ['#FFFFFF', '#FFF3B0', '#FFE27A', '#F2C230'];
// A reindeer's colors (the letters are deer.js's), and the far one a shade darker.
const REINDEER = { D: '#8F6040', d: '#6B4429', E: '#EADCC4', e: '#8F6040', G: '#D8BC8E', y: '#A98B5E', n: '#2A1A12' };
const FAR_REINDEER = Object.fromEntries(Object.entries(REINDEER).map(([k, v]) => [k, mixHex(v, 0.78)]));

// A point of the sleigh ([col, row] from where he sits, facing right) on screen now.
function pointAt(c, dc, dr) {
  const X = c.dir * dc * c.s, Y = dr * c.s, cos = Math.cos(c.pitch), sin = Math.sin(c.pitch);
  return { x: c.x + X * cos - Y * sin, y: c.y + X * sin + Y * cos };
}
// The k-th reindeer of the team, galloping on the air: at (x, y), the sleigh's place, at scale s.
const reindeer = (c, k, x, y, s) => ({ x: x + TEAM[k][0] * s, y: y + TEAM[k][1] * s, dir: 1, gait: 'gallop', phase: c.phase + k * 1.3, rot: 0, graze: false, s });
// Where a point of its drawing ([col, row]) is on screen now.
function onReindeer(c, k, col, row) { const q = deerPoint(reindeer(c, k, 0, 0, 1), col, row); return pointAt(c, q.x, q.y); }

// The sleigh and its team drawn facing right into their own canvas, then put on the screen at their
// place: pitched with the climb (a smooth turn of the whole drawing) and mirrored to face left.
const canvas = document.createElement('canvas');
function place(c, now) {
  const s = c.s, dpr = window.devicePixelRatio || 1, w = (SPAN.r - SPAN.l) * s, h = (SPAN.b - SPAN.t) * s, ctx = env.ctx;
  canvas.width = Math.ceil(w * dpr); canvas.height = Math.ceil(h * dpr);
  const cx = canvas.getContext('2d');
  cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  cx.clearRect(0, 0, w, h);
  env.ctx = cx;
  try {
    const x = -SPAN.l * s, y = -SPAN.t * s;
    drawDeer(reindeer(c, 0, x, y, s), s, FAR_REINDEER, now);
    drawDeer(reindeer(c, 1, x, y, s), s, REINDEER, now);
    blit(PX, x, y, s, now, null);
    BELLS.forEach(([bc, br], i) => {                         // the bells swing as it goes
      const sw = Math.round(Math.sin(c.phase * 0.7 + i * 1.7) * 0.6);
      blit([[0, 0, BELL[0]], [1, 0, BELL[1]], [0, 1, BELL[1]], [1, 1, BELL[2]]], x + (bc + sw) * s, y + br * s, s, now, null);
    });
  } finally { env.ctx = ctx; }
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(c.y));
  ctx.rotate(c.pitch);
  ctx.scale(c.dir, 1);
  ctx.imageSmoothingEnabled = Math.abs(c.pitch) > 0.002;
  ctx.drawImage(canvas, SPAN.l * s, SPAN.t * s, w, h);
  ctx.restore();
}

// A line of squares from a to b (screen points), every `step` of them in `every`'s color.
function strap(a, b, s, color, { every = 0, other = null, sag = 0, phase = 0 } = {}) {
  const ctx = env.ctx, n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / s));
  for (let k = 0; k <= n; k++) {
    const t = k / n, bell = every && k % every === every - 1;
    const x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * sag * s + (bell ? Math.round(Math.sin(phase + k) * 0.6) * s : 0);
    ctx.fillStyle = bell ? other : color;
    ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
  }
}

// The sleigh as a prop, in front of Santa sitting in it, its team before it in harness, the reins in
// his hand, its bells jingling, stardust off its runners.
function sleighProp(me, x, y, dir) {
  const c = { kind: 'sleigh', owner: me, x, y, s: me.s, dir, pitch: 0, phase: 0, alpha: 0, last: null, rider: null, nextNote: 0 };
  c.drawFront = now => {
    const dt = c.last === null ? 0 : Math.min(0.05, (now - c.last) / 1000), s = c.s;
    c.last = now;
    c.phase += dt * 14;
    if (dt > 0 && c.alpha > 0.3) stardust(c, now);
    place(c, now);
    strap(pointAt(c, FRONT[0], FRONT[1]), onReindeer(c, 1, 11, 10), s, LEATHER, { every: 4, other: BELL[1], sag: 1.5, phase: c.phase });
    if (c.rider) strap(handPoint(c.rider, 'R'), onReindeer(c, 1, 14, 6), s, REIN, { sag: 2 });
  };
  props.add(c);
  return c;
}

// Stardust streaming off its runners, now and then a star, and the bells jingling (a little note).
function stardust(c, now) {
  const s = c.s;
  if (Math.random() < 0.75) {
    const q = pointAt(c, rand(LEFT, 12), 3.5);
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -c.dir * rand(6, 16) * s, vy: rand(-2, 4) * s, life: rand(300, 600), size: rand(0.35, 0.7), color: pick(DUST), shrink: true, fade: 0.95 });
  }
  if (Math.random() < 0.05) { const q = pointAt(c, rand(LEFT, 0), rand(2, 6)); fx.star(q.x, q.y, 500); }
  if (now > c.nextNote) {
    c.nextNote = now + rand(500, 900);
    const q = pointAt(c, BELLS[0][0], BELLS[0][1]), k = Math.max(1, Math.round(s * 0.55));
    fx.emit({ kind: 'sprite', art: pick(NOTES).map(([cc, r]) => [cc, r, BELL[1]]), x: q.x, y: q.y - 2 * s, vx: -c.dir * rand(2, 5) * s, vy: -rand(5, 8) * s, life: 800, scale: k });
  }
}

// A shower of sparkles where the sleigh appears or vanishes.
function magic(c, n = 16) {
  const q = pointAt(c, 3, -3);
  fx.burst(q.x, q.y, c.s, DUST, n, 16, 0, 600);
  for (let k = 0; k < 4; k++) fx.star(q.x + rand(-14, 14) * c.s, q.y + rand(-8, 4) * c.s, 420 + k * 90);
}

// Aboard: a hop up into it, turning to face the way, and he sits.
async function board(g, c) {
  const me = g.me, p = me.pose;
  setShape(me, 'side', 'side', c.dir);
  await hopTo(() => ({ x: c.x, y: c.y }), g);
  setShape(me, 'side', 'side', c.dir);                       // (a hop lands facing you)
  snapShape(me);
  Object.assign(p, { sit: true, legs: 'none', armR: 'hold', grip: EMPTY, eyes: c.dir > 0 ? 'right' : 'left' });   // (his legs inside it, the reins in his hand)
  me.moving = true; me.anchor = null;
  c.rider = me;
}

// Through the air in one long arc to just over the spot, pitching with the climb.
async function cruise(g, c, spot) {
  const S = g.me, s = S.s, charge = !!g.duel;
  let end = spotPoint(S, spot) || { x: c.x, y: c.y };         // (a wall can go while he gets in)
  const goal = () => { end = spotPoint(S, spot) || end; return { x: end.x, y: end.y - HOVER * s }; };
  const from = { x: c.x, y: c.y }, D = Math.abs(goal().x - from.x);
  const peak = Math.max(30 * s, Math.min(from.y, goal().y) - (charge ? 12 * s : clamp(D * 0.3 + 12 * s, 24 * s, 56 * s)));
  const arc = () => { const b = goal(); return [from, { x: lerp(from.x, b.x, 0.25), y: peak }, { x: lerp(from.x, b.x, 0.75), y: peak }, b]; };
  const ms = clamp(roughLength(arc()) / (SPEED * (charge ? 2 : 1) * s), charge ? 0.8 : 1.6, 3.8) * 1000;
  try {
    await ride(g, c, arc, ms, { rider: S, rear: true, fn: () => { S.bob = Math.round(Math.sin(clockNow() / 130) * 0.5 * s); } });
    await animate(220, g, () => { c.pitch = lerp(c.pitch, 0, 0.3); S.rot = c.pitch; });
  } finally { S.bob = 0; S.rot = 0; }
}

// Down onto the spot.
async function alight(g, c, spot) {
  const me = g.me;
  Object.assign(me.pose, { sit: false, legs: 'stand', armR: 'side', grip: null });
  c.rider = null;
  await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
}

export default {
  label: 'Flies in his sleigh',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    const to = spotPoint(me, spot);
    if (!to) return;
    const dir = Math.sign(to.x - me.x) || (me.x > env.W / 2 ? -1 : 1);
    // He raises a hand, and high in the sky there's a twinkle and a jingle.
    setShape(me, 'normal', 'front');
    Object.assign(p, { eyes: 'up', armR: 'up' });
    await wait(380, g);
    const sky = { x: clamp(me.x - dir * 60 * s, 20 * s, env.W - 20 * s), y: Math.max(-30 * s, me.y - 80 * s) };
    let c = sleighProp(me, sky.x, sky.y, dir);
    fx.star(sky.x, Math.max(10 * s, sky.y + 30 * s), 600);
    try {
      // Down it glides out of the sky and pulls up beside him, leveling out as it nears the ground:
      // the team far out in front never dips below it.
      const stop = () => ({ x: me.x, y: me.y - HOVER * s });
      await ride(g, c, () => [sky, { x: sky.x + dir * 6 * s, y: stop().y - 8 * s }, { x: stop().x - dir * 30 * s, y: stop().y }, stop()], 1300,
        { ease: easeOut, fn: t => {
          c.alpha = Math.min(1, t * 3);
          c.pitch = dir * Math.min(dir * c.pitch, Math.max(0, (stop().y - c.y) / (NOSE * s)));
        } });
      await animate(200, g, t => { c.pitch = lerp(c.pitch, 0, t); });
      p.armR = 'side';
      await board(g, c);
      if (chance(0.35)) say(g, 'Ho ho ho!', 1100).catch(() => {});
      await cruise(g, c, spot);
      await alight(g, c, spot);
      // Off it flies, up into the sky, and is gone in a twinkle.
      const off = { x: c.x, y: c.y }, away = c.dir;
      await ride(g, c, () => [off, { x: off.x + away * 20 * s, y: off.y - 4 * s }, { x: off.x + away * 44 * s, y: off.y - 26 * s }, { x: off.x + away * 60 * s, y: off.y - 56 * s }], 1100,
        { ease: t => t * t, fn: t => { c.alpha = 1 - Math.max(0, (t - 0.6) / 0.4); } });
      magic(c, 12);
      props.delete(c); c = null;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
    } finally {
      if (c) props.delete(c);
      Object.assign(p, { sit: false, legs: 'stand', armR: 'side', grip: null });
      me.bob = 0; me.rot = 0;
    }
  },
};
