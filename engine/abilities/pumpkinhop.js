// Hopping along like a pumpkin (the Jack-o'-lantern): it has no legs, so side-on it gives a little
// bounce on its round bottom, tipping forward as it goes, and comes down a step further with a soft
// thump, rocking back upright, its vine arms bobbing with every hop. Its small jumps (up onto
// something, a happy hop) are the same bounce, bigger, its vines thrown up. A pumpkin is firm: it
// rocks and bounces where others squash.

import { clockNow } from '../clock.js';
import { tick, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { jump, turnTo } from './jump.js';

const STEP = 5;                  // its pixels per hop
const AIR = 330;                 // ms in the air per hop
const GROUND = 120;              // ms on the ground between hops
const HEIGHT = 2;                // how high it bounces, its pixels
const TIP = 0.12;                // how far it tips forward in the air (radians)
const DUST = ['#E9E2D8', '#D8CFC2'];

// Rocking upright after it lands: a tip back the other way that dies away.
export async function rock(g, dir, amount = 0.1, ms = 260) {
  const me = g.me;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => { me.rot = -dir * amount * Math.sin(t * Math.PI * 2) * (1 - t); });
  } finally { me.rot = 0; }
}

export default {
  label: 'Hops along',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose;
    let geo = ledge.geom();
    if (!geo) return false;
    let dx = me.x - geo.x1;
    const goal = toX - geo.x1, dir = Math.sign(goal - dx);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1);
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    me.rotAround = 'feet';
    try {
      while (Math.abs(goal - dx) > 0.5) {
        const from = dx, step = dir * Math.min(Math.abs(goal - dx), STEP * me.s), ms = AIR / quick;
        for (const t0 = clockNow(); ;) {
          await tick(g);
          const t = Math.min(1, (clockNow() - t0) / ms);
          geo = ledge.geom();
          if (!geo) return false;
          dx = from + step * t;
          me.x = geo.x1 + dx; me.y = geo.y;
          me.jump = 4 * HEIGHT * me.s * t * (1 - t);
          me.rot = dir * TIP * Math.sin(Math.PI * t);
          p.armR = Math.sin(Math.PI * t) > 0.5 ? 'hold' : 'side';
          if (t >= 1) break;
        }
        // Thump: a puff of dust behind it, and it rocks back upright.
        me.jump = 0; p.armR = 'side';
        fx.burst(me.x - dir * 3 * me.s, me.y - me.s, me.s, DUST, 3, 3, 0, 240);
        await animate(GROUND / quick, g, t => { me.rot = -dir * 0.05 * Math.sin(t * Math.PI); });
      }
    } finally {
      me.jump = 0; me.rot = 0;
      p.armR = 'side';
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
    return true;
  },
  // A small jump: a bounce over, its vines thrown up, and a rock as it lands.
  async hop(target, g, toScale) {
    const me = g.me, end = target();
    if (!end) return false;
    const dir = Math.abs(end.x - me.x) > 2 * me.s ? Math.sign(end.x - me.x) : 0;
    const ok = await jump(g, target, { toScale, crouch: 0, fist: false, face: dir, stayTurned: true });
    if (!ok) return false;
    await rock(g, dir || 1, 0.08, 240);
    if (dir) { setShape(me, 'normal', 'front'); await wait(120, g); } else turnTo(me, 0);
    return true;
  },
};
