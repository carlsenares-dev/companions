// "We're all mad here" (the Cheshire Cat): it sits down beside a friend and tells them how things are. "I'm mad.
// You're mad." The friend doesn't think so. So the cat goes, all but its grin, and the grin comes over and sits down
// in the friend's face. Now it does look a little mad. They hop about with it, and then it's back where it belongs.
//
// With nobody about it tells itself, and turns up on its own other side to answer.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop,
// where its mouth is). mad() is the scene with both run tokens, its own first.

import { clockNow } from '../clock.js';
import { wait, animate, chance, lerp, isCurrent, still, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { inPieces, vanish, appear, chatter, grinIn, GRIN } from './vanishing.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)

export async function mad([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  let cat = null;
  try {
    if (F) {
      standHere(F);
      const spot = beside(F, Math.sign(me.x - F.x) || 1, me);
      if (spot) await travelTo(spot, g, 'walk');
      if (!sameSurface(me, F)) return;
    }
    still(g);
    const dir = F ? Math.sign(F.x - me.x) || 1 : 1, to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
    setShape(me, 'normal', 'front');
    p.eyes = to;
    if (F) { setShape(F, 'normal', 'front'); F.pose.eyes = back; }
    await say(g, 'We\'re all mad here.', 1500);
    p.eyes = 'center';
    await say(g, 'I\'m mad.', 900);
    if (!F) {
      // It goes, and is there again to answer.
      cat = inPieces(me);
      const [it] = cat.list;
      await vanish(g, it, 900);
      it.eyes = 'left';
      await appear(g, it, 700);
      cat.done(); cat = null;
      p.eyes = 'left'; await wait(200, g);
      await say(g, 'You\'re mad.', 900);
      return;
    }
    p.eyes = to;
    await say(g, 'You\'re mad.', 1000);
    // No, no.
    for (const eyes of ['left', 'right', 'left', 'right']) { F.pose.eyes = eyes; await wait(170, gF); }
    F.pose.eyes = back;
    await wait(420, gF);
    cat = inPieces(me);
    const [it] = cat.list, grin = it.off.grin;
    await vanish(g, it, 1500);
    F.pose.eyes = 'wide'; await wait(400, gF);
    // The grin, from where it was into the friend's face, and it stays there whatever the friend does.
    const face = () => { const q = grinIn(F); return { ...q, x: (q.x - me.x) / s - GRIN.x, y: (q.y - me.y) / s - GRIN.y }; };
    await animate(620, g, t => {
      const q = face(), k = easeInOut(t);
      grin.x = q.x * k; grin.y = q.y * k - 7 * Math.sin(Math.PI * t); it.jaw = t < 0.85 ? chatter(t * 620, 105) : 0; it.grin = t < 0.5 ? null : q;
    });
    let worn = true;
    const wears = (async () => { while (worn) await animate(60, g, () => { it.grin = face(); grin.x = it.grin.x; grin.y = it.grin.y; grin.rot = it.grin.rot; }); })();
    wears.catch(() => {});
    pulse(F, 'squash');
    // (With hardly room for it under the eyes they look straight ahead: down or aside they'd be behind it.)
    const look = to => { F.pose.eyes = grinIn(F).flat ? 'center' : to; };
    look('down'); await wait(520, gF);
    F.pose.eyes = 'center'; await wait(420, gF);
    // Mad, then.
    for (const side of [1, -1, 1, -1]) { setShape(F, 'normal', 'front'); look(side > 0 ? 'right' : 'left'); F.rot = side * 0.16; await wait(190, gF); }
    F.rot = 0; F.pose.eyes = 'center';
    await happyHop(gF, 3);
    await wait(300, gF);
    worn = false;
    await wears;
    const from = { x: grin.x, y: grin.y };
    grin.rot = 0;
    await animate(520, g, t => { if (t > 0.5) it.grin = null; const k = easeInOut(t); grin.x = lerp(from.x, 0, k); grin.y = lerp(from.y, 0, k) - 6 * Math.sin(Math.PI * t); });
    grin.x = grin.y = 0;
    F.pose.eyes = back;
    await appear(g, it, 900);
    cat.done(); cat = null;
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    p.eyes = to; await wait(500, g);
    p.eyes = 'closed'; await wait(260, g);
  } finally {
    cat?.done();
    if (isCurrent(g)) p.eyes = 'center';
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.rot = 0; }
  }
}

export default {
  label: 'All mad here',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to (a
    // Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], mad)) { me.metAt = clockNow(); return; }      // together from here
    }
    await mad([g]);
  },
};
