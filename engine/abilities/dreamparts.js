// Dreams you can see, for the Baku's moves (eating a friend's nightmare: dreameat.js, sleeping:
// treasureship.js, and so on). Not an ability itself.
//
// A dream is a cloud over a sleeper's head with a scene in it: a rim of cloud and the dream's own
// sky inside. The cloud is made of round puffs, so it can be drawn into a trunk: the nearest puffs
// go first, each shrinking on its way, and what's in the dream goes along with them.
//
// Everything is drawn in front of everyone, in the size of the one it belongs to.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, lerp, rand, pick, easeOut } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { lightness } from '../color.js';
import { bodyPoint } from './snooze.js';
import { drawCopy } from './superposition.js';

// How a dream looks: its rim, the rim's shade at the bottom, its sky from the top down.
const MOODS = {
  crumb: { rim: "#F6AEC9", shade: "#AC5478", sky: ["#FFE3ED", "#FFD0E2", "#F4A4C4"] },
  bad: { rim: '#7A7F9C', shade: '#565B78', sky: ['#23253A', '#2B2D47', '#363957'] },
  good: { rim: '#FFFFFF', shade: '#D6E4F5', sky: ['#9FDBFA', '#BFE8FF', '#DDF5FF'] },
  night: { rim: '#FFFFFF', shade: '#CBD6F0', sky: ['#1F2A63', '#2C3A7C', '#3E4F98'] },
  dusk: { rim: '#708CD4', shade: '#4656A6', sky: ['#9FDBFA', '#80B9E6', '#699BD3'] },
  soft: { rim: '#FFFFFF', shade: '#9DBDF0', sky: ['#F4F9FF', '#E2EEFF', '#CDE0FB'] },
};
// The puffs of a dream cloud, [x, y, radius] from its middle.
const PUFFS = [[-9, 1, 5.2], [-4, -3, 6], [3, -3.5, 6.4], [9, -0.5, 5.6], [5, 3, 5.4], [-1, 3, 5.6], [-6, 3, 4.8], [0, 0, 6]];
// A flat, wide one to lie on.
export const BED_OF_CLOUD = [[-13, 0, 4.4], [13, 0, 4.4], [-8.5, 1.5, 5], [8.5, 1.5, 5], [-3.5, 2.2, 5.2], [3.5, 2.2, 5.2], [0, 1.5, 5]];
export const HIGH = 9.5, WIDE = 14.5;         // how far it reaches up and down, and to either side

// The tip of its trunk on screen, in each of its looks.
const TIPS = { inhale: [15.4, 6.5], toot: [13, 0], doze: [14, 7.5] };
export const trunkTip = me => bodyPoint(me, me.view === 'side' ? TIPS[me.pose.variant] || [14.5, 4.5] : [11.5, 0.5]);

// The top of someone's head, where a dream comes out.
export const crown = o => (o.bbox ? { x: (o.bbox.l + o.bbox.r) / 2, y: o.bbox.t } : { x: o.x, y: o.y - (o.shape.bh + o.shape.leg) * o.s });

// A dream over someone: head() is where it comes out (read live), at() its middle (over the head by
// default, kept on screen), k how much of it is there (0..1), size its scale, scene(q) what's drawn
// in it (q: { x, y, s, now, k, pull, sky }), pull (0..1) how far it's been sucked to to(). All live.
export function dreamProp(me, { head, at = null, mood = 'bad', scene = null, size = 1, k = 0, front = true, lead = true, puffs: shape = PUFFS, still = false } = {}) {
  const prop = { kind: 'dream', owner: me, alpha: 1, mood, scene, size, k, pull: 0, to: null, seed: rand(0, 9) };
  prop.middle = () => {
    if (at) return at();
    const h = head(), s = me.s, half = WIDE * s * prop.size;
    return { x: clamp(h.x, half + s, Math.max(half + s, env.W - half - s)), y: Math.max((HIGH + 1) * s * prop.size, h.y - (HIGH + 5) * s * prop.size) };
  };
  const draw = now => {
    if (prop.k <= 0 || prop.pull >= 1) return;
    const s = me.s, q = prop.middle(), look = MOODS[prop.mood], tip = prop.pull > 0 && prop.to ? prop.to() : null, ctx = env.ctx;
    // Where every puff is now, in its pixels from the middle of the dream.
    const end = tip && { x: (tip.x - q.x) / s, y: (tip.y - q.y) / s };
    const reach = shape.map(([x, y]) => (end ? Math.hypot(end.x - x * prop.size, end.y - y * prop.size) : 0));
    const order = reach.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).map(e => e[1]);
    const puffs = shape.map(([x, y, r], i) => {
      const grow = clamp(prop.k * 1.5 - (i % 4) * 0.16, 0, 1) * prop.size, breath = still ? 1 : 1 + 0.05 * Math.sin(now / 420 + i * 1.7 + prop.seed);
      let X = x * grow, Y = y * grow, R = r * grow * breath;
      if (end) {
        const u = still ? clamp(prop.pull * 2 - i / Math.max(1, shape.length - 1), 0, 1) : clamp((prop.pull * 1.75 - order.indexOf(i) * 0.107), 0, 1), v = u * u;
        X = lerp(X, end.x, v); Y = lerp(Y, end.y, v); R *= 1 - 0.9 * v;
        if (u >= 1) R = 0;
      }
      return [X, Y, R];
    }).filter(p => p[2] > 0.4);
    if (!puffs.length) return;
    // The puffs on its way up from the head.
    if (lead && !end && head) {
      const h = head(), hx = (h.x - q.x) / s, hy = (h.y - q.y) / s;
      [[0.1, 1], [0.24, 1.6]].forEach(([u, r], i) => { if (prop.k > i * 0.2) puffs.push([hx * (1 - u) + 2 * prop.size * Math.sin(i * 2 + 1), lerp(hy - 0.5, 0, u), r * Math.min(1, prop.size + 0.3), true]); });
    }
    const x0 = Math.floor(Math.min(...puffs.map(p => p[0] - p[2]))), x1 = Math.ceil(Math.max(...puffs.map(p => p[0] + p[2])));
    const y0 = Math.floor(Math.min(...puffs.map(p => p[1] - p[2]))), y1 = Math.ceil(Math.max(...puffs.map(p => p[1] + p[2])));
    const X = Math.round(q.x), Y = Math.round(q.y), a = ctx.globalAlpha;
    ctx.globalAlpha = still ? a : a * prop.alpha;
    for (let r = y0; r <= y1; r++) {
      let run = null, from = 0;
      const flush = c => { if (run) { ctx.fillStyle = run; ctx.fillRect(X + from * s, Y + r * s, (c - from) * s, s); } };
      for (let c = x0; c <= x1 + 1; c++) {
        let deep = -1, below = -1;
        for (const [px, py, pr, small] of puffs) {
          deep = Math.max(deep, Math.min(small ? 1 : 99, pr - Math.hypot(c + 0.5 - px, r + 0.5 - py)));
          below = Math.max(below, pr - Math.hypot(c + 0.5 - px, r + 1.5 - py));
        }
        const color = deep < 0 ? null : deep < 1.7 ? (below < 0.6 ? look.shade : look.rim) : look.sky[clamp(Math.floor((r + 6 * prop.size) / (4.2 * prop.size)), 0, 2)];
        if (color !== run) { flush(c); run = color; from = c; }
      }
    }
    if (prop.scene && prop.k > 0.75) prop.scene({ x: q.x, y: q.y, s, now, k: clamp((prop.k - 0.75) * 4, 0, 1), pull: prop.pull, tip });
    ctx.globalAlpha = a;
  };
  if (front) prop.drawFront = draw; else prop.draw = draw;
  props.add(prop);
  return prop;
}

// ---------- what's in it ----------
// Rows of letters drawn `u` screen pixels a cell, its bottom middle at (x, y), mirrored for face < 0,
// `size` (0..1) of its size.
export function drawRows(rows, colors, x, y, u, { face = 1, size = 1 } = {}) {
  const ctx = env.ctx, w = rows[0].length, h = rows.length;
  if (size <= 0) return;
  // (its cells' edges on whole screen pixels, so no gaps show between them at any size)
  const X = c => Math.round(x + (c - w / 2) * u * size), Y = r => Math.round(y + (r - h) * u * size);
  rows.forEach((row, r) => [...row].forEach((ch, i) => {
    if (!colors[ch]) return;
    const c = face < 0 ? w - 1 - i : i;
    ctx.fillStyle = colors[ch];
    ctx.fillRect(X(c), Y(r), X(c + 1) - X(c), Y(r + 1) - Y(r));
  }));
}

// The thing that's after you in a nightmare: all shadow, eyes and teeth, its hem flickering.
const SHADOW = [[
  '..KKKKKK...',
  '.KKKKKKKKK.',
  'KKKKKKKKKKK',
  'KKEEKKKEEKK',
  'KKKEEKEEKKK',
  'KKKKKKKKKKK',
  'KKtTtTtTtKK',
  'KKKKKKKKKKK',
  'KKTtTtTtTKK',
  'KKKKKKKKKKK',
  'K.KKK.KKK.K',
], [
  '..KKKKKK...',
  '.KKKKKKKKK.',
  'KKKKKKKKKKK',
  'KKEEKKKEEKK',
  'KKKEEKEEKKK',
  'KKKKKKKKKKK',
  'KKtTtTtTtKK',
  'KKTtTtTtTKK',
  'KKKKKKKKKKK',
  'KKKKKKKKKKK',
  '.KKK.KKK.KK',
]];
const SHADOWY = { K: '#0D0E1A', E: '#FFD34A', T: '#F4F4FA' };
export const drawShadow = (x, y, u, now, options) => drawRows(SHADOW[Math.floor(now / 170) % 2], SHADOWY, x, y, u, options);

// A small copy of someone, as they are in their dream: how many screen pixels its cells are, so it
// fits `room` cells high.
const miniScale = (o, s, room) => clamp(Math.floor(room * s / (o.shapes.normal.bh + o.shapes.normal.leg)), 1, Math.max(1, Math.round(s * 0.6)));
const awake = { sit: false, variant: null, blink: false, capDown: false, glasses: false, hold: null, breath: false };

// The nightmare: o running for its life, the shadow snapping at its heels. Pulled at, the shadow is
// dragged off by the trunk, and o stops and looks round.
export const nightmareOf = o => ({ x, y, s, now, k, pull, tip }) => {
  const u = miniScale(o, s, 9), hop = Math.abs(Math.sin(now / 95)), lunge = Math.sin(now / 260), away = clamp(pull * 2.6, 0, 1);
  const by = y + 6.5 * s;
  if (away < 1) {
    const sx = x - 6.5 * s + lunge * 1.6 * s, v = away * away;
    drawShadow(tip ? lerp(sx, tip.x, v) : sx, tip ? lerp(by, tip.y, v) : by, Math.max(1, Math.round(s * 0.78)), now, { size: k * (1 - 0.85 * v) });
  }
  if (pull < 0.42) drawCopy(o, now, { x: x + 5.5 * s + (pull ? 0 : lunge * 0.8 * s), y: by - (pull ? 0 : hop * 1.4 * s), s: u,
    alpha: k * clamp((0.42 - pull) * 8, 0, 1), shape: o.shapes.normal, pose: { ...awake, eyes: pull ? 'center' : 'wide', armL: pull ? 'side' : 'up', armR: pull ? 'side' : 'up', legs: pull ? 'stand' : Math.floor(now / 95) % 2 ? 'walkA' : 'walkB' } });
};

const RAINBOW = ['#F0605A', '#F6A23F', '#F8DC55', '#69C56B', '#56A8EE', '#A07BE0'];
// The good dream that takes its place: a rainbow, a star or two, and o hopping for joy under it.
export const sweetDreamOf = o => ({ x, y, s, now, k }) => {
  const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.5)), by = y + 6.5 * s, R = 9.4 * s, n = Math.ceil(R / u);
  for (let r = 0; r <= n; r++) for (let c = -n; c <= n; c++) {
    const d = Math.hypot(c + 0.5, r + 0.5) * u, band = Math.floor((R - d) / (0.55 * s)), turn = 1 - Math.atan2(r + 0.5, c + 0.5) / Math.PI;
    if (band < 0 || band > 5 || turn > k * 1.05) continue;
    ctx.fillStyle = RAINBOW[band];
    ctx.fillRect(Math.round(x) + c * u, Math.round(by) - 2 * u - r * u, u, u);
  }
  const t = (now / 620) % 1;
  drawCopy(o, now, { x, y: by - 4 * 2.6 * s * t * (1 - t), s: miniScale(o, s, 7.5), alpha: k, shape: o.shapes.normal,
    pose: { ...awake, eyes: 'closed', armL: 'up', armR: 'up', legs: 'stand' } });
};

// ---------- eating it ----------
const AIR = ['#FFFFFF', '#E4E0FF', '#C9D4FF'];

// Sucked up: its trunk stretched out to it, the air rushes in and the dream goes up it, puff by
// puff, and with it whatever along(t) moves. It rears up a little for one high up (`up` radians).
export async function suckUp(g, dream, { ms = 1500, up = 0.16, along = null } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  p.variant = 'inhale';
  me.rotAround = 'feet';
  dream.to = () => trunkTip(me);
  try {
    await animate(240, g, t => { me.rot = -me.face * up * easeOut(t); });
    const t0 = clockNow();
    let t = 0;
    while (t < 1) {
      await tick(g);
      t = Math.min(1, (clockNow() - t0) / ms);
      dream.pull = t;
      me.rot = -me.face * (up + 0.012 * Math.sin(clockNow() / 38));
      along?.(t);
      const tip = trunkTip(me), q = dream.middle();
      for (let i = 0; i < 2; i++) {
        const u = rand(0.35, 1), x = lerp(tip.x, q.x + rand(-8, 8) * s, u), y = lerp(tip.y, q.y + rand(-6, 6) * s, u), life = rand(150, 240);
        fx.emit({ kind: 'square', x, y, vx: (tip.x - x) / (life / 1000), vy: (tip.y - y) / (life / 1000), life, size: rand(0.35, 0.6), color: pick(AIR), fade: 0.85 });
      }
    }
    props.delete(dream);
    await animate(200, g, k => { me.rot = -me.face * up * (1 - k); });
  } finally {
    me.rot = 0;
    p.variant = null;
  }
}

// Down it goes: a gulp, eyes shut, and what's left of a bad dream comes out of the trunk again, a star.
export async function gulp(g, { star = true } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'closed';
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(260, g);
  pulse(me, 'stretch');
  await wait(240, g);
  if (!star) return;
  p.variant = me.view === 'side' ? 'toot' : null;
  await wait(120, g);
  const q = trunkTip(me);
  fx.star(q.x, q.y - s, 700);
  for (let i = 0; i < 7; i++) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-8, 8) * s, vy: -rand(8, 20) * s, g: 26 * s, life: rand(450, 750), size: rand(0.5, 0.8),
    color: pick(['#FFFFFF', '#FFF3A6', '#F6CF52']), shrink: true });
  await wait(420, g);
  p.variant = null;
}

// A smile on a sleeper's face, under its shut eyes (or on its mouth, if its design says where that
// is): only where its face shows, seen from the front with two eyes of its own, not drawn into the
// picture. Returns the prop, or null.
export function smileOn(me, o) {
  const body = o.design.body, block = body.kind !== 'art', own = body.eyes || {}, eyes = block ? [] : own.at || [];
  if (o.view !== 'front' || o.pose.variant || Math.abs(o.rot) > 0.06 || (!block && (eyes.length !== 2 || own.style === 'none'))) return null;
  const W = block ? o.shape.bw : body.art[0].length, H = block ? o.shape.bh : body.art.length;
  const wide = own.w || (own.style === 'notch' ? 1 : 2), tall = own.style === 'bead' ? own.h || 3 : own.style === 'pupil' ? 2 : 1;
  const col = block ? W / 2 : (eyes[0][0] + eyes[1][0] + wide) / 2;
  const row = block ? H - 1.9 : body.mouths ? body.mouths[0][1] : eyes[0][1] + tall + 0.6;     // (a block's nightcap comes down to there)
  const skin = String(o.look.color(block ? '@body' : '@' + body.main, col, row, clockNow()));
  const color = /^#[0-9a-f]{6}/i.test(skin) && lightness(skin) < 0.3 ? '#F6EFE2' : '#3A2320';
  const prop = { kind: 'smile', owner: me, alpha: 1, drawFront() {
    if (!o.sleeping && !prop.keep) return;
    const s = o.s, bottom = o.pose.sit ? 0 : -o.shape.leg, ctx = env.ctx, flip = o.face < 0 && body.faces === 'right' ? -1 : 1;
    const x = o.x + flip * (-Math.floor(W / 2) + col * o.shape.bw / W) * s, y = o.y - o.jump + o.bob + (bottom - o.shape.bh + row * o.shape.bh / H) * s, u = Math.max(1, Math.round(s * 0.5));
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * prop.alpha;
    ctx.fillStyle = color;
    for (const [c, r] of [[-3, 0], [-2, 1], [-1, 2], [0, 2], [1, 1], [2, 0]]) ctx.fillRect(Math.round(x) + c * u, Math.round(y) + r * u, u, u);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}
