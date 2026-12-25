// A long, long tongue (the Kasa-obake's): it turns to the pest, opens its mouth, and out whips the
// tongue, sticks, and lifts it off its feet: up over its head and back, like casting a fishing rod,
// and forward again with a snap that sends it flying. The tongue slips back in, and it smacks its
// lips.
//
// For any design with the side look "mouth", the mouth open: the tongue comes out at the front end of
// the dark inside (letter m), in the palette letters t (at the mouth), u and v (the tip), so it
// follows the skin. openMouth, mouthAt and tongueProp are for other moves with it (licksurprise.js).

import { env, wait, animate, lerp, easeInOut, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite, miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { groundOf } from './weapons.js';

const REACH = 16;                // how close it lets a pest come, its pixels
const REEL = 10;                 // how long the tongue is as it swings round, its pixels
const OVER = 2.45, LET_GO = 1.15;   // how far back over its head it swings, and where it lets go (radians up from straight ahead)
const FAR = 25;                  // how far the pest flies, its pixels

const mouthLook = me => me.design.body.side.variants.mouth.art;

// Side-on with its mouth open, at once.
export function openMouth(me) {
  const art = mouthLook(me);
  me.pose.variant = 'mouth';
  me.shape = { bw: art[0].length, bh: art.length, leg: me.shape.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// Where its tongue comes out, on screen.
export function mouthAt(me) {
  const art = mouthLook(me), row = art.findIndex(line => line.includes('m')), col = art[row].lastIndexOf('m'), s = me.s;
  return { x: me.x + me.face * (col + 0.5 - Math.floor(art[0].length / 2)) * s, y: me.y - me.jump - (me.shape.leg + art.length - row - 0.5) * s };
}

// The tongue from `root` to `tip` (points, read live), `bend` of its pixels off a straight line:
// thick at the mouth, thin at the end, with a sticky tip. In front of everyone; a prop to delete
// when it's back in.
export function tongueProp(me, root, tip) {
  const tongue = { kind: 'longtongue', owner: me, bend: 0, drawFront(now) {
    const s = me.s, ctx = env.ctx, dx = tip.x - root.x, dy = tip.y - root.y, len = Math.hypot(dx, dy);
    if (len < s) return;
    const n = Math.ceil(len / (s * 0.6)), [mid, light, end] = ['@t', '@u', '@v'].map(tag => me.look.color(tag, 0, 0, now));
    const dot = (x, y, size, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), Math.round(size), Math.round(size)); };
    for (let i = 0; i <= n; i++) {
      const t = i / n, off = 4 * tongue.bend * s * t * (1 - t);
      const x = root.x + dx * t - (dy / len) * off, y = root.y + dy * t + (dx / len) * off;
      dot(x, y, s * (i === n ? 2 : t < 0.5 ? 1.7 : 1.2), t < 0.45 ? mid : t < 0.85 ? light : end);
    }
  } };
  props.add(tongue);
  return tongue;
}

export default {
  label: 'Flings it with its long tongue',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    let tongue = null;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(260, g);
      await miteTo(g, mite, me.x + dir * REACH * s, 600);
      await wait(140, g);
      openMouth(me);
      await wait(120, g);
      const m = mouthAt(me), tip = { ...m }, ground = groundOf(mite);
      tongue = tongueProp(me, m, tip);
      // Out it whips, and sticks.
      const at = { x: mite.x, y: mite.y - 2 * s };
      await animate(110, g, t => { tip.x = lerp(m.x, at.x, t); tip.y = lerp(m.y, at.y, t); tongue.bend = -dir * 3 * Math.sin(Math.PI * t); });
      mite.hit = 1;
      await wait(110, g);
      mite.hit = 0;
      // Up over its head and back, and forward again: snap.
      mite.ledge = null;
      const a0 = Math.atan2(m.y - at.y, (at.x - m.x) * dir), r0 = Math.hypot(at.x - m.x, at.y - m.y), r1 = REEL * s;
      const swing = (a, r) => {
        tip.x = m.x + dir * Math.cos(a) * r; tip.y = m.y - Math.sin(a) * r;
        mite.x = tip.x; mite.y = tip.y + 2 * s;
      };
      await animate(360, g, t => { const k = easeInOut(t); swing(lerp(a0, OVER, k), lerp(r0, r1, k)); tongue.bend = -dir * 2.5 * Math.sin(Math.PI * t); me.rot = -dir * 0.1 * k; });
      await wait(90, g);
      await animate(130, g, t => { swing(lerp(OVER, LET_GO, t * t), r1 * (1 + 0.3 * t)); tongue.bend = dir * 3 * t; me.rot = dir * lerp(-0.1, 0.12, t); });
      const from = { x: mite.x, y: mite.y };
      fx.star(from.x, from.y, 300);
      const flight = (async () => {
        await animate(560, g, t => {
          mite.x = from.x + dir * FAR * s * t; mite.y = lerp(from.y, ground, t * t) - 5 * s * Math.sin(Math.PI * t);
          mite.face = Math.floor(t * 12) % 2 ? 1 : -1;           // tumbling
        });
        mite.y = ground;
        killMite(mite);
      })();
      flight.catch(() => {});
      // The tongue slips back in.
      const out = { ...tip };
      await animate(190, g, t => { const k = easeOut(t); tip.x = lerp(out.x, m.x, k); tip.y = lerp(out.y, m.y, k); me.rot = dir * 0.12 * (1 - k); });
      props.delete(tongue);
      p.variant = null; setShape(me, 'side', 'side', dir);
      await flight;
      // Smack.
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) { openMouth(me); await wait(90, g); p.variant = null; setShape(me, 'side', 'side', dir); await wait(130, g); }
      p.eyes = 'center';
      setShape(me, 'normal', 'front');
      await wait(180, g);
    } finally {
      if (tongue) props.delete(tongue);
      me.rot = 0;
      p.variant = null; p.eyes = 'center';
    }
  },
};
