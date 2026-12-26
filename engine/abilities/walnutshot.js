// The same trick, a good deal faster. The shell goes sideways and the kernel flies straight ahead.
import { wait, animate, lerp, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite, miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { pinned, onSurfaceOf } from './weapons.js';
import { jaw, walnut, load } from './woodenjaw.js';

export default {
  label: 'Walnut cannon',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, quick = !!mite.foe;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(quick ? 180 : 420, g);
    const nut = walnut(me);
    try {
      await Promise.all([
        load(g, nut, quick),
        miteTo(g, mite, onSurfaceOf(mite, me.x + dir * 30 * s, 4 * s), 650),
      ]);
      const aim = pinned(mite, mite.x), height = quick ? Math.min(8 * s, mite.foe.shape.bh * mite.s / 2) : mite.back * mite.s / 2;
      await animate(quick ? 320 : 520, g, t => {
        const q = aim();
        nut.x = lerp(4, dir * (q.x - me.x) / s, t);
        nut.y = lerp(-8, (q.y - height - me.y) / s, t) - 2 * 4 * t * (1 - t);
        me.rot = -dir * 0.22 * Math.sin(Math.PI * t);
      });
      props.delete(nut);
      me.rot = 0;
      p.eyes = 'wide';
      killMite(mite);
      fx.burst(aim().x, aim().y - height, s, ['#FFE285', '#E69838'], 9, 10, 28, 380);
      await wait(quick ? 220 : 520, g);
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
      await wait(180, g);
    } finally {
      props.delete(nut);
      jaw(me, 0);
      me.rot = 0;
      if (isCurrent(g)) { Object.assign(p, { armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
  },
};
