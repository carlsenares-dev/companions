// It asks first (Clawd). "May I hop?" A friend who stands about nods. "Yes!" So it hops. And how: higher and
// higher, over and over itself, and there it hangs in the middle of it all and has another question. "May I
// stop?" It goes on until it's told, and then it lies there flat.
//
// With nobody about there's nobody to say yes. It waits, very politely. One of its legs twitches, and then the
// others. And then a very small hop gets out all by itself. "Sorry!" And another one.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. asking() is
// the scene with its own run token first, then the friend's.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, still } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { sized } from './crabparts.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 90;                 // how far it goes for one (its pixels)
const FLAT = 17;                 // how wide it is when it lies there flat (its pixels)
const DUST = ['#EDE7DF', '#D8CFC2'];

// One hop, `high` of its pixels, turning over `turns` times on the way.
async function hop(g, high, ms, turns = 0) {
  const me = g.me;
  me.rotAround = 'center';
  await animate(ms, g, t => { me.jump = 4 * high * me.s * t * (1 - t); me.rot = turns * 2 * Math.PI * t; });
  me.jump = me.rot = 0; me.rotAround = 'feet';
  pulse(me, 'squash');
  fx.burst(me.x, me.y, me.s, DUST, 5, 7, 12, 320);
}
async function nod(g) {
  const me = g.me;
  for (let i = 0; i < 2; i++) { pulse(me, 'squash'); await wait(210, g); }
}

export async function asking([g, gF]) {
  const me = g.me, p = me.pose, F = gF?.me, fp = F?.pose;
  standHere(me);
  if (!me.anchor) return;
  try {
    if (F) {
      const spot = beside(F, Math.sign(me.x - F.x) || 1, me, FLAT);
      if (spot) await travelTo(spot, g, 'walk');
      if (!sameSurface(me, F)) return;
      still(gF);
      standHere(F); setShape(F, 'normal', 'front');
    }
    setShape(me, 'normal', 'front');
    const there = F && F.x < me.x ? 'left' : 'right', back = there === 'left' ? 'right' : 'left';
    p.eyes = F ? there : 'center';
    if (F) fp.eyes = back;
    await wait(260, g);
    p[there === 'left' ? 'armL' : 'armR'] = 'up';
    await say(g, 'May I hop?', 1150);
    p.armL = p.armR = 'side';
    if (F) {
      await Promise.all([nod(gF), say(gF, 'Yes!', 700)]);
      // It may!
      p.eyes = 'closed'; fp.eyes = 'center';
      sized(me, 13, 3, 1);
      await wait(170, g);
      setShape(me, 'normal', 'front');
      let stop = false;
      const hops = (async () => {
        for (const [high, ms, turns] of [[4, 300], [7, 380], [11, 480, 1], [15, 560, -1]]) { p.armL = p.armR = 'up'; await hop(g, high, ms, turns); }
        for (let i = 0; !stop; i++) await hop(g, 18, 620, i % 2 ? -2 : 2);
        p.armL = p.armR = 'side';
        await hop(g, 5, 320);
      })();
      const told = (async () => {
        try {
          fp.eyes = 'up';
          await wait(2150, gF);
          await say(g, 'May I stop?', 1100);
          fp.eyes = 'wide';
          await Promise.all([nod(gF), say(gF, 'Yes!', 700)]);
          fp.eyes = back;
        } finally { stop = true; }
      })();
      // (Whichever of the two is over early by an interruption, the other one is waited for as well.)
      const [a, b] = await Promise.allSettled([hops, told]);
      if (a.reason || b.reason) throw a.reason || b.reason;
      // Flat it lies there.
      p.eyes = 'closed'; p.legs = 'none';
      sized(me, FLAT, 2, 0);
      await wait(900, g);
      p.eyes = there;
      await wait(500, g);
      p.legs = 'stand';
      setShape(me, 'normal', 'front');
      fp.eyes = 'closed';
      await wait(500, g);
      return;
    }
    // Nobody says anything. It can wait.
    for (const [eyes, ms] of [['left', 560], ['right', 560], ['center', 700]]) { p.eyes = eyes; await wait(ms, g); }
    // A leg goes off by itself. No. Then another one.
    for (const [legs, on, off] of [['walkA', 110, 620], ['walkB', 110, 300], ['walkA', 90, 90], ['walkB', 90, 160]]) { p.legs = legs; await wait(on, g); p.legs = 'stand'; p.eyes = 'down'; await wait(off, g); }
    p.eyes = 'closed'; p.armL = p.armR = 'down';
    const t0 = clockNow();
    await animate(900, g, () => { me.rot = 0.02 * Math.sin((clockNow() - t0) / 14); p.legs = Math.floor((clockNow() - t0) / 60) % 2 ? 'walkA' : 'walkB'; });
    me.rot = 0; p.legs = 'stand';
    p.eyes = 'wide'; p.armL = p.armR = 'side';
    await hop(g, 2, 240);
    await wait(420, g);
    p.eyes = 'left'; await wait(280, g); p.eyes = 'right'; await wait(280, g);
    // ...and once one is out, there are more where that came from.
    p.eyes = 'down';
    await Promise.all([say(g, 'Sorry!', 1500), (async () => {
      await wait(620, g);
      p.eyes = 'closed'; p.armL = p.armR = 'up';
      for (const high of [3, 4, 5]) await hop(g, high, 270);
      p.armL = p.armR = 'side'; p.eyes = 'down';
    })()]);
    await wait(300, g);
  } finally {
    if (isCurrent(g)) { Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }); me.jump = me.rot = 0; me.rotAround = 'feet'; setShape(me, 'normal', 'front'); }
    if (gF && isCurrent(gF)) { fp.eyes = 'center'; }
  }
}

export default {
  label: 'Asks first',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend is asked only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.askedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const off = o => Math.abs(o.x - me.x), friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && hooks.playWith?.(me, [friend], asking)) { me.askedAt = clockNow(); return; }      // together from here
    }
    await asking([g]);
  },
};
