// Don Quixote tries out his helmet. He puts it on the ground and strikes it with all his might: tonk. A dent. Hm. He pushes that out again,
// puts it back and lifts the lance for the second blow. And looks at the helmet. And at you. Well. Once is enough, it is an excellent
// helmet. (It went like that in the book, too.)

import { animate, clamp, easeInOut, easeOut, isCurrent, lerp, wait } from '../core.js';
import { setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { BARE, DOWN, basinProp, couch, hasBasin, roomAlong, shoulder } from './quixoteparts.js';

const AWAY = 12, HEAD = 14.5, CHEST = 6;         // where it lies, how high its rim is on his head and in his hand (his pixels)
const GOLD = ['#FFE79A', '#FFFBE6', '#F0B030'];

export default {
  label: 'Tests his helmet',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, wears = hasBasin(me);
    standHere(me);
    // Where there is more room for it.
    const right = roomAlong(me, 1, AWAY + 7), left = roomAlong(me, -1, AWAY + 7), dir = right >= Math.min(AWAY + 3, left) ? 1 : -1;
    const away = clamp(Math.max(right, left), 5, AWAY), look = dir > 0 ? 'right' : 'left';
    const lies = { x: dir * away, y: -1 }, held = { x: 0, y: -CHEST }, home = wears ? { x: 0, y: -HEAD } : { x: 0, y: -CHEST };
    const helmet = basinProp(me);
    helmet.hidden = true;
    // From one place to another in an arc.
    const put = (q, lift = 0) => { helmet.x = q.x; helmet.y = q.y - lift; };
    const goes = (ms, a, b, lift) => animate(ms, g, t => { const k = easeInOut(t); put({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }, lift * Math.sin(Math.PI * k)); });
    try {
      // Off with it. (With another hat on he has it behind his back.)
      setShape(me, 'normal', 'front');
      p.armL = wears ? 'up' : 'side';
      await wait(260, g);
      Object.assign(helmet, { hidden: false, behind: !wears });
      if (wears) p.variant = BARE;
      put(home);
      p.eyes = look;
      await goes(460, home, lies, wears ? 3 : 7);
      helmet.behind = false;
      p.armL = 'side';
      await wait(260, g);
      // And tonk.
      setShape(me, 'side', 'side', dir);
      await animate(520, g, t => { couch(me, lerp(0.9, -0.35, easeInOut(t)), 0.9 * t); me.rot = -dir * 0.1 * t; });
      await wait(240, g);
      await animate(150, g, t => { couch(me, lerp(-0.35, DOWN - 0.03, t * t), 0.9); me.rot = dir * lerp(-0.1, 0.1, t); });
      helmet.dented = true;
      fx.star(me.x + lies.x * s, me.y - 4 * s, 460);
      fx.burst(me.x + lies.x * s, me.y - 3 * s, s, GOLD, 8, 10, 26, 420);
      p.eyes = 'wide';
      // It rings, and so does he.
      await animate(760, g, t => {
        const ring = (1 - t) * Math.sin(t * 34);
        helmet.angle = 0.16 * ring; put(lies, 6 * Math.abs(Math.sin(helmet.angle))); me.rot = dir * 0.1 * (1 - t) + 0.03 * ring;
        couch(me, DOWN - 0.03 - 0.5 * easeOut(Math.min(1, t * 2)) * Math.max(0, 1 - t * 0.6), 0.9);
      });
      helmet.angle = 0; put(lies); me.rot = 0;
      await wait(200, g);
      // A dent. Nobody saw that. Pop.
      shoulder(me);
      setShape(me, 'normal', 'front');
      p.eyes = look; p.armL = 'hold';
      await goes(420, lies, held, 5);
      p.eyes = 'down'; p.armL = 'side';
      await wait(520, g);
      await animate(220, g, t => { put(held, -0.8 * Math.sin(Math.PI * t)); });
      helmet.dented = false;
      fx.burst(me.x, me.y - (CHEST + 2) * s, s, GOLD, 5, 7, 20, 360);
      await wait(360, g);
      p.eyes = look;
      await goes(400, held, lies, 5);
      // Now for the second blow. Really?
      setShape(me, 'side', 'side', dir);
      await animate(620, g, t => { couch(me, lerp(0.9, -0.35, easeInOut(t)), 0.9 * t); me.rot = -dir * 0.1 * t; });
      await wait(420, g);
      p.eyes = 'center';
      await wait(620, g);
      p.eyes = look;
      await wait(480, g);
      await animate(620, g, t => { couch(me, lerp(-0.35, 0.3, easeInOut(t)), 0.9 * (1 - t)); me.rot = -dir * 0.1 * (1 - t); });
      me.rot = 0;
      shoulder(me);
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // An excellent helmet. On with it.
      p.armL = 'hold';
      if (!wears) helmet.behind = true;
      await goes(460, lies, home, wears ? 4 : 7);
      helmet.hidden = true;
      p.variant = null; p.armL = wears ? 'up' : 'side'; p.eyes = 'closed';
      await wait(420, g);
      if (wears) fx.star(me.x + 3 * s, me.y - (HEAD + 2) * s, 420);
      p.armL = 'side';
      await wait(360, g);
      p.eyes = 'center';
      await wait(160, g);
    } finally {
      props.delete(helmet);
      shoulder(me);
      p.variant = null; p.armL = 'side';
      if (isCurrent(g)) { me.rot = 0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
    }
  },
};
