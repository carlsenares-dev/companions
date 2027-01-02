// A coffee break with Tux: Java runs on Linux too. Show me brings him if he is away.
import { clockNow } from '../clock.js';
import { wait, animate } from '../core.js';
import { cast, setShape, handPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { travelTo } from '../travel.js';
import { free, beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { mugProp } from './dukeprops.js';
import * as fx from '../particles.js';

const FRIENDS = ['tux'];
const AGAIN = 3 * 60000;

async function sip(g, cup, arm) {
  const me = g.me, p = me.pose;
  p.armsFront = true;
  await animate(350, g, t => { p[arm] = -0.45 - t * 0.95; });
  await wait(600, g);
  cup.steam = false;
  await animate(350, g, t => { p[arm] = -1.4 + t * 0.95; });
  await wait(200, g);
}

// Exported for the one partner gallery scene; the live idle starts it through playWith.
export async function coffeeBreak(gD, gF = null) {
  const D = gD.me, F = gF?.me;
  standHere(D);
  if (F) {
    standHere(F);
    if (!D.anchor || !F.anchor) return;
    await travelTo(beside(D, Math.sign(F.x - D.x) || 1), gF);
    if (!sameSurface(D, F)) return;
  }
  const drinkers = [gD, ...(gF ? [gF] : [])], cups = [];
  try {
    for (const gg of drinkers) {
      const me = gg.me;
      setShape(me, 'normal', 'front');
      me.pose.armR = -0.45;
      cups.push(mugProp(me, () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y + 2 * me.s }; }));
    }
    await wait(500, gD);
    if (F) fx.heart((D.x + F.x) / 2, Math.min(D.y, F.y) - 20 * D.s, D.s);
    await Promise.all(drinkers.map((gg, i) => sip(gg, cups[i], 'armR')));
    await wait(600, gD);
  } finally {
    for (const cup of cups) props.delete(cup);
    for (const gg of drinkers) Object.assign(gg.me.pose, { armR: 'side', armsFront: false });
  }
}

export default {
  label: 'Coffee break',
  size: 'small',
  partners: FRIENDS,
  async idle(g) {
    const me = g.me;
    const due = !me.idle || clockNow() - (me.dukeCoffeeAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && !g.together) {
      if (!me.idle) {
        // The visitor may still be walking in. Do not limit its distance or cap the candidates.
        for (const id of FRIENDS) if (cast.some(o => o.design.id === id)) {
          const o = await friendNow(g, id);
          if (o && hooks.playWith?.(me, [o], ([a, b]) => coffeeBreak(a, b))) { me.dukeCoffeeAt = clockNow(); return; }
        }
      } else {
        const friends = cast.filter(o => FRIENDS.includes(o.design.id) && free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < 100 * me.s)
          .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
        for (const o of friends) if (hooks.playWith?.(me, [o], ([a, b]) => coffeeBreak(a, b))) { me.dukeCoffeeAt = clockNow(); return; }
      }
    }
    await coffeeBreak(g);
  }
};
