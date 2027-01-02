// Work (Kratt): it has found some. What a kratt brings home, it stacks: a chest, a bale of hay, a big
// cheese, bread, a sack of money. Out of its bucket they come, one after the other, faster and faster, and
// onto the pile right in front of it, until there's only a pile, and two lights look round the side of it. One
// more thing, an egg, goes on top, very, very carefully. The pile leans. The pile falls. And there it stands
// with the egg on its head, and beams: all of that has to be tidied up now.

import { wait, animate, clamp, lerp, isCurrent, pick, may, env, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { roomBeside } from './roombeside.js';
import { clatter } from './toolpieces.js';

const COLORS = { W: '#A8703C', w: '#7C4F28', V: '#C98F55', M: '#8F98A6', m: '#5E6675', H: '#E8C24F', h: '#C49A2E', r: '#B5492F', C: '#F4C542', c: '#D79B22', o: '#B97F15', B: '#C07A3A', b: '#94572A', L: '#E9B870', S: '#D9C7A2', s: '#B49E74', k: '#7E6A48', G: '#F7D23E', E: '#F3CFA6', e: '#D6A373' };
const art = (...rows) => {
  const w = rows[0].length, h = rows.length, drawn = up => sprite(rows.join('\n'), COLORS, -Math.floor(w / 2), up);
  return { px: drawn(-h), mid: drawn(Math.floor(h / 2) - h), w, h };      // (standing on its place, and turning about its middle)
};
// From the ground up.
const PILE = [
  art('.VVVVVVVVVVVV.', 'WWWWWMMMMWWWWW', 'wwwwwMmmMwwwww', 'WWWWWWmmWWWWWW', 'WWWWWWWWWWWWWW', 'wwwwwwwwwwwwww'),
  art('.HHrHHHHHrHHH.', 'HhHrHHhHHrHHhH', 'HHHrhHHHHrhHHH', 'HhHrHHHhHrHHHH', '.HHrHHhHHrHhH.'),
  art('..CCCCCCCCCC..', 'CCCCoCCCCCCCCC', 'CCCCCCCCoCCccc', 'CcCoCCCCCCCccc', '.cccccccccccc.'),
  art('..BLBBLBBLBB..', '.BBBBBBBBBBBB.', 'bBBBBBBBBBBBBb', '.bbbbbbbbbbbb.'),
  art('...sSs...', '...kkk...', '..SSSSS..', '.SSGGGSS.', 'SSSGSSSSs', 'SSSGGGSSs', '.sssssss.'),
];
const EGG = sprite(['.EE.', 'EEEe', 'EEEe', '.ee.'].join('\n'), COLORS, -2, -4);
const LEAN = [0, 1, 0, -1, 0];             // how crooked it stacks

// Out of the bucket come a chest, hay and bread, then back they go in reverse order.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { eyes, armL, armR } = p;
  const room = roomBeside(me, 10, { gap: 0, height: 16 });
  const dir = room?.side ?? (me.x < env.W / 2 ? 1 : -1), arm = dir > 0 ? 'armR' : 'armL';
  const list = [], scale = 0.7;
  const heap = { kind: 'pile', owner: me, drawFront(now) {
    const { ctx } = env, { s } = me;
    for (const q of list) {
      ctx.globalAlpha = q.alpha;
      blit(q.px, me.x + q.x * s, me.y - q.up * s, scale * s, now, null);
    }
  } };
  const carry = (q, back) => animate(1800, g, t => {
    const k = back ? 1 - t : t, over = easeInOut(Math.min(1, k / 0.7));
    q.x = dir * (room ? 12 : 7) * over;
    q.up = lerp(14, q.base, easeInOut(Math.max(0, (k - 0.4) / 0.6)));
    q.alpha = easeInOut(Math.min(1, k / 0.4));
    p[arm] = 1.65 * Math.sin(Math.PI * k);
  });
  try {
    setShape(me, 'normal', 'front');
    props.add(heap);
    p.eyes = dir > 0 ? 'right' : 'left';
    let base = 0;
    for (const thing of [PILE[0], PILE[1], PILE[3]]) {
      const q = { px: thing.px, base, x: 0, up: 14, alpha: 0 };
      list.push(q);
      await carry(q, false);
      base += thing.h * scale;
      await wait(300, g);
    }
    await wait(1700, g);
    while (list.length) {
      await carry(list.at(-1), true);
      list.pop();
    }
  } finally {
    props.delete(heap);
    Object.assign(p, { eyes, armL, armR });
    me.target = target;
  }
}

export default {
  label: 'Stacks things',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const heap = { kind: 'pile', owner: me, list: [], tilt: 0, egg: null, aside: 0, drawFront(now) {
      const x = me.x - heap.aside;                       // (it stays where it is when Kratt looks round it)
      for (const q of heap.list) if (q.rot) drawTurned(q.mid, x + (q.x + 0.5) * s, me.y + (q.y - Math.floor(q.h / 2) + 0.5) * s, s, q.rot, null, now); else blit(q.px, x + (q.x + Math.round(heap.tilt * -q.y)) * s, me.y + q.y * s, s, now, null);
      if (heap.egg) blit(EGG, x + Math.round(heap.egg.x + heap.tilt * -heap.egg.y) * s, me.y + Math.round(heap.egg.y) * s, s, now, null);
    } };
    props.add(heap);
    try {
      setShape(me, 'normal', 'front');
      p.variant = 'grin'; p.eyes = 'up';
      await wait(400, g);
      let top = 0;
      for (const [i, thing] of PILE.entries()) {
        const ms = 520 - 60 * i, q = { ...thing, x: 0, y: -14, rot: 0 }, y = top;
        // Up out of the bucket, and down onto the pile.
        p.armL = p.armR = 'up'; p.eyes = 'up';
        pulse(me, 'squash');
        heap.list.push(q);
        await animate(ms, g, t => {
          const out = clamp(t / 0.4, 0, 1), down = clamp((t - 0.4) / 0.6, 0, 1);
          q.y = Math.round(down ? lerp(-28, y, down * down) : lerp(-12, -28, out)); q.x = Math.round(LEAN[i] * down);
        });
        q.y = y; q.x = LEAN[i]; top -= thing.h;
        p.armL = p.armR = 'side'; p.eyes = 'down';
        clatter(me, me.x, me.y + y * s, 5);
        await wait(180 - 25 * i, g);
      }
      // Nothing to be seen of it. It looks round the side, and round the other.
      p.eyes = 'center';
      await wait(700, g);
      const x0 = me.x;
      const step = async (to, ms) => { const from = heap.aside; await animate(ms, g, t => { heap.aside = Math.round(lerp(from, to * s, t) / s) * s; me.x = x0 + heap.aside; }); };
      me.moving = true; p.legs = 'walkA';
      for (const dir of [1, -1]) { p.eyes = dir > 0 ? 'right' : 'left'; await step(dir * 9, 260); p.eyes = 'center'; await wait(560, g); await step(0, 200); }
      me.x = x0; me.moving = false; p.legs = 'stand';
      // The egg.
      p.armR = 'up'; p.eyes = 'up';
      heap.egg = { x: 7, y: -16 };
      await animate(900, g, t => { heap.egg.y = lerp(-14, top - 6, Math.min(1, t * 1.6)); heap.egg.x = lerp(9, 0, clamp((t - 0.45) / 0.55, 0, 1)); });
      await wait(260, g);
      await animate(420, g, t => { heap.egg.y = lerp(top - 6, top, t); });
      p.armR = 'side';
      await wait(900, g);
      // It leans.
      const over = pick([-1, 1]);
      await animate(1300, g, t => { heap.tilt = over * (0.05 * Math.sin(t * Math.PI * 4) * t + 0.12 * t * t); });
      const was = heap.list.map(q => ({ x: q.x + heap.tilt * -q.y, y: q.y })), egg = { x: heap.egg.x + heap.tilt * -heap.egg.y, y: heap.egg.y };
      heap.tilt = 0;
      p.eyes = 'wide'; p.variant = 'oh';
      // To both sides, and not over the end of what it stands on.
      const geo = me.anchor && baseOf(me.anchor).geom(), lo = geo ? (geo.x1 - me.x) / s : -99, hi = geo ? (geo.x2 - me.x) / s : 99;
      const to = heap.list.map((q, i) => { const side = i % 2 ? -over : over; return { side, x: Math.round(clamp(side * (11 + 2.6 * i), lo + q.w / 2 + 1, hi - q.w / 2 - 1)) }; });
      await animate(620, g, t => {
        heap.list.forEach((q, i) => { q.x = lerp(was[i].x, to[i].x, t); q.y = Math.min(0, lerp(was[i].y, 0, t * t) - 4 * 4 * t * (1 - t)); q.rot = t < 1 ? to[i].side * 2 * Math.PI * t : 0; });
        heap.egg.x = lerp(egg.x, 0, t); heap.egg.y = Math.min(-19, lerp(egg.y, -19, t * t) - 4 * 6 * t * (1 - t));
      });
      for (const q of heap.list) clatter(me, me.x + q.x * s, me.y, 4);
      fx.puff(me.x - 10 * s, me.y - 2 * s, s); fx.puff(me.x + 10 * s, me.y - 2 * s, s);
      p.eyes = 'up';
      await wait(800, g);
      p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g);
      p.eyes = 'center'; p.variant = 'grin';
      await wait(500, g);
      // Back into the bucket with it, piece by piece, and the egg last.
      for (const q of [...heap.list].reverse()) {
        const a = { x: q.x, y: q.y };
        p.armL = p.armR = 'up';
        await animate(240, g, t => { q.x = lerp(a.x, 0, t); q.y = lerp(a.y, -17, t) - 4 * 12 * t * (1 - t); q.rot = -Math.sign(a.x) * 3 * t; });
        heap.list.splice(heap.list.indexOf(q), 1);
        p.armL = p.armR = 'side'; pulse(me, 'squash');
        await wait(60, g);
      }
      await animate(200, g, t => { heap.egg.y = lerp(-19, -24, Math.sin(t * Math.PI / 2)); });
      await animate(160, g, t => { heap.egg.y = lerp(-24, -16, t * t); });
      heap.egg = null;
      fx.star(me.x, me.y - 22 * s, 500);
      await happyHop(g, 1);
    } finally {
      props.delete(heap);
      if (isCurrent(g)) { me.x -= heap.aside; me.moving = false; Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', legs: 'stand', variant: null }); }
    }
  },
};
