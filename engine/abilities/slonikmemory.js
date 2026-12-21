// An elephant never forgets: Gopher shows three colors, hides them, and Slonik recalls them.
// Fixed friend metadata and friendNow keep a summoned visitor involved even with bystanders.
import { clockNow } from '../clock.js';
import { env, wait, animate, pick, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { stoppable } from '../pointer.js';
import { free, beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';

const AGAIN = 3 * 60000;
const COLORS = ['#DA8D9D', '#E8BE65', '#75B9AE'];

// Each color also has its own silhouette: diamond, little sun, leaf.
const SHAPES = [ ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], ['.xxx.', 'xxxxx', 'xxxxx', 'xxxxx', '.xxx.'], ['..xxx', '.xxxx', 'xxxxx', 'xxxx.', 'xxx..'] ];

export async function remember(g, friend = null) {
  // Either participant being picked up also stops a trip or wait awaited on the other token.
  if (friend) {
    const own = g, visitor = friend;
    g = stoppable(own, () => !isCurrent(visitor));
    friend = stoppable(visitor, () => !isCurrent(own));
  }
  const me = g.me, other = friend?.me;
  standHere(me);
  if (!me.anchor) return;
  if (other) {
    standHere(other);
    const spot = beside(me, Math.sign(other.x - me.x) || 1);
    if (!spot) return;
    await travelTo(spot, friend);
    if (!sameSurface(me, other)) return;
    setShape(other, 'normal', 'front');
    other.pose.eyes = other.x > me.x ? 'left' : 'right';
  }
  setShape(me, 'normal', 'front');
  const sequence = pick([[0, 2, 1], [1, 0, 2], [2, 1, 0]]);
  const game = { kind: 'slonik-memory', owner: me, holder: other || me, showing: -1, remembered: [], alpha: 1,
    drawFront() {
      const ctx = env.ctx, s = Math.max(1, Math.round(me.s * 0.65)), h = game.holder;
      const top = h.y - h.jump + h.bob - (h.shape.bh + h.shape.leg + 3) * h.s;
      const paint = (index, x, y) => {
        for (const [r, row] of SHAPES[index].entries()) for (const [c, ch] of [...row].entries()) {
          if (ch !== 'x') continue;
          ctx.fillStyle = r === 0 ? '#FFF3DB' : COLORS[index];
          ctx.fillRect(Math.round(x + (c - 2) * s), Math.round(y + (r - 5) * s), s, s);
        }
      };
      if (game.showing >= 0) paint(game.showing, h.x, top);
      game.remembered.forEach((index, i) => paint(index, me.x + (i - 1) * 7 * s, top));
    } };
  props.add(game);
  try {
    me.pose.eyes = other ? (other.x > me.x ? 'right' : 'left') : 'up';
    for (const index of sequence) {
      game.showing = index;
      if (other) other.pose.armR = 'hold';
      await wait(540, g);
      game.showing = -1;
      if (other) other.pose.armR = 'side';
      await wait(220, g);
    }
    // Gone: it closes its eyes to think, then remembers the whole order.
    me.pose.eyes = 'closed';
    await wait(650, g);
    game.holder = me;
    me.pose.eyes = 'up';
    for (const index of sequence) {
      game.remembered.push(index);
      fx.star(me.x + (game.remembered.length - 2) * 5 * me.s, me.y - 23 * me.s, 280);
      await wait(380, g);
    }
    if (other) await happyHop(friend, 1);
    fx.heart(me.x, me.y - 19 * me.s, me.s);
    await wait(600, g);
    await animate(250, g, t => { game.alpha = 1 - t; });
  } finally {
    props.delete(game);
    me.pose.eyes = 'center';
    if (other) { other.pose.eyes = 'center'; other.pose.armR = 'side'; }
  }
}

export default {
  label: 'Never forgets a friend\'s game',
  partners: ['gopher'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    const due = !me.idle || clockNow() - (me.slonikRememberedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && !g.together ? await friendNow(g, 'gopher') : null;
    if (friend && free(me, friend) && hooks.playWith?.(me, [friend], ([a, b]) => remember(a, b))) {
      me.slonikRememberedAt = clockNow();
      return;
    }
    await remember(g);
  },
};
