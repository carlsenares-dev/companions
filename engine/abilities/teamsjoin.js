// Leave here, join there: two tiny call tiles. The body stays upright and changes no rows.
import { env, wait, animate } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { CAMERA, PHONE } from './teamsui.js';

function tile(me, at) {
  const prop = { kind: 'teams-join', owner: me, draw(now) {
    const q = at(), s = me.s, ctx = env.ctx, w = 19 * s, h = 23 * s;
    ctx.fillStyle = '#E5E1FA';
    ctx.fillRect(Math.round(q.x - w / 2 + s), Math.round(q.y - h), w - 2 * s, h);
    ctx.fillRect(Math.round(q.x - w / 2), Math.round(q.y - h + s), w, h - 2 * s);
    ctx.fillStyle = '#6254CB';
    ctx.fillRect(Math.round(q.x - w / 2 + s), Math.round(q.y - h + s), w - 2 * s, 3 * s);
    blit(CAMERA, q.x, q.y - h + 2 * s, Math.max(1, Math.round(s * 0.4)), now, null);
    ctx.fillStyle = '#3B9B61';
    ctx.fillRect(Math.round(q.x - 4 * s), Math.round(q.y - 3 * s), 8 * s, 3 * s);
    blit(PHONE, q.x, q.y - 1.5 * s, Math.max(1, Math.round(s * 0.4)), now, null);
  } };
  props.add(prop); return prop;
}

export default {
  label: 'Joins call',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, start = { x: me.x, y: me.y + 4 * me.s };
    let end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    const a = tile(me, () => start), b = tile(me, () => { end = spotPoint(me, spot) || end; return { x: end.x, y: end.y + 4 * me.s }; });
    try {
      me.pose.armR = 'up'; await wait(420, g);
      await animate(300, g, t => { me.alpha = 1 - t; });
      me.alpha = 0; props.delete(a);
      await wait(360, g);
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      await animate(350, g, t => { me.alpha = t; });
      me.alpha = 1; await wait(450, g);
    } finally {
      props.delete(a); props.delete(b); me.alpha = 1; me.pose.armR = 'side';
    }
  },
};
