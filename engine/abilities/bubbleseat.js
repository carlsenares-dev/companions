import { animate, easeInOut, env, wait } from '../core.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';

const COLORS = { L: '#A8DCFF', M: '#6EAEF5', D: '#313F94' };
const SEAT = sprite(`
..LLL..........LLL..
.LLLLLLLLLLLLLLLLLL.
LLLLLLLLLLLLLLLLLLLL
LLLLLDDLLDDLLDDLLLLL
LLLLLDDLLDDLLDDLLLLL
.MLLLLLLLLLLLLLLLLM.
..MMMMMMMMMMMMMMMM..
....MMMM............
...MMM..............
..MM................
`, COLORS, -10, -10);

export default {
  label: 'Bubble seat',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, legs } = p, { jump } = me;
    let show = 0, settle = 0;
    const seat = { kind: 'cushion', owner: me, drawFront(now) {
      const s = me.s, x = Math.max(s * 10, Math.min(env.W - s * 10, me.x));
      const height = Math.round(10 * show);
      const rise = 10 - height;
      blit(SEAT.filter(([, r]) => r < -rise), x, me.y + rise * s, s, now, null);
    } };
    props.add(seat);
    try {
      await wait(500, g);
      await animate(1650, g, t => {
        show = easeInOut(t);
        me.jump = Math.round(9 * show) * me.s;
      });
      p.legs = 'none';
      await animate(4700, g, t => {
        settle = Math.sin(Math.PI * Math.min(1, t * 1.3) / 2);
        me.jump = Math.round(9 - 2 * settle) * me.s;
        if (t > 0.3) p.eyes = 'closed';
      });
      await wait(1000, g);
      p.eyes = eyes;
      await animate(1750, g, t => {
        const k = easeInOut(t);
        show = 1 - k;
        me.jump = Math.round(7 * show) * me.s;
        if (t > 0.5) p.legs = legs;
      });
    } finally {
      props.delete(seat);
      me.jump = jump;
      Object.assign(p, { eyes, legs });
    }
  },
};
