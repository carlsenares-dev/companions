// It grabs each block's six-dot handle, lifts it, moves it through its neighbours, and drops it.
import { wait, animate, lerp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { panel } from './notionparts.js';

export default {
  label: 'Sorts blocks',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, page = panel(me, 'blocks'); page.open = 0;
    setShape(me, 'normal', 'front');
    try {
      p.eyes = 'up'; p.armL = 'up';
      await animate(220, g, t => { page.open = t; });
      await wait(350, g);
      for (const [a, b] of [[0, 2], [1, 2]]) {
        page.selected = a;
        await wait(260, g);
        const ra = page.rows[a], rb = page.rows[b];
        await animate(650, g, t => { page.rows[a] = lerp(ra, rb, easeInOut(t)); page.rows[b] = lerp(rb, ra, easeInOut(t)); });
        p.armL = 'reach'; await wait(300, g); p.armL = 'up';
      }
      page.selected = -1; await wait(700, g);
      await animate(260, g, t => { page.alpha = 1 - t; });
    } finally { props.delete(page); p.armL = 'side'; p.eyes = 'center'; }
  },
};
