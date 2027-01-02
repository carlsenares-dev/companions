// A tiny formatting demo: a page's A becomes bold, tilts as a whole, then is underlined.
import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawPill, unitOf } from './badge.js';
import { pageProp, openPage, closePage, ALL, BLUE } from './wordpage.js';

export default {
  label: 'Bold and italic',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s;
    standHere(me); setShape(me, 'normal', 'front');
    if (!me.anchor) return;
    const page = pageProp(me, { greet: false }); page.typed = ALL; page.format = 'A';
    const bar = { kind: 'wordFormat', owner: me, on: -1, alpha: 0, drawFront() {
      const ctx = env.ctx, q = page.point(), u = unitOf(s);
      ctx.save(); ctx.globalAlpha *= bar.alpha;
      ['B', 'I', 'U'].forEach((ch, i) => drawPill(ctx, { x: q.x + (3 + i * 8) * u, y: q.y - u,
        u, color: i <= bar.on ? BLUE : '#FFFFFF', edge: '#BACCE5', ink: i <= bar.on ? '#FFFFFF' : BLUE, text: ch }));
      ctx.restore();
    } };
    props.add(bar);
    try {
      me.pose.eyes = page.point().x > me.x ? 'right' : 'left';
      await openPage(g, page);
      await animate(180, g, t => { bar.alpha = t; });
      for (let i = 0; i < 3; i++) {
        me.pose.armR = 'up'; await wait(200, g);
        bar.on = i; page.format = ['B', 'BI', 'BIU'][i];
        me.pose.armR = 'side'; await wait(650, g);
      }
      await wait(500, g);
      await animate(180, g, t => { bar.alpha = 1 - t; });
      await closePage(g, page);
    } finally { props.delete(page); props.delete(bar); me.pose.armR = 'side'; me.pose.eyes = 'center'; }
  },
};
