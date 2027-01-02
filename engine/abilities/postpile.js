// Being buried in post (Maili). A letter comes down on its head: oh, post! Another one. And then all the others. Only a
// heap is left, with a red number on it that keeps counting. Two eyes look out. Maili comes up in the middle and goes
// through it, not this one, not that one, letters to the left and to the right, until there's one with a heart on it.
// It holds that one tight. The rest can wait: a wind comes, and the heap blows away.
//
// The heap stays inside the ends of its surface.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeInOut, isCurrent, lerp, rand, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { endsOf, roomierSide, tight } from './endsof.js';

const AGAIN = 5 * 60000;         // on its own at most once in this long (ms)
const PAPERS = [['#FFFFFF', '#DCE4EC', '#A9B7C6'], ['#FBF0D9', '#E6D3AC', '#BFA777'], ['#DCEBFB', '#B7D2EE', '#84A9D0'], ['#FBE1E6', '#EFBFC9', '#CF929F']];
const ENVELOPES = PAPERS.map(([W, f, e]) => sprite(`
fWWWWWf
WfWWWfW
WWfWfWW
WWWfWWW
eeeeeee
`, { W, f, e }, -3, -4));
const HEARTED = sprite(`
fWWWWWWWf
WfRRWRRfW
WWRRRRRWW
WWWRRRWWW
WWWWRWWWW
eeeeeeeee
`, { W: '#FFFFFF', f: '#DCE4EC', e: '#A9B7C6', R: '#E5484D' }, -4, -3);
const HEAP = [[-12, -6, 0, 6, 12], [-9, -3, 3, 9], [-10, -5, 0, 5, 10], [-7, -2, 3, 8], [-5, 0, 5], [-2, 3]];      // its rows from the ground up: how far from its middle each letter lies
const COUNTS = [1, 2, 5, 11, 24, 48, 87, 140, 233, 377, 610, 999];

// Two letters land on its head, and it takes down the one with the heart to hold.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, armL, armR } = p;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  if (tight(me, 11)) return lookAround(g);
  const dir = roomierSide(me);
  const darkEdge = art => {
    const bottom = Math.max(...art.map(([, r]) => r));
    return art.map(([c, r, color]) => [c, r, r === bottom ? '#657D98' : color]);
  };
  const plain = { art: darkEdge(ENVELOPES[2]), x: -2, up: 4, alpha: 0 };
  const heart = { art: darkEdge(HEARTED), x: 2, up: 7, alpha: 0 };
  let held = 0;
  const letters = { kind: 'postheap', owner: me, drawFront(now) {
    const ctx = env.ctx, s = me.s, top = me.bbox?.t ?? me.y - (me.shape.bh + me.shape.leg) * s;
    for (const letter of [plain, heart]) {
      ctx.save(); ctx.globalAlpha *= letter.alpha;
      const y = top - Math.round(letter.up) * s;
      blit(letter.art, me.x + dir * Math.round(letter.x) * s, letter === heart ? me.y + Math.round(lerp((y - me.y) / s, -4, held)) * s : y, s, now, null);
      ctx.restore();
    }
  } };
  props.add(letters);
  try {
    p.eyes = 'up';
    await animate(1650, g, t => { plain.alpha = t; plain.up = 4 * (1 - easeInOut(t)); plain.x = -2 * (1 - easeInOut(t)); });
    await wait(1250, g);
    await animate(1700, g, t => { heart.alpha = t; heart.up = lerp(7, 5, easeInOut(t)); heart.x = lerp(2, 0, easeInOut(t)); });
    await wait(1450, g);
    p[dir > 0 ? 'armR' : 'armL'] = 'up';
    await animate(1100, g, t => { heart.x = 9 * easeInOut(t); });
    await animate(1300, g, t => { held = easeInOut(t); });
    p.eyes = 'closed';
    p.armL = p.armR = 'hold';
    await animate(1050, g, t => { heart.x = 9 * (1 - easeInOut(t)); });
    await wait(1500, g);
    await animate(950, g, t => { plain.alpha = heart.alpha = 1 - t; });
  } finally {
    props.delete(letters);
    Object.assign(p, { eyes, armL, armR });
  }
}

export default {
  label: 'Too much mail',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const ends = endsOf(me);
    if (!ends || (me.idle && clockNow() - (me.buriedAt ?? -Infinity) < AGAIN)) return;
    me.buriedAt = clockNow();
    const high = (me.shapes.normal.bh + me.shapes.normal.leg) * s, sky = Math.min(me.y, high + 40 * s), roomRight = ends.x2 - me.x >= me.x - ends.x1;
    // Every letter of the heap: where it lies ({ dx, y } from its middle on the ground), when it comes, and since when it's off again.
    const letters = HEAP.flatMap((row, r) => row.map(c => ({ dx: (c + rand(-1, 1)) * s, y: -r * 2.6 * s, art: ENVELOPES[Math.floor(rand(0, ENVELOPES.length))], at: 1300 + (r * 4 + Math.abs(c) / 5) * 55 + rand(0, 120), gone: null, vx: 0 })))
      .filter(l => me.x + l.dx - 3.5 * s >= ends.x1 && me.x + l.dx + 4.5 * s <= ends.x2);
    const first = [{ dx: 0, y: -high, at: 0, art: ENVELOPES[0] }, { dx: -2 * s, y: -high, at: 750, art: ENVELOPES[1] }];
    const t0 = clockNow(), FALL = 430;
    const heap = { kind: 'postheap', owner: me, letters, wind: null, dir: 1, eyes: null, number: 0, pop: 0, held: null, drawFront(now) {
      const t = now - t0;
      for (const l of [...letters, ...(t < 1700 ? first : [])]) {
        if (t < l.at || l.gone) continue;
        const k = clamp((t - l.at) / FALL, 0, 1), away = heap.wind === null ? 0 : Math.max(0, heap.wind * 1.7 - (0.5 - heap.dir * l.dx / (26 * s)) * 0.7);
        if (away >= 1) continue;
        env.ctx.globalAlpha = Math.min(1, k * 6) * (1 - away);          // (out of the air, not out of nowhere)
        blit(l.art, me.x + l.dx + Math.sin(k * 6 + l.at) * (1 - k) * 2 * s + heap.dir * away * away * 34 * s, me.y - s + l.y - (1 - k * k) * sky - Math.sin(away * 4) * 7 * s, s, now, null);
        env.ctx.globalAlpha = 1;
      }
      // Its eyes, looking out between them.
      if (heap.eyes) for (const c of [-3, 1]) {
        const x = Math.round(me.x + c * s), y = Math.round(me.y - 8 * s), ctx = env.ctx, look = { left: [0, 1], right: [1, 1], up: [0, 0] }[heap.eyes] || [0, 1];
        ctx.fillStyle = '#24405F'; ctx.fillRect(x - s, y - s, 4 * s, 4 * s);
        if (heap.eyes === 'shut') continue;
        ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, 2 * s, 2 * s);
        ctx.fillStyle = me.look.eye; ctx.fillRect(x + look[0] * s, y + look[1] * s, s, s);
      }
      if (heap.held) blit(HEARTED, me.x, me.y + heap.held.y, s, now, null);
      if (heap.number && heap.pop > 0) drawPill(env.ctx, { x: me.x + 8 * s, y: me.y - Math.max(high, 15 * s), u: unitOf(s), color: '#E5484D', text: String(heap.number), k: heap.pop });
    } };
    props.add(heap);
    const some = side => { const l = letters.filter(o => !o.gone && Math.sign(o.dx || 1) === side).at(-1) || letters.filter(o => !o.gone).at(-1); if (l) l.gone = true; return l; };
    try {
      setShape(me, 'normal', 'front');
      // One. Two.
      p.eyes = 'up';
      await wait(FALL - 40, g);
      pulse(me, 'squash');
      p.eyes = 'wide';
      heap.number = 1;
      await animate(220, g, t => { heap.pop = popIn(t); });
      p.eyes = 'closed'; p.armL = p.armR = 'up';
      await wait(560, g);
      p.eyes = 'up'; p.armL = p.armR = 'side';
      pulse(me, 'squash');
      heap.number = 2;
      await wait(130, g);
      p.eyes = 'wide';
      // And all the others.
      const last = Math.max(...letters.map(l => l.at)) + FALL, from = clockNow() - t0;
      await animate(Math.max(300, last - from), g, t => { heap.number = COUNTS[Math.min(COUNTS.length - 1, 1 + Math.floor(t * (COUNTS.length - 1)))]; if (t > 0.35) setShape(me, 'squash'); });
      me.alpha = 0;                                              // (nothing of it shows any more, a hat neither)
      await wait(420, g);
      heap.eyes = 'shut'; await wait(110, g);
      for (const [eyes, ms] of [['left', 420], ['right', 420], ['shut', 90], ['up', 480]]) { heap.eyes = eyes; await wait(ms, g); }
      // Up it comes, and through all of it.
      heap.eyes = null;
      me.alpha = 1;
      setShape(me, 'normal');
      p.eyes = 'center';
      const rise = 7 * s;
      await animate(200, g, t => { me.jump = rise * easeInOut(t); heap.pop = 1 - t; });
      for (let k = 0; k < 8; k++) {
        const side = k % 2 ? 1 : -1, l = some(side);
        p.eyes = side < 0 ? 'left' : 'right';
        p.armL = side < 0 ? 'up' : 'side'; p.armR = side < 0 ? 'side' : 'up';
        fx.emit({ kind: 'sprite', art: l?.art || ENVELOPES[k % 4], x: me.x + side * 6 * s, y: me.y - rise - 7 * s, vx: side * rand(10, 17) * s, vy: -rand(12, 18) * s, g: 46 * s, life: 700, scale: s });
        await wait(170 - 8 * k, g);
      }
      // That one.
      Object.assign(p, { eyes: 'wide', armL: 'side', armR: 'side' });
      heap.held = { y: -rise - 13 * s };                         // (over the ground)
      fx.star(me.x + 4 * s, me.y + heap.held.y - 3 * s, 480);
      p.eyes = 'up'; p.armL = p.armR = 'up';
      await wait(760, g);
      const y1 = heap.held.y;
      p.eyes = 'closed';
      await animate(260, g, t => { heap.held.y = lerp(y1, -rise - 3 * s, easeInOut(t)); });
      Object.assign(p, { armL: 'hold', armR: 'hold' });
      fx.heart(me.x - 4 * s, me.y - rise - 12 * s, s);
      await wait(350, g);
      fx.heart(me.x + 4 * s, me.y - rise - 12 * s, s);
      await wait(450, g);
      // The wind comes for the rest of it.
      heap.dir = roomRight ? 1 : -1;
      heap.wind = 0;
      await animate(1300, g, t => {
        heap.wind = t;
        me.jump = rise * (1 - easeInOut(clamp((t - 0.25) / 0.5, 0, 1)));
        heap.held.y = -me.jump - 3 * s;
        if (t > 0.3) p.eyes = heap.dir > 0 ? 'right' : 'left';
      });
      me.jump = 0;
      // And that one goes where letters go.
      p.eyes = 'down';
      await wait(300, g);
      p.variant = 'open';
      pulse(me, 'stretch');
      await animate(420, g, t => { heap.held.y = -(3 + 14 * Math.sin(t * Math.PI * 0.62) - 5 * t) * s; });
      heap.held = null;
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'squash');
      fx.heart(me.x, me.y - high - 2 * s, s);
      await wait(700, g);
    } finally {
      props.delete(heap);
      me.alpha = 1;
      if (isCurrent(g)) {
        me.jump = 0;
        Object.assign(p, { variant: null, armL: 'side', armR: 'side', eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
