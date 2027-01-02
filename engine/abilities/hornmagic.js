// Horn magic (the Unicorn). Now and then it trots over to a friend standing about, turns side-on,
// lowers its head and touches the friend with the tip of its golden horn: a twinkle, and sparkle
// spreads over the friend from the top down (the shared Sparkle skin, for a while: coat() in
// paintover.js, its own skin and settings untouched). The friend hops for joy with hearts, and the
// unicorn steps back, pleased. Alone, it touches the ground with its horn instead and a flower
// springs up there in a swirl of sparkles; it sniffs it, eyes shut, and the flower stays a while.
//
// Playing with a friend needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, hopping, its look). hornTip and maneOf are for its other moves.

import { clockNow } from '../clock.js';
import { wait, animate, rand, pick, lerp, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { coat, spread } from './paintover.js';
import { meadow, canBloom } from './blossoms.js';
import { headPoint } from './headglow.js';
import { shove } from './weapons.js';

const AGAIN = 3 * 60000;         // on its own, at most one friend sparkled in this long (ms), at normal activity
const SPARKLE = 30000;           // how long the friend sparkles (ms), before it fades
const GLINT = ['#FFFFFF', '#FFF6C8', '#FFE58A'];
export const MANE = 'ROYEBL';    // its mane's letters in its drawing, from the outside in

// Where the tip of its horn is on screen now ("horn" in its design: front and side), with its head
// lowered or not.
export const hornTip = me => headPoint(me, 'horn');
// Its mane's colors in the look it wears now (each skin has its own rainbow): its design's "mane"
// letters (Pegasus's gold), or the Unicorn's.
export const maneOf = me => [...(me.design.body.mane || MANE)].map(k => me.look.color('@' + k, 0, 0, clockNow()));
// A flower's colors (blossoms.js) for a flower of its magic: petals in two of its mane's colors.
export const flowerOf = me => ({ I: '#FFFFFF', O: pick(maneOf(me)), A: pick(maneOf(me)), C: '#FFE58A', V: '#7FD38A', v: '#4E9E5E', K: '#E8DDB8' });

// A twinkle of sparkles off its horn tip: little squares in its mane's colors and gold, now and then a star.
export function hornSparkle(me, n = 3, speed = 5) {
  const t = hornTip(me), s = me.s, colors = [...GLINT, ...maneOf(me)];
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: t.x + rand(-1, 1) * s, y: t.y + rand(-1, 1) * s, vx: rand(-speed, speed) * s, vy: -rand(1, speed) * s,
    life: rand(300, 520), size: rand(0.35, 0.6), color: pick(colors), shrink: true, fade: 0.9 });
  if (Math.random() < 0.25) fx.star(t.x, t.y, 380);
}

// Its horn to the friend (gF's): the friend sparkles for a while and hops for joy.
export async function touch(gU, gF) {
  const U = gU.me, F = gF.me, s = U.s, p = U.pose;
  const gap = Math.ceil((U.shapes.side.bw + F.shapes.normal.bw) / 2 + 2);
  if (!(await comeBeside(gU, gF, gap)) && !(await comeBeside(gF, gU, gap))) return;   // it goes over, or calls the friend over
  const toward = Math.sign(F.x - U.x) || 1, x0 = U.x;
  try {
    setShape(U, 'side', 'side', toward);
    p.eyes = toward > 0 ? 'right' : 'left';
    F.pose.eyes = toward > 0 ? 'left' : 'right';
    await wait(300, gU);
    // A step closer, head down, and the horn glows.
    await shove(gU, U.x + toward * 2 * s, 260);
    await animate(320, gU, t => { p.nod = 0.35 * easeOut(t); if (Math.random() < 0.5) hornSparkle(U, 1, 3); });
    // The touch: a twinkle, and sparkle spreads over the friend from the top down.
    const tip = hornTip(U);
    fx.star(tip.x, tip.y, 520);
    fx.burst(tip.x, tip.y, s, GLINT, 8, 8, 0, 360);
    F.pose.eyes = 'wide';
    pulse(F, 'stretch');
    const paint = coat(F, 'sparkle', SPARKLE);
    const b = () => F.bbox || { l: F.x - 6 * s, r: F.x + 6 * s, t: F.y - 14 * s, b: F.y };
    await spread(800, gF, F, paint, t => {
      const q = b();
      if (Math.random() < 0.6) fx.emit({ kind: 'square', x: rand(q.l, q.r), y: lerp(q.t, q.b, t), vx: rand(-4, 4) * s, vy: -rand(2, 6) * s,
        life: rand(300, 500), size: rand(0.35, 0.6), color: pick([...GLINT, ...maneOf(U)]), shrink: true, fade: 0.9 });
    });
    // The friend hops for joy, hearts all round; the unicorn steps back, pleased.
    p.nod = 0;
    F.pose.eyes = 'closed';
    for (let k = 0; k < 2; k++) fx.heart(F.x + rand(-4, 4) * s, b().t - 2 * s, s);
    await happyHop(gF, 2);
    p.eyes = 'closed';
    await shove(gU, x0, 300);
    await wait(400, gU);
  } finally {
    Object.assign(p, { nod: 0, eyes: 'center' });
    F.pose.eyes = 'center';
  }
  setShape(U, 'normal', 'front');
}

// Alone: its horn to the ground before it, and a flower springs up there.
async function bloom(g) {
  const me = g.me, p = me.pose, s = me.s, ledge = me.anchor && baseOf(me.anchor);
  standHere(me);
  const dir = Math.random() < 0.5 ? 1 : -1;
  try {
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(260, g);
    await animate(420, g, t => { p.nod = 0.9 * easeOut(t); if (Math.random() < 0.4) hornSparkle(me, 1, 3); });
    const tip = hornTip(me), x = tip.x;
    fx.star(x, me.y - 2 * s, 480);
    fx.burst(x, me.y - s, s, [...GLINT, ...maneOf(me)], 10, 8, -4, 420);
    if (canBloom(ledge)) {
      meadow(me, { front: true }).plant(x, me.y, { ledge, kind: pick(['star', 'cup']), grow: 420, life: 5000, wilt: 900, colors: flowerOf(me) });
    }
    await wait(500, g);
    // It sniffs it, eyes shut, so pleased.
    await animate(300, g, t => { p.nod = 0.9 - 0.25 * t; });
    p.eyes = 'closed';
    await wait(700, g);
    fx.heart(me.x + dir * 4 * s, me.y - 17 * s, s);
    await animate(300, g, t => { p.nod = 0.65 * (1 - t); });
    await wait(300, g);
  } finally {
    Object.assign(p, { nod: 0, eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
  await wait(160, g);
}

export default {
  label: 'Horn magic',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, now = clockNow();
    if (!me.anchor) return;
    // Not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || now - (me.sparkledAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due ? cast.filter(o => free(me, o)) : [];
    const friend = friends.length && pick(friends);
    if (friend && canMeet(me, friend, Math.ceil((me.shapes.side.bw + friend.shapes.normal.bw) / 2) + 2) && hooks.playWith?.(me, [friend], ([gU, gF]) => touch(gU, gF))) { me.sparkledAt = now; return; }   // together from here
    await bloom(g);
  },
};
