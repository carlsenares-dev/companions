// Open artwork's surfer Duke, on a little wooden board over a road of water.
import { wait, animate, clamp, lerp } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { ride } from './waterway.js';
import { boardProp } from './dukeprops.js';
import { splash } from './water.js';

const HIGH = 3;                                   // how high the board is
const WATER = ['#C8F4FA', '#72D8E8', '#3CA4C3', '#256E99'];

export default {
  label: 'Surfs',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    Object.assign(p, { armL: -0.65, armR: 1.1, legs: 'spread' });
    // The board lies on the ground, and he hops onto it and down again.
    const offset = { x: 0, y: -HIGH }, board = boardProp(me, offset);
    const stand = (on, t) => { me.jump = (HIGH * on + 2 * Math.sin(Math.PI * t)) * me.s; offset.y = me.jump / me.s - HIGH; board.alpha = Math.min(1, on * 3); };
    me.moving = true;
    try {
      await animate(240, g, t => stand(t, t));
      const ms = clamp(Math.hypot(end.x - me.x, end.y - me.y) / (44 * s0), 1.2, 3.4) * 1000;
      await ride(g, spot, WATER, { ms, w: 3, on(q, t) {
        me.x = q.x; me.y = q.y;
        me.s = Math.round(lerp(s0, s1, t));
        stand(1, 0);
        me.rot = dir * Math.sin(t * Math.PI * 4) * 0.09;
        me.bob = 0;
      } });
      const there = spotPoint(me, spot);
      if (there) { me.x = there.x; me.y = there.y; }
      me.rot = 0;
      splash(me, me.x, me.y, WATER, 0.6);
      await animate(220, g, t => stand(1 - t, t));
    } finally {
      props.delete(board);
      me.rot = 0; me.jump = 0; me.bob = 0;
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  }
};
