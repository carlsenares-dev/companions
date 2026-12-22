// A tiny co-op achievement. A friend hops, gets the gold star, and Steam cheers with it.
import { clockNow } from '../clock.js';
import { wait, animate } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { confetti } from './confetti.js';
import { popIn } from './badge.js';
import { clientCard } from './steamparts.js';

const AGAIN = 3 * 60000;
const PARTNERS = ['clawd', 'chrome', 'discord'];
const partnerRank = o => { const i = PARTNERS.indexOf(o.design.id); return i < 0 ? PARTNERS.length : i; };

async function unlock(g, recipient) {
  const me = g.me, o = recipient.me;
  const badge = clientCard(me, { at: () => ({ x: o.x, y: (o.bbox?.t ?? o.y - 16 * o.s) - 2 * o.s }), text: '1/1' });
  try {
    o.pose.eyes = 'up';
    await animate(260, g, t => { badge.k = popIn(t); }); badge.k = 1;
    confetti(o.x, (o.bbox?.t ?? o.y - 16 * o.s), o.s, 12, ['#F1CD6C', '#67C1F5', '#FFFFFF']);
    await wait(700, g);
    await animate(220, g, t => { badge.k = 1 - t; });
    props.delete(badge);
    // Give the words their own moment so the bubble never covers the gold-star card.
    await say(g, 'Achievement unlocked!', 1100);
  } finally { props.delete(badge); o.pose.eyes = 'center'; }
}

export async function earnTogether(g, other) {
  const me = g.me, friend = other.me;
  standHere(me); standHere(friend);
  const spot = beside(friend, Math.sign(me.x - friend.x) || -1);
  if (!spot) return;
  await travelTo(spot, g);
  if (!sameSurface(me, friend)) return;
  setShape(me, 'normal', 'front'); setShape(friend, 'normal', 'front');
  try {
    me.pose.armR = 'up'; friend.pose.eyes = me.x < friend.x ? 'left' : 'right';
    await wait(300, g);
    await happyHop(other, 1);
    await unlock(g, other);
    await Promise.all([happyHop(g, 1), happyHop(other, 1)]);
  } finally { me.pose.armR = 'side'; friend.pose.eyes = 'center'; }
}

export default {
  label: 'Unlocks an achievement with a friend',
  partners: PARTNERS,
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.steamAchievementAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = !g.together && due ? cast.filter(o => free(me, o))
      .sort((a,b) => (!me.idle ? partnerRank(a) - partnerRank(b) : 0)
        || Math.hypot(a.x-me.x,a.y-me.y)-Math.hypot(b.x-me.x,b.y-me.y)) : [];
    // When asked, prefer the friends in the same order as Show me's partner list. On its own,
    // Steam picks whoever is nearest. The group hook also checks their availability.
    for (const friend of friends) {
      if (hooks.playWith?.(me, [friend], asOne(([a,b]) => earnTogether(a,b)))) { me.steamAchievementAt = clockNow(); return; }
    }
    // Solo achievements still work when no friend is available.
    standHere(me); setShape(me, 'normal', 'front');
    await happyHop(g, 1); await unlock(g, g); await happyHop(g, 1);
  },
};
