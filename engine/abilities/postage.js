// Posting itself (Maili). A stamp on its own front, a postmark on top, and off it goes, spinning flat through the air
// like a card. Halfway there it stops, and comes all the way back: not enough stamps. So there's another one, and
// another, and one more, until only its face shows (its design's "stamped", "restamped" and "overstamped" looks), and
// this time it gets there. The stamps come off one after another.

import { wait, animate, clamp, easeOut, lerp, rand } from '../core.js';
import { spotPoint, spotScale, pulse, setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const stamp = color => sprite(`
WWWW
WccW
WccW
WWWW
`, { W: '#FFFFFF', c: color }, -2, -2);
export const STAMPS = ['#E5484D', '#3FA66B', '#F2B632'].map(stamp);
// The rubber stamp for the postmark: a handle over a block.
const RUBBER = sprite(`
..HH..
..HH..
..hh..
KKKKKK
KKKKKK
kkkkkk
`, { H: '#B9773E', h: '#8E5729', K: '#4A5461', k: '#22303C' }, -3, -6);
const LOOKS = ['stamped', 'restamped', 'overstamped'];

// The postmark's stamp comes down on it out of nowhere, thump, and it's flat for a moment.
async function postmark(g) {
  const me = g.me, s = me.s;
  const rubber = { kind: 'postmark', owner: me, up: 9, alpha: 1, drawFront(now) {
    blit(RUBBER, me.x + 3 * s, me.y - (me.shape.bh + me.shape.leg) * s - rubber.up * s, s, now, null);
  } };
  props.add(rubber);
  try {
    me.pose.eyes = 'up';
    await animate(230, g, t => { rubber.up = 9 * (1 - t * t); });
    pulse(me, 'squash');
    me.pose.eyes = 'closed';
    fx.burst(me.x + 3 * s, me.y - 9 * s, s, ['#4A5461', '#C9D6E3'], 7, 8, 0, 260);
    await animate(240, g, t => { rubber.up = 9 * easeOut(t); rubber.alpha = 1 - t; });
  } finally { props.delete(rubber); }
}

// One stamp more on it, slapped on by itself: the look with that many.
async function stick(g, k, ms) {
  const me = g.me, s = me.s, p = me.pose, arm = k % 2 ? 'armL' : 'armR';
  p[arm] = 'reach';
  await wait(ms * 0.4, g);
  if (me.design.body.variants?.[LOOKS[k]]) p.variant = LOOKS[k];
  pulse(me, 'squash');
  fx.burst(me.x + (k % 2 ? -4 : 4) * s, me.y - 6 * s, s, ['#FFFFFF'], 5, 6, 0, 220);
  await wait(ms * 0.6, g);
  p[arm] = 'side';
}

export default {
  label: 'Goes by mail',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, stood = placeOn(start, x0, y0), toScale = spotScale(me, spot), dir = Math.sign(end.x - x0) || 1;
    const tall = (me.shape.bh + me.shape.leg) * s0, dist = Math.hypot(end.x - x0, end.y - y0);
    const over = clamp(Math.min(clamp(dist * 0.2, 7 * s0, 14 * s0), Math.min(y0, end.y) - tall - 2 * s0), 2 * s0, 14 * s0);
    const height = arcHeight(end.y - y0, over);
    // t of the way there (0..1), turned by `rot`.
    const at = (t, rot) => {
      end = spotPoint(me, spot) || end;
      const from = stood();
      me.x = lerp(from.x, end.x, t); me.y = lerp(from.y, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      me.rot = rot;
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    };
    const folded = () => { Object.assign(p, { armL: 'none', armR: 'none', legs: 'none' }); Object.assign(me, { rotAround: 'center' }); };
    const standing = () => { Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand' }); Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 }); };
    const ms = clamp(dist * 1.2, 420, 760), full = 2 * Math.PI * dir;
    try {
      await settingOff(g, start, stood, async g => {
        setShape(me, 'normal', 'front'); snapShape(me);
        p.eyes = 'down';
        await stick(g, 0, 380);
        await postmark(g);
        p.eyes = dir > 0 ? 'right' : 'left';
        await wait(200, g);
      });
      // Off... and halfway there it hangs in the air, turns the other way, and is back.
      folded();
      await animate(ms * 0.55, g, t => at(0.52 * easeOut(t), full * 1.5 * easeOut(t)));
      p.eyes = 'wide';
      await wait(300, g);
      // (Unless there's nothing left to come back to: then it flies on from there.)
      const back = !start || start.geom();
      if (back) {
        await animate(ms * 0.6, g, t => at(0.52 * (1 - t * t), full * (1.5 - 2.5 * t * t)));
        at(0, 0);
        standing();
        pulse(me, 'squash');
        fx.burst(me.x, me.y, me.s, ['#EDE7DF', '#D8CFC2'], 6, 5, 0, 280);
        await settingOff(g, start, stood, async g => {
          await wait(260, g);
          p.eyes = 'down';
          await wait(260, g);
          // More of them.
          await stick(g, 1, 240);
          await stick(g, 2, 200);
          p.eyes = 'center';
          await wait(300, g);
        });
        folded();
      }
      const [t0, r0] = back ? [0, 0] : [0.52, 1.5];
      await animate(ms, g, t => at(lerp(t0, 1, t), full * lerp(r0, 3, t)));
      at(1, 0);
      standing();
      p.eyes = 'wide';
      pulse(me, 'squash');
      fx.burst(me.x, me.y, me.s, ['#EDE7DF', '#D8CFC2'], 6, 5, 0, 280);
      const there = onSpot(g, spot);
      await wait(320, there);
      // And off they come, fluttering down.
      p.eyes = 'center';
      for (let k = LOOKS.length - 1; k >= 0; k--) {
        for (let i = 0; i < [1, 3, 4][k]; i++) {
          fx.emit({ kind: 'sprite', art: STAMPS[(i + k) % STAMPS.length], x: me.x + rand(-6, 6) * me.s, y: me.y - rand(4, 9) * me.s, vx: rand(-5, 5) * me.s, vy: -rand(2, 5) * me.s,
            g: 16 * me.s, life: rand(520, 760), scale: me.s });
        }
        p.variant = k && me.design.body.variants?.[LOOKS[k - 1]] ? LOOKS[k - 1] : null;
        await wait(190, there);
      }
      await wait(200, there);
    } finally {
      standing();
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
