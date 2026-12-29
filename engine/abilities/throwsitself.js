// Throws itself over there (Binny). It crumples itself up, with a good deal of rustling, takes aim, and goes over in a
// high arc: a crumpled ball with two eyes. Over there stands a basket, there's always one. It hits the rim, runs round
// it, once and a half, stops on the very edge, tips this way, tips that way, and drops in. The bin opens its eyes. Yes!
//
// Its look "still" is its drawing without a face: a basket like any other, an empty one, until somebody has landed in it.

import { clockNow } from '../clock.js';
import { env, animate, wait, lerp, clamp, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { PAPER_BITS } from './burp.js';
import { popIn } from './badge.js';
import { drawCopy } from './superposition.js';
import { BALL, thing } from './binparts.js';
import { keptAt, placeOn, settingOff } from './footing.js';

const RIM = 10.5;                // how far its rim is above its feet, its squares (its drawing's rim and its legs)
const ROUND = 4;                 // how far the ball is from the middle of the rim on its way round

export default {
  label: 'Paper throw',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, y0 = me.y, stood = placeOn(start, x0, y0);
    let end = spotPoint(me, spot);
    if (!end) return;
    const goal = () => (end = spotPoint(me, spot) || end), s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || me.face || 1, quick = me.hurry ? 0.6 : 1;
    let ball = null;
    // The bin over there: any bin, so it wears nothing of what this one wears. Going round its rim the ball is behind it half of the way (ball.front).
    const any = Object.assign(Object.create(me), { outfit: { body: 'none', head: 'none' } });
    const bin = { kind: 'bin', owner: me, up: 0, draw(now) {
      if (bin.up <= 0) return;
      const ctx = env.ctx;
      ctx.save();
      ctx.translate(Math.round(end.x), Math.round(end.y)); ctx.scale(1, bin.up);
      drawCopy(any, now, { x: 0, y: 0, s: s1, pose: { variant: 'still', armL: 'side', armR: 'side', eyes: 'center' }, shape: me.shapes.normal });
      ctx.restore();
    } };
    try {
      const n = me.shapes.normal;
      await settingOff(g, start, stood, async g => {
        setShape(me, 'normal', 'front');
        p.eyes = dir > 0 ? 'right' : 'left';
        await wait(260 * quick, g);
        // It crumples up: smaller, and smaller, and a ball.
        p.eyes = 'closed';
        await animate(420 * quick, g, t => {
          const k = Math.min(1, t * 1.05);
          me.shape = { bw: Math.round(lerp(n.bw, 8, k)), bh: Math.round(lerp(n.bh, 7, k)), leg: Math.round(n.leg * (1 - k)) };
          me.target = { ...me.shape, view: 'front', face: me.face };
          me.rot = 0.12 * Math.sin(t * 9 * Math.PI) * (1 - t);
          if (Math.random() < 0.3) fx.burst(me.x, me.y - 8 * s, s, PAPER_BITS, 2, 8, 30, 300);
        });
        me.rot = 0;
        ball = thing(me, BALL, me.x, me.y);
        ball.dir = dir;
        me.alpha = 0;
        props.add(bin);
        // It ducks, and it's off.
        await animate(300 * quick, g, t => { ball.x = me.x; ball.y = me.y - Math.round(1.5 * Math.sin(t * Math.PI)) * s; bin.up = popIn(t); goal(); });
      });
      bin.up = 1;
      const top = () => ({ x: goal().x, y: end.y - RIM * s1 }), dist = Math.hypot(end.x - x0, end.y - y0) / s;
      const high = Math.max(4 * s, Math.min(Math.min(y0, end.y - RIM * s1) - 9 * s, (20 + dist * 0.14) * s));
      const ms = clamp(900 + dist * 5, 1000, 1700) * quick;
      await animate(ms, g, t => {
        const to = top(), k = t * 0.96 + 0.04 * t * t, q = stood();
        ball.x = lerp(q.x, to.x - dir * ROUND * s1, k); ball.y = lerp(q.y, to.y, k) - 4 * high * t * (1 - t);
        ball.s = t < 0.5 ? s : s1;
        ball.turn = dir * 2 * Math.PI * Math.round(ms / 420) * t;
        me.x = lerp(q.x, end.x, t); me.y = lerp(q.y, end.y, t);
      });
      ball.turn = 0;
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      fx.burst(ball.x, ball.y, s1, PAPER_BITS, 5, 8, 30, 260);
      // Round the rim: behind it and in front of it, slower and slower.
      await animate(1050 * quick, g, t => {
        const to = top(), a = Math.PI + dir * 3 * Math.PI * (1 - (1 - t) ** 1.7);
        me.x = end.x; me.y = end.y;
        ball.x = to.x + Math.cos(a) * dir * ROUND * s1; ball.y = to.y + (0.6 + 1.6 * Math.sin(a)) * s1;
        ball.turn = dir * Math.sin(t * 9) * 0.3;
        ball.front = Math.sin(a) > -0.1;
      });
      ball.front = true;
      // On the edge. This way? That way?
      const from = { x: ball.x - end.x, y: ball.y - end.y }, out = Math.sign(from.x) || 1;
      await animate(760 * quick, g, t => {
        goal();
        me.x = end.x; me.y = end.y;
        const tip = Math.sin(t * 3 * Math.PI) * (0.35 + 0.5 * t);
        ball.turn = out * tip; ball.x = end.x + from.x + out * tip * 1.6 * s1; ball.y = end.y + from.y;
      });
      // In.
      const at = { x: ball.x - end.x, y: ball.y - end.y, turn: ball.turn };
      await animate(300 * quick, g, t => {
        goal();
        me.x = end.x; me.y = end.y;
        ball.x = end.x + at.x * (1 - easeInOut(Math.min(1, t * 1.6))); ball.turn = at.turn * (1 - t);
        ball.y = end.y + at.y - 4 * 2.5 * s1 * t * (1 - t) + 4 * s1 * t * t;
        ball.s = Math.max(1, Math.round(s1 * (1 - 0.45 * Math.max(0, t - 0.4))));
      });
      props.delete(ball); props.delete(bin);
      // And it's somebody.
      me.shape = { ...n };
      Object.assign(me, { alpha: 1, target: { ...n, view: 'front', face: me.face } });
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      pulse(me, 'squash');
      const there = keptAt(g, goal);
      await wait(260 * quick, there);
      p.eyes = 'wide'; p.armL = p.armR = 'up';
      pulse(me, 'stretch');
      fx.burst(me.x, me.y - (RIM + 2) * s1, s1, ['#FFE38A', '#FF9CBF', '#7FD98A', '#FFFFFF'], 12, 12, 26, 600);
      const t0 = clockNow();
      await animate(420 * quick, there, () => { me.jump = Math.abs(Math.sin((clockNow() - t0) / 140)) * 1.5 * s1; });
      me.jump = 0;
    } finally {
      if (ball) props.delete(ball);
      props.delete(bin);
      Object.assign(me, { alpha: 1, rot: 0, jump: 0 });
      Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
    }
  },
};
