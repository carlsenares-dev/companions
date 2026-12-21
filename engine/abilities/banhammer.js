// The ban hammer, Discord's way with a pest: it turns to it, raises an arm, and a huge
// hammer appears in its hand with a sparkle. While the pest comes closer it winds back, then
// brings it down in one big swing: BAM, dust flies, it shakes with the blow, and the pest is
// banned: a red "no" sign pops up over it and it's gone. The hammer goes away in a puff.
//
// The hammer turns smoothly around its grip in the companion's hand (a stick arm's hand, from its
// last drawing), so it works for any companion with arms.

import { env, wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';

// The hammer standing on its grip at (0, 0): a steel head with a blurple band on a wooden handle.
const HAMMER = sprite(`
.AAAAA.
BBBBBBB
NNNNNNN
CCCCCCC
.DDDDD.
...w...
...W...
...w...
...W...
...w...
...g...
...g...
`, { A: '#E3E6EB', B: '#BFC4CC', N: '#5865F2', C: '#9AA0AA', D: '#6D737D', w: '#9A6A3E', W: '#87592F', g: '#3A2A1E' }, -3, -11);
const HEAD = 9;                              // from the grip to the middle of the head, in its pixels
// The ban sign: a red circle with a line through it.
const BAN = sprite(`
.RRRRR.
RR...RR
R.R...R
R..R..R
R...R.R
RR...RR
.RRRRR.
`, { R: '#ED4245' }, -3, -3);
const DUST = ['#E9E2D8', '#CFC6B8', '#FFFFFF'];
const BACK = 0.8;                            // how far it winds back past upright (radians)

export default {
  label: 'Ban hammer',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    // Where its hand is (as last drawn): the hammer's grip.
    const grip = () => { const h = me.rig?.hand[arm] || [dir * 9, -7]; return { x: me.x + (h[0] + 0.5) * me.s, y: me.y - me.jump + me.bob + (h[1] + 0.5) * me.s }; };
    const hammer = { kind: 'hammer', owner: me, angle: 0, draw(now) {
      const at = grip(), ctx = env.ctx;
      ctx.save();
      ctx.translate(Math.round(at.x), Math.round(at.y)); ctx.rotate(dir * hammer.angle);
      ctx.imageSmoothingEnabled = true;
      blit(HAMMER, -me.s / 2, -me.s / 2, me.s, now, null, null, ctx);
      ctx.restore();
    } };
    try {
      // Arm up, and the hammer is in its hand.
      p[key] = 'up'; await wait(220, g);
      props.add(hammer);
      const top = grip();
      fx.star(top.x, top.y - HEAD * s, 450);
      // The pest comes to where the hammer will land, while it winds back.
      const up = grip(), hold = { x: up.x + dir * s, y: up.y + 2 * s };   // its hand held out, a pixel further and two lower
      const drop = me.y - 2.5 * s - hold.y, reach = Math.sqrt(Math.max(0, HEAD * HEAD * s * s - drop * drop));
      miteTo(g, mite, hold.x + dir * reach, 700).catch(() => {});
      await animate(700, g, t => { hammer.angle = -BACK * easeInOut(t); });
      await wait(150, g);
      // Down it comes: faster and faster, onto the pest.
      const hit = Math.atan2(Math.abs(mite.x - hold.x), -(mite.y - 2.5 * s - hold.y));
      await animate(150, g, t => { hammer.angle = lerp(-BACK, hit, t * t); if (t > 0.4) p[key] = 'hold'; });
      // BAM.
      mite.hit = 1;
      fx.burst(mite.x, mite.y - s, s, DUST, 14, 12, 40, 420);
      p.eyes = 'wide';
      await animate(260, g, t => { me.bob = Math.round(Math.sin(t * 40) * (1 - t) * 0.8 * s); });
      me.bob = 0;
      // Banned: the sign pops up over it, in front of everyone.
      const sign = { kind: 'ban', owner: me, x: mite.x, y: mite.y - 8 * s, k: Math.max(1, Math.round(s * 0.5)),
        drawFront(now) { blit(BAN, sign.x - sign.k / 2, sign.y - sign.k / 2, sign.k, now, null); } };
      props.add(sign);
      const y0 = sign.y;
      await animate(700, g, t => { sign.k = Math.max(1, Math.round(s * (t < 0.15 ? 0.5 : 0.8))); sign.y = y0 - easeOut(Math.min(1, t * 3)) * 2 * s; });
      props.delete(sign);
      killMite(mite);
      fx.burst(sign.x, sign.y - 2 * s, s, ['#ED4245', '#FF9A9C', '#FFFFFF'], 10, 7, 0, 360);
      // The hammer goes back up and is gone.
      p[key] = 'up';
      await animate(220, g, t => { hammer.angle = lerp(hit, 0, easeOut(t)); });
      const end = grip();
      fx.puff(end.x, end.y - 5 * s, s);
    } finally {
      props.delete(hammer);
      p[key] = 'side'; me.bob = 0;
    }
    if (mite.alive) killMite(mite);
    p.eyes = 'center';
    await wait(200, g);
  },
};
