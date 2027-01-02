// Steam's unmistakable green sale cards: the discount gets bigger as it looks more delighted.
import { wait, animate } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { clientCard } from './steamparts.js';
import { popIn } from './badge.js';

export default {
  label: 'Finds sale',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me); setShape(me, 'normal', 'front');
    p.armR = 'up'; p.eyes = 'right';
    const tag = clientCard(me, { icon: null, text: '-50%', color: '#4C6B22', ink: '#BEF264',
      at: () => { const q = handPoint(me, 'R'); return { x: q.x + 2 * me.s, y: q.y - 2 * me.s }; } });
    try {
      await animate(220, g, t => { tag.k = popIn(t); }); tag.k = 1;
      await wait(650, g);
      tag.text = '-75%'; await wait(750, g);
      tag.text = '-90%'; p.eyes = 'wide';
      await happyHop(g, 1);
      await wait(1000, g);
      await animate(220, g, t => { tag.k = 1 - t; });
    } finally {
      props.delete(tag); Object.assign(p, { armR: 'side', eyes: 'center' });
    }
  },
};
