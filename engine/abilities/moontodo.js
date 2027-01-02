import { animate, clamp, easeInOut, env, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { box, checkbox, INK, PAPER } from './notionparts.js';

const MOON = sprite(`
..MMM..
.MMM...
MMM....
MMM....
mMM...M
.mMMMMm
..mmmm.
`, { M: '#FFCF28', m: '#DF9413' });

export default {
  label: 'Moon to-do',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, armR } = p, { target } = me;
    let open = 0, ink = 0, tick = 0;
    const card = { kind: 'moonToDo', owner: me, alpha: 0, drawFront(now) {
      const { ctx } = env, s = me.s, wide = Math.round(17 * open), tall = Math.round(9 * open);
      if (!wide || !tall) return;
      const x = Math.round(clamp(me.x - 8 * s, 0, Math.max(0, env.W - 17 * s)));
      const top = me.bbox?.t ?? me.y - 14 * s;
      const y = top >= 10 * s ? top - 10 * s : Math.min(me.y - 10 * s, pointOf(me, [5, 5]).y);
      box(ctx, x + s, y + s, (wide - 1) * s, tall * s, '#A2A9A7');
      box(ctx, x, y, wide * s, tall * s, PAPER);
      if (wide < 17 || tall < 9) return;
      checkbox(ctx, x + s, y + s, s, tick, 7, INK);
      blit(MOON.slice(0, Math.round(ink * MOON.length)), x + 9 * s, y + s, s, now, null);
    } };
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      p.armR = 2.5;
      props.add(card);
      await animate(1250, g, t => { open = easeInOut(t); card.alpha = t; });
      await animate(1500, g, t => { ink = t; p.armR = 2.5 + 0.35 * Math.sin(Math.PI * t); });
      p.eyes = 'closed';
      p.armR = 'side';
      await wait(3400, g);
      p.eyes = 'up';
      await animate(1200, g, t => { tick = 0.99 * easeInOut(t); p.armR = 2.8 * easeInOut(t); });
      p.armR = 'side';
      await wait(900, g);
      await animate(1500, g, t => { open = 1 - easeInOut(t); card.alpha = 1 - t; });
      await wait(550, g);
    } finally {
      props.delete(card);
      Object.assign(p, { sit, eyes, armR });
      me.target = target;
    }
  },
};
