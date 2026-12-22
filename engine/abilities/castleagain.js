// "Oh! A castle!" (Marigold). There's a castle in her bowl. What a surprise! She turns round, and there's a castle in
// her bowl. What a surprise! And sometimes there's another fish on the far side of the glass, who looks very nice.
//
// Her side looks "back1" and "back2" have her a little further off, for looking at the castle. discover() is shared
// (prismbowl.js, castlenap.js).

import { clockNow } from '../clock.js';
import { wait, animate, rand, chance } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { fishProp, swims } from './bowlroll.js';

const SPARKLE = ['#FFFFFF', '#FFE27A', '#FFB3D1'];
const SEES = { castle: g => say(g, 'Oh! A castle!', 1000), fish: g => say(g, 'Oh! A fish!', 1000), rainbow: g => say(g, 'Oh! A rainbow!', 1100) };

// Drifting on the spot for ms, in a look and its other frame.
export const drift = (g, look, ms) => animate(ms, g, () => { g.me.pose.variant = look + (1 + Math.floor(clockNow() / 260) % 2); });
// She's seen something for the first time: wide eyes, sparkles where it is (`at`, a point), and the words.
export async function discover(g, what, at) {
  const p = g.me.pose, s = g.me.s;
  p.eyes = 'wide';
  await wait(200, g);
  for (let i = 0; i < 4; i++) { const q = at(); fx.star(q.x + rand(-4, 4) * s, q.y + rand(-4, 4) * s, 420 + i * 90, { color: SPARKLE[i % 3] }); }
  await SEES[what](g);
  p.eyes = 'center';
}

export default {
  label: 'Discovers the castle, again',
  async idle(g) {
    const me = g.me, p = me.pose, castle = () => ({ x: me.x - 6 * me.s, y: me.y - 8 * me.s });
    let other = null;
    standHere(me);
    if (!me.anchor) return;
    try {
      for (let i = 0; i < 2; i++) {
        // The castle's on her left.
        setShape(me, 'side', 'side', -1);
        await wait(200, g);
        await drift(g, 'back', 260);
        await discover(g, 'castle', castle);
        await drift(g, 'back', 300);
        // Closer, once along its walls, and she turns round. It's all gone out of her head.
        p.variant = null;
        await wait(420, g);
        setShape(me, 'side', 'side', 1);
        await wait(700, g);
        p.eyes = 'closed'; await wait(130, g); p.eyes = 'center';
        await wait(420, g);
      }
      if (chance(me.idle ? 0.45 : 1)) {
        // She swims on to the glass, and there's someone there.
        turnTo(me, 1);
        await animate(380, g, () => { p.variant = swims(clockNow(), '', 160); });
        other = fishProp(me, { x: me.x + 16 * me.s, y: me.y - 10 * me.s, dir: -1, alpha: 0, every: 160 });
        await animate(320, g, t => { other.alpha = 0.42 * t; p.variant = swims(clockNow(), '', 160); });
        await discover(g, 'fish', () => ({ x: other.x, y: other.y }));
        // They get on very well.
        await animate(1100, g, t => { const up = Math.round(Math.sin(t * 4 * Math.PI)) * me.s; other.y = me.y - 10 * me.s + up; me.jump = Math.max(0, -up); p.variant = swims(clockNow(), '', 160); });
        fx.heart(me.x + 10 * me.s, me.y - 20 * me.s, me.s);
        await animate(300, g, t => { other.alpha = 0.42 * (1 - t); });
      }
    } finally {
      if (other) props.delete(other);
      Object.assign(p, { variant: null, eyes: 'center' });
      me.jump = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(260, g);
  },
};
