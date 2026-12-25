// The Gorgon's stare. Perseus gave Athena the head of Medusa, and she bears it on her shield: whoever
// meets its eyes turns to stone. Side-on, she lifts her shield high and holds it out at the pest,
// the Gorgon's face toward it; its eyes kindle green, and two beams of pale light reach out and
// touch it. Grey stone creeps up over it from the ground; a moment, and the stone cracks and
// crumbles away. In a duel the other turns to stone for a moment, grey all over, and shakes it off
// in a shower of chips.
//
// For a companion that carries a shield in its left hand ("gripL", see weapons.js) with a side
// view that leaves it out ("noshield" in its side "variants"); the shield's "gorgon" says where
// the eyes are in its drawing ([col, row] each), else they shine from its middle.

import { env, wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { designOf, itemProp, groundOf } from './weapons.js';
import { GLARE, stoned, beams, crust, crumble } from './stone.js';

// The eyes of the Gorgon on its shield, as offsets from the shield's middle (its handle).
function eyesOf(me) {
  const name = me.design.body.arms?.gripL, item = designOf(me).items?.[name];
  if (!item?.gorgon) return [[0, 0]];
  const [gc, gr] = item.grip || [0, 0];
  return item.gorgon.map(([c, r]) => [c - gc, r - gr]);
}

export default {
  label: 'The Gorgon\'s stare',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, name = me.design.body.arms?.gripL;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 2 * s });
    setShape(me, 'side', 'side', dir);
    p.variant = 'noshield';
    await wait(160, g);
    const low = () => ({ x: me.x + dir * 4 * s, y: me.y - 7 * s }), high = () => ({ x: me.x + dir * 7 * s, y: me.y - 12 * s });
    const shield = name ? itemProp(me, name, { ...low(), front: true }) : null;
    const eyes = () => (shield ? eyesOf(me).map(([c, r]) => ({ x: shield.x + (dir > 0 ? c : -c) * s, y: shield.y + r * s })) : [high()]);
    let ray = null, stone = null, tint = null, glow = null;
    const foe = mite.foe;
    try {
      // Up goes the shield, the Gorgon's face toward it.
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(320, g, t => { const a = low(), b = high(), k = easeOut(t); if (shield) Object.assign(shield, { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }); me.rot = -dir * 0.05 * k; });
      // Its eyes kindle...
      glow = { kind: 'glow', owner: me, alpha: 1, drawFront: now => {
        const ctx = env.ctx, on = 0.5 + 0.5 * Math.sin(now / 50);
        for (const e of eyes()) {
          ctx.fillStyle = GLARE[2]; ctx.globalAlpha = 0.5 * on;
          ctx.fillRect(Math.round(e.x - 1.5 * s), Math.round(e.y - 1.5 * s), 3 * s, 3 * s);
          ctx.globalAlpha = 1; ctx.fillStyle = GLARE[on > 0.5 ? 0 : 1];
          ctx.fillRect(Math.round(e.x - s / 2), Math.round(e.y - s / 2), s, s);
        }
      } };
      props.add(glow);
      for (const e of eyes()) fx.burst(e.x, e.y, s, GLARE, 5, 6, 0, 280);
      await wait(380, g);
      // ...and the stare reaches out and touches it.
      ray = beams(me, eyes, target);
      await animate(260, g, t => { ray.reach = easeOut(t); });
      const q = target();
      fx.burst(q.x, q.y, s, [...GLARE, ...mite.colors.slice(0, 1)], 10, 9, 0, 340);
      mite.hit = 1;
      // It turns to stone: grey from the ground up (in a duel, the other all over at once).
      if (foe) {
        if (mite.mode !== 'off') { tint = stoned; foe.tint = tint; }
        await wait(160, g);
      } else {
        stone = crust(mite, ground);
        await animate(520, g, t => { stone.level = t; });
      }
      mite.hit = 0;
      await animate(200, g, t => { ray.alpha = 1 - t; });
      props.delete(ray); ray = null;
      props.delete(glow); glow = null;
      await animate(280, g, t => { const a = low(), b = high(), k = easeInOut(t); if (shield) Object.assign(shield, { x: lerp(b.x, a.x, k), y: lerp(b.y, a.y, k) }); me.rot = -dir * 0.05 * (1 - k); });
      if (shield) props.delete(shield);
      p.variant = null;
      // A moment of stillness; the stone cracks, and crumbles away.
      await wait(foe ? 700 : 450, g);
      if (stone) stone.cracked = true;
      pulse(me, 'sideSquash');
      await wait(260, g);
      crumble(mite.x, ground() - 3 * s, s);
      if (stone) { props.delete(stone); stone = null; }
      if (tint && foe.tint === tint) foe.tint = null;
      killMite(mite);
    } finally {
      if (ray) props.delete(ray);
      if (stone) props.delete(stone);
      if (tint && foe.tint === tint) foe.tint = null;
      if (glow) props.delete(glow);
      if (shield) props.delete(shield);
      Object.assign(p, { variant: null, eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
