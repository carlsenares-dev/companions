// Down a chimney, as Santa does: a brick chimney with snow on its top rises beside him (or under him,
// lifting him up), he hops up onto it and squeezes in: in to his belly, stuck, a wiggle or two with
// puffs of soot, and down he pops in a cloud of it. The chimney sinks away. Below, another one rises
// by the spot, a puff of soot, and up he pops out of it, sooty all over; he hops down and dusts
// himself off, and that chimney sinks away too. Only down: going up he takes his sleigh.

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { visibleOn } from '../world.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { jump } from './jump.js';
import { EMPTY } from './weapons.js';

// The chimney, its bottom middle at (0, 0): its dark mouth with snow on the rim (S, s), the cap
// stones (Q, q) and the bricks (B, b) in their mortar (m).
const ART = [
  'SSsK.KKKK.KsSS',
  'QQQQQQQQQQQQQQ',
  'qqqqqqqqqqqqqq',
  '.mmmmmmmmmmmm.',
  '.BBBmBBBBBmBB.',
  '.bbbmbbbbbmbb.',
  '.mmmmmmmmmmmm.',
  '.BmBBBBBmBBBB.',
  '.bmbbbbbmbbbb.',
  '.mmmmmmmmmmmm.',
  '.BBBBmBBBBBmB.',
  '.bbbbmbbbbbmb.',
  '.mmmmmmmmmmmm.',
  '.BBmBBBBBmBBB.',
  '.bbmbbbbbmbbb.',
];
const COLORS = { S: '#FFFFFF', s: '#DCE8F8', K: '#1E1A1C', Q: '#9A9496', q: '#6E686A', B: '#B5452F', b: '#93362A', m: '#D8C8B8' };
const TALL = ART.length, WIDE = ART[0].length;
const ROWS = ART.map((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(WIDE / 2), r - TALL, COLORS[ch]]])));
const SOOT = ['#2A2526', '#3A3536', '#5A5455', '#7A7475'];
const SOOTY = '#2A2526';

// The chimney's pixels with its top `shown` rows out of the ground.
const chimneyPx = shown => {
  const n = Math.min(TALL, Math.max(0, Math.round(shown)));
  return ROWS.slice(0, n).flatMap(row => row.map(([c, r, color]) => [c, r + TALL - n, color]));
};

// A chimney on a surface (it stays there when the surface moves), `rise` (0..1) of it out.
function chimneyProp(me, ledge, x) {
  const q = ledge.geom();
  const ch = { kind: 'chimney', owner: me, ledge, dx: x - q.x1, x, y: q.y, s: me.s, rise: 0 };
  ch.draw = now => blit(chimneyPx(ch.rise * TALL), ch.x - ch.s / 2, ch.y, ch.s, now, null);
  props.add(ch);
  return ch;
}
const topOf = ch => ({ x: ch.x, y: ch.y - ch.rise * TALL * ch.s });

// A puff of soot out of its mouth (or off him).
function soot(x, y, s, n = 8, up = 1) {
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: x + rand(-3, 3) * s, y: y - rand(0, 2) * s, vx: rand(-6, 6) * s, vy: -rand(6, 16) * s * up, g: -4 * s,
      life: rand(500, 900), size: rand(0.6, 1.1), color: pick(SOOT), shrink: true, fade: 0.85 });
  }
}

// Up out of the ground, overshooting a little; down into it again (taking along one riding on top).
async function raise(g, ch, ms = 480) {
  fx.burst(ch.x, ch.y, ch.s, ['#E9E2D8', '#D8CFC2'], 8, 7, 0, 360);
  await animate(ms, g, t => { ch.rise = Math.min(1.06, easeOut(t) * 1.06) - Math.max(0, t - 0.8) * 0.3; });
  ch.rise = 1;
}
async function lower(g, ch, ms = 420, riding = null) {
  await animate(ms, g, t => {
    ch.rise = 1 - easeInOut(t);
    if (riding) { const q = topOf(ch); riding.x = q.x; riding.y = q.y; }
  });
  props.delete(ch);
}

// Where a chimney beside x on a surface could go: toward `prefer` (1 right, -1 left) or the other
// side, with room on the surface and in view; null if neither.
function besideOn(ledge, x, s, prefer, me) {
  const q = ledge.geom();
  if (!q) return null;
  const gap = (WIDE / 2 + me.shapes.normal.bw / 2 + 2) * s, half = (WIDE / 2 + 1) * s;
  for (const dir of [prefer, -prefer]) {
    const cx = x + dir * gap;
    if (cx - half >= q.x1 && cx + half <= q.x2 && visibleOn(ledge, cx, q.y, s)) return cx;
  }
  return null;
}

// Covered in soot (k: how much), colors blended toward black.
const sooty = k => color => (color[0] === '#' ? blendHex(color.slice(0, 7), SOOTY, k) : color);

// In he squeezes: down to his belly, stuck, a wiggle or two, and down he pops.
async function squeezeIn(g, ch) {
  const me = g.me, s = me.s;
  setShape(me, 'normal', 'front');
  me.pose.armL = me.pose.armR = 'up';
  pulse(me, 'squash');
  await wait(160, g);
  await animate(320, g, t => { const q = topOf(ch); me.x = q.x; me.y = q.y; me.sink = 0.42 * easeOut(t); });
  me.pose.eyes = 'wide';
  for (let k = 0; k < 3; k++) {                              // stuck
    await animate(150, g, t => { me.rot = (k % 2 ? -1 : 1) * 0.07 * Math.sin(Math.PI * t); });
    soot(ch.x, topOf(ch).y, s, 3);
  }
  me.rot = 0; me.pose.eyes = 'closed';
  await animate(200, g, t => { me.sink = lerp(0.42, 1, t * t); });   // pop!
  me.alpha = 0;
  soot(ch.x, topOf(ch).y, s, 16, 1.3);
  me.pose.armL = me.pose.armR = 'side';
}

// Up he pops out of it, sooty, standing on top.
async function popOut(g, ch) {
  const me = g.me, s = me.s;
  me.view = 'front'; me.sink = 1; me.alpha = 1; me.tint = sooty(0.55);
  soot(ch.x, topOf(ch).y, s, 14, 1.3);
  me.pose.armL = me.pose.armR = 'up';
  await animate(420, g, t => { const q = topOf(ch); me.x = q.x; me.y = q.y; me.sink = 1 - easeOut(t); });
  me.sink = 0;
  pulse(me, 'stretch');
  me.pose.armL = me.pose.armR = 'side';
  await wait(160, g);
}

// He dusts himself off: a pat here and there, soot falling off him, until he's clean.
async function dustOff(g) {
  const me = g.me, s = me.s, p = me.pose;
  for (let k = 0; k < 4; k++) {
    p[k % 2 ? 'armL' : 'armR'] = 'up';
    await wait(120, g);
    p.armL = p.armR = 'side';
    for (let j = 0; j < 4; j++) {
      fx.emit({ kind: 'square', x: me.x + rand(-8, 8) * s, y: me.y - rand(4, 16) * s, vx: rand(-3, 3) * s, vy: rand(0, 4) * s, g: 40 * s,
        life: rand(400, 650), size: rand(0.4, 0.7), color: pick(SOOT), fade: 0.9 });
    }
    me.tint = sooty(0.55 * (1 - (k + 1) / 4));
    await wait(140, g);
  }
  me.tint = null;
}

export default {
  label: 'Comes down a chimney',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    const start = from || (me.anchor ? baseOf(me.anchor) : null);
    if (!end || !start?.geom()) { await jump(g, () => spotPoint(me, spot), { toScale: spotScale(me, spot) }); return; }
    const toward = Math.sign(end.x - me.x) || 1;
    let a = null, b = null;
    me.pose.grip = EMPTY;                                    // (whatever he carries, put away: it wouldn't fit)
    try {
      // A chimney rises beside him and he hops up onto it (where there's no room, it rises under him).
      const ax = besideOn(start, me.x, s, toward, me);
      a = chimneyProp(me, start, ax ?? me.x);
      if (ax === null) {
        const y0 = me.y;
        await animate(480, g, t => { a.rise = easeOut(t); me.y = y0 - a.rise * TALL * s; });
        a.rise = 1;
      } else {
        await raise(g, a);
        await wait(150, g);
        await jump(g, () => topOf(a), { stayTurned: true });
      }
      await squeezeIn(g, a);
      // Below, another rises by the spot while this one sinks away, and up he pops.
      const target = baseOf(spot);
      end = spotPoint(me, spot) || end;
      me.s = spotScale(me, spot);
      const bx = besideOn(target, end.x, me.s, Math.sign(me.x - end.x) || -toward, me);
      b = chimneyProp(me, target, bx ?? end.x);
      await Promise.all([lower(g, a), wait(150, g).then(() => raise(g, b))]);
      a = null;
      await wait(200, g);
      await popOut(g, b);
      if (bx === null) {
        await lower(g, b, 460, me);                              // he rides it back down
        b = null;
        pulse(me, 'squash');
      } else {
        await jump(g, () => spotPoint(me, spot) || end, { toScale: spotScale(me, spot) });
        await lower(g, b);
        b = null;
      }
      await dustOff(g);
    } finally {
      if (a) props.delete(a);
      if (b) props.delete(b);
      me.sink = 0; me.alpha = 1; me.rot = 0; me.tint = null;
      Object.assign(me.pose, { armL: 'side', armR: 'side', grip: null });
    }
  },
};
