// Meeting a friend, several times (Marigold). She rolls up: "Hello! Are you new?" The friend is pleased. She turns
// round to look at her castle, turns back, and there's somebody there! "Hello! Are you new?" The friend looks about for
// help. The third time it gives in: "Yes!" And that makes her so happy that half the water comes out at the top.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a nod, a
// squash). hello is the meeting with both run tokens (hers first).

import { during } from '../records.js';
import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, besideBy, sameSurface } from './company.js';
import { turnTo } from './jump.js';
import { drops } from './water.js';
import castleagain, { drift } from './castleagain.js';
import { neckOf, slosh, swims, waterIn } from './bowlroll.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;

export async function hello([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const atHer = () => { q.eyes = me.x < F.x ? 'left' : 'right'; };
  try {
    const spot = beside(F, Math.sign(me.x - F.x) || 1, me), more = (Math.abs(me.x - F.x) - besideBy(F, me)) / me.s;
    if (spot && (!sameSurface(me, F) || more > 5 || more < -1)) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
    if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1;
    for (let i = 0; i < 3; i++) {
      // Somebody's there!
      turnTo(me, dir);
      p.eyes = 'wide';
      await animate(300, g, () => { p.variant = swims(clockNow(), '', 90); });
      atHer();
      await say(g, 'Hello! Are you new?', 1000);
      p.eyes = 'center';
      if (i === 0) {
        // A nice fish.
        for (let k = 0; k < 2; k++) { pulse(F, 'squash'); await wait(230, gF); }
        await wait(260, gF);
      } else if (i === 1) {
        // To one side, to the other. Is it meant?
        q.eyes = 'center'; await wait(340, gF);
        q.eyes = dir > 0 ? 'right' : 'left'; await wait(420, gF);
        atHer(); await wait(360, gF);
      } else {
        // All right then.
        q.eyes = 'closed'; await wait(520, gF);
        atHer();
        pulse(F, 'squash');
        await say(gF, 'Yes!', 700);
        break;
      }
      // And round, to the castle or the plant, and it's gone.
      p.variant = null;
      turnTo(me, -dir);
      await drift(g, 'back', 780);
      p.eyes = 'closed'; await wait(120, g); p.eyes = 'center';
    }
    // How wonderful!
    p.variant = 'upright1';
    for (let k = 0; k < 2; k++) {
      await animate(380, g, t => { me.jump = 5 * me.s * 4 * t * (1 - t); p.variant = 'upright' + (1 + Math.floor(clockNow() / 80) % 2); });
      me.jump = 0;
      const n = neckOf(me);
      drops(me, n.x, n.y, waterIn(me), { n: 12, speed: 30, up: 0.8, life: 700 });
      if (F.bbox) fx.heart((me.x + F.x) / 2, me.y - 14 * me.s, me.s);
      q.eyes = k ? 'closed' : 'wide';
    }
    await slosh(g);
    // The friend shakes off the water.
    F.rotAround = 'feet';
    await animate(420, gF, t => { F.rot = 0.09 * Math.sin(easeInOut(t) * 6 * Math.PI) * (1 - t); });
    F.rot = 0;
    atHer();
    await wait(600, g);
  } finally {
    if (isCurrent(g)) { Object.assign(p, { variant: null, eyes: 'center' }); me.jump = 0; }
    if (isCurrent(gF)) { F.rot = 0; q.eyes = 'center'; }
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'Hello again',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.helloAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], hello)) { me.helloAt = clockNow(); return; }   // together from here
    await during(g, 'castleagain', () => castleagain.idle(g));                                                                   // (nobody new about)
  },
};
