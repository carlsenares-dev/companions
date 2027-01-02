import { animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { above } from './teamsui.js';

export default {
  label: 'Quiet chat',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes } = p, { target } = me;
    let inward = 0, progress = 0, speaker = 0;
    const chat = { kind: 'quietchat', owner: me, alpha: 0, drawFront(now) {
      const s = me.s, color = me.look.color('@D', 0, 0, now), shade = me.look.color('@l', 0, 0, now);
      for (const [col, row, dir] of [[5, 1, 1], [11, 2, -1]]) {
        const { x, y } = pointOf(me, [col + dir * Math.round(inward), row]);
        blit([[0, 0, color], [-dir, 0, shade]], x - s / 2, y - s / 2, s, now, null);
      }
    } };
    const dots = { kind: 'chatdots', owner: me, alpha: 0, drawFront(now) {
      const s = me.s, q = above(me, 3), where = pointOf(me, [8, 0]);
      const from = speaker === 0 ? -3 : 3;
      const x = where.x + Math.round(lerp(from, -from, progress)) * s;
      const y = Math.max(0, q.y - Math.round(2 * Math.sin(Math.PI * progress)) * s);
      const light = me.look.color(speaker === 0 ? '@H' : '@Q', 0, 0, now);
      const dark = me.look.color(speaker === 0 ? '@l' : '@q', 0, 0, now);
      blit([[0, 0, light], [1, 0, light], [0, 1, dark], [1, 1, dark]], x - s, y, s, now, null);
    } };
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      p.eyes = 'up';
      props.add(chat);
      props.add(dots);
      await animate(1400, g, t => { inward = easeInOut(t); chat.alpha = t; });
      for (const [who, ms] of [[0, 1750], [1, 1750], [0, 1700], [1, 1500]]) {
        speaker = who;
        await animate(ms, g, t => {
          progress = easeInOut(t);
          const opacity = clamp(Math.min(t * 2.45, (1 - t) * 2.45), 0, 1);
          dots.alpha = easeInOut(opacity);
        });
        await wait(230, g);
      }
      p.eyes = 'closed';
      await animate(1400, g, t => { inward = 1 - easeInOut(t); chat.alpha = 1 - t; });
      await wait(550, g);
    } finally {
      props.delete(chat);
      props.delete(dots);
      Object.assign(p, { sit, eyes });
      me.target = target;
    }
  },
};
