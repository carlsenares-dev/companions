// A little tip of the paw summons a coin big enough to roll over a pest.
import { animate, clamp, easeInOut, easeOut, lerp, wait } from '../core.js';
import { props } from '../stage.js';
import { killMite } from '../pests.js';
import { groundOf } from './weapons.js';
import { glints, ting } from './gilded.js';
import { beckon, coin, curl, paw, pawTip } from './kobanbeckon.js';

export default {
  label: 'Rolling coin',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, token = coin(me);
    try {
      await beckon(g);
      const tip = pawTip(me), dir = Math.sign(mite.x - me.x) || 1;
      const origin = { x: me.x + dir * 8 * s, y: me.y - 7 * s };
      await animate(330, g, t => {
        token.x = lerp(tip.x, origin.x, easeOut(t));
        token.y = lerp(tip.y, origin.y, t) - 3 * s * Math.sin(Math.PI * t);
        token.alpha = Math.min(1, t * 5);
        token.size = lerp(0.42, 2.45, easeOut(t));
        token.turn = Math.PI * 2 * t;
      });
      glints(token.x, token.y - 6 * s, s, 3, 1);
      const roll = mite.foe ? 420 : clamp(Math.abs(mite.x - origin.x) / s * 18, 470, 860);
      token.turn = 0;
      await animate(roll, g, t => {
        token.x = lerp(origin.x, mite.x, easeInOut(t));
        token.y = lerp(origin.y, groundOf(mite) - 7 * s, easeInOut(t));
        token.roll = (token.x - origin.x) / (7 * s);
      });
      ting(token.x, token.y, s);
      if (mite.foe) mite.hit = 1;
      else if (mite.alive) killMite(mite);
      const { x, y } = token;
      const spun = token.roll;
      await animate(460, g, t => {
        token.x = x + dir * 8 * s * easeOut(t);
        token.y = y + 4 * s * t - 3 * s * Math.sin(Math.PI * t);
        token.size = lerp(2.45, 0.4, t);
        token.alpha = 1 - t;
        token.roll = spun + dir * 2 * t;
        paw(me, curl(0.35 * Math.sin(Math.PI * t)));
      });
      await wait(180, g);
    } finally {
      paw(me);
      props.delete(token);
    }
  },
};
