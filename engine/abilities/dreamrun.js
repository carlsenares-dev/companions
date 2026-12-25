// A dog's sleep: it turns round and round on the spot (it always does), flops down with its chin on
// its paws, and dreams. Every now and then a dream comes up over its head in a little cloud, a ball
// bouncing away, and its legs start running after it where it lies and its tail thumps on the
// ground. Waking, it has a long stretch, rump in the air.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, clamp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { strike, onFeet } from './catposes.js';
import { BALL } from './fetchball.js';

const DREAM = 3600;              // ms a dream lasts
const EVERY = [4500, 9000];      // ms between dreams
const naps = new WeakMap();

// The dream's cloud, its bottom middle at (0, 0), and the two puffs that lead up to it.
const CLOUD = ['..WWWWW...WWW..', '.WWWWWWWWWWWWW.', 'WWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWW', 'WWWWWWWWWWWWWWw', '.wWWWWWWWWWWww.', '...wwww..www...']
  .flatMap((row, r, rows) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 7, r - rows.length, ch === 'W' ? '#FFFFFF' : '#DDE4EE']])));
const PUFFS = [[[-1, -2, '#FFFFFF'], [0, -2, '#FFFFFF'], [-1, -1, '#DDE4EE'], [0, -1, '#DDE4EE']], [[0, -1, '#FFFFFF']]];

function dreamProp(me, nap) {
  const d = { kind: 'dream', redraw: now => (now > nap.from ? 'active' : me.sleeping && 'calm'), owner: me, drawFront(now) {
    const t = (now - nap.from) / DREAM;
    if (t < 0 || t > 1 || me.alpha <= 0) return;
    const s = me.s, k = Math.max(1, Math.round(s * 0.7)), ctx = env.ctx, a = ctx.globalAlpha;
    const x = me.x + me.face * 6 * s, y = me.y - 9 * s, w = Math.floor(now / 500) % 2;
    ctx.globalAlpha = a * clamp(Math.min(t * 6, (1 - t) * 6), 0, 1);
    blit(PUFFS[1], x, y, k, now, null);
    blit(PUFFS[0], x + me.face * 2 * k, y - 2 * k, k, now, null);
    const cx = x + me.face * 6 * k, cy = y - 5 * k - w * Math.max(1, Math.round(k / 2));
    blit(CLOUD, cx, cy, k, now, null);
    // The ball hopping away through it, over and over.
    const u = (now / 900) % 1, hop = Math.abs(Math.sin(u * Math.PI * 2)) * 3;
    blit(BALL, Math.round(cx + (u * 9 - 4.5) * me.face * k), Math.round(cy - (1 + hop) * k), k * 0.75, now, null);
    ctx.globalAlpha = a;
  } };
  props.add(d);
  return d;
}

export default {
  label: 'Turns round three times and dreams',
  sleep: {
    // No z's while it dreams: the cloud is up there.
    zeds: me => { const n = naps.get(me); return n && clockNow() - n.from < DREAM && clockNow() > n.from ? false : { x: me.x + me.face * 5 * me.s, y: me.y - 7.5 * me.s }; },
    async fallAsleep(g) {
      const me = g.me, s = me.s;
      if (!me.design.body.side?.variants?.nap1) return;
      naps.delete(me);
      // Round, and round, and round.
      const dir = Math.random() < 0.5 ? 1 : -1;
      for (let k = 0; k < 6; k++) {
        setShape(me, 'side', 'side', k % 2 ? -dir : dir);
        await animate(300, g, t => { me.jump = Math.sin(Math.PI * t) * 0.8 * s; });
      }
      me.jump = 0;
      // Flop.
      strike(me, 'nap1', dir);
      me.pose.eyes = 'closed';
      fx.puff(me.x, me.y - s, s);
      const nap = { from: clockNow() + rand(900, 1500), thought: null };
      nap.thought = dreamProp(me, nap);
      naps.set(me, nap);
      await wait(400, g);
    },
    // A dream now and then: its legs run and its tail thumps.
    sleeping(me, now) {
      const nap = naps.get(me), p = me.pose;
      if (!nap) return;
      const t = now - nap.from;
      if (t > DREAM) nap.from = now + rand(...EVERY);
      const runs = t > 500 && t < DREAM - 300;
      p.variant = runs && Math.floor(now / 130) % 2 ? 'nap2' : 'nap1';
      p.tail = runs ? 0.22 * Math.max(0, Math.sin(now / 95)) : 0;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, nap = naps.get(me);
      naps.delete(me);
      if (nap) props.delete(nap.thought);
      p.tail = 0;
      if (!nap) return;
      // The long stretch every dog has when it gets up.
      strike(me, 'bow', me.face);
      p.eyes = 'closed';
      await animate(900, g, t => { p.tail = 0.25 * Math.sin(Math.PI * t); });
      p.tail = 0; p.eyes = 'center';
      onFeet(me);
      await wait(150, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
  },
};
