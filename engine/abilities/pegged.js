import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { shortLine } from './clothesline.js';

export default {
  label: 'On the line',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face, steady, rot, rotAround, jump } = me;
    const { pace, eyes, blink, sit, armL, armR } = p;
    const lift = () => Math.min(5, Math.max(0, Math.floor(me.y / me.s - 21)));
    const line = shortLine(me, () => ({
      x: me.x, y: me.y - (me.shape.bh + me.shape.leg + lift()) * me.s, sway: me.rot,
    }));
    try {
      setShape(me, 'normal', 'front');
      me.steady = true;
      me.rotAround = 'top';
      Object.assign(p, { sit: false, pace: 0, eyes: 'up', armL: 'none', armR: 'none' });
      await animate(1650, g, t => {
        line.shown = easeInOut(t);
        me.jump = lerp(jump, lift() * me.s, line.shown);
      });
      await animate(900, g, t => { line.clips = easeInOut(t); });
      p.eyes = 'closed';
      p.blink = false;
      await animate(6100, g, t => {
        me.rot = 0.13 * Math.sin(4 * Math.PI * t) * Math.sin(Math.PI * t);
      });
      p.eyes = 'up';
      await animate(850, g, t => { line.clips = 1 - easeInOut(t); });
      await animate(1550, g, t => {
        const k = easeInOut(t);
        line.shown = 1 - k;
        me.jump = lerp(lift() * me.s, jump, k);
      });
    } finally {
      props.delete(line);
      Object.assign(p, { pace, eyes, blink, sit, armL, armR });
      Object.assign(me, { target, shape, view, face, steady, rot, rotAround, jump });
    }
  },
};
