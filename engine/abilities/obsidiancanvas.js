// Obsidian Canvas: three coloured note cards slide into place, linked by little arrows.
import { env, wait, animate, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { colorsOf, edge } from './obsidianparts.js';

const CARDS = [[-10, -9, '#E6D6FC'], [1, -13, '#D4E7F0'], [5, -3, '#F4DEBD']];
export default {
  label: 'Sorts cards',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, k = Math.max(1, Math.round(s * 0.65)), col = colorsOf(me);
    setShape(me, 'normal', 'front');
    const canvas = { kind: 'obsidiancanvas', owner: me, spread: 0, link: 0, alpha: 1, drawFront() {
      const ctx = env.ctx, base = ctx.globalAlpha, y = (me.bbox?.t ?? me.y - 17 * s) - 3 * s;
      const cards = CARDS.map(([x, yy, color]) => ({ x: me.x + x * k * canvas.spread, y: y + yy * k * canvas.spread, color }));
      ctx.globalAlpha = base * canvas.alpha;
      for (const [a, b] of [[0, 1], [1, 2]]) {
        const from = { x: cards[a].x + 4 * k, y: cards[a].y + 3 * k }, to = { x: cards[b].x, y: cards[b].y + 2 * k };
        edge(from, to, col[2], s, canvas.link, 0.6);
        if (canvas.link === 1) { ctx.fillStyle = col[2]; ctx.fillRect(Math.round(to.x - k), Math.round(to.y - k), k, 2 * k); }
      }
      for (const q of cards) {
        ctx.fillStyle = q.color; ctx.fillRect(Math.round(q.x - 3 * k), Math.round(q.y - 2 * k), 7 * k, 6 * k);
        ctx.fillStyle = '#A596B3'; ctx.fillRect(Math.round(q.x - 2 * k), Math.round(q.y), 4 * k, k);
        ctx.fillRect(Math.round(q.x - 2 * k), Math.round(q.y + 2 * k), 3 * k, k);
      }
      ctx.globalAlpha = base;
    } };
    props.add(canvas);
    try {
      me.pose.eyes = 'up'; me.pose.armL = me.pose.armR = 'up';
      await animate(700, g, t => { canvas.spread = easeInOut(t); });
      await wait(300, g);
      me.pose.armL = 'side';
      await animate(700, g, t => { canvas.link = t; });
      await wait(850, g);
      fx.star(me.x + 2 * k, (me.bbox?.t ?? me.y - 17 * s) - 14 * k, 400);
      me.pose.eyes = 'closed';
      await animate(400, g, t => { canvas.alpha = 1 - t; });
    } finally {
      props.delete(canvas); me.pose.eyes = 'center'; me.pose.armL = me.pose.armR = 'side';
    }
  },
};
