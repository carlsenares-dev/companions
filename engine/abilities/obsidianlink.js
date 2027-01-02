// Follow a [[wikilink]]: a bracketed source and destination, joined by a thin backlink.
import { wait, animate, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { brackets, edge, colorsOf, node } from './obsidianparts.js';

export default {
  label: 'Follows link',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, s = me.s, from = { x: me.x, y: me.y };
    let to = spotPoint(me, spot);
    if (!to) return;
    const destScale = spotScale(me, spot), H = me.shapes.normal.bh + me.shapes.normal.leg + 2;
    const a = brackets(me, () => from, { w: 17, h: H });
    const b = brackets(me, () => spotPoint(me, spot) || to, { w: 17, h: H, s: destScale });
    const col = colorsOf(me), link = { kind: 'obsidianlink', owner: me, k: 0, dot: -1, alpha: 0.45, draw() {
      const end = spotPoint(me, spot) || to, q0 = { x: from.x, y: from.y - H * s / 2 }, q1 = { x: end.x, y: end.y - H * destScale / 2 };
      edge(q0, q1, col[2], s, link.k, link.alpha);
      if (link.dot >= 0) node({ x: q0.x + (q1.x - q0.x) * link.dot, y: q0.y + (q1.y - q0.y) * link.dot }, col[1], s, 1.4);
    } };
    props.add(link);
    try {
      me.pose.armR = 'up'; me.pose.eyes = 'up';
      await animate(300, g, t => { a.open = t; });
      await animate(420, g, t => { link.k = t; b.open = t; });
      await wait(160, g);
      await animate(220, g, t => { me.alpha = 1 - t; a.alpha = 1 - t; });
      await animate(520, g, t => { link.dot = easeInOut(t); });
      to = spotPoint(me, spot) || to;
      me.x = to.x; me.y = to.y; me.s = destScale;
      setShape(me, 'normal', 'front');
      link.dot = -1;
      await animate(240, g, t => { me.alpha = t; });
      fx.star(me.x + 2 * me.s, me.y - H * me.s, 400);
      await animate(300, g, t => { b.alpha = 1 - t; link.alpha = 0.45 * (1 - t); });
    } finally {
      props.delete(a); props.delete(b); props.delete(link);
      me.alpha = 1; me.pose.armR = 'side'; me.pose.eyes = 'center';
    }
    await wait(120, g);
  },
};
