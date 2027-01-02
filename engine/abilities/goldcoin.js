// A gold coin for the pest, the leprechaun's trick: he flips one with his thumb (up it spins,
// glinting, and he catches it), then rolls it off along the ground, past the pest and away. The pest
// can't resist and scurries after it, and when it catches up the coin turns into a dry leaf in a puff
// (fairy gold!); the pest, fooled, slinks off and is gone. He chuckles into his beard. In a duel the
// other trots after the coin a few steps, and being fooled costs it a hit.
//
// coinPx() is a coin, face on or turning, for other moves with coins.

import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { ledgeOf, groundOf } from './weapons.js';
import { GOLD } from './potofgold.js';

// A coin spinning: face on, turned, edge on, turned (its middle at (0, 0)).
const SPIN = [
  ['.j.', 'jJY', '.Y.'],
  ['.j', 'JY', '.Y'],
  ['j', 'Y', 'Y'],
  ['j.', 'YJ', 'Y.'],
].map(rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r - 1, GOLD[ch]]]))));
export const coinPx = (spin = 0) => SPIN[((Math.floor(spin) % 4) + 4) % 4];
const LEAF = [[-1, 0, '#A8743A'], [0, 0, '#C8913F'], [0, -1, '#C8913F'], [1, -1, '#A8743A'], [1, -2, '#8A5A2B']];
const DUST = ['#EDE7DF', '#D8CFC2'];

export default {
  label: 'Gold coin',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1;
    const coin = { kind: 'coin', owner: me, x: me.x, y: me.y, spin: 0, leaf: false, alpha: 1, drawFront(now) {
      blit(coin.leaf ? LEAF : coinPx(coin.spin), coin.x - s / 2, coin.y - s / 2, s, now, null);
    } };
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      // A coin from his pocket, flipped with his thumb: up it spins, and he catches it.
      p.armR = 'hold';
      await wait(220, g);
      const h = handPoint(me, 'R');
      Object.assign(coin, { x: h.x, y: h.y - s });
      props.add(coin);
      fx.star(h.x, h.y - 2 * s, 380);
      p.eyes = 'up';
      await animate(620, g, t => { const q = handPoint(me, 'R'); coin.x = q.x; coin.y = q.y - s - 4 * 10 * s * t * (1 - t); coin.spin = t * 10; });
      coin.spin = 0;
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(250, g);
      // He rolls it off along the ground, past the pest and away.
      const ground = groundOf(mite), geo = ledgeOf(mite)?.geom();
      const land = mite.x + dir * 6 * s;
      const away = geo ? clamp(mite.x + dir * 48 * s, geo.x1 + 3 * s, geo.x2 - 3 * s) : mite.x + dir * 30 * s;
      // (In a duel it stops where the other gets to it, and goes off right in front of it.)
      const wide = mite.foe ? mite.foe.shape.bw * mite.s : 0, far = mite.foe && dir * (away - mite.x) > wide + 17 * s ? mite.x + dir * (wide + 15 * s) : away;
      p.armR = 'down';
      const x0 = coin.x, y0 = coin.y;
      await animate(380, g, t => { coin.x = lerp(x0, land, t); coin.y = lerp(y0, ground - s, t) - 8 * s * t * (1 - t); coin.spin += 0.6; });
      p.armR = 'side';
      fx.star(coin.x, coin.y - s, 300);
      const roll = clamp(Math.abs(away - land) / s * 22, 300, 1300);
      // The pest goes after it (in a duel the other trots after it a few steps: taken by the trick).
      let chase;
      if (mite.foe) {
        const fx0 = mite.x, follow = dir * (far - dir * (wide - s) - mite.x) > 0 ? far - dir * (wide - s) : mite.x;
        chase = animate(roll, g, t => { mite.x = lerp(fx0, follow, easeOut(t)); });
      } else chase = wait(150, g).then(() => miteTo(g, mite, far - dir * 3 * s, roll + 150));
      chase.catch(() => {});
      // (... and at the end it jumps up at that one's face.)
      const up = mite.foe ? Math.min(7, Math.round((mite.foe.shape.bh + mite.foe.shape.leg) * 0.6)) * s : 0;
      // (Turned to face you that one can be a lot narrower than it was side-on: the coin is right by it at the end.)
      const caught = () => { const box = mite.mode === 'held' && mite.foe.bbox; return box ? dir * Math.min(dir * coin.x, dir * (dir > 0 ? box.r : box.l) + 2 * s) : coin.x; };
      await animate(roll, g, t => { coin.x = lerp(land, far, easeOut(t)); coin.x = lerp(coin.x, caught(), clamp((t - 0.7) / 0.3, 0, 1)); coin.y = ground - s - up * easeOut(clamp((t - 0.8) / 0.2, 0, 1)); coin.spin += 0.5; });
      await chase;
      // Fairy gold: a puff, and it's a dry leaf.
      fx.burst(coin.x, coin.y, s, DUST, 6, 6, 0, 300);
      if (mite.foe) { fx.burst(coin.x, coin.y, s, [GOLD.Y, GOLD.J, '#FFFFFF'], 20, 22, 30, 460); fx.star(coin.x - dir * s, coin.y - 2 * s, 420); }
      fx.puff(coin.x, coin.y - s, s, '#FFF3C4');
      coin.leaf = true;
      mite.hit = 1;
      await animate(380, g, t => { coin.y = ground - s - up * (1 - t * t); });
      mite.hit = 0;
      // Fooled, the pest slinks off and is gone.
      if (!mite.foe && mite.alive) {
        const away = geo ? clamp(mite.x + dir * 12 * s, geo.x1, geo.x2) : mite.x + dir * 12 * s;
        const leave = miteTo(g, mite, away, 700);
        leave.catch(() => {});
        await animate(700, g, t => { mite.alpha = 1 - t; });
        await leave;
        mite.alive = false;
        props.delete(mite);
      }
      // He chuckles into his beard.
      p.variant = 'cheer';
      p.eyes = 'closed';
      for (let k = 0; k < 3; k++) await animate(170, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
      me.bob = 0;
      await animate(300, g, t => { coin.alpha = 1 - t; });
    } finally {
      props.delete(coin);
      Object.assign(p, { armR: 'side', variant: null, eyes: 'center' });
      me.bob = 0;
    }
    await wait(150, g);
  },
};
