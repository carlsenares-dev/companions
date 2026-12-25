// A block moving by its six-dot handle: lifted a little, dragged upright to a blue insertion
// line, then snapped into its new place. The whole cube turns together, never its rows.
import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import { handle, box, BLUE } from './notionparts.js';
import * as fx from '../particles.js';

export default {
  label: 'Drags itself by its block handle',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, y0 = me.y;
    let end = spotPoint(me, spot);
    if (!end) return;
    const d = Math.sign(end.x - x0) || 1;
    setShape(me, 'normal', 'front');
    const drag = { kind: 'notionDrag', owner: me, alpha: 0, draw() {
      const ctx = env.ctx, at = spotPoint(me, spot) || end;
      ctx.save(); ctx.globalAlpha *= drag.alpha * 0.4;
      box(ctx, me.x - 8 * me.s, me.y - 17 * me.s, 16 * me.s, 17 * me.s, '#C6DFF2');
      ctx.globalAlpha *= 2;
      box(ctx, at.x - 9 * s, at.y - s, 18 * s, s, BLUE);
      ctx.restore();
    }, drawFront() {
      const ctx = env.ctx;
      ctx.save(); ctx.globalAlpha *= drag.alpha;
      handle(ctx, me.x - 11 * me.s, me.y - 12 * me.s, Math.max(1, Math.round(me.s * 0.7)), BLUE);
      ctx.restore();
    } };
    props.add(drag);
    try {
      me.moving = true; p.armL = 'reach'; p.eyes = d > 0 ? 'right' : 'left';
      await animate(260, g, t => { drag.alpha = t; me.jump = t * 4 * s; });
      await wait(200, g);
      const s1 = spotScale(me, spot);
      await animate(1250, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t);
        me.x = lerp(x0, end.x, k); me.y = lerp(y0, end.y, k);
        me.s = Math.round(lerp(s, s1, k));
        me.jump = (4 + 3 * Math.sin(Math.PI * t)) * me.s;
        me.rot = -d * 0.055 * Math.sin(Math.PI * t);
      });
      await animate(220, g, t => { me.jump = 4 * me.s * (1 - easeInOut(t)); });
      me.rot = 0;
      fx.burst(me.x, me.y, me.s, [BLUE, '#CCD0CD', '#FFFFFF'], 5, 4, 0, 250);
      await animate(220, g, t => { drag.alpha = 1 - t; });
    } finally { props.delete(drag); me.jump = 0; me.rot = 0; p.armL = 'side'; p.eyes = 'center'; }
  },
};
