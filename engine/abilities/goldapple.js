// An apple turns to gold (King Midas). With a twinkle a shiny red apple is in his hand. He eyes it
// hungrily, brings it up to his mouth and takes a big bite, and the moment it touches his lips:
// ting! It's gold, and his teeth clang on it. Ow. He holds it out and stares at it, and sighs: even
// his food turns to gold. Over his shoulder it goes, landing with a clink, and it glints and fades.

import { wait, animate, lerp, rand, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { onSurface } from './weapons.js';
import { gilded, glints, ting, SPARKS } from './gilded.js';

const COLORS = { R: '#E23A3A', r: '#A81E2A', W: '#FFB0A8', l: '#7A4A22', G: '#5DB04A' };
const ROWS = ['..lG', 'RWRr', 'RRRr', '.Rr.'];
const APPLE = sprite(ROWS.join('\n'), COLORS, -2, -2);              // its middle at (0, 0)
const GOLDEN = APPLE.map(([c, r, col]) => [c, r, gilded(col)]);
const MOUTH = [4.5, 7];          // his mouth in his front drawing
const BEFORE = -0.6, UP = -2;    // his arm held in front of him, and brought up to his mouth (radians, from hanging down)

// The apple, in front of everyone, at (x, y); `gold` once his lips have touched it.
function appleProp(me) {
  const apple = { kind: 'apple', owner: me, x: me.x, y: me.y, gold: false, alpha: 1 };
  apple.drawFront = now => blit(apple.gold ? GOLDEN : APPLE, apple.x - me.s / 2, apple.y - me.s / 2, me.s, now, null);
  props.add(apple);
  return apple;
}

export default {
  label: 'Golden apple',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let apple = null;
    const inHand = () => { const h = handPoint(me, 'R'); return { x: h.x + s, y: h.y - s }; };
    const follow = () => Object.assign(apple, inHand());
    try {
      // A twinkle, and an apple in his hand. Yum.
      p.armR = 'hold';
      await wait(200, g);
      apple = appleProp(me);
      follow();
      glints(apple.x, apple.y, s, 3, 2);
      p.eyes = 'right';
      await wait(600, g);
      p.eyes = 'closed';
      p.swap = { M: 'o' };
      await wait(400, g);
      // Up to his mouth for a big bite...
      p.eyes = 'center';
      Object.assign(p, { armsFront: true, armR: BEFORE });
      const atHand = () => { const h = handPoint(me, 'R'); Object.assign(apple, { x: h.x, y: h.y - s }); };
      atHand();
      await wait(250, g);
      await animate(380, g, t => { p.armR = lerp(BEFORE, UP, easeInOut(t)); atHand(); });
      // ...ting! Gold, and a clang on his teeth.
      const m = cellPoint(me, MOUTH);
      apple.gold = true;
      ting(apple.x, apple.y, s);
      p.swap = { m: 'T', M: 'o' };
      p.eyes = 'closed';
      pulse(me, 'squash');
      fx.burst(m.x, m.y, s, ['#FFFFFF', SPARKS[1]], 6, 9, 0, 260);
      await wait(450, g);
      // He holds it out and stares at it...
      p.swap = null;
      p.armsFront = false;
      p.armR = 'hold';
      follow();
      p.eyes = 'wide';
      await animate(500, g, follow);
      glints(apple.x, apple.y, s, 3, 2);
      // ...and sighs.
      p.swap = { m: 'M', M: 'm' };                       // (his mouth sinks)
      p.eyes = 'down';
      pulse(me, 'squash');
      fx.puff(m.x - 2 * s, m.y + s, s, '#F2F0EC');
      await say(g, 'Sigh...', 1300);
      // Over his shoulder it goes: clink.
      p.armR = 'up';
      const a = { x: apple.x, y: apple.y }, land = { x: onSurface(me, me.x - 12 * s), y: me.y - s };
      await animate(520, g, t => { apple.x = lerp(a.x, land.x, t); apple.y = lerp(a.y, land.y, t) - 4 * 12 * s * t * (1 - t); });
      fx.burst(land.x, land.y, s, SPARKS, 6, 6, 20, 300);
      p.armR = 'side';
      p.eyes = 'closed';
      await wait(300, g);
      glints(land.x, land.y - s, s, 2, 1);
      await animate(400, g, t => { apple.alpha = 1 - t; });
      await wait(rand(200, 400), g);
    } finally {
      if (apple) props.delete(apple);
      p.swap = null;
      Object.assign(p, { armR: 'side', armsFront: false, eyes: 'center' });
    }
  },
};
