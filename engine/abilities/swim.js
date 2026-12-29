// Swimming through the air, like a whale through the sea (Moby Dock): it turns to where it's going
// and swims there in long, slow waves, nose up as it rises and down as it dives (a smooth turn of
// the whole drawing), rocking a little with each beat of its tail, a trail of bubbles rising behind
// it. A short move along a surface is a short, low swim. bubble() is for its other moves too (it
// blows bubbles in its sleep).

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, tick, wait, animate, rand } from '../core.js';
import { spotPoint, setShape, pointOf } from '../companion.js';
import * as fx from '../particles.js';

const SPEED = 13;       // its pixels per second (a whale takes its time; walking is 12)
const WAVE = 34;        // one rise or dip every this many of its pixels along the way
const PITCH = 0.26;     // how far it noses up or down at most (radians)
const BEAT = 0.035;     // how far it rocks with each beat of its tail (radians)

// A bubble: a little ring, lit on its upper side, that rises and wobbles until it's gone.
const RING = [[1, 0, '#F2FBFF'], [0, 1, '#F2FBFF'], [2, 1, '#A8E2F7'], [1, 2, '#A8E2F7']];
export function bubble(x, y, s, big = false) {
  const k = Math.max(1, Math.round(s * (big ? 0.6 : 0.4)));
  fx.emit({ kind: 'sprite', art: RING, x: x - 1.5 * k, y: y - 1.5 * k, vx: rand(-1, 1) * s, vy: -rand(4, 7) * s, life: rand(900, 1400), scale: k, wobble: true, fade: 0.9, redraw: 'drift' });
}

// Its back end, a little above its middle (a whale's tail), where the bubbles come from.
const tailOf = me => pointOf(me, [1, Math.floor(me.design.body.art.length * 0.45)]);

export default {
  label: 'Swims in air',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, dir = Math.sign(end.x - x0) || me.face || 1;
    if (dir !== me.face) { setShape(me, 'normal', 'front', dir); await wait(320, g); }   // it turns around first
    const dist = Math.hypot(end.x - x0, end.y - y0), pace = me.design.moves?.pace ?? 1;
    const dur = clamp(dist / (SPEED * s * pace), 0.9, 9) * (me.hurry ? 500 : 1000);   // in a hurry, twice as fast
    const peak = Math.min(y0, end.y) - clamp(dist * 0.15, 2 * s, 10 * s);   // a short swim stays low
    // The waves: a whole number of them, so it still ends exactly on the spot.
    const waves = Math.max(1, Math.round(dist / (WAVE * s))), sway = clamp(dist * 0.05, 0.5 * s, 3 * s);
    const at = (t, to) => ({
      x: lerp(x0, to.x, easeInOut(t)),
      y: (t < 0.5 ? lerp(y0, peak, easeInOut(t * 2)) : lerp(peak, to.y, easeInOut((t - 0.5) * 2))) - Math.sin(Math.PI * waves * t) * sway,
    });
    me.rotAround = 'center';
    let pitch = 0, last = { x: x0, y: y0 }, nextBubble = 0;
    try {
      for (const t0 = clockNow(); ;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        const pt = at(t, end);
        // Nose along the way it's going, eased in and out at the ends, plus the beat of its tail.
        const dx = Math.abs(pt.x - last.x), dy = pt.y - last.y;
        const aim = dx + Math.abs(dy) > 0.05 ? clamp(Math.atan2(dy, dx), -PITCH, PITCH) * Math.min(1, t * 5, (1 - t) * 5) : 0;
        pitch = lerp(pitch, aim, 0.12);
        last = pt;
        me.x = pt.x; me.y = pt.y;
        me.rot = dir * pitch + BEAT * Math.sin(now / 170) * Math.min(1, t * 4, (1 - t) * 4);
        if (now > nextBubble && t < 0.92) {
          nextBubble = now + rand(130, 260);
          const tail = tailOf(me);
          bubble(tail.x - dir * rand(0, 2) * s, tail.y + rand(-1, 1) * s, s, Math.random() < 0.3);
        }
        if (t >= 1) break;
      }
      const r0 = me.rot;
      await animate(160, g, t => { me.rot = r0 * (1 - t); });
    } finally {
      me.rot = 0; me.rotAround = 'feet';
    }
  },
};
