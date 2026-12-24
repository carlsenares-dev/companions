// Sleeping back in its egg, as an axolotl that never grew up would: a clear, jelly-like egg swells up
// around it, it curls up inside, tail to nose (its design's side look "curl"), and hangs there weightless,
// turning ever so slowly, the egg swelling and sinking with its breath. Waking, it uncurls, the egg
// wobbles, and pop, it hatches all over again.

import { env, wait, animate, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const JELLY = ['#E4F6F4', '#BFE6E6', '#FFFFFF'];
const R = 8;                     // the egg's radius, its pixels
const eggs = new WeakMap();

// The egg around its middle, resting on the ground: the jelly behind it, the rim and a glint in front,
// squashed a little by its own weight.
function eggProp(me) {
  const egg = { kind: 'egg', redraw: 'still', owner: me, r: 0, flat: 0 };
  const paint = front => {
    if (egg.r < 1 || me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s, rx = egg.r * (1 + egg.flat), ry = egg.r * (1 - egg.flat), n = Math.ceil(rx) + 1, a0 = ctx.globalAlpha;
    for (let r = -n; r < n; r++) for (let c = -n; c < n; c++) {
      const d = Math.hypot((c + 0.5) / rx, (r + 0.5) / ry);
      if (d > 1) continue;
      const rim = d > 1 - 1.1 / egg.r, shine = !rim && d > 0.76 && c < -egg.r * 0.3 && r < -egg.r * 0.4;
      if (front !== (rim || shine)) continue;
      ctx.globalAlpha = a0 * me.alpha * (shine ? 0.9 : rim ? 0.8 : 0.5);
      ctx.fillStyle = shine ? JELLY[2] : rim ? JELLY[1] : JELLY[0];
      ctx.fillRect(Math.round(me.x) + c * s, Math.round(me.y - ry * s) + r * s, s, s);
    }
    ctx.globalAlpha = a0;
  };
  egg.draw = () => paint(false);
  egg.drawFront = () => paint(true);
  props.add(egg);
  eggs.set(me, egg);
  return egg;
}

export default {
  label: 'Sleeps curled up in an egg',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - (2 * R + 1) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, art = me.design.body.side.variants.curl.art;
      standHere(me);
      setShape(me, 'side', 'side', me.face);
      await wait(320, g);
      const egg = eggProp(me);
      p.eyes = 'closed';
      Object.assign(p, { variant: 'curl', legs: 'none', armL: 'none', armR: 'none', sit: false });
      me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: me.face };
      snapShape(me);
      me.rotAround = 'center';
      await animate(620, g, t => { egg.r = R * easeOut(t); me.jump = (R - art.length / 2) * me.s * easeInOut(t); });
      fx.star(me.x - 4 * me.s, me.y - 13 * me.s, 420);
    },
    // Weightless in there: it turns a little this way and that, and the egg breathes.
    sleeping(me, now) {
      const egg = eggs.get(me);
      if (!egg || !props.has(egg)) return;
      me.rot = 0.22 * Math.sin(now / 1500);
      egg.flat = 0.035 * Math.sin(now / 820);
      me.jump = (R - me.design.body.side.variants.curl.art.length / 2 + 0.5 * Math.sin(now / 820)) * me.s;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, egg = eggs.get(me), j0 = me.jump, r0 = me.rot;
      eggs.delete(me);
      if (egg) await animate(420, g, t => { egg.flat = 0.09 * Math.sin(t * 5 * Math.PI) * (1 - t); me.rot = r0 * (1 - t); });
      if (egg) props.delete(egg);
      for (let i = 0; i < 16; i++) {
        const a = i / 16 * 2 * Math.PI;
        fx.emit({ kind: 'square', x: me.x + Math.cos(a) * R * me.s, y: me.y - (R + Math.sin(a) * R) * me.s, vx: Math.cos(a) * 12 * me.s, vy: Math.sin(a) * -12 * me.s, g: 50 * me.s, life: 420, size: 0.7, color: JELLY[i % 3], fade: 0.9 });
      }
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'side', 'side', me.face);
      snapShape(me);
      await animate(180, g, t => { me.jump = j0 * (1 - t * t); });
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
