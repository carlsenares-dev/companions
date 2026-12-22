// The Lisp Alien waves its flag, because somebody has to: it stretches its arm up, the wind gets into the
// cloth, and out it rolls, much longer than it looked, with the name of its language on it. It bobs
// along to it, grinning (it's always grinning). A friend close by gets a little flag as well, whether
// it knows what this is about or not, and they wave together.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has.
// waving() is the waving itself, with every run token (its own first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, easeOut } from '../core.js';
import { cast, handPoint, setShape } from '../companion.js';
import { hooks, happyHop, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { drawText } from '../pixelfont.js';
import * as fx from '../particles.js';
import { free, sameSurface, asOne } from './company.js';
import { EMPTY } from './weapons.js';

const AGAIN = 4 * 60000;               // a friend gets a flag at most once in this long (ms), at normal activity
const NEAR = 60;                       // from it to a friend, at most (its pixels)
const WIDE = 23, TALL = 9, TAIL = 6;   // the cloth rolled out, and how much of it is its pointed end
const UP = 3.05;                       // its arm straight up, nearly
const WORD = 'LISP';

// The big flag in its hand, its cloth `out` (0..1) rolled out, rippling in whole pixels.
function bannerProp(me) {
  const flag = { kind: 'banner', owner: me, out: 0, wind: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, h = handPoint(me, 'R'), side = me.face, X = Math.round(h.x - s / 2), Y = Math.round(h.y - s / 2);
    const color = k => me.look.color(k, 0, 0, now), cell = (c, r, w, tall, col) => { ctx.fillStyle = col; ctx.fillRect(X + c * s, Y + r * s, w * s, tall * s); };
    cell(0, -14, 1, 16, color('@O'));
    cell(0, 1, 1, 1, color('@o'));
    cell(0, -15, 1, 1, '#F0CE68');
    const n = Math.round(WIDE * flag.out), ripple = c => Math.round(1.4 * flag.wind * Math.sin(c * 0.45 - now / 130) * Math.min(1, c / 7));
    for (let c = 1; c <= n; c++) {
      const cut = Math.max(0, Math.ceil((c - (n - TAIL)) * TALL / 2 / TAIL)), dy = ripple(c), rows = TALL - 2 * cut;
      if (rows <= 0) continue;
      cell(side * c, -14 + cut + dy, 1, rows, color(ripple(c + 2) > ripple(c - 2) ? '@F' : ripple(c + 2) < ripple(c - 2) ? '@f' : '@m'));
    }
    // The word, letter by letter on the ripples, always the right way round.
    let c0 = 2;
    for (const ch of WORD) {
      if (side > 0 ? c0 + 3 <= n - 2 : c0 >= 0 && WIDE - TAIL - (c0 - 1) <= n) {
        const at = side > 0 ? c0 : c0 - WIDE + TAIL - 2;
        drawText(ctx, ch, X + at * s, Y + (-12 + ripple(Math.abs(at) + 1)) * s, s, color('@w'));
      }
      c0 += 4;
    }
  } };
  props.add(flag);
  return flag;
}

// A little one for a friend, in its hand.
function littleFlag(me, o) {
  const flag = { kind: 'littleflag', owner: me, up: 0, drawFront(now) {
    const ctx = env.ctx, s = Math.max(1, Math.round(o.s * flag.up)), h = handPoint(o, 'R'), flap = Math.floor(now / 160) % 2, side = o.x > me.x ? 1 : -1;
    if (!flag.up || o.alpha <= 0) return;
    const X = Math.round(h.x - s / 2), Y = Math.round(h.y - s / 2), color = k => me.look.color(k, 0, 0, now);
    const cell = (c, r, w, tall, col) => { ctx.fillStyle = col; ctx.fillRect(X + (side > 0 ? c : -c - w + 1) * s, Y + r * s, w * s, tall * s); };
    cell(0, -8, 1, 9, color('@O'));
    cell(1, -8, 2, 4, color('@F')); cell(3, -8 + flap, 2, 3, color('@f')); cell(5, -7 + flap, 1, 1, color('@f'));
  } };
  props.add(flag);
  return flag;
}

export async function waving([g, gO]) {
  const me = g.me, o = gO?.me, p = me.pose, s = me.s;
  standHere(me);
  if (o) { standHere(o); setShape(me, 'normal', 'front', Math.sign(me.x - o.x) || 1); }     // (its flag flies away from the friend)
  else setShape(me, 'normal', 'front');
  await wait(260, g);
  let flag = null, little = null;
  try {
    // Up goes its arm, and the cloth rolls out.
    await animate(260, g, t => { p.armR = lerp(2.4, UP, easeOut(t)); });
    p.grip = EMPTY;
    flag = bannerProp(me);
    flag.out = 0.35;
    await animate(520, g, t => { flag.out = lerp(0.35, 1, easeOut(t)); flag.wind = t; });
    // A friend gets one too.
    if (o && sameSurface(me, o)) {
      little = littleFlag(me, o);
      o.pose.eyes = 'wide';
      const hand = handPoint(o, 'R');
      fx.star(hand.x, hand.y - 6 * o.s, 420);
      await animate(220, g, t => { little.up = easeOut(t); });
    }
    const wavesToo = !little ? null : (async () => {
      const q = o.pose;
      await wait(250, gO);
      q.eyes = 'closed';
      for (let k = 0; k < 6; k++) { q.armR = k % 2 ? 'side' : 'up'; await wait(240, gO); }
      q.armR = 'up';
      await happyHop(gO, 2);
    })();
    wavesToo?.catch(() => {});
    // From side to side it goes, with a little hop on every turn.
    p.eyes = 'closed';
    await animate(little ? 2600 : 2100, g, t => {
      const a = t * Math.PI * 6;
      p.armR = UP - 0.32 * Math.sin(a);
      me.jump = Math.abs(Math.sin(a)) * 1.6 * s;
    });
    me.jump = 0;
    await wavesToo;
    if (little) fx.heart((me.x + o.x) / 2, me.y - 20 * s, s);
    p.eyes = 'center';
    await animate(420, g, t => { flag.out = lerp(1, 0.35, t); flag.wind = 1 - t; if (little) little.up = 1 - clamp(t * 1.5, 0, 1); });
  } finally {
    if (flag) props.delete(flag);
    if (little) { props.delete(little); Object.assign(o.pose, { armR: 'side', eyes: 'center' }); }
    me.jump = 0;
    Object.assign(p, { armR: 'side', grip: null, eyes: 'center' });
  }
  await wait(260, g);
}

export default {
  label: 'Waves its flag',
  async idle(g) {
    const me = g.me;
    // With a friend not too often (or never, as the screen's pace for getting together says); asked to, always.
    const due = !me.idle || clockNow() - (me.wavedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && me.anchor ? cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], asOne(waving))) { me.wavedAt = clockNow(); return; }
    await waving([g]);
  },
};
