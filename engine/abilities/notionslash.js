// Its slash opens the menu; it browses the block icons and inserts a page with a little star.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { popIn } from './badge.js';
import { panel } from './notionparts.js';
import * as fx from '../particles.js';

export default {
  label: 'Opens menu',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    setShape(me, 'normal', 'front');
    const menu = panel(me, 'slash'); menu.open = 0;
    try {
      p.armR = 'reach'; p.eyes = 'up';
      await animate(240, g, t => { menu.open = Math.min(1, popIn(t)); });
      for (let i = 0; i < 3; i++) { menu.selected = i; await wait(440, g); }
      p.armR = 'up'; await wait(220, g);
      menu.mode = 'todo';
      fx.star(me.x, (me.bbox?.t ?? me.y - 14 * me.s) - 4 * me.s, 450);
      await wait(500, g);
      await animate(300, g, t => { menu.alpha = 1 - t; });
    } finally { props.delete(menu); p.armR = 'side'; p.eyes = 'center'; }
    await wait(200, g);
  },
};
