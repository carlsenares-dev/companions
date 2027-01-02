// The children of the night (Dracula). "Listen to them, the children of the night. What music they make!" says he in the
// book, when the wolves howl down in the valley. Here it's as still as it can be. So a friend, who is the only one about,
// has a go at it. He shuts his eyes: what music. And the friend, who has never been called that, howls as loud as it can.
//
// With nobody about he listens for a while, and then he does it himself, quite softly.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop, the
// way it speaks). music() is the scene with their run tokens, his own first.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, rand, easeInOut, lerp, may } from '../core.js';
import { cast, setShape, pulse, groundLift } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 90;                 // how far it may be from him (his pixels)
const NOTE = [[0, 0], [1, 0], [2, 0], [2, 1], [0, 1], [0, 2], [2, 2], [-1, 3], [0, 3], [1, 3], [2, 3]];
const TINTS = ['#C9C7D6', '#9A95AC', '#E9E4F5'];

const note = (x, y, s, k = 0) => fx.emit({ kind: 'sprite', art: NOTE.map(([c, r]) => [c, r, TINTS[k % 3]]), x, y, vx: rand(-3, 3) * s, vy: -6 * s, life: 1300, scale: Math.max(1, Math.round(s * 0.5)) });

// Swaying to it, his eyes shut.
async function sway(g, ms, tilt = t => 0.055 * Math.sin(t * ms / 260)) {
  const me = g.me;
  try { await animate(ms, g, t => { me.rot = tilt(t); }); } finally { me.rot = 0; }
}

export async function music([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const dir = F ? Math.sign(F.x - me.x) || 1 : 1, to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
  const howl = async (h, text, ms, hop) => {
    const o = h.me, up = o.y - (o.shape.bh + o.shape.leg + 2) * o.s;
    o.pose.eyes = 'closed';
    pulse(o, 'stretch');
    // (To both sides of its head: over it is the bubble.)
    for (let k = 0; k < (hop ? 4 : 2); k++) note(o.x + (k % 2 ? 1 : -1) * (o.shape.bw / 2 + rand(3, 7)) * o.s, up + rand(2, 6) * o.s, o.s, k);
    const sung = say(h, text, ms);
    sung.catch(() => {});
    if (hop) await animate(300, h, t => { o.jump = 4 * hop * o.s * t * (1 - t); });
    o.jump = 0;
    await sung;
  };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up'; await wait(300, g);
    await say(g, 'Listen to them.', 1000);
    if (F) { standHere(F); setShape(F, 'normal', 'front'); F.pose.eyes = back; }
    await say(g, 'The children of the night.', 1500);
    p.eyes = 'closed';
    await wait(900, g);
    if (F) {
      // Them? There's only it.
      for (const eyes of [to, back, to]) { F.pose.eyes = eyes; await wait(300, gF); }
      F.pose.eyes = 'center'; await wait(420, gF);
      p.eyes = to; await wait(500, g);
      F.pose.eyes = back; await wait(300, gF);
      await howl(gF, saying('Awoo?'), 800, 0);
      F.pose.eyes = back;
    } else {
      p.eyes = 'left'; await wait(480, g);
      p.eyes = 'right'; await wait(480, g);
      p.eyes = 'center'; await wait(420, g);
      await howl(g, saying('Awoo.'), 900, 0);
    }
    p.eyes = 'closed';
    const swaying = sway(g, 1500);
    swaying.catch(() => {});
    await say(g, 'What music they make!', 1400);
    await swaying;
    if (F) {
      F.pose.eyes = 'wide'; await wait(300, gF);
      const again = sway(g, 1700);
      again.catch(() => {});
      await howl(gF, saying('AWOOOO!'), 1000, 5);
      await again;
      fx.heart(me.x, me.y - (me.shape.bh + 2) * me.s, me.s);
      p.eyes = to; F.pose.eyes = back; await wait(500, g);
    } else { p.eyes = 'center'; await wait(300, g); }
  } finally {
    if (isCurrent(g)) { p.eyes = 'center'; me.rot = 0; me.jump = 0; }
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.jump = 0; }
  }
}

// He closes his eyes, leans into the music and sways, then opens them again.
async function quiet(g) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const { pose: p, target, rot, rotAround, jump } = me, { eyes } = p;
  const lean = angle => { me.jump = Math.max(0, groundLift(me, angle)) * me.s; return angle; };
  try {
    setShape(me, 'normal', 'front');
    me.rotAround = 'center';
    p.eyes = 'closed';
    await animate(1100, g, t => { me.rot = lean(0.16 * easeInOut(t)); });
    await sway(g, 4400, t => lean(lerp(0.16, -0.16, Math.sin(Math.PI * t) ** 2) * (1 - easeInOut(Math.max(0, 2 * t - 1)))));
    p.eyes = 'center';
    await wait(950, g);
  } finally {
    p.eyes = eyes;
    Object.assign(me, { target, rot, rotAround, jump });
  }
}

export default {
  label: 'Night music',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], music)) { me.metAt = clockNow(); return; }
    }
    await music([g]);
  },
};
