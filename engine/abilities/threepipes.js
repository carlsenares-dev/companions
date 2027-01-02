// "It is quite a three pipe problem," says Sherlock Holmes in the books, and that is what he needs here: three pipes. He
// blows soap bubbles out of his. In the first one is a question mark, and it bursts. In the second one, too. The third one
// gets so large that he is in it himself, and up it goes with him, and when it bursts he has it.

import { may, env, wait, animate, lerp, rand, pick, chance, easeOut, easeInOut, clamp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';
import { EMPTY } from './weapons.js';

const FILM = ['#A9DDF6', '#F6C7E8', '#CFF3E4', '#FFF0B8'];
const RISE = 11;                 // how high the last one takes him (his pixels)

// The bowl of his pipe on screen, where the bubbles come out ("pipe" look: front or side).
export const bowlOf = me => bodyPoint(me, me.view === 'side' ? [10.5, 6.5] : [0.5, 6.5]);

// A soap bubble: at x, y (its middle), r of his pixels across to its rim, with `text` in it; its film shimmers.
export function soap(me, text = '', { rim: steadyRim = null } = {}) {
  const o = { kind: 'soapbubble', owner: me, x: 0, y: 0, r: 0, text, alpha: 1, wide: 1 };
  o.drawFront = now => {
    if (o.r <= 0.4) return;
    const s = me.s, ctx = env.ctx, n = Math.ceil(o.r) + 1, wobble = steadyRim ? 0 : 0.06 * Math.sin(now / 160);
    ctx.save(); ctx.translate(Math.round(o.x), Math.round(o.y));
    for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) {
      const u = (i + 0.5) * (1 + wobble) / o.wide, v = (j + 0.5) * (1 - wobble), d = Math.hypot(u, v);
      if (d > o.r) continue;
      const rim = d > o.r - 1;
      ctx.globalAlpha = o.alpha * (rim ? 0.95 : 0.16);
      ctx.fillStyle = rim ? steadyRim ?? FILM[Math.floor((Math.atan2(v, u) / Math.PI + 1) * 4 + now / 420) % 4] : '#FFFFFF';
      ctx.fillRect(i * s, j * s, s, s);
    }
    ctx.globalAlpha = o.alpha;
    ctx.fillStyle = '#FFFFFF';
    if (o.r > 2) { const a = Math.round(-0.5 * o.r); ctx.fillRect(a * s, a * s, s, s); if (o.r > 4) { ctx.fillRect((a + 1) * s, (a - 1) * s, 2 * s, s); ctx.fillRect((a - 1) * s, (a + 1) * s, s, s); } }
    if (o.text && o.r > 2.5) { const u = Math.max(1, Math.round(s * o.r / 6)); drawText(ctx, o.text, -Math.floor(textWidth(o.text) * u / 2), -Math.round(3.5 * u), u, '#4C6A8A'); }
    ctx.restore();
  };
  props.add(o);
  return o;
}
export function burst(me, o) {
  const s = me.s;
  for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * Math.PI; fx.emit({ kind: 'square', x: o.x + Math.cos(a) * o.r * s, y: o.y + Math.sin(a) * o.r * s, vx: Math.cos(a) * 7 * s, vy: Math.sin(a) * 7 * s, g: 14 * s, life: rand(240, 420), size: rand(0.35, 0.6), color: pick(FILM), fade: 0.9 }); }
  props.delete(o);
}

// A single bubble lifts from his pipe while he watches and thinks.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  let o = null;
  try {
    setShape(me, 'side', 'side', me.face);
    Object.assign(p, { variant: 'pipe', grip: EMPTY, eyes: 'center' });
    await wait(850, g);
    o = soap(me, '', { rim: '#537C9C' });
    Object.assign(o, { r: 3, alpha: 0 });
    const rise = (up, out, alpha) => {
      const b = bowlOf(me), s = me.s;
      o.x = me.x + (Math.round((b.x - me.x) / s) + me.face * out) * s;
      o.y = me.y + (Math.round((b.y - me.y) / s) - 3 - up) * s;
      o.alpha = alpha;
    };
    rise(0, 0, 0);
    await animate(1000, g, t => { rise(0, 0, t); });
    p.eyes = 'up';
    await animate(2900, g, t => { rise(Math.round(6 * t), Math.round(2 * t), 1); });
    await animate(1300, g, t => { rise(6, 2, 1 - t); });
    p.eyes = 'down';
    await wait(950, g);
  } finally {
    if (o) props.delete(o);
    Object.assign(p, { variant: null, grip: null, eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Blows bubbles',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    let o = null;
    try {
      const dir = chance(0.5) ? 1 : -1;
      setShape(me, 'side', 'side', dir);
      Object.assign(p, { variant: 'pipe', grip: EMPTY, eyes: 'up' });
      await wait(500, g);
      // Two pipes, and he is none the wiser.
      for (const [r, up] of [[4, 13], [6, 15]]) {
        o = soap(me, '?');
        p.eyes = 'center';
        const b = () => bowlOf(me);
        for (const part of [0.45, 1]) {                      // (two breaths)
          const r0 = o.r;
          await animate(620, g, t => { o.r = lerp(r0, r * part, easeOut(t)); const q = b(); o.x = q.x + dir * o.r * 0.6 * s; o.y = q.y - (o.r + 1) * s; me.bob = 0; });
          await wait(160, g);
        }
        const a = { x: o.x, y: o.y };
        p.eyes = 'up';
        await animate(1100, g, t => { o.x = a.x + Math.sin(t * 5) * 1.5 * s; o.y = a.y - up * 0.6 * s * easeInOut(t); });
        burst(me, o); o = null;
        p.eyes = 'closed'; await wait(220, g);
        p.eyes = 'down'; await wait(420, g);
      }
      // The third.
      p.eyes = 'closed';
      o = soap(me);
      const body = (me.shapes.side.bh + me.shapes.side.leg) / 2, big = body + 3, mid = () => ({ x: me.x, y: me.y - me.jump - (body - 0.5) * s });
      for (const part of [0.22, 0.5, 1]) {
        const r0 = o.r;
        await animate(part === 1 ? 700 : 560, g, t => {
          o.r = lerp(r0, big * part, easeOut(t));
          const q = bowlOf(me), m = mid(), k = clamp((o.r - big * 0.3) / (big * 0.6), 0, 1);
          o.x = lerp(q.x + dir * o.r * 0.6 * s, m.x, k); o.y = lerp(q.y - (o.r + 1) * s, m.y, k);
        });
        await wait(150, g);
      }
      p.eyes = 'wide';
      const ride = t => { me.rot = 0.09 * Math.sin(t * 5); const m = mid(); o.x = m.x; o.y = m.y; };
      me.rotAround = 'center';
      await animate(1500, g, t => { me.jump = RISE * s * easeInOut(t); ride(t); p.eyes = t < 0.5 ? 'wide' : 'down'; p.legs = t > 0.15 ? 'kick' : 'stand'; p.stride = t * 7; });
      p.eyes = 'up';
      await animate(900, g, t => { me.jump = (RISE + Math.sin(t * Math.PI * 2)) * s; ride(1 + t); p.stride = 7 + t * 4; });
      // And there it is.
      burst(me, o); o = null;
      fx.star(me.x, me.y - me.jump - 19 * s, 500);
      Object.assign(p, { variant: 'aha', eyes: 'wide', armR: 'up' });
      speakAha(g);
      const j = me.jump, r = me.rot;
      await wait(260, g);
      await animate(260, g, t => { me.jump = j * (1 - t * t); me.rot = r * (1 - t); });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      p.legs = 'stand';
      pulse(me, 'sideSquash'); fx.puff(me.x, me.y, s);
      await wait(900, g);
    } finally {
      if (o) props.delete(o);
      if (isCurrent(g)) { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet', bob: 0 }); Object.assign(p, { variant: null, grip: null, eyes: 'center', legs: 'stand', armR: 'side', stride: 0 }); setShape(me, 'normal', 'front'); }
    }
  },
};
const speakAha = g => say(g, 'Aha!', 900).catch(() => {});
