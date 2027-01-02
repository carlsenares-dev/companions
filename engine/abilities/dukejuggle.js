// Three glossy balls, like the Juggler artwork. Each follows a proper toss between rigid arms.
import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { arc } from './pebble.js';
import * as fx from '../particles.js';

const BALLS = [['#EF3340', '#FFAAA6', '#B91B32'], ['#448FCA', '#A9E3FF', '#286298'], ['#F3C345', '#FFF3AD', '#BE8A28']]
  .map(([B, H, b]) => sprite('.BB.\nBHBB\nBBBB\n.bb.', { B, H, b }, -2, -4));

export default {
  label: 'Juggles',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me); setShape(me, 'normal', 'front');
    const hand = dir => ({ x: me.x + dir * 9 * s, y: me.y - 7 * s });
    const balls = BALLS.map((art, i) => ({ art, ...hand(i % 2 ? -1 : 1), on: true }));
    const scene = { kind: 'dukeJuggling', owner: me, drawFront(now) {
      for (const o of balls) if (o.on) blit(o.art, o.x, o.y, s, now, null);
    } };
    props.add(scene);
    Object.assign(p, { armL: 1.25, armR: 1.25 });
    try {
      await wait(350, g);
      // A three-ball cascade: successive balls leave opposite hands, staggered in time.
      const tosses = balls.map(async (o, i) => {
        await wait(i * 240, g);
        for (let k = 0; k < 5; k++) {
          const dir = (i + k) % 2 ? -1 : 1;
          await arc(g, o, () => hand(dir), () => hand(-dir), 720, 18 + i);
        }
        o.on = false;
        fx.star(o.x, o.y - 2 * s, 300);
      });
      for (const task of tosses) task.catch(() => {});
      await Promise.all(tosses);
      await animate(420, g, t => { me.rot = Math.sin(t * Math.PI) * 0.13; });
    } finally {
      props.delete(scene); me.rot = 0;
      p.armL = p.armR = 'side';
    }
  }
};
