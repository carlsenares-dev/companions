// Unlink a pest: select its node in [[brackets]], send a pulse, and snap the connection.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { brackets, edge, node, colorsOf } from './obsidianparts.js';

export default {
  label: 'Unlinks pests',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    const arm = dir > 0 ? 'armR' : 'armL';
    me.pose[arm] = 'reach'; me.pose.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, g);
    const aimed = { x: mite.x, y: mite.y }, from = { x: me.x + dir * 6 * s, y: me.y - 8 * s };
    const foe = mite.foe, h = foe ? foe.shapes.normal.bh + foe.shapes.normal.leg + 2 : 8;
    const w = foe ? foe.shapes.normal.bw + 4 : 9;
    // A duel's stand-in is on the near side of its middle, rather than at its feet.
    const frameAt = foe ? {
      x: aimed.x + dir * Math.max(0, foe.shape.bw / 2 - 2) * mite.s,
      y: aimed.y + Math.max(0, (foe.shape.bh + foe.shape.leg) / 2 - 2) * mite.s
    } : aimed;
    const frame = brackets(me, () => frameAt, { w, h, s: mite.s });
    const to = { x: frameAt.x, y: frameAt.y - h * mite.s / 2 }, col = colorsOf(me);
    const link = { kind: 'obsidianunlink', owner: me, k: 0, dot: -1, alpha: 0.6, drawFront() {
      edge(from, to, col[2], s, link.k, link.alpha);
      if (link.dot >= 0) node({ x: from.x + (to.x - from.x) * link.dot, y: from.y + (to.y - from.y) * link.dot }, col[0], s, 1.5);
    } };
    props.add(link);
    try {
      await animate(380, g, t => { frame.open = t; link.k = t; });
      await wait(160, g);
      await animate(340, g, t => { link.dot = t; });
      fx.burst(to.x, to.y, s, col, 10, 7, 0, 450);
      killMite(mite);
      link.dot = -1;
      await animate(300, g, t => { link.alpha = 0.6 * (1 - t); frame.alpha = 1 - t; });
    } finally {
      props.delete(frame); props.delete(link);
      me.pose[arm] = 'side'; me.pose.eyes = 'center';
    }
    await wait(180, g);
  },
};
