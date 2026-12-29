// A quick note: a little sheet is written, [[linked]], then filed away in a violet sparkle.
import { env, wait, animate } from '../core.js';
import { props } from '../stage.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { note, brackets, colorsOf } from './obsidianparts.js';

export default {
  label: 'Writes note',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s;
    setShape(me, 'normal', 'front');
    const k = Math.max(1, Math.round(s * 0.65)), at = () => ({ x: me.x, y: (me.bbox?.t ?? me.y - 17 * s) - 2 * s });
    const paper = { kind: 'obsidiannote', owner: me, typed: 0, alpha: 1, drawFront() {
      const a = at(), ctx = env.ctx, base = ctx.globalAlpha;
      ctx.globalAlpha = base * paper.alpha;
      note(a.x - 6 * k, a.y - 14 * k, k, { typed: paper.typed, color: colorsOf(me)[2] });
      ctx.globalAlpha = base;
    } };
    const frame = brackets(me, () => ({ x: at().x, y: at().y - 2 * k }), { w: 7, h: 4, s: k });
    props.add(paper);
    // The [[link]] ink is on the paper, above its fill in the front layer.
    props.delete(frame); props.add(frame);
    try {
      me.pose.eyes = 'up';
      await animate(1600, g, t => { paper.typed = t; me.pose.armR = Math.floor(t * 15) % 2 ? 'up' : 'side'; });
      me.pose.armR = 'up';
      await animate(300, g, t => { frame.open = t; });
      const a = at(); fx.star(a.x + 3 * k, a.y - 2 * k, 400);
      await wait(750, g);
      await animate(300, g, t => { paper.alpha = 1 - t; frame.alpha = 1 - t; });
    } finally {
      props.delete(paper); props.delete(frame);
      me.pose.armR = 'side'; me.pose.eyes = 'center';
    }
  },
};
