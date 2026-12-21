// Swiping a pest away like a notification, the Android robot's way: it points at the bug and the
// bug shrinks into a notification card that pops up where it was (a little bug icon and two grey
// lines of text). Then it swipes its arm across and the card slides away and fades, dismissed.
//
// In a duel the other companion shrinks into the card, is swiped away, and pops back a moment later.

import { env, wait, animate, lerp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';

const CARD = '#FFFFFF', EDGE = '#C9D1D9', LINE = '#C5CCD4', ICON_BG = '#3DDC84';
const W = 22, H = 9;               // the card, in its pixels
const AIR = ['#FFFFFF', '#E6F7EE'];

// The card standing on (x, y) (its bottom's middle), tilted by `rot`, with the bug's colors in its icon.
function drawCard(c, x, y, u, colors) {
  const ctx = env.ctx;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(c.rot);
  ctx.scale(c.k, c.k);
  const L = -Math.round(W / 2) * u, T = -H * u;
  const box = (cx, cy, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(L + cx * u, T + cy * u, w * u, h * u); };
  box(1, 0, W - 2, H, EDGE); box(0, 1, W, H - 2, EDGE);
  box(1, 1, W - 2, H - 2, CARD);
  // Its icon: a round green badge with the bug in it (its colors), then two lines of text.
  box(2, 2, 5, 5, ICON_BG); box(3, 1, 3, 7, ICON_BG); box(1, 3, 7, 3, ICON_BG);
  box(3, 3, 3, 3, colors[0]); box(4, 2, 1, 1, colors[1] || colors[0]);
  box(9, 3, 10, 1, LINE); box(9, 5, 7, 1, LINE);
  ctx.restore();
}

export default {
  label: 'Swipes it away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, key = dir > 0 ? 'armR' : 'armL';
    const u = Math.max(1, Math.round(s * 0.6));
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 24 * s, 600);
    const colors = mite.colors || ['#C0392B', '#2C3E50'];
    const card = { kind: 'notification', owner: me, k: 0, rot: 0, at: null, alpha: 1, drawFront() {
      const q = card.at || { x: mite.x, y: mite.y };
      drawCard(card, q.x, q.y, u, colors);
    } };
    props.add(card);
    try {
      // It points, and the bug shrinks into a notification.
      p[key] = 'reach';
      p.variant = 'perk';
      const s0 = mite.s;
      await animate(260, g, t => { card.k = easeOut(t); mite.s = s0 * (1 - 0.6 * t); mite.alpha = 1 - t; });
      mite.hit = 1;
      card.at = { x: mite.x, y: mite.y };
      await wait(150, g);
      mite.hit = 0;
      await wait(350, g);
      // Swipe: the arm goes across and the card slides away and fades.
      p[key] = 'hold';
      const x0 = card.at.x, y0 = card.at.y;
      for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: x0 - dir * 6 * s, y: y0 - (2 + i * 1.5) * s, vx: dir * 30 * s, life: 220, size: 0.5, color: AIR[i % 2], fade: 0.8 });
      await animate(380, g, t => {
        card.at = { x: lerp(x0, x0 + dir * 40 * s, t * t), y: y0 - 2 * s * t };
        card.rot = dir * 0.25 * t;
        card.alpha = 1 - t;
      });
      p[key] = 'side';
    } finally {
      props.delete(card);
      p[key] = 'side';
      p.variant = null;
    }
    // Dismissed (in a duel the other is away for a moment, and back).
    mite.alive = false;
    props.delete(mite);
    p.eyes = 'center';
  },
};
