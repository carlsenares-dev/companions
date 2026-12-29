// Rolling up into a big snowball to get somewhere far (the Snowman): snow swirls up around him and
// packs into a big snowball with him inside (the tip of his carrot nose, a twig and the brim of his
// hat sticking out of it, going round as it rolls). The ball rolls off along his surface, or bounces
// over in an arc to somewhere else (ballroll.js), leaving a little trail of snow; there it rocks to a
// stop and bursts in a puff of snow, and he's standing in it and shakes himself off, now and then a
// little dizzy.

import { clockNow } from '../clock.js';
import { wait, animate, chance, easeOut } from '../core.js';
import { setShape, pulse, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { ballOf, rollTo, dizzy } from './ballroll.js';
import { settle } from './curlroll.js';
import { bigSnowball } from './snowball.js';
import { snowBits, sprinkle } from './snowfall.js';

const R = 8;                     // the ball's radius, its pixels

// The ball in its skin, with the bits of him sticking out: his nose the way he's going, a twig up
// behind, his hat's brim on top.
function packed(me, dir) {
  const now = clockNow(), color = tag => me.look.color(tag, 0, 0, now), [hi, snow, shade] = snowBits(me);
  const ahead = dir > 0 ? 0.25 : Math.PI - 0.25;
  return bigSnowball(me, { r: 0, colors: [hi, snow, shade, color('@~w')],
    bits: [[ahead, 3, color('@O')], [ahead + dir * 2.4, 3, color('@T')], [-Math.PI / 2 - dir * 0.3, 2, color('@K')]] });
}

export default {
  label: 'Snowball ride',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, s = me.s, end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    setShape(me, 'normal', 'front');
    const big = packed(me, dir);
    big.x = me.x; big.y = me.y;
    try {
      // The snow swirls up and packs round him.
      me.pose.eyes = 'up';
      for (let k = 0; k < 3; k++) sprinkle(me, me.x + (k - 1) * 4 * s, me.y - 2 * s, 4, 1.2);
      await animate(560, g, t => { big.r = R * easeOut(t); if (t > 0.7) me.alpha = 0; });
      me.alpha = 0;
      await wait(160, g);
      // Off it rolls, a rock back first to get going.
      let trail = 0;
      const ball = ballOf(me, R, b => {
        big.angle = b.angle; big.x = me.x; big.y = me.y - b.air;
        if (!b.air && Math.abs(b.angle - trail) > 1.2) { trail = b.angle; sprinkle(me, me.x - b.dir * R * me.s, me.y - me.s, 2, 0.5); }
      });
      ball.dir = dir;
      await animate(320, g, t => { ball.angle = -dir * 0.35 * Math.sin(Math.PI * t); ball.frame(ball); });
      ball.angle = 0;
      await rollTo(spot, g, from, ball);
      await settle(g, ball);
      // It bursts, and there he is.
      for (let k = 0; k < 4; k++) sprinkle(me, me.x + (k - 1.5) * 4 * me.s, me.y - R * me.s, 5, 1.6);
    } finally {
      props.delete(big);
      me.alpha = 1; me.jump = 0; me.rot = 0; me.rotAround = 'feet';
      me.pose.eyes = 'center';
    }
    pulse(me, 'squash');
    await animate(360, g, t => { me.rot = 0.08 * Math.sin(t * 4 * Math.PI) * (1 - t); });
    me.rot = 0;
    if (chance(0.3)) await dizzy(g, 900);
    await wait(150, g);
  },
};
