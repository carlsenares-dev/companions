// Its sleep is the myth of the phoenix: it spreads its wings, bursts into flame and burns down to a
// little heap of glowing ashes, which smoulder while it sleeps, embers winking in them and the z's
// rising from them. Waking, the heap glows hotter, cracks open and a chick hatches out of it,
// blinks, looks about and shakes off the ash; then it grows back into the firebird in two bursts
// of flame and spreads its wings. Beaten in a duel it burns down the same way, and the ashes blow
// away ("fall" in its design's "fight"); a little later it's back.
//
// It needs the looks "spread" (wings spread wide), "ashes" and "ashes2" (the heap, its embers
// winking), "chick" and "fledgling" (growing back, in the heap), all as big as its drawing with
// the heap at the bottom. The fire is its own (fire.js); ablaze is how it burns white-hot.

import { clockNow } from '../clock.js';
import { rand, pick, wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { fireOf, burning, pillar } from './fire.js';
import { ablaze } from './firestreak.js';

const ASH = ['#B5ABA4', '#857A74', '#5A504C', '#D2CAC2'];
const SMOKE = ['#8E8580', '#A39A94', '#6E6662'];
const WINK = 650;                // ms each wink of the embers in the heap

// Ash or smoke rising off the heap at (x, y): n squares drifting up and fading.
function wisps(me, x, y, n, colors = SMOKE) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 3) * s, vx: rand(-2, 2) * s, vy: -rand(4, 10) * s,
    life: rand(600, 1000), size: rand(0.6, 1.1), color: pick(colors), shrink: true, fade: 0.6 });
}

// It spreads its wings, bursts into flame and burns down to the heap of ashes (quick: beaten in a
// duel, all at once). Afterwards it's the heap, sitting on its surface.
async function burnDown(g, fire, quick = false) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  Object.assign(p, { variant: 'spread', eyes: 'closed' });
  try {
    // Wings spread, a glow rising in its feathers.
    await animate(quick ? 260 : 700, g, t => {
      me.tint = ablaze(fire, 0.35 * t);
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-14, 14) * s, y: me.y - rand(4, 16) * s, vx: rand(-2, 2) * s, vy: -rand(6, 12) * s,
        life: rand(300, 500), size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
    });
    // Up in flames: its wings fold into the fire and it burns white-hot...
    pillar(me, me.x, me.y, fire, { w: 4, h: 22, ms: quick ? 1000 : 1500 });
    burning(me, me.x, me.y, fire, { wide: 7, tall: 9, life: quick ? 1200 : 1800 });
    fx.burst(me.x, me.y - 9 * s, s, fire.slice(0, 4), 16, 12, -8, 520);
    await animate(quick ? 200 : 360, g, t => {
      me.tint = ablaze(fire, 0.35 + 0.6 * t);
      if (t > 0.4) p.variant = null;
    });
    // ...and down to ashes.
    Object.assign(p, { variant: 'ashes', sit: true, legs: 'none' });
    me.tint = null;
    fx.burst(me.x, me.y - 6 * s, s, [...fire.slice(0, 3), ...ASH.slice(0, 2)], 14, 10, 10, 480);
    await wait(quick ? 450 : 900, g);
    wisps(me, me.x, me.y - 3 * s, 5);
  } finally { me.tint = null; }
}

export default {
  label: 'Burns to ashes and is reborn',
  sleep: {
    async fallAsleep(g) { await burnDown(g, fireOf(g.me)); },
    // The embers in the heap wink, and now and then a spark or a wisp of smoke rises.
    sleeping(me, now) {
      me.pose.variant = Math.floor(now / WINK) % 3 === 2 ? 'ashes2' : 'ashes';
      if (Math.random() < 0.015) {
        const s = me.s, fire = fireOf(me);
        fx.emit({ kind: 'square', x: me.x + rand(-3, 3) * s, y: me.y - 3 * s, vx: rand(-1, 1) * s, vy: -rand(5, 9) * s, life: rand(500, 800), size: 0.45, color: pick(fire.slice(0, 3)), fade: 0.9 });
      }
    },
    zeds: me => ({ x: me.x + 3 * me.s, y: me.y - 5 * me.s }),
    async wakeUp(g) {
      const me = g.me, s = me.s, p = me.pose, fire = fireOf(me);
      try {
        // The heap glows hotter and hotter...
        p.variant = 'ashes2';
        await animate(700, g, t => {
          me.tint = ablaze(fire, 0.5 * t);
          if (Math.random() < 0.4 * t) fx.emit({ kind: 'square', x: me.x + rand(-4, 4) * s, y: me.y - 3 * s, vx: rand(-2, 2) * s, vy: -rand(6, 12) * s, life: rand(300, 500),
            size: rand(0.4, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1 });
        });
        // ...and cracks open: a chick.
        me.tint = null;
        p.variant = 'chick'; p.eyes = 'closed';
        fx.burst(me.x, me.y - 3 * s, s, ASH, 12, 9, 20, 420);
        pulse(me, 'stretch');
        await wait(450, g);
        for (const look of ['center', 'left', 'right', 'center']) { p.eyes = look; await wait(look === 'center' ? 300 : 380, g); }
        // It shakes off the ash.
        me.rotAround = 'feet';
        await animate(420, g, t => { me.rot = 0.12 * Math.sin(t * Math.PI * 6) * (1 - t); });
        me.rot = 0;
        wisps(me, me.x, me.y - 4 * s, 4, ASH);
        await wait(250, g);
        // It grows back in two bursts of flame...
        pillar(me, me.x, me.y, fire, { w: 2, h: 11, ms: 500 });
        fx.burst(me.x, me.y - 5 * s, s, fire.slice(0, 4), 10, 9, -4, 380);
        p.variant = 'fledgling';
        await wait(650, g);
        pillar(me, me.x, me.y, fire, { w: 3, h: 18, ms: 600 });
        fx.burst(me.x, me.y - 8 * s, s, fire.slice(0, 4), 14, 12, -4, 440);
        // ...and spreads its wings, whole again.
        Object.assign(p, { variant: 'spread', sit: false, legs: 'stand', eyes: 'closed' });
        await animate(500, g, t => { me.tint = ablaze(fire, 0.5 * (1 - easeOut(t))); });
        me.tint = null;
        await wait(350, g);
        p.variant = null;
      } finally {
        me.tint = null; me.rot = 0;
        p.variant = null;
      }
    },
  },
  // Beaten in a duel: it goes up in flames, and the ashes blow away from the one that beat it.
  async fall(g, from) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), away = Math.sign(me.x - (from?.x ?? me.x - 1)) || 1;
    await burnDown(g, fire, true);
    const t0 = clockNow();
    await animate(700, g, t => {
      me.alpha = 1 - easeOut(t);
      if (Math.random() < 0.8) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y - rand(0, 3) * s, vx: away * rand(8, 18) * s, vy: -rand(2, 8) * s,
        life: rand(500, 800), size: rand(0.4, 0.8), color: clockNow() - t0 < 350 && Math.random() < 0.3 ? pick(fire.slice(0, 3)) : pick(ASH), shrink: true, fade: 0.85 });
    });
    me.alpha = 0;
    Object.assign(p, { variant: null, sit: false, legs: 'stand', eyes: 'center' });
    await wait(200, g);
  },
};
