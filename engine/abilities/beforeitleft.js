// Arrives before it leaves (Ticki), its way to somewhere far. There's a second Ticki over there already, waving. Ticki
// sees it, and waves back. Then it had better go: it turns its hands on, faster and faster, and whirls away into them.
// Over there it stands where the other one stood, for it is the other one, and remembers: it turns round and waves to
// the empty place, just in time.
//
// The second one is only a drawing (drawCopy), at the spot it's going to, until it's there itself.

import { animate, lerp, clamp, isCurrent } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { linePx, blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { HOUR, shownTime, setHands, realTime } from './clockhands.js';

const HUB = 7;                                         // the middle of its face over its feet (its pixels)
const LIGHT = '#FFE08A';

// The big hands and the dial's twelve marks round (x, y): `k` (0..1) how far they've grown, `turn` the minute hand's
// angle, the hour hand a twelfth as fast. Marks in gold, hands in its own color, with a trail.
function whirl(me, now, { x, y, s, k, turn }) {
  if (k <= 0) return;
  const px = [], ink = me.look.color('@K', 0, 0, now).slice(0, 7);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI + turn / 12, r = 11 * k;
    px.push([Math.round(Math.sin(a) * r), Math.round(-Math.cos(a) * r), i % 3 ? LIGHT : '#F2B632']);
  }
  for (const [a, len] of [[turn, 9 * k], [turn / 12, 6 * k]]) {
    for (const back of [0.5, 0.25, 0]) for (const [c, r] of linePx(0, 0, Math.round(Math.sin(a - back) * len), Math.round(-Math.cos(a - back) * len), '')) px.push([c, r, ink + (back > 0.3 ? '30' : back ? '60' : '')]);
  }
  blit(px, x - s / 2, y - s / 2, s, now, me.look);
}

export default {
  label: 'Arrives early',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, normal = me.shapes.normal, s = me.s;
    let to = spotPoint(me, spot);
    if (!to) return;
    const s1 = spotScale(me, spot), q0 = start?.geom(), dx0 = q0 ? me.x - q0.x1 : 0;
    // The other one: how much of it is there, its arms and eyes; the hands round it, and round Ticki itself.
    const two = { alpha: 0, pose: { eyes: 'center', armL: 'side', armR: 'side' }, jump: 0 }, there = { k: 0, turn: 0 }, here = { k: 0, turn: 0 };
    const goal = () => (to = spotPoint(me, spot) || to);
    // Where it still is, it stays on its surface.
    const stay = () => { const q = start?.geom(); if (q && q0) { me.x = q.x1 + dx0; me.y = q.y; } };
    const pause = (ms, fn = () => {}) => animate(ms, g, t => { stay(); fn(t); });
    const scene = { kind: 'otherTicki', owner: me, draw(now) {
      const e = goal();
      if (two.alpha > 0) drawCopy(me, now, { x: e.x, y: e.y - two.jump * s1, s: s1, alpha: two.alpha, pose: { variant: null, legs: 'stand', blink: false, time: undefined, ...two.pose }, shape: normal });
    }, drawFront(now) {
      const e = goal();
      whirl(me, now, { ...there, x: e.x, y: e.y - HUB * s1, s: s1 });
      whirl(me, now, { ...here, x: me.x, y: me.y - me.jump - HUB * s, s });
    } };
    // Which way one looks from (x, y) to (x2, y2).
    const look = (x, y, x2, y2) => (Math.abs(y2 - y) > 1.2 * Math.abs(x2 - x) ? (y2 < y ? 'up' : 'down') : x2 < x ? 'left' : 'right');
    const ticks = (x, y, u) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI; fx.emit({ kind: 'square', x: x + Math.sin(a) * 6 * u, y: y - Math.cos(a) * 6 * u, vx: Math.sin(a) * 12 * u, vy: -Math.cos(a) * 12 * u, life: 380, size: 0.8, color: i % 3 ? LIGHT : '#F2B632', shrink: true }); } };
    try {
      props.add(scene);
      // Somebody's there.
      await pause(380, t => { there.k = Math.sin(t * Math.PI); there.turn = 9 * t; two.alpha = clamp((t - 0.45) * 3, 0, 1); });
      there.k = 0; two.alpha = 1;
      ticks(to.x, to.y - HUB * s1, s1);
      const from = { x: me.x, y: me.y };
      const theirs = look(to.x, to.y, from.x, from.y), mine = look(from.x, from.y, to.x, to.y);
      two.pose.eyes = theirs;
      const hi = t => (Math.floor(t * 6) % 2 ? 'hold' : 'up');
      await pause(420, t => { two.pose.armR = hi(t); two.jump = Math.round(3 * Math.abs(Math.sin(t * Math.PI * 2))); });
      // It's itself.
      p.eyes = mine;
      await pause(180, t => { two.pose.armR = hi(t); });
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await pause(330, t => { two.pose.armR = hi(t); });
      p.eyes = mine;
      await pause(620, t => { p.armR = hi(t); two.pose.armR = hi(1 - t); two.jump = Math.round(3 * Math.abs(Math.sin(t * Math.PI * 2))); });
      two.jump = 0;
      Object.assign(two.pose, { armR: 'side', eyes: 'closed' });
      p.armR = 'side';
      // Then it had better go: its hands on, and on.
      p.eyes = 'down'; p.armL = p.armR = 'hold';
      const time = shownTime(me);
      await pause(520, t => { setHands(me, time + 5 * HOUR * t * t); });
      two.pose.eyes = 'center';
      p.eyes = 'closed'; p.armL = p.armR = 'side'; p.legs = 'none';
      me.rotAround = 'center';
      await pause(620, t => {
        setHands(me, time + (5 + 20 * t * t) * HOUR);
        here.k = Math.sin(clamp(t * 1.12, 0, 1) * Math.PI) ** 0.7;
        here.turn = 26 * t * t;
        me.rot = 5 * Math.PI * t * t * t;
        me.alpha = clamp(1.7 - 2 * t, 0, 1);
        const n = Math.round(lerp(0, 5, clamp((t - 0.35) / 0.5, 0, 1)));                 // (smaller and smaller)
        me.shape = { bw: normal.bw - n, bh: normal.bh - n, leg: normal.leg }; me.target = { ...me.shape, view: 'front', face: me.face };
      });
      me.alpha = 0; here.k = 0;
      fx.star(me.x, me.y - HUB * s, 320);
      // And it's the other one.
      const e = goal(), was = { x: me.x, y: me.y };
      Object.assign(me, { x: e.x, y: e.y, s: s1, rot: 0, rotAround: 'feet', alpha: 1, jump: 0 });
      realTime(me);
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      me.shape = { ...normal }; me.target = { ...normal, view: 'front', face: me.face };
      two.alpha = 0;
      const stand = (ms, fn = () => {}) => animate(ms, g, t => { const q = goal(); me.x = q.x; me.y = q.y; fn(t); });
      await stand(420);
      // Oh! It hasn't waved yet.
      p.eyes = 'wide';
      pulse(me, 'stretch');
      await stand(260);
      p.eyes = look(me.x, me.y, was.x, was.y);
      await stand(780, t => { p.armR = hi(t); me.jump = Math.round(3 * Math.abs(Math.sin(t * Math.PI * 2))) * s1; });
      me.jump = 0; p.armR = 'side';
      p.eyes = 'closed';
      await stand(260);
    } finally {
      props.delete(scene);
      realTime(me);
      if (isCurrent(g)) {
        Object.assign(me, { rot: 0, rotAround: 'feet', alpha: 1, jump: 0 });
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
