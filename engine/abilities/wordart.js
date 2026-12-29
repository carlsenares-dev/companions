// WordArt's familiar rainbow arch: each glyph turns as one piece along the arc.
import { env, wait, animate, readable } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { spoken } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';

const BANDS = ['#EC5671', '#E98A34', '#D6B528', '#43AD77', '#388ED6', '#7168D7', '#A45BCD'];
export default {
  label: 'WordArt',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, chars = [...spoken('Hello!').toUpperCase()];
    standHere(me); setShape(me, 'normal', 'front');
    const art = { kind: 'wordArt', owner: me, typed: 0, arc: 0, alpha: 1, drawFront() {
      const ctx = env.ctx, r = readable(s), u = Math.max(1, Math.round(r * 0.5));
      const widths = chars.map(ch => textWidth(ch) + 1), total = widths.reduce((a, b) => a + b, 0);
      let x = -total / 2;
      ctx.save(); ctx.globalAlpha *= art.alpha;
      chars.forEach((ch, i) => {
        const w = widths[i], pos = (x + w / 2) / Math.max(1, total / 2);
        if (i < art.typed) {
          ctx.save();
          ctx.translate(Math.round(me.x + (x + w / 2) * u), Math.round(me.y - (15 + (1 - pos * pos) * 6 * art.arc) * s - 2.5 * (r - s)));
          ctx.rotate(pos * 0.45 * art.arc);
          drawText(ctx, ch, -(w - 1) / 2 * u + u, u, u, '#C3AFC6');
          drawText(ctx, ch, -(w - 1) / 2 * u, 0, u, BANDS[i % BANDS.length]);
          ctx.restore();
        }
        x += w;
      });
      ctx.restore();
    } };
    props.add(art);
    try {
      me.pose.eyes = 'up'; me.pose.armR = 'up';
      await animate(1000, g, t => { art.typed = Math.ceil(t * chars.length); });
      me.pose.armL = 'up';
      await animate(650, g, t => { art.arc = t; });
      for (let i = 0; i < 3; i++) { fx.star(me.x + (i - 1) * 8 * s, me.y - (i === 1 ? 24 : 19) * s, 400); await wait(220, g); }
      await happyHop(g, 1);
      await wait(700, g);
      await animate(400, g, t => { art.alpha = 1 - t; });
    } finally { props.delete(art); me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'center'; }
  },
};
