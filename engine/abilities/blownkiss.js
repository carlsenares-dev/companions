// A kiss blown its way (Aphrodite): side-on, she kisses her fingertips, shuts her eyes and blows: a
// heart floats off them and drifts over to the pest on a gentle wave, growing as it goes, a trail
// of sparkles behind it. It touches the pest and bursts into little hearts: smitten, the pest swoons
// and floats up off the ground, rocking gently, hearts streaming from it, up and up until it's gone,
// and she waves it goodbye. In a duel the other swoons, lifted off its feet a moment in a cloud of
// hearts, and is set down again.
//
// The hearts are her love's colors (hearts.js). Any drawing can blow one: from its mouth, leaning back
// for a breath and then into it when it has no arms that reach there.

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf } from './weapons.js';
import { armsOf, mouthOf } from './anybody.js';
import { loveOf, heartProp, floatHeart, heartBurst, swoon, overHead, floatAway } from './hearts.js';

const LIPS = 2.45, BLOW = 1.5;      // her arm's turn up from hanging: fingertips to her lips, then held out to it
const SPEED = 90;                   // how fast the kiss drifts, her pixels per second

// Blowing one from the point lipsOf(me) on screen.
export function kissFrom(lipsOf) {
  return async (g, mite) => {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = loveOf(me), bow = armsOf(me) === 'block' ? 0 : dir * 0.12;
    const ground = () => groundOf(mite);
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 2 * s });
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    let kiss = null, dizzy = null;
    try {
      // Her fingertips to her lips, eyes shut: a little heart there.
      p.eyes = 'closed';
      await animate(260, g, t => { p.armR = lerp(0, LIPS, easeOut(t)); me.rot = -bow * easeOut(t); });
      const lips = () => lipsOf(me);
      kiss = heartProp(me, { ...lips(), size: 0 });
      await wait(260, g);
      // She blows: her hand opens toward it, and the kiss drifts off on a gentle wave.
      pulse(me, 'sideSquash');
      p.eyes = dir > 0 ? 'right' : 'left';
      const from = lips(), ms = Math.max(600, Math.min(1400, (Math.abs(target().x - from.x) / s / SPEED) * 1000));
      await animate(ms, g, t => {
        p.armR = lerp(LIPS, BLOW, easeOut(Math.min(1, t * 3)));
        me.rot = bow * (t < 0.2 ? lerp(-1, 1, easeOut(t * 5)) : 1 - easeInOut(Math.min(1, (t - 0.2) * 2)));
        const q = target(), k = easeInOut(t);
        kiss.x = lerp(from.x, q.x, k);
        kiss.y = lerp(from.y, q.y, k) + Math.sin(t * Math.PI * 3) * 2 * s - Math.sin(t * Math.PI) * 6 * s;
        kiss.size = t < 0.5 ? 1 : 2;
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: kiss.x - dir * 2 * s, y: kiss.y + rand(-1, 1) * s, vx: -dir * rand(2, 5) * s, vy: rand(-3, 1) * s,
          life: rand(300, 500), size: rand(0.35, 0.6), color: pick(light), shrink: true, fade: 0.9 });
      });
      // It touches the pest: a burst of little hearts, and it's smitten.
      const at = target();
      props.delete(kiss); kiss = null;
      heartBurst(me, at.x, at.y, 7, 14);
      fx.star(at.x, at.y - 3 * s, 360);
      mite.hit = 1;
      dizzy = swoon(me, () => overHead(mite, s), { n: 3, r: 4 });
      await wait(240, g);
      mite.hit = 0;
      p.armR = 'side';
      if (mite.foe) {
        // In a duel: swept off its feet a moment, in a cloud of hearts, and set down again.
        const x0 = mite.x, y0 = mite.y;
        await animate(900, g, t => {
          mite.y = y0 - Math.sin(Math.PI * t) * 8 * s;
          mite.x = x0 + Math.sin(t * Math.PI * 4) * 1.5 * s;
          if (Math.random() < 0.12) floatHeart(me, mite.x + rand(-3, 3) * s, mite.y - 4 * s, { size: 0 });
        });
        killMite(mite);
      } else {
        // It floats up off the ground, rocking, hearts streaming from it, up and away.
        p.eyes = 'up';
        let waved = false;
        await floatAway(g, me, mite, { swoon: dizzy, fn: t => {
          // She waves it goodbye.
          if (t > 0.4 && !waved) { waved = true; p.armR = 'up'; }
          if (waved) p.armR = Math.sin(t * Math.PI * 8) > 0 ? 'up' : 'reach';
        } });
      }
      props.delete(dizzy); dizzy = null;
    } finally {
      if (kiss) props.delete(kiss);
      if (dizzy) props.delete(dizzy);
      Object.assign(p, { armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  };
}

export default {
  label: 'Blows a kiss',
  range: 'far',
  attack: kissFrom(mouthOf),
};
