import { animate, easeInOut, env, wait } from '../core.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';
import { show } from './tailnap.js';

const BRANCH = sprite(`
...............ll.
.MMMMMMMMMMMMMMMLL
dMLLLMMMMMLLMMMLd.
.dMMMMMdMMMMMMMMd.
..dddddddddddddd..
......dd..........
`, { L: '#BE8D58', M: '#93633C', d: '#5E4739', l: '#77A355' }, -9, -6);

export default {
  label: 'Branch flop',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, before = { ...p };
    const { shape, target, view, face, jump } = me;
    let grown = 0, sway = 0;
    const branch = { kind: 'branch', owner: me, draw(now) {
      const s = me.s, x = Math.max(9 * s, Math.min(env.W - 9 * s, me.x));
      const rows = BRANCH.filter(([c, r]) => Math.abs(c) < grown && r + 6 >= Math.round((1 - grown / 10) * 4));
      blit(rows, x, me.y - sway * s, s, now, null);
    } };
    props.add(branch);
    try {
      await wait(550, g);
      await animate(1950, g, t => {
        grown = 10 * easeInOut(t);
        const low = Math.round(2 * t);
        me.shape = { ...shape, bh: shape.bh - low };
        me.target = { ...target, ...me.shape };
      });
      show(me, 'drape');
      me.jump = 0;
      await animate(5300, g, t => {
        const lift = Math.round(Math.sin(2 * Math.PI * t) ** 2);
        sway = lift;
        me.jump = lift * me.s;
      });
      await wait(750, g);
      Object.assign(p, before);
      Object.assign(me, { shape, target, view, face });
      await animate(1650, g, t => { grown = 10 * (1 - easeInOut(t)); });
    } finally {
      props.delete(branch);
      Object.assign(p, before);
      Object.assign(me, { shape, target, view, face, jump });
    }
  },
};
