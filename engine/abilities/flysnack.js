// A fly for a snack: it buzzes round the frog's head, the frog's eyes following it round and round.
// Snap! Missed. The fly sits down on its head, of all places, and cleans its feet; the frog looks
// up, and waits. Off it goes again... and snap, this time.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, chance } from '../core.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { flick, gulp } from './tonguesnap.js';
import { plainLook } from './ownlook.js';

const BODY = [[-1, 0, '#3A3346'], [0, 0, '#3A3346'], [1, 0, '#6A5E80'], [-1, 1, '#3A3346'], [0, 1, '#544A68']];
const WINGS = [[[-2, -1, '#CFE9F7'], [0, -2, '#E6F6FF'], [1, -1, '#CFE9F7']], [[-2, 1, '#CFE9F7'], [-1, -1, '#E6F6FF'], [1, 1, '#CFE9F7']]];

// The fly, where it is on screen; still: sitting, its wings folded.
function flyProp(me, x, y) {
  const fly = { kind: 'fly', owner: me, x, y, still: false };
  fly.drawFront = now => {
    const px = fly.still ? [...BODY, [-2, 0, '#CFE9F7']] : [...BODY, ...WINGS[Math.floor(now / 45) % 2]];
    blit(px, Math.round(fly.x), Math.round(fly.y), me.s, now, null);
  };
  props.add(fly);
  return fly;
}

export default {
  label: 'Catches a fly, the second time',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    plainLook(me);
    const dir = chance(0.5) ? 1 : -1, high = me.shapes.normal.bh, mid = { x: me.x, y: me.y - (high + 4) * s };
    const fly = flyProp(me, me.x - dir * 34 * s, mid.y - 9 * s);
    // It goes to a point in a wobbly line, its eyes (the frog's) on it.
    const goes = async (x, y, ms) => {
      const from = { x: fly.x, y: fly.y };
      await animate(ms, g, t => {
        fly.x = lerp(from.x, x, t) + 1.5 * s * Math.sin(clockNow() / 60); fly.y = lerp(from.y, y, t) + 1.5 * s * Math.sin(clockNow() / 85);
        p.eyes = fly.x < me.x - 5 * s ? 'left' : fly.x > me.x + 5 * s ? 'right' : 'up';
      });
    };
    const ahead = { x: me.x + dir * 19 * s, y: me.y - 10 * s };
    try {
      await goes(me.x - dir * 12 * s, mid.y, 700);
      // Round and round its head.
      for (let n = 0; n < 2; n++) {
        await animate(850, g, t => {
          const a = Math.PI + t * Math.PI * 2;
          fly.x = mid.x + dir * Math.cos(a) * 12 * s; fly.y = mid.y - Math.sin(t * Math.PI * 2) * 5 * s;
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
      fx.star(me.x + 8 * s, me.y - (high + 1) * s, 450);
      await wait(700, g);
    } finally {
      props.delete(fly);
      Object.assign(p, { variant: null, eyes: 'center' });
      plainLook(me);
    }
  },
};
