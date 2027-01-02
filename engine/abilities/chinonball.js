import { env, animate, easeInOut, lerp, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { ballProp } from './fetchball.js';
import { strike } from './catposes.js';
import { endsOf, screenShift } from './endsof.js';
import { footing } from './footing.js';

export default {
  label: 'Ball pillow',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { variant, legs, eyes, tail } = p;
    const foot = footing(me), edge = endsOf(me), s = me.s;
    const left = (me.x - (edge?.x1 ?? 0)) / s, right = ((edge?.x2 ?? env.W) - me.x) / s;
    const face = left < 10 && right >= 10 ? 1 : right < 10 && left >= 10 ? -1 : me.face;
    const shift = screenShift(me, 12, 3);
    const snug = Math.max(left, right) < 10;
    let ball;
    try {
      if (shift) await animate(650, g, t => foot.by(Math.round(shift * easeInOut(t)) * s));
      setShape(me, 'side', 'side', face);
      await wait(550, g);
      if (!me.anchor) return;
      ball = ballProp(me, false);
      ball.draw = ball.drawFront;
      delete ball.drawFront;
      const put = (x, y) => {
        ball.x = me.x + Math.round(x) * me.face * me.s;
        ball.y = me.y - Math.round(y) * me.s;
      };
      ball.alpha = 0;
      const pillow = snug ? 7 : 8;
      await animate(750, g, t => {
        ball.alpha = t;
        put(lerp(7, pillow, t), lerp(3, 2, easeInOut(t)));
      });
      strike(me, 'bow', face);
      await animate(850, g, t => put(pillow, lerp(2, 0, easeInOut(t))));
      strike(me, 'rest', face);
      p.eyes = 'sleep';
      await animate(5100, g, t => {
        put(pillow, 0);
        ball.spin = -0.16 * face * Math.sin(2 * Math.PI * t);
        p.tail = 0.19 * Math.sin(4 * Math.PI * t);
        p.eyes = t > 0.72 ? 'down' : 'sleep';
      });
      strike(me, 'bow', face);
      await animate(950, g, t => {
        put(pillow, lerp(0, 2, easeInOut(t)));
        ball.alpha = 1 - t;
      });
      Object.assign(p, { variant, legs, eyes, tail });
      me.target = target;
      await animate(850, g, t => { if (shift) foot.by(Math.round(shift * (1 - easeInOut(t))) * s); });
    } finally {
      if (ball) props.delete(ball);
      foot.restore();
      Object.assign(p, { variant, legs, eyes, tail });
      me.target = target;
      snapShape(me);
    }
  },
};
