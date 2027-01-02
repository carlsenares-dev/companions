// Wound up (Ticki): a big key in its side, crk, crk, crk, and one turn too many. Off it goes: its hands whirl, and it
// runs to and fro far faster than it can. Then slower, and slower, one more step, and one, and it stands there with one
// foot in the air. Only its eyes still go. An arm creeps up, a tap on its own bell, and it's on time again.

import { may, tick, wait, animate, clockNow, isCurrent, easeOut, easeInOut, rand, env } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { HOUR, shownTime, setHands, turnHands, realTime, timeNow } from './clockhands.js';

const AGAIN = 5 * 60000;                               // on its own, once in a while
const FAR = 17;                                        // how far it runs to either side (its pixels)
const FAST = 78, STEP = 4;                             // its pixels a second, and from one step to the next
// The key from its side, from where its stem comes out of the clock: as it turns, its two rings look round, flatter, and
// edge on.
const TONE = { G: '#F2B632', L: '#FFE08A', D: '#B97F1C' };
const keyArt = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (TONE[ch] ? [[c - 1, r - (rows.length - 1) / 2, TONE[ch]]] : [])));
const ROUND = keyArt(['...LG.', '..L..D', '...GD.', 'DDDG..', '...LG.', '..G..D', '...DD.']), FLAT = keyArt(['...LG.', '..GGGD', 'DDDG..', '..GGGD', '...DD.']), EDGE = keyArt(['DDDGLD']);
const KEY = [ROUND, FLAT, EDGE, FLAT];

function keyOf(me, smooth = false) {
  const s = me.s;
  const key = { kind: 'windKey', owner: me, turn: 0, in: 0, drawFront(now) {
    if (key.in <= 0 || me.alpha <= 0) return;
    const q = pointOf(me, [13, 9]);
    if (smooth) {
      const ctx = env.ctx, k = Math.cos(key.turn * Math.PI / 2);
      ctx.save();
      ctx.globalAlpha *= key.in;
      ctx.translate(q.x + (1 - key.in) * 1.5 * s - s, q.y);
      ctx.scale(0.7, 0.18 + 0.52 * Math.abs(k));
      blit(ROUND, 0, 0, s, now, null);
      ctx.restore();
    } else {
      blit(KEY[((Math.floor(key.turn) % 4) + 4) % 4], q.x + (1 - key.in) * 5 * s, q.y + s / 2, s, now, null);
    }
  } };
  return key;
}

// The key turns four times, its hands follow, and it takes a contented breath.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { bob, target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const key = keyOf(me, true);
  try {
    await wait(650, g);
    p.eyes = 'right';
    props.add(key);
    await animate(1400, g, t => { key.in = easeInOut(t); });
    const from = shownTime(me);
    for (let n = 0; n < 4; n++) {
      await animate(2400, g, t => {
        const turn = n + easeInOut(t);
        key.turn = 4 * turn;
        setHands(me, from - HOUR * 0.23 * turn);
      });
    }
    p.eyes = 'closed';
    await animate(1700, g, t => { me.bob = bob - 0.55 * me.s * Math.sin(Math.PI * t) ** 2; });
    await animate(1400, g, t => {
      const f = easeInOut(t);
      key.in = 1 - f;
      setHands(me, from - HOUR * 0.92 * (1 - f));
    });
  } finally {
    props.delete(key);
    realTime(me);
    p.eyes = eyes;
    Object.assign(me, { bob, target });
  }
}

export default {
  label: 'Winds up',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (me.idle && clockNow() - (me.woundAt ?? -Infinity) < AGAIN) return;
    if (!may(g, 'medium')) return quiet(g);
    standHere(me);
    if (!me.anchor) return;
    me.woundAt = clockNow();
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), dx0 = me.x - base.geom().x1;
    // The key: k quarter turns, how far it's in (0: just coming, 1: in), its fall once it's done.
    const key = keyOf(me);
    try {
      p.eyes = 'right';
      props.add(key);
      p.armR = 'none';
      await animate(260, g, t => { key.in = t; });
      pulse(me, 'squash');
      await wait(260, g);
      // Crk. Crk. Crk.
      for (const [n, ms, rest] of [[0, 230, 230], [1, 230, 230], [2, 260, 420], [3, 620, 260]]) {
        const hard = n === 3, from = shownTime(me), t0 = key.turn;
        p.eyes = hard ? 'closed' : n === 2 ? 'wide' : 'right';
        p.armL = hard ? 'up' : 'side';
        await animate(ms, g, t => {
          key.turn = t0 + 2 * t;
          setHands(me, from - 0.7 * HOUR * easeOut(t));                    // (its hands go back a bit, like a spring drawn tight)
          me.rot = -0.05 * Math.sin(t * Math.PI) * (hard ? 1.6 : 1);
          if (hard) me.bob = Math.floor(clockNow() / 40) % 2 ? Math.max(1, Math.round(s * 0.35)) : 0;
        });
        me.rot = 0; me.bob = 0;
        const q = pointOf(me, [15, 9]);
        for (let i = 0; i < (hard ? 5 : 2); i++) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(2, 9) * s, vy: rand(-9, 3) * s, life: 260, size: 0.6, color: TONE.L, shrink: true });
        pulse(me, 'squash');
        await wait(rest, g);
      }
      // One too many.
      p.eyes = 'wide'; p.armL = 'up';
      await animate(380, g, () => { me.rot = 0.05 * (Math.floor(clockNow() / 35) % 2 ? 1 : -1); });
      me.rot = 0;
      // Off it goes.
      const ends = () => {
        const q = base.geom(), x = q.x1 + dx0, wall = base === FLOOR && castleLeft() > x ? castleLeft() - 8 * s : Infinity;
        return { x1: q.x1, y: q.y, lo: restingX(me, base, x - FAR * s) - q.x1, hi: Math.min(restingX(me, base, x + FAR * s), Math.max(x, wall)) - q.x1 };
      };
      let dx = me.x - base.geom().x1, dir = 1, steps = 0, gone = 0, last = clockNow();
      me.moving = true;
      const go = (d, lean) => {                          // `d` further on, turning round at the ends
        const e = ends(), room = e.hi - e.lo;
        if (room > 5 * s) {
          dx += dir * d;
          if (dx >= e.hi) { dx = e.hi; dir = -1; } else if (dx <= e.lo) { dx = e.lo; dir = 1; }
        }
        me.x = e.x1 + dx; me.y = e.y;
        if (me.anchor) me.anchor = { ...me.anchor, dx };
        me.rot = dir * lean;
        p.eyes = dir > 0 ? 'right' : 'left';
        gone += d;
        if (gone > STEP * s) { gone = 0; steps++; p.legs = steps % 2 ? 'walkA' : 'walkB'; me.bob = steps % 2 ? -Math.max(1, Math.round(s * 0.5)) : 0; return true; }
        return false;
      };
      p.armL = 'side';
      const began = clockNow(), RUN = 3600;
      while (clockNow() - began < RUN) {
        await tick(g);
        const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000), t = (now - began) / RUN, v = Math.max(0.08, t < 0.4 ? 1 : Math.max(0, 1 - (t - 0.4) / 0.6) ** 1.7);
        last = now;
        setHands(me, shownTime(me) + 16 * HOUR * v * dt);
        key.turn -= 9 * v * dt;
        const stepped = go(FAST * s * v * dt, 0.14 * v);
        if (stepped && v > 0.5) fx.emit({ kind: 'square', x: me.x - dir * 4 * s, y: me.y, vx: -dir * rand(4, 10) * s, vy: -rand(2, 7) * s, g: 24 * s, life: 320, size: 0.9, color: '#D8CFC2', shrink: true });
      }
      // One more step. And one. And
      for (const rest of [300, 470, 700]) {
        const from = shownTime(me), t0 = key.turn;
        let done = 0;
        await animate(170, g, t => { go((t - done) * 3 * s, 0.04); done = t; setHands(me, from + 0.12 * HOUR * t); key.turn = t0 - t; });
        steps++;
        p.legs = steps % 2 ? 'walkA' : 'walkB'; me.bob = 0; me.rot = 0;
        await wait(rest, g);
      }
      p.legs = 'walkA';
      await animate(260, g, t => { me.rot = dir * 0.11 * t; });
      me.moving = false;
      // Only its eyes still go.
      for (const eyes of ['center', 'left', 'right', 'up']) { p.eyes = eyes; await wait(eyes === 'center' ? 620 : 380, g); }
      for (const [arm, ms] of [['hold', 340], ['up', 380], ['head', 260]]) { p.armL = arm; await wait(ms, g); }
      // Ting.
      const bell = pointOf(me, [3, 0]);
      fx.star(bell.x, bell.y - s, 420);
      pulse(me, 'stretch');
      me.rot = 0; p.legs = 'stand'; p.eyes = 'wide'; p.armL = 'up';
      const now = timeNow(me), at = shownTime(me), turns = Math.round((at - now) / (12 * HOUR)) * 12 * HOUR;
      setHands(me, at - turns);
      // Out comes the key.
      const q = pointOf(me, [13, 9]);
      key.in = 0;
      fx.emit({ kind: 'sprite', art: KEY[0], x: q.x + 3 * s, y: q.y, vx: 7 * s, vy: -15 * s, g: 62 * s, life: 720, scale: s });
      await turnHands(g, timeNow(me), 420, easeOut);
      realTime(me);
      await wait(240, g);
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      await wait(380, g);
      p.eyes = 'center';
      await wait(500, g);
    } finally {
      props.delete(key);
      realTime(me);
      if (isCurrent(g)) {
        Object.assign(me, { rot: 0, bob: 0, moving: false });
        const q = base.geom();
        if (q && me.anchor) { me.x = restingX(me, base, me.x); me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
