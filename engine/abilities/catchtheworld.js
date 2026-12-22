// Is thrown over, and caught (Foxi). The fox gets down off the world, turns round, and gives it one with its hind legs:
// off it flies, high up and over and over, with very wide eyes. The fox runs along underneath, on nothing, and every
// step leaves a small burning paw in the air. It's there long before. It sits down and has a scratch. Then it looks up,
// oh yes, and catches it, and lies round it again as if nothing had been.
//
// A fox that's too early: the way of going there is the world's (it's the one that flies), the fox is a prop.

import { clockNow } from '../clock.js';
import { env, animate, wait, lerp, clamp, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { FIRE } from './fireroll.js';
import { apart, embers, foxLeaps, foxProp, inABlaze } from './foxparts.js';
import { keptAt, placeOn, settingOff } from './footing.js';

const PAW = [[0, 0], [1, 0], [0, 1], [1, 1], [-1, -1], [0.5, -2], [2, -1]];
const STAYS = 900;               // how long a paw burns (ms)

// The paws it leaves in the air: each burns down where it was put.
function pawsProp(me) {
  const list = [], prop = { kind: 'paws', owner: me, list, draw() {
    const now = clockNow(), ctx = env.ctx, s = me.s, u = Math.max(1, Math.round(s * 0.6)), was = ctx.globalAlpha;
    for (const { x, y, at } of list) {
      const t = (now - at) / STAYS;
      if (t < 0 || t >= 1) continue;
      ctx.globalAlpha = was * Math.min(1, (1 - t) * 1.6);
      ctx.fillStyle = FIRE[Math.min(4, Math.floor(t * 5))];
      for (const [c, r] of PAW) ctx.fillRect(Math.round(x + c * u), Math.round(y + (r - t * 2) * u), u, u);
    }
    ctx.globalAlpha = was;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Is thrown over, and caught',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, y0 = me.y, from = placeOn(start, x0, y0);
    let end = spotPoint(me, spot);
    if (!end) return;
    const goal = () => (end = spotPoint(me, spot) || end), s1 = spotScale(me, spot), dir = Math.sign(end.x - x0) || me.face || 1;
    let fox = null, paws = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      const beside = () => ({ x: from().x - dir * 13 * s, y: from().y }), waits = () => Object.assign(fox, beside());
      await settingOff(g, start, from, async g => {
        // The fox gets down, on the side the world isn't going to.
        await inABlaze(g, () => { apart(me, true); fox = foxProp(me, from().x - dir * 3 * s, from().y - 2 * s); fox.dir = dir; }, 380);
        await foxLeaps(g, fox, beside, 220, 3, 'stand');
        p.eyes = 'center';
        // It turns its back on it...
        fox.dir = -dir; fox.frame = 'stand';
        await animate(360, g, waits);
        p.eyes = dir > 0 ? 'left' : 'right';
        await animate(260, g, waits);
      });
      // ...and that's what for.
      fox.frame = 'kick';
      p.eyes = 'wide';
      fx.burst(me.x - dir * 5 * s, me.y - 7 * s, s, FIRE, 9, 12, 0, 300);
      paws = pawsProp(me);
      const dist = Math.hypot(end.x - x0, end.y - y0) / s, ms = clamp(1900 + dist * 5, 2100, 2900) * (me.hurry ? 0.7 : 1);
      const high = Math.max(4 * s, Math.min(Math.min(y0, end.y) - 18 * s, (30 + dist * 0.12) * s)), turns = dir * 2 * Math.PI * Math.max(1, Math.round(ms / 1000));
      const run = { from: 260 / ms, to: 0.5 };                                  // (when the fox sets off, and when it's there)
      me.rotAround = 'center';
      let steps = 0;
      await animate(ms, g, t => {
        goal();
        // The world: up, over, and down.
        me.x = lerp(from().x, end.x, t);
        me.y = lerp(from().y, end.y, t) - 4 * high * t * (1 - t);
        me.s = Math.abs(t - 0.5) < 0.03 ? s1 : me.s;
        me.rot = turns * easeInOut(t);
        // The fox, underneath.
        const k = clamp((t - run.from) / (run.to - run.from), 0, 1);
        if (t < run.from) { waits(); return; }
        if (k < 1) {
          fox.dir = dir; fox.frame = 'run';
          fox.x = lerp(beside().x, end.x, k); fox.y = lerp(beside().y, end.y, k) - Math.sin(k * Math.PI) * 5 * s;
          const n = Math.floor(k * dist / 9);
          if (n > steps) { steps = n; paws.list.push({ x: fox.x, y: fox.y - s, at: clockNow() }); embers(me, fox.x - dir * 8 * s, fox.y - 6 * s); }
          return;
        }
        fox.x = end.x; fox.y = end.y; fox.dir = dir;
        fox.frame = t > 0.56 && t < 0.8 && Math.floor(clockNow() / 90) % 2 ? 'scratch' : 'sit';
        // (Oh yes. Up on its hind legs, and it jumps for it.)
        if (t > 0.9) { const u = (t - 0.9) / 0.1; fox.frame = 'run2'; fox.turn = -dir * 0.6 * u; fox.y = end.y - 5 * s * u; }
      });
      // Got you.
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0 });
      p.eyes = 'closed';
      pulse(me, 'squash');
      const there = keptAt(g, goal);
      await inABlaze(there, () => { props.delete(fox); apart(me, false); }, 420);
      p.eyes = 'wide';
      await wait(420, there);
    } finally {
      for (const prop of [fox, paws]) if (prop) props.delete(prop);
      apart(me, false);
      Object.assign(me, { rot: 0, rotAround: 'feet' });
      p.eyes = 'center';
    }
  },
};
