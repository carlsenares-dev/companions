import { env, animate, easeInOut, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { cellOrigin, cellsProp } from './bitcells.js';

function drawHalf(px, x, y, s, now, look, { pivot, floor, angle }) {
  const ctx = env.ctx;
  ctx.save();
  ctx.translate(Math.round(pivot), Math.round(floor));
  ctx.rotate(angle);
  blit(px, x - pivot, y - floor, s, now, look);
  ctx.restore();
}

export default {
  label: 'Back to back',
  size: 'small',
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!me.anchor) return;
    const { target, veil } = me;
    const { eyes } = me.pose;
    let fold = 0, breath = 0, sleepy = false, cells;
    try {
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'down';
      await wait(800, g);
      if (!me.anchor) return;
      // The hat stays over the hinge.
      me.veil = rig => [{ px: rig.px.filter(([, r]) => r < -me.shapes.normal.bh) }];
      cells = cellsProp(me, bit => {
        const col = (7 - bit) % 4, side = col < 2 ? -1 : 1, s = me.s;
        const { x, y } = cellOrigin(me, bit);
        const narrow = Math.min(me.x, env.W - me.x) < 12 * s;
        const angle = (narrow ? 0.1 : 0.2) * fold + 0.035 * breath;
        const apart = Math.round((narrow ? 1 : 2) * fold) * side * s;
        const outer = bit === 7 || bit === 4;
        return { x: x + apart, y, s, eyes: outer ? sleepy ? 'shut' : 'open' : 'none',
          pivot: me.x + s + apart, floor: me.y, angle: -side * angle };
      }, drawHalf);
      await animate(1650, g, t => { fold = easeInOut(t); });
      sleepy = true;
      await animate(5300, g, t => { breath = Math.sin(Math.PI * t) * Math.sin(4 * Math.PI * t); });
      sleepy = false;
      await animate(1450, g, t => { fold = 1 - easeInOut(t); });
    } finally {
      if (cells) props.delete(cells);
      me.veil = veil;
      me.pose.eyes = eyes;
      me.target = target;
      snapShape(me);
    }
  },
};
