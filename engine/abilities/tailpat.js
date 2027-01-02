import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { strike } from './catposes.js';
import { homeOf, tailHand } from './tailhand.js';
import { crown } from './ontop.js';

export default {
  label: 'Tail pats',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, margin = 14 * me.s;
    const dir = me.x < margin ? -1 : env.W - me.x < margin ? 1 : me.face || 1;
    const { variant, legs, sit, eyes, blink } = p;
    const shape = { ...me.shape }, { target, view, face } = me;
    let hand;
    try {
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      await wait(850, g);
      if (!me.anchor) return;
      p.eyes = 'closed';
      p.blink = false;
      strike(me, 'nap', dir);
      hand = tailHand(me, { front: true, carryInk: true });
      const move = (reach, pat) => {
        const s = me.s, start = homeOf(me), top = crown(me);
        const x = top?.x ?? me.x + dir * 4 * s, y = top?.y ?? me.y - 10 * s;
        hand.x = me.x + Math.round((lerp(start.x, x, reach) - me.x) / s) * s;
        hand.y = me.y + Math.round((lerp(start.y, y - (5 - pat) * s, reach) - me.y) / s) * s;
        hand.rot = dir * Math.PI * reach;
      };
      move(0, 0);
      await wait(650, g);
      await animate(1650, g, t => move(easeInOut(t), 0));
      for (let i = 0; i < 3; i++) {
        await animate(1500, g, t => move(1, 2 * Math.sin(Math.PI * t) ** 2));
      }
      await wait(550, g);
      await animate(1450, g, t => move(1 - easeInOut(t), 0));
      Object.assign(p, { variant, legs });
      setShape(me, 'side', 'side', dir);
      hand.end();
      hand = null;
      await wait(650, g);
    } finally {
      hand?.end();
      Object.assign(p, { variant, legs, sit, eyes, blink });
      Object.assign(me, { shape, target, view, face });
    }
  },
};
