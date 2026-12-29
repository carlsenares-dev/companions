// A shared page: a friend comes over, they tick one task each, the friend chooses a heart page
// icon, and Notion hands the page over. Its own settings and its friend's look stay untouched.
import { clockNow } from '../clock.js';
import { wait, animate, lerp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { panel } from './notionparts.js';
import * as fx from '../particles.js';

const AGAIN = 3 * 60000;
const FRIENDS = ['clippy', 'vscode', 'clawd', 'chrome', 'terminal', 'discord', 'spotify'];

export async function sharedPage(gN, gF) {
  const N = gN.me, F = gF.me;
  standHere(N); standHere(F);
  if (!N.anchor || !F.anchor) return;
  const side = Math.sign(F.x - N.x) || 1, spot = beside(N, side);
  if (!spot) return;
  await travelTo(spot, gF);
  if (!sameSurface(N, F)) return;
  setShape(N, 'normal', 'front'); setShape(F, 'normal', 'front');
  const page = panel(N, 'share'); page.open = 0;
  const above = () => Math.min(N.bbox?.t ?? N.y - 14 * N.s, F.bbox?.t ?? F.y - 17 * F.s) - 2 * N.s;
  page.x = () => (N.x + F.x) / 2; page.y = above;
  try {
    N.pose.eyes = F.pose.eyes = 'up';
    await animate(250, gN, t => { page.open = t; });
    N.pose[side > 0 ? 'armR' : 'armL'] = 'up';
    await animate(250, gN, t => { page.checks[0] = t; });
    await wait(350, gN);
    F.pose[side > 0 ? 'armL' : 'armR'] = 'up';
    await animate(250, gF, t => { page.checks[1] = t; });
    await wait(350, gF);
    page.icon = 1; page.stamp = true;
    fx.heart((N.x + F.x) / 2, above() - 12 * N.s, N.s);
    await wait(600, gN);
    const x0 = (N.x + F.x) / 2;
    await animate(600, gN, t => { page.x = lerp(x0, F.x, easeInOut(t)); });
    // The recipient hops to acknowledge the handover.
    await happyHop(gF, 1);
    await wait(350, gN);
    await animate(300, gN, t => { page.alpha = 1 - t; });
  } finally {
    props.delete(page);
    for (const o of [N, F]) { o.pose.armL = o.pose.armR = 'side'; o.pose.eyes = 'center'; }
  }
}

export default {
  label: 'Shares page',
  size: [null, 'medium'],
  partners: FRIENDS,
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.notionSharedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && !g.together) {
      // Try all advertised friends: Show me may reserve one behind nearer bystanders. No radius
      // or capped-neighbour filter here; friendNow also waits for a requested visitor's arrival.
      for (const id of FRIENDS) {
        const friend = await friendNow(g, id);
        if (friend && hooks.playWith?.(me, [friend], ([gA, gB]) => sharedPage(gA, gB))) {
          me.notionSharedAt = clockNow(); return;
        }
      }
    }
    await lookAround(g);
  },
};
