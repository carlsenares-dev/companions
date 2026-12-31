// The two strings behind him go to the ends of his shoes.
import { env, animate, easeInOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

function strings(me) {
  function thread({ x, y }, side, width) {
    const ctx = env.ctx, s = me.s, high = (me.shape.bh + me.shape.leg) * s;
    const top = Math.max(0, y - 2 * high), end = Math.round(y - (y - top) * (1 - lines.reach));
    const far = me.x + side * width * s;
    ctx.save();
    ctx.strokeStyle = '#9D7854'; ctx.lineWidth = Math.max(1, s * 0.32);
    const point = j => [Math.round(x + (far - x) * j / 10), Math.round(end + (top - end) * j / 10)];
    for (let k = 0; k < 10; k++) {
      ctx.globalAlpha = Math.min(1, (10 - k) / 5);
      ctx.beginPath(); ctx.moveTo(...point(k)); ctx.lineTo(...point(k + 1)); ctx.stroke();
    }
    ctx.restore();
  }
  const lines = { owner: me, kind: 'strings', reach: 0, draw() {
    for (const layer of me.rig?.layers ?? []) {
      const leg = layer.limb ?? layer.of;
      if (leg?.kind !== 'leg') continue;
      const [x, y] = leg.pivot, length = leg.n - 0.5;
      const dx = x - length * Math.sin(leg.angle), dy = y + length * Math.cos(leg.angle);
      const c = Math.cos(me.rot), s = Math.sin(me.rot);
      thread({ x: me.x + (dx * c - dy * s) * me.s, y: me.y + (dy * c + dx * s) * me.s }, Math.sign(x), 6);
    }
  }, drawFront() {
    thread(handPoint(me, 'L'), -1, 12);
    thread(handPoint(me, 'R'), 1, 12);
  } };
  props.add(lines);
  return lines;
}

export default {
  label: 'Puppet strings',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let lines;
    return letDown(spot, g, from, {
      opens: 440, sway: [3, 1700],
      async leave(g) {
        lines = strings(me); p.eyes = 'up';
        await animate(380, g, t => { lines.reach = easeInOut(t); });
      },
      frame({ t, open, left }) {
        if (!open) return;
        (lines ??= strings(me)).reach = Math.min(1, open * 1.4);
        const tug = Math.max(0, Math.sin(t / 95)) ** 6 * Math.min(1, left / 5);
        const side = Math.sin(t / 190) > 0;
        Object.assign(p, { legs: 'walk', stride: t / 110, legsTurn: (side ? 1 : -1) * tug * 0.42,
          armL: 0.32 + (side ? tug : 0), armR: 0.32 + (side ? 0 : tug), eyes: 'down' });
      },
      async lands(g) {
        if (!lines) return;
        p.legsTurn = 0;
        await animate(400, g, t => {
          const bow = Math.sin(t * Math.PI);
          p.eyes = t < 0.85 ? 'closed' : 'center';
          me.rot = 0.31 * bow;
          p.armR = 1.2 * bow;
        });
        await animate(320, g, t => { lines.reach = 1 - t * t; });
      },
      clean: () => props.delete(lines),
    });
  },
};
