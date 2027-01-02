// Nothing more satisfying than finishing the last to-do. A pest gets its own checkbox and is
// checked off too. The blow is killMite, so all pests keep their own departure, and duels judge
// the aimed spot at the instant the tick lands.
import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { killMite } from '../pests.js';
import { props } from '../stage.js';
import { panel, checkbox, box, BLUE, GREY } from './notionparts.js';
import { confetti } from './confetti.js';

export default {
  label: 'Checks boxes',
  size: 'medium',
  range: 'far',
  async idle(g) {
    const me = g.me, p = me.pose, page = panel(me); page.open = 0;
    setShape(me, 'normal', 'front');
    try {
      p.eyes = 'up'; await animate(250, g, t => { page.open = t; });
      for (let i = 0; i < 3; i++) {
        p.armR = 'up'; await wait(250, g);
        await animate(220, g, t => { page.checks[i] = t; });
        p.armR = 'side'; await wait(380, g);
      }
      confetti(me.x, (me.bbox?.t ?? me.y - 14 * me.s) - 6 * me.s, me.s, 10, [BLUE, '#D9A552', '#FAFAF7']);
      p.eyes = 'closed'; await wait(650, g);
      await animate(300, g, t => { page.alpha = 1 - t; });
    } finally { props.delete(page); p.armR = 'side'; p.eyes = 'center'; }
  },
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front'); p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 20 * s, 450);
    const x = mite.x, y = mite.y, u = Math.max(1, Math.round(s * 0.65));
    const mark = { kind: 'notionTask', owner: me, tick: 0, line: 0, alpha: 1, drawFront() {
      const ctx = env.ctx;
      ctx.save(); ctx.globalAlpha *= mark.alpha;
      checkbox(ctx, x - 11 * s, y - 5 * u, u, mark.tick);
      box(ctx, x - 4 * s, y + u, 10 * s, u, GREY);
      box(ctx, x - 4 * s, y - (mite.foe ? 5 : 2) * s, 10 * s * mark.line, u, BLUE);
      ctx.restore();
    } };
    props.add(mark);
    try {
      p[dir > 0 ? 'armR' : 'armL'] = 'reach';
      await wait(500, g);
      await animate(320, g, t => { mark.tick = t; });
      killMite(mite);
      await animate(180, g, t => { mark.line = t; });
      await wait(400, g);
      await animate(250, g, t => { mark.alpha = 1 - t; });
    } finally { props.delete(mark); p.armL = p.armR = 'side'; p.eyes = 'center'; }
  },
};
