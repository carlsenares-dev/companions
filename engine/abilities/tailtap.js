// The oldest trick there is, and a fox has just the tail for it: it stands next to a friend, looking
// the other way, and taps them on their far shoulder with the tip of its long tail. They look round.
// Nobody there. The fox looks at the sky. Again. The third time they've got it, and both laugh.
// Alone, it's shy instead: it hides its face behind its tail and peeks out over it.
//
// Friends need the host's hooks.playWith (runtime/index.js). tailtap() is the two of them, for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface, asOne } from './company.js';
import { drawTurned } from './weapons.js';

const AGAIN = 3 * 60000;         // at most once in this long (ms), at normal activity

// The tip of the tail, pointing up, its bottom middle at (0, 0).
const TIP = ['..VV..', '.VVVV.', 'VVVVVV', 'TTVVTT', 'TTTTTT', 'TTTTTT', 'tTTTTT', '.tTTT.'];

// Its tail reaching along behind the friend: tail = { out (0..1, how far), tap (0..1: leaning in on
// their shoulder) }. Drawn behind everyone.
function tailProp(me, o, side) {
  const tail = { kind: 'longTail', owner: me, out: 0, tap: 0, draw(now) {
    if (tail.out <= 0) return;
    const s = me.s, ctx = env.ctx, color = k => me.look.color('@' + k, 0, 0, now), half = o.shapes.normal.bw / 2 * o.s;
    // Along the ground, a hand's breadth up, from its back to past the friend's far side.
    const x0 = me.x + side * 5 * s, x1 = o.x + side * (half + 4 * s), x = lerp(x0, x1, tail.out), y = me.y - 6 * s;
    const l = Math.min(x0, x), w = Math.abs(x - x0);
    ctx.fillStyle = color('T'); ctx.fillRect(Math.round(l), Math.round(y), Math.round(w), 4 * s);
    ctx.fillStyle = color('t'); ctx.fillRect(Math.round(l), Math.round(y + 3 * s), Math.round(w), s);
    // Up at the end, the white tip.
    const px = TIP.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - TIP.length + 1, color(ch)]])));
    drawTurned(px, x, y + 3 * s, s, side * lerp(0.75, -0.5, tail.tap) * (tail.out < 1 ? 1.6 : 1), null, now);
  } };
  props.add(tail);
  return tail;
}

// The two of them: the fox's own run token first.
export async function tailtap(gX, gF) {
  const X = gX.me, F = gF.me, p = X.pose, s = X.s;
  standHere(X); standHere(F);
  await travelTo(beside(F, Math.sign(X.x - F.x) || 1), gX);
  if (!sameSurface(X, F)) return;
  const side = Math.sign(F.x - X.x) || 1, toFox = side > 0 ? 'left' : 'right', away = side > 0 ? 'right' : 'left';
  for (const o of [X, F]) setShape(o, 'normal', 'front');
  F.pose.eyes = 'center';
  await wait(350, gX);
  p.variant = 'tailless';
  const tail = tailProp(X, F, side);
  try {
    p.eyes = toFox;                                            // (looking the other way: who, me?)
    await animate(520, gX, t => { tail.out = easeInOut(t); });
    for (let k = 0; k < 3; k++) {
      // Tap, tap.
      for (let i = 0; i < 2; i++) await animate(230, gX, t => { tail.tap = Math.sin(Math.PI * t); });
      tail.tap = 0;
      if (k === 2) break;
      // Down it goes, and they look round.
      const hide = animate(170, gX, t => { tail.out = 1 - 0.45 * t; });
      hide.catch(() => {});
      await wait(90, gF);
      F.pose.eyes = away;
      setShape(F, 'side', 'side', side);
      await hide;
      p.eyes = k ? 'up' : toFox;
      await wait(850, gF);
      setShape(F, 'normal', 'front');
      F.pose.eyes = 'center';
      await wait(420, gF);
      await animate(260, gX, t => { tail.out = 0.55 + 0.45 * t; });
    }
    // This time they look the right way.
    F.pose.eyes = toFox;
    setShape(F, 'side', 'side', -side);
    pulse(F, 'stretch');
    await wait(350, gF);
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(300, gX, t => { tail.out = 1 - easeInOut(t); });
    tail.out = 0;
    p.variant = null;
    await wait(150, gX);
    setShape(F, 'normal', 'front');
    p.eyes = F.pose.eyes = 'closed';
    const laugh = say(gX, 'Hee hee!', 900);
    laugh.catch(() => {});
    await Promise.all([happyHop(gX, 2), happyHop(gF, 2)]);
    fx.heart((X.x + F.x) / 2, Math.min(X.y, F.y) - 17 * s, s);
    await laugh;
  } finally {
    props.delete(tail);
    Object.assign(p, { variant: null, eyes: 'center' });
    F.pose.eyes = 'center';
    setShape(F, 'normal', 'front');
  }
}

// Shy: behind its tail, a peek, behind it again, and out.
async function shy(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  setShape(me, 'normal', 'front');
  await wait(300, g);
  try {
    pulse(me, 'squash');
    p.variant = 'hide';
    await wait(1300, g);
    p.variant = 'peek';
    for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(420, g); }
    pulse(me, 'squash');
    p.variant = 'hide';
    await wait(900, g);
    p.variant = 'peek';
    await wait(700, g);
  } finally { Object.assign(p, { variant: null, eyes: 'center' }); }
  await wait(300, g);
}

export default {
  label: 'Taps a friend on the shoulder',
  async idle(g) {
    const me = g.me, due = !me.idle || clockNow() - (me.tappedAt ?? -Infinity) > AGAIN * gatherings().wait;
    // Now and then (less often, or never, as the screen's pace for getting together says); asked to, always.
    const friend = due && !me.evil ? cast.filter(o => free(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], asOne(([gX, gF]) => tailtap(gX, gF)))) { me.tappedAt = clockNow(); return; }
    await shy(g);
  },
};
