// Downloading a game: Steam's blue progress and bandwidth graph, then a green Ready check.
import { wait, animate, env } from '../core.js';
import { setShape, aboveHead } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { unitOf, popIn } from './badge.js';
import { clientCard } from './steamparts.js';

export default {
  label: 'Downloads game',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, u = unitOf(me.s);
    standHere(me); setShape(me, 'normal', 'front'); p.eyes = 'up';
    const card = clientCard(me, { icon: 'download', text: '0%', iconInk: '#67C1F5',
      at: () => { const q = aboveHead(me); return { x: q.x, y: q.y - 4 * me.s }; } });
    let pct = 0;
    const graph = { kind: 'steamDownload', owner: me, drawFront(now) {
      if (card.k < 1) return;
      const q = aboveHead(me), ctx = env.ctx, x = Math.round(q.x - 12 * u), y = Math.round(q.y - 5 * me.s);
      ctx.fillStyle = '#182B3B'; ctx.fillRect(x, y, 24 * u, 6 * u);
      for (let i = 0; i < 22; i++) {
        const h = 1 + ((i * 7 + Math.floor(now / 180)) % 4);
        ctx.fillStyle = '#315B75'; ctx.fillRect(x + (i + 1) * u, y + (5 - h) * u, u, h * u);
      }
      ctx.fillStyle = pct === 100 ? '#A4D007' : '#67C1F5';
      ctx.fillRect(x, y + 6 * u, Math.round(24 * pct / 100) * u, 2 * u);
    } };
    props.add(graph);
    try {
      await animate(240, g, t => { card.k = popIn(t); }); card.k = 1;
      for (const target of [18, 45, 72, 93, 100]) {
        const from = pct;
        await animate(450, g, t => { pct = from + (target - from) * t; card.text = Math.floor(pct) + '%'; });
        await wait(200, g);
      }
      card.icon = 'check'; card.iconInk = '#A4D007';
      await wait(650, g);
      await animate(220, g, t => { card.alpha = 1 - t; });
      props.delete(card); props.delete(graph);
      await happyHop(g, 1);
    } finally { props.delete(card); props.delete(graph); p.eyes = 'center'; }
  },
};
