// PostgreSQL housekeeping, elephant style: his trunk is the vacuum. Air rushes into it, he braces
// himself against the pull, and the pest is dragged off its feet, spinning and shrinking, and gone
// with a gulp.
import { clockNow } from '../clock.js';
import { wait, animate, tick, lerp, clamp, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { trunkTip } from './slonikparts.js';

const AIR = ['#FFFFFF', '#DDF2FF', '#BFE4F7'];

// Air rushing into his trunk from in front of it, in streaks.
function wind(me) {
  const m = trunkTip(me), s = me.s, dir = me.face;
  for (let i = 0; i < 2; i++) {
    const d = rand(8, 26) * s, x = m.x + dir * d, y = m.y + rand(-1, 1) * d * 0.35, t = rand(160, 260);
    fx.emit({ kind: 'square', x, y, vx: (m.x - x) / (t / 1000), vy: (m.y - y) / (t / 1000), life: t, size: rand(0.35, 0.6), color: pick(AIR), fade: 0.85 });
  }
}

// The pest (or, in a duel, the other one) dragged to his trunk over ms, spinning and shrinking, and
// gone into it, him leaning back against the pull.
async function suckIn(g, mite, ms) {
  const me = g.me, p = me.pose, t0 = clockNow(), x0 = mite.x, y0 = mite.y, s0 = mite.s;
  me.rotAround = 'feet';
  p.legs = 'walk'; p.stride = -0.5;                               // braced
  try {
    while (clockNow() - t0 < ms) {
      await tick(g);
      const t = (clockNow() - t0) / ms;
      wind(me);
      me.rot = -me.face * (0.06 + 0.02 * Math.sin(clockNow() / 40));
      // It holds on at first (a wobble), then it's off and flying in.
      const m = trunkTip(me), u = clamp((t - 0.15) / 0.85, 0, 1), k = u * u;
      mite.x = lerp(x0, m.x, k) + (k === 0 ? Math.sin(t * 90) * 0.5 * me.s : 0);
      mite.y = lerp(y0, m.y, k) - Math.sin(Math.PI * k) * 3 * me.s;
      mite.s = Math.max(0.5, s0 * (1 - 0.75 * k));
      if (k > 0) mite.face = Math.floor(t * 20) % 2 ? 1 : -1;
    }
  } finally { me.rot = 0; p.legs = 'stand'; p.stride = 0; }
  mite.alpha = 0;
  // A gulp.
  const m = trunkTip(me);
  fx.burst(m.x, m.y, me.s, AIR, 8, 6, 0, 260);
  await wait(320, g);
}

export default {
  label: 'VACUUMs pests away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    p.variant = 'vacuum';
    const original = { x: mite.x, y: mite.y, s: mite.s };
    try {
      await wait(240, g);
      mite.ledge = null;
      await suckIn(g, mite, 1100);
      if (mite.foe) {
        // A companion gets sneezed straight back out, at its own size. A missed pull stays empty.
        const caught = mite.mode === 'held';
        mite.hit = 1;
        if (caught) {
          await wait(180, g);
          const from = trunkTip(me);
          mite.alpha = 1;
          fx.burst(from.x, from.y, me.s, ['#FFFFFF', ...mite.colors], 8, 8, 0, 280);
          await animate(340, g, t => {
            mite.s = lerp(original.s * 0.25, original.s, t);
            mite.x = lerp(from.x, original.x + dir * 5 * me.s, t);
            mite.y = lerp(from.y, original.y, t) - Math.sin(Math.PI * t) * 3 * me.s;
          });
        }
        mite.hit = 0;
      } else {
        mite.alive = false;
        props.delete(mite);
        p.eyes = 'closed';
        await animate(260, g, t => { me.rot = -dir * 0.045 * Math.sin(Math.PI * t); });
      }
    } finally {
      me.rot = 0; p.variant = null; p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
