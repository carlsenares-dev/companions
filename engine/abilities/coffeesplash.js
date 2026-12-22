// A splash of hot coffee (Mocha) at a pest: side-on, steam billowing, it tips back as far as a mug
// dares, then forward with a jerk, and a good slosh of coffee flies over the rim in an arc and comes
// down on the pest in a splash and a cloud of steam. It rocks upright and checks what's left: plenty.
// It works from afar, so in a duel it keeps its distance ("range": "far").

import { env, wait, animate, clamp, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { splash } from './water.js';
import { groundOf } from './weapons.js';
import { knockFlying } from './knockback.js';
import { rock } from './pumpkinhop.js';
import { billow, brew, brim, hopDrop, puffs, steamInks } from './mugparts.js';

const BACK = 0.3, FORWARD = 0.55;    // how far it tips (radians)
// The slosh: a fat blob with a tail of drops. Each: how far behind, off to the side, its size.
const SLOSH = [[0, 0, 3], [0.05, -1, 2], [0.09, 1, 2], [0.15, 0, 2], [0.22, -1.5, 1], [0.28, 1, 1], [0.34, 0, 1]];

// It flies from `from` to `to()` in an arc, `t` 0..1 (to 1.34: the last drops land).
function sloshProp(me, from, to, high) {
  const slosh = { kind: 'slosh', owner: me, t: 0, alpha: 1, drawFront() {
    const ctx = env.ctx, s = me.s, [foam, , mid, , dark] = brew(me), end = to();
    for (const [late, off, size] of SLOSH) {
      const t = slosh.t - late;
      if (t <= 0 || t >= 1) continue;
      const x = Math.round(lerp(from.x, end.x, t) - size * s / 2), y = Math.round(lerp(from.y, end.y, t) - 4 * high * s * t * (1 - t) + off * s - size * s / 2);
      ctx.fillStyle = late ? mid : dark; ctx.fillRect(x, y, size * s, size * s);
      if (size > 1) { ctx.fillStyle = late ? foam : mid; ctx.fillRect(x, y, (size - 1) * s, (size - 1) * s); }
      if (size > 2) { ctx.fillStyle = foam; ctx.fillRect(x, y, s, s); }
    }
  } };
  props.add(slosh);
  return slosh;
}

export default {
  label: 'A splash of hot coffee',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    const aim = () => (mite.foe ? { x: mite.x, y: mite.y - 3 * mite.s } : { x: mite.x, y: groundOf(mite) - 1.5 * s });
    let slosh = null;
    standHere(me);
    me.rotAround = 'feet';
    try {
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      // Back it tips, steaming...
      await animate(520, g, t => { billow(me); me.rot = -dir * BACK * easeOut(t); });
      await animate(160, g, () => billow(me));
      // ...and forward: over the rim it goes.
      await animate(120, g, t => { me.rot = dir * lerp(-BACK, FORWARD, easeInOut(t)); });
      const from = brim(me), far = Math.abs(aim().x - from.x) / s;
      from.x += dir * 5 * s;
      slosh = sloshProp(me, from, aim, clamp(far * 0.2, 4, 12));
      const ms = clamp(far * 9, 260, 620);
      const righting = animate(420, g, t => { me.rot = dir * FORWARD * (1 - easeInOut(t)); });
      righting.catch(() => {});
      await animate(ms, g, t => { slosh.t = t; });
      const at = aim();
      splash(me, at.x, mite.foe ? at.y : groundOf(mite), brew(me), 1);
      for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: at.x + rand(-4, 4) * s, y: at.y, vx: rand(-2, 2) * s, vy: -rand(6, 12) * s, life: rand(500, 900), size: rand(1, 1.6), color: steamInks(me)[i % 2], shrink: true, fade: 0.7 });
      const last = animate(200, g, t => { slosh.t = 1 + 0.34 * t; });
      last.catch(() => {});
      await knockFlying(g, mite, dir, { far: 10, high: 8, ms: 560 });
      await Promise.all([righting, last]);
      props.delete(slosh); slosh = null;
      p.variant = null; me.rot = 0;
      await rock(g, dir, 0.08, 260);
      // How much is left?
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      hopDrop(me, 0, 3);
      await wait(450, g);
      p.eyes = 'closed';
      puffs(me, 3);
      await wait(350, g);
    } finally {
      if (slosh) props.delete(slosh);
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
