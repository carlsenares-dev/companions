// Its mood in its letter (Glyph): now and then it shows how it feels by turning into it. Puzzled, it
// looks about, turns into a "?" and tilts, thinking, until it gets it: "!", a hop, and it's its A
// again. Fond, it turns into a heart that beats, little hearts floating up. Sleepy, it's a "Z" that
// yawns and nods off, then shakes itself awake. Or it shuffles through its letters like a split-flap
// board and stops on one.

import { may, wait, animate, lerp, pick, weighted } from '../core.js';
import { pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { squish, turn } from './bounce.js';
import { flipTo, setLetter, overHead } from './glyphlooks.js';

// Turns it smoothly to `to` radians (a tilt of the whole drawing).
const tilt = (g, to, ms = 260) => { const me = g.me, r0 = me.rot; return animate(ms, g, t => { me.rot = lerp(r0, to, t); }); };

const MOODS = {
  async puzzled(g) {
    const me = g.me, p = me.pose;
    for (const e of ['left', 'right']) { p.eyes = e; await wait(420, g); }
    await flipTo(g, '?');
    p.eyes = 'up';
    await tilt(g, pick([-1, 1]) * 0.14);
    await wait(1100, g);
    p.eyes = 'left'; await wait(400, g);
    p.eyes = 'up'; await wait(500, g);
    await tilt(g, 0, 160);
    // Got it!
    await flipTo(g, '!');
    p.eyes = 'center';
    pulse(me, 'stretch');
    const top = overHead(me, 2);
    fx.star(top.x, top.y, 450);
    await animate(260, g, t => { me.jump = 4 * 2.5 * me.s * t * (1 - t); });
    me.jump = 0;
    await wait(500, g);
  },
  async fond(g) {
    const me = g.me, p = me.pose;
    await flipTo(g, '♥');
    p.eyes = 'closed';
    for (let k = 0; k < 4; k++) {
      squish(me, -1); await wait(110, g);
      squish(me, 1); await wait(110, g);
      squish(me, 0);
      const top = overHead(me, 1);
      fx.heart(top.x + (k % 2 ? 3 : -3) * me.s, top.y, me.s);
      await wait(420, g);
    }
    p.eyes = 'center';
    await wait(300, g);
  },
  async sleepy(g) {
    const me = g.me, p = me.pose;
    await flipTo(g, 'Z');
    p.eyes = 'closed';
    squish(me, -1); await wait(700, g);           // a yawn
    squish(me, 0);
    me.rotAround = 'feet';
    await tilt(g, 0.1, 900);                       // nodding off...
    await wait(500, g);
    // ...and it shakes itself awake.
    p.eyes = 'center';
    for (let k = 0; k < 4; k++) await tilt(g, k % 2 ? 0.08 : -0.08, 70);
    await tilt(g, 0, 70);
    await flipTo(g, '!');
    await wait(400, g);
  },
  async shuffle(g) {
    const me = g.me, p = me.pose;
    p.eyes = 'up';
    for (const ch of ['!', '?', 'X', '♥', 'Z', '?', '!']) await flipTo(g, ch, { ms: 22 });
    const stop = pick(['!', '?', '♥', 'X']);
    await flipTo(g, stop, { ms: 34 });
    p.eyes = 'center';
    squish(me, 1); await wait(90, g); squish(me, 0);
    await wait(900, g);
  },
};

export default {
  label: 'Shows mood',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    turn(me, 0);
    const weight = k => ({ puzzled: 3, fond: 2, sleepy: 1.5, shuffle: 2 })[k];
    const moods = Object.keys(MOODS);
    let mood = weighted(moods, weight);
    if (mood === 'shuffle' && !may(g, 'medium')) mood = weighted(moods.filter(k => k !== 'shuffle'), weight);
    try {
      await MOODS[mood](g);
      await flipTo(g, 'A');
    } finally {
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      squish(me, 0);
      setLetter(me, 'A');
      p.eyes = 'center';
    }
  },
};
