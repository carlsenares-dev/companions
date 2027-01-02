import { animate, easeInOut, env, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { designOf } from './weapons.js';

export default {
  label: 'Unticks',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, eyes } = p;
    const { shape, target, view, face } = me, before = { ...shape };
    let lift = 0, slide = 0;
    const tick = { kind: 'tick', owner: me, drawFront(now) {
      const { body } = designOf(me), s = me.s;
      const cells = body.art.flatMap((row, r) => [...row].flatMap((ch, c) =>
        ch === 'G' || (ch !== '.' && me.design.body.art[r]?.[c] === 'G')
          ? [[c, r, '@' + ch, inkAt(body, 'front', c, r)]] : []));
      const from = pointOf(me, [0, 0]);
      const x = Math.min(env.W - 13 * s, from.x - s / 2 + slide * s);
      blit(cells, x, from.y - (lift + 0.5) * s, s, now, me.look);
    } };
    try {
      setShape(me, 'normal', 'front');
      await wait(750, g);
      p.variant = 'empty';
      props.add(tick);
      await animate(2100, g, t => {
        lift = Math.round(8 * easeInOut(t));
        slide = Math.round(3 * easeInOut(t));
      });
      p.eyes = 'closed';
      await animate(4700, g, t => { lift = 8 + Math.round(2 * Math.sin(Math.PI * t) ** 2); });
      p.eyes = eyes;
      await animate(2100, g, t => {
        lift = Math.round(8 * (1 - easeInOut(t)));
        slide = Math.round(3 * (1 - easeInOut(t)));
      });
      props.delete(tick);
      p.variant = variant;
      await wait(650, g);
    } finally {
      props.delete(tick);
      Object.assign(p, { variant, eyes });
      Object.assign(me, { shape: before, target, view, face });
    }
  },
};
