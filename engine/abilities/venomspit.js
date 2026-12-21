// Her snakes spit venom (Medusa). Side-on, her snakes rear and hiss, and the one on top draws its
// head back and spits a glob of green venom that arcs over onto it: splat, and it sizzles.
//
// For a design with snake hair (snakehair.js): the venom comes from the first of its snakes' heads.

import { env, wait, animate, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { snakeHeads, hiss, hissOff } from './snakehair.js';
import { groundOf } from './weapons.js';

const VENOM = ['#E6FF8A', '#9BE84A', '#5DBB2E', '#2F8A1E'];

// The glob in flight, drawn in front of everyone: a blob of venom with a bright spot.
function glob(me) {
  const prop = { kind: 'venom', owner: me, alpha: 1, x: 0, y: 0 };
  prop.drawFront = () => {
    const ctx = env.ctx, s = me.s, x = Math.round(prop.x - s), y = Math.round(prop.y - s);
    ctx.fillStyle = VENOM[2]; ctx.fillRect(x, y, 2 * s, 2 * s);
    ctx.fillStyle = VENOM[3]; ctx.fillRect(x + s, y + s, s, s);
    ctx.fillStyle = VENOM[0]; ctx.fillRect(x, y, s, s);
  };
  props.add(prop);
  return prop;
}

export default {
  label: 'Her snakes spit venom',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    let blob = null;
    try {
      await hiss(g, 420);
      // The top snake draws back, and spits.
      p.variant = 'hiss';
      await animate(160, g, t => { me.rot = -dir * 0.05 * easeOut(t); });
      const from = snakeHeads(me)[0] || { x: me.x + dir * 4 * s, y: me.y - 18 * s };
      me.rot = dir * 0.03;
      pulse(me, 'sideSquash');
      blob = glob(me);
      const to = () => ({ x: mite.x, y: Math.min(groundOf(mite), mite.y) - 1 * s });
      const end0 = to(), ms = Math.max(320, Math.min(700, Math.abs(end0.x - from.x) / (90 * s) * 1000));
      const peak = Math.min(from.y, end0.y) - 10 * s;
      await animate(ms, g, t => {
        const end = to(), x = lerp(from.x, end.x, t);
        const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * peak + t * t * end.y;
        Object.assign(blob, { x, y });
        if (Math.random() < 0.4) fx.emit({ kind: 'square', x, y, vx: rand(-1, 1) * s, vy: rand(0, 3) * s, life: 260, size: 0.4, color: pick(VENOM), shrink: true, fade: 0.8 });
      });
      props.delete(blob); blob = null;
      me.rot = 0;
      // Splat, and it sizzles.
      const at = to();
      fx.burst(at.x, at.y, s, VENOM, 12, 9, 40, 420);
      mite.hit = 1;
      for (let k = 0; k < 5; k++) fx.emit({ kind: 'square', x: at.x + rand(-3, 3) * s, y: at.y - rand(0, 2) * s, vx: rand(-1, 1) * s, vy: -rand(4, 8) * s, life: rand(420, 700), size: rand(0.5, 0.8), color: pick(['#DDF5C8', '#B8E6A0', '#FFFFFF']), shrink: true, fade: 0.7 });
      await wait(260, g);
      killMite(mite);
      p.variant = null;
      for (let k = 0; k < 3; k++) { hissOff(me); await wait(110, g); }
    } finally {
      if (blob) props.delete(blob);
      if (p.variant === 'hiss') p.variant = null;
      me.rot = 0;
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
