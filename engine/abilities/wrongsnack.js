// The wrong snack (the frog, with the bee on screen): something yellow buzzes by, out shoots its
// tongue, gulp... and its cheeks begin to hum. That wasn't a fly. Out comes the bee again, wet and
// cross. "Sorry!" The frog has a flower for her, and that makes up for it.
//
// oops() is the meeting itself, with both run tokens (the frog's first), for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, scaleOf, spotScale } from '../companion.js';
import { hooks, standHere, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { friendNow } from './bitride.js';
import { beside, sameSurface, asOne } from './company.js';
import { drops } from './water.js';
import { LOOKS } from './pond.js';
import { flick } from './tonguesnap.js';
import { bloomProp, PETALS } from './beebloom.js';
import { plainLook } from './ownlook.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity

export async function oops(gF, gB) {
  const F = gF.me, B = gB.me, s = F.s, p = F.pose, q = B.pose;
  const full = () => (B.anchor ? spotScale(B, B.anchor) : scaleOf(B));     // her size (it can be changed meanwhile)
  standHere(F); standHere(B);
  let flower = null;
  try {
    // The bee comes by, humming to herself.
    const spot = beside(F, Math.sign(B.x - F.x) || 1);
    if (!spot) return;
    await travelTo(spot, gB);
    if (!sameSurface(F, B)) return;
    const dir = Math.sign(B.x - F.x) || 1, home = B.x;
    setShape(B, 'normal', 'front');
    q.eyes = 'closed';
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(700, gF);
    // A snack!
    p.eyes = 'wide';
    pulse(F, 'stretch');
    await wait(300, gF);
    plainLook(F, dir);
    p.eyes = 'center';
    await wait(150, gF);
    const from = { x: B.x, y: B.y - 8 * s };
    B.moving = true;
    B.rotAround = 'center';
    await flick(gF, { x: from.x - dir * 6 * s, y: from.y }, {
      stuck() { q.eyes = 'wide'; pulse(B, 'squash'); },
      hold: 160, back: 300,
      reel(k, tip) {
        B.s = Math.max(1, Math.round(lerp(full(), full() * 0.3, k)));
        B.x = tip.x + dir * 6 * s * (1 - k); B.jump = B.y - tip.y - 8 * B.s; B.rot = dir * 5 * k;
      },
    });
    B.alpha = 0;
    // Its cheeks hum.
    plainLook(F);
    Object.assign(p, { variant: 'hum', eyes: 'closed' });
    pulse(F, 'squash');
    await wait(450, gF);
    p.eyes = 'wide';
    F.rotAround = 'feet';
    for (let n = 0; n < 3; n++) {
      await animate(260, gF, t => { F.rot = 0.05 * Math.sin(t * Math.PI * 8); });
      pulse(F, 'squash');
      p.eyes = n % 2 ? 'left' : 'right';
      for (const side of [-1, 1]) fx.emit({ kind: 'square', x: F.x + side * 10 * s, y: F.y - 7 * s, vx: side * 14 * s, vy: rand(-3, 3) * s, life: 300, size: 0.6, color: '#FFC83D', fade: 0.9 });
      await wait(140, gF);
    }
    F.rot = 0;
    // And out she comes again.
    Object.assign(p, { variant: 'gape', eyes: 'closed' });
    B.alpha = 1;
    const m = { x: F.x, up: 6 * s };
    drops(F, F.x + dir * 3 * s, F.y - 7 * s, LOOKS.pond.water, { n: 9, speed: 24, up: 0.6 });
    await animate(620, gB, t => {
      B.s = Math.max(1, Math.round(lerp(full() * 0.3, full(), Math.min(1, t * 1.6))));
      B.x = lerp(m.x, home, easeOut(t)); B.jump = lerp(m.up, 0, t) + 14 * s * 4 * t * (1 - t);
      B.rot = dir * Math.PI * 4 * easeInOut(t);
    });
    Object.assign(B, { x: home, jump: 0, rot: 0, rotAround: 'feet', s: full() });
    q.eyes = 'closed';
    p.variant = null; p.eyes = 'wide';
    // She shakes herself dry, and gives it a look.
    await animate(520, gB, t => { B.rot = 0.16 * Math.sin(t * Math.PI * 10) * (1 - t); if (Math.random() < 0.5) drops(B, B.x, B.y - 9 * s, LOOKS.pond.water, { n: 1, speed: 20 }); });
    B.rot = 0;
    q.eyes = dir > 0 ? 'left' : 'right';
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(500, gF);
    await say(gF, 'Sorry!', 900);
    // A flower, for her.
    const x0 = F.x + dir * 11 * s, x1 = home - dir * 10 * s, base = F.anchor && baseOf(F.anchor), y = () => base?.geom()?.y ?? F.y;
    const at = { x: x0 };
    flower = bloomProp(F, { x: x0, at: () => ({ x: at.x, y: y() }), colors: PETALS[0], front: true });
    p.variant = 'beam';
    await animate(500, gF, t => { flower.grown = t; });
    await wait(250, gF);
    await animate(500, gF, t => { at.x = lerp(x0, x1, easeInOut(t)); });
    q.eyes = 'wide';
    await wait(350, gB);
    q.eyes = p.eyes = 'closed';
    fx.heart((F.x + B.x) / 2, y() - 20 * s, s);
    await animate(500, gB, t => { B.jump = 5 * s * 4 * t * (1 - t); });
    B.jump = 0;
    fx.heart(home, y() - 20 * s, s);
    await wait(800, gF);
    await animate(350, gF, t => { flower.grown = 1 - t; });
  } finally {
    props.delete(flower);
    Object.assign(p, { variant: null, eyes: 'center' });
    F.rot = 0;
    q.eyes = 'center';
    Object.assign(B, { alpha: 1, s: full(), jump: 0, rot: 0, rotAround: 'feet', moving: false });
    plainLook(F);
  }
}

export default {
  label: 'Snaps up the bee by mistake',
  partners: ['bee'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    const due = !me.idle || clockNow() - (me.oopsAt ?? -Infinity) > AGAIN * gatherings().wait;
    const bee = due && (await friendNow(g, 'bee'));
    if (bee && hooks.playWith?.(me, [bee], asOne(([gF, gB]) => oops(gF, gB)))) { me.oopsAt = clockNow(); return; }   // together from here
    await lookAround(g);
  },
};
