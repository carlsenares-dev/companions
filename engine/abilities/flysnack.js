// A fly for a snack: it buzzes round the frog's head, the frog's eyes following it round and round.
// Snap! Missed. The fly sits down on its head, of all places, and cleans its feet; the frog looks
// up, and waits. Off it goes again... and snap, this time.

import { clockNow } from '../clock.js';
import { may, env, easeInOut, wait, animate, lerp, chance } from '../core.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { flick, gulp } from './tonguesnap.js';
import { topAt } from './topof.js';
import { plainLook } from './ownlook.js';

const BODY = [[-1, 0, '#3A3346'], [0, 0, '#3A3346'], [1, 0, '#6A5E80'], [-1, 1, '#3A3346'], [0, 1, '#544A68']];
const WINGS = [[[-2, -1, '#CFE9F7'], [0, -2, '#E6F6FF'], [1, -1, '#CFE9F7']], [[-2, 1, '#CFE9F7'], [-1, -1, '#E6F6FF'], [1, 1, '#CFE9F7']]];

// The fly, where it is on screen; still: sitting, its wings folded.
function flyProp(me, x, y, perch = null) {
  const fly = { kind: 'fly', owner: me, x, y, still: false };
  fly.drawFront = now => {
    if (perch) {
      const { x, y } = perch(), feet = BODY.map(([c, r, color]) => [r ? c + fly.rub : c, r, color]);
      const put = px => blit(px, x + fly.x * me.s, y + fly.y * me.s, me.s, now, null);
      const ctx = env.ctx, alpha = ctx.globalAlpha;
      put(feet);
      ctx.globalAlpha = alpha * (1 - fly.fold);
      put(WINGS[0].map(([c, r]) => [c, r, '#708CAF']));
      ctx.globalAlpha = alpha * fly.fold;
      put([[-2, 0, '#708CAF']]);
      ctx.globalAlpha = alpha;
      return;
    }
    const px = fly.still ? [...BODY, [-2, 0, '#CFE9F7']] : [...BODY, ...WINGS[Math.floor(now / 45) % 2]];
    blit(px, Math.round(fly.x), Math.round(fly.y), me.s, now, null);
  };
  props.add(fly);
  return fly;
}

// A fly folds its wings on the frog's head and rubs its feet while the frog hardly dares blink.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { variant, eyes } = p;
  plainLook(me);
  const perch = () => ({ x: me.x - 2 * me.s, y: (topAt(me, -0.3)?.y ?? me.y - 11 * me.s) - 2 * me.s });
  const fly = flyProp(me, -2, -5, perch);
  Object.assign(fly, { alpha: 0, rub: 0, fold: 0 });
  try {
    p.eyes = 'up';
    await animate(1800, g, t => {
      fly.alpha = Math.min(1, t * 2);
      fly.fold = Math.max(0, 2.5 * t - 1.5);
      fly.x = Math.round(-2 * (1 - easeInOut(t)));
      fly.y = Math.round(-5 * (1 - easeInOut(t)));
    });
    p.variant = 'hum';
    await animate(4200, g, t => {
      fly.rub = Math.round(Math.sin(4 * Math.PI * t));
      p.eyes = t > 0.53 && t < 0.65 ? 'closed' : 'up';
    });
    await animate(1800, g, t => {
      fly.fold = Math.max(0, 1 - 2.5 * t);
      fly.x = Math.round(6 * easeInOut(t));
      fly.y = -Math.round(5 * easeInOut(t));
      fly.alpha = Math.min(1, (1 - t) * 2);
    });
  } finally {
    props.delete(fly);
    Object.assign(p, { variant, eyes });
  }
}

export default {
  label: 'Catches fly',
  size: 'small',
  async idle(g) {
    if (!may(g, 'big')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    plainLook(me);
    const dir = chance(0.5) ? 1 : -1, high = me.shapes.normal.bh, mid = { x: me.x, y: me.y - (high + 4) * s };
    const fly = flyProp(me, me.x - dir * 32 * s, mid.y - 8 * s);
    // It goes to a point in a wobbly line, its eyes (the frog's) on it.
    const goes = async (x, y, ms) => {
      const from = { x: fly.x, y: fly.y };
      await animate(ms, g, t => {
        fly.x = lerp(from.x, x, t) + 1.5 * s * Math.sin(clockNow() / 60); fly.y = lerp(from.y, y, t) + 1.5 * s * Math.sin(clockNow() / 85);
        p.eyes = fly.x < me.x - 4 * s ? 'left' : fly.x > me.x + 4 * s ? 'right' : 'up';
      });
    };
    const ahead = { x: me.x + dir * 17 * s, y: me.y - 8 * s };
    try {
      await goes(me.x - dir * 10 * s, mid.y, 700);
      // Round and round its head.
      for (let n = 0; n < 2; n++) {
        await animate(850, g, t => {
          const a = Math.PI + t * Math.PI * 2;
          fly.x = mid.x + dir * Math.cos(a) * 10 * s; fly.y = mid.y - Math.sin(t * Math.PI * 2) * 5 * s;
          p.eyes = Math.abs(Math.cos(a)) < 0.4 ? 'up' : Math.cos(a) * dir > 0 ? 'right' : 'left';
        });
      }
      await goes(ahead.x, ahead.y, 500);
      plainLook(me, dir);
      p.eyes = 'center';
      // Snap! And it isn't there any more.
      const snap = flick(g, { ...ahead }, { hold: 40 });
      snap.catch(() => {});
      await wait(110, g);
      await animate(260, g, t => { fly.x = lerp(ahead.x, me.x + dir * 3 * s, t); fly.y = lerp(ahead.y, me.y - (high + 1) * s, t) - 7 * s * Math.sin(Math.PI * t); });
      await snap;
      plainLook(me);
      Object.assign(fly, { still: true, x: me.x, y: me.y - (high - 2) * s });
      p.variant = 'hum';
      await wait(300, g);
      p.eyes = 'up';
      for (let k = 0; k < 4; k++) { fly.x = me.x + (k % 2 ? s : 0); await wait(230, g); }
      p.eyes = 'center';
      await wait(550, g);
      // Off it goes, not far.
      fly.still = false;
      p.variant = null;
      await goes(ahead.x, ahead.y + s, 480);
      plainLook(me, dir);
      p.eyes = 'center';
      const at = { x: fly.x, y: fly.y };
      await flick(g, at, { out: 60, stuck: () => fx.burst(at.x, at.y, s, ['#FFFFFF', '#CFE9F7'], 5, 8, 0, 220), reel: (k, tip) => { fly.still = true; fly.x = tip.x; fly.y = tip.y; } });
      props.delete(fly);
      await gulp(g);
      plainLook(me);
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      fx.star(me.x + 7 * s, me.y - (high + 1) * s, 450);
      await wait(700, g);
    } finally {
      props.delete(fly);
      Object.assign(p, { variant: null, eyes: 'center' });
      plainLook(me);
    }
  },
};
