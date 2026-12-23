// Pinocchio sleeps like any puppet: hung up. A cross of wood comes down with four strings on it, they lift him off the ground a
// little, and he goes limp and swings there. Now and then he dreams, and then the strings do it all: an arm goes up, a leg
// kicks, and he drops back again.

import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, handPoint, pulse } from '../companion.js';
import { props } from '../stage.js';
import { bodyPoint } from './snooze.js';

const HIGH = 3;                  // how far off the ground he hangs (his pixels)
const ABOVE = 15;                // how far the cross is over his head
const LIMP = 0.12;               // how far his arms hang out
const WOOD = '#A8713F', DARK = '#7E5230', STRING = '#B9AF9F';

const headTop = me => me.y - me.jump - (me.shape.bh + me.shape.leg) * me.s;

// The cross and its strings to his hands and shoulders: how far `up` over his head it is, how it's tilted (`tip`), and
// whether he has been let go of (`loose`).
function cross(me) {
  const o = { kind: 'puppetcross', owner: me, up: 60, tip: 0, loose: false, alpha: 1 };
  o.at = () => ({ x: me.x, y: headTop(me) - o.up * me.s });
  const end = (c, d) => ({ x: c.x + d * Math.cos(o.tip) * me.s, y: c.y + d * Math.sin(o.tip) * me.s });
  // One string, to a point of him, or let go of: then it only hangs down.
  const string = (d, at, long) => { const a = end(o.at(), d); line(a, o.loose ? { x: a.x - 2 * o.tip * long * me.s, y: a.y + long * me.s } : at); };
  o.draw = () => { for (const side of [-1, 1]) string(side * 3.5, bodyPoint(me, [side < 0 ? 2 : 8, 13]), 11); };   // (to his shoulders, behind him)
  o.drawFront = () => {
    const c = o.at(), s = me.s, ctx = env.ctx;
    for (const side of [-1, 1]) string(side * 7.5, handPoint(me, side < 0 ? 'L' : 'R'), 14);
    ctx.save();
    ctx.translate(c.x, c.y); ctx.rotate(o.tip);
    ctx.fillStyle = WOOD; ctx.fillRect(-8.5 * s, -s, 17 * s, 1.5 * s);
    ctx.fillStyle = DARK; ctx.fillRect(-1.5 * s, -2.5 * s, 3 * s, 4.5 * s);
    ctx.restore();
  };
  function line(a, b) {
    const ctx = env.ctx;
    ctx.save();
    ctx.strokeStyle = STRING; ctx.lineWidth = Math.max(1, me.s * 0.28);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.restore();
  }
  props.add(o);
  return o;
}

const limp = me => { Object.assign(me.pose, { armL: LIMP, armR: LIMP, legs: 'stand', sit: false }); };

export default {
  label: 'Hangs from his strings',
  sleep: {
    zeds: me => ({ x: me.x + 7 * me.s, y: headTop(me) + 4 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      p.eyes = 'up';
      const o = cross(me);
      me.napGear = { o, next: 0, dream: null };
      Object.assign(p, { armL: 'side', armR: 'side' });
      await animate(900, g, t => { o.up = lerp(70, ABOVE, easeOut(t)); o.tip = 0.1 * Math.sin(t * 7) * (1 - t); });
      // The strings are tight, and up he goes, head first, all the rest after it.
      p.eyes = 'closed';
      me.rotAround = 'top';
      await animate(260, g, t => { me.jump = HIGH * s * easeOut(t); p.armL = p.armR = 1.2 * easeOut(t); });
      await animate(620, g, t => { p.armL = p.armR = LIMP + (1.2 - LIMP) * (1 - t) * Math.abs(Math.cos(t * 9)); me.rot = 0.09 * Math.sin(t * 8) * (1 - t); });
      limp(me);
      me.napGear.next = 0;
    },
    // He swings a little, and dreams.
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      const { o } = gear, p = me.pose, s = me.s;
      gear.next ||= now + rand(2200, 4200);
      me.rotAround = 'top';
      let rot = 0.045 * Math.sin(now / 780), jump = HIGH, armL = LIMP, armR = LIMP, tip = 0.05 * Math.sin(now / 780 + 1), stride = null;
      if (now > gear.next) { gear.dream = { t0: now, kind: pick(['left', 'right', 'both', 'dance']), ms: rand(1100, 1500) }; gear.next = now + rand(3800, 7000); }
      const d = gear.dream;
      if (d) {
        const t = (now - d.t0) / d.ms;
        if (t >= 1) gear.dream = null;
        else {
          // Up by the string in one jerk, and then the string is let go.
          const k = t < 0.12 ? t / 0.12 : t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.12), wag = 0.25 * Math.sin(now / 55) * k;
          if (d.kind === 'dance') {
            const beat = Math.sin(t * Math.PI * 6);
            armL = LIMP + (1 + beat) * k; armR = LIMP + (1 - beat) * k; jump = HIGH + Math.abs(beat) * 1.6 * k; tip = 0.2 * beat * k; stride = now / 110; rot *= 1 - k;
          } else {
            if (d.kind !== 'right') armL = LIMP + (2.5 + wag) * k;
            if (d.kind !== 'left') armR = LIMP + (2.5 - wag) * k;
            tip = (d.kind === 'left' ? 0.22 : d.kind === 'right' ? -0.22 : 0) * k; jump = HIGH + (d.kind === 'both' ? 0.8 * k : 0);
          }
        }
      }
      Object.assign(p, { armL, armR, legs: stride === null ? 'stand' : 'kick', stride: stride ?? 0 });
      me.rot = rot; me.jump = jump * s; o.tip = tip;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, o = me.napGear?.o;
      limp(me);
      p.stride = 0;
      const r = me.rot, j = me.jump;
      // One good pull, he's on his feet, and the strings go up without him.
      await animate(300, g, t => { me.rot = r * (1 - t); me.jump = j + 2 * s * easeInOut(t); p.armL = p.armR = LIMP + 2 * t; });
      me.rotAround = 'feet'; me.rot = 0;
      const top = me.jump;
      await animate(150, g, t => { me.jump = top * (1 - t * t); if (o) o.up = ABOVE + top / s * t * t; });
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side' });
      pulse(me, 'squash');
      me.napGear = null;
      if (o) {
        const a = o.up, gone = () => props.delete(o);
        o.loose = true;
        animate(700, g, t => { o.up = a + 75 * t * t; o.tip = 0.12 * Math.sin(t * 9); }).then(gone, gone);
      }
      await wait(200, g);
    },
    cutShort(me) {
      if (me.napGear?.o) props.delete(me.napGear.o);
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
    },
  },
};
