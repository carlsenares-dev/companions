// The blue jackal's walk (Nila): slowly, his nose in the air, as a king walks. Behind him he leaves a trail of
// little blue paw prints, which dry and fade. It's how you can tell. In a hurry he forgets the king and runs.

import { clockNow } from '../clock.js';
import { env, rand } from '../core.js';
import { props } from '../stage.js';
import { bobWalk } from './patter.js';

const DRY = 4200;                // ms until a print has faded
const APART = 3.6;               // from one print to the next (his pixels)

const trails = new WeakMap();
// The prints on one surface; the prop goes by itself once the last one has dried (`until` says when).
function trailOn(me, ledge) {
  let trail = trails.get(me);
  if (trail && trail.ledge === ledge && props.has(trail)) return trail;
  trail = { kind: 'pawprints', owner: me, ledge, prints: [], until: clockNow() + DRY, draw(now) {
    const q = ledge.geom();
    trail.prints = trail.prints.filter(k => now - k.at < DRY);
    if (!q || (!trail.prints.length && now > trail.until)) { props.delete(trail); return; }
    const ctx = env.ctx, was = ctx.globalAlpha;
    for (const k of trail.prints) {
      const x = q.x1 + k.dx, h = Math.max(1, Math.round(k.s * 0.6));
      if (x < q.x1 || x > q.x2) continue;
      ctx.globalAlpha = was * 0.85 * (1 - (now - k.at) / DRY);
      ctx.fillStyle = k.color;
      ctx.fillRect(Math.round(x), Math.round(q.y) - h, 2 * k.s, h);
      ctx.fillRect(Math.round(x + k.face * 2.5 * k.s), Math.round(q.y) - h, Math.round(k.s * 0.8), h);
    }
    ctx.globalAlpha = was;
  } };
  props.add(trail);
  trails.set(me, trail);
  return trail;
}

export default {
  label: 'Paw prints',
  async walk(ledge, toX, g, opts) {
    const me = g.me;
    if (Math.abs(toX - me.x) < 0.5) return !!ledge.geom();    // already there
    let last = me.x;
    // (bobWalk asks for the rise of a step every frame.)
    const step = () => {
      const q = ledge.geom(), s = me.s;
      // On the way off an edge he leaves no trail behind.
      if (q && !me.fall && me.pose.legs === 'walk' && Math.abs(me.x - last) > APART * s) {
        last = me.x;
        const trail = trailOn(me, ledge), now = clockNow();
        trail.prints.push({ dx: me.x - q.x1 - me.face * rand(3, 5) * s, at: now, s, face: me.face, color: me.look.color('@I', 0, 0, now) });
        trail.until = now + DRY;
      }
      return me.hurry ? 1.6 : 0.7;
    };
    return bobWalk(ledge, toX, g, opts, step);
  },
};
