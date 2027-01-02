// A letter typed on a small page, folded into an envelope, then put away.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { LETTER } from './letters.js';
import { pageProp, openPage, closePage, typePage } from './wordpage.js';

export default {
  label: 'Types letter',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me); setShape(me, 'normal', 'front');
    if (!me.anchor) return;
    const page = pageProp(me);
    let envelope = null;
    try {
      const q = page.point();
      me.pose.eyes = q.x > me.x ? 'right' : 'left';
      await openPage(g, page);
      await typePage(g, page);
      await wait(500, g);
      await closePage(g, page);
      envelope = { kind: 'wordLetter', owner: me, x: q.x + 10 * page.u, y: q.y + 13 * page.u, alpha: 1,
        drawFront(now) { blit(LETTER.sealed, envelope.x, envelope.y, page.u, now, null); } };
      props.add(envelope);
      fx.heart(envelope.x, envelope.y - 3 * me.s, me.s);
      await happyHop(g, 1);
      await animate(450, g, t => { envelope.y = q.y + (13 + 10 * t) * page.u; });
      await wait(200, g);
    } finally {
      props.delete(page); if (envelope) props.delete(envelope);
      me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'center';
    }
  },
};
