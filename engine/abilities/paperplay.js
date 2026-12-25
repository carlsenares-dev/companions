// Playing at being what it's folded into (Origami), on its own while it rests: the crane tugs at its
// tail and hangs in the air for a few beats, the frog turns a somersault, the boat rides out a wave
// on a bit of water, and the fox pounces like a real one after a mouse in the snow: up in a high arc
// and down on its nose, where it sticks for a moment, tail in the air.

import { clockNow } from '../clock.js';
import { wait, animate, tick, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { shapeOf, bits } from './folding.js';
import { tug, beating } from './craneflight.js';
import { spring } from './frogspring.js';
import { drops } from './water.js';
import { SEA, wavesProp } from './paperwaves.js';

const HOVER = 1900;              // ms the crane hangs in the air
const SAIL = 3600;               // ms the boat is out
const NOSE = 1.5;                // how far over the fox tips onto its nose (radians)

const PLAYS = {
  async crane(g) {
    const me = g.me, t0 = clockNow();
    await tug(g);
    await tug(g);
    bits(me, 3, 2);
    for (;;) {
      await tick(g);
      const now = clockNow(), t = Math.min(1, (now - t0 - 800) / HOVER);
      const lift = beating(me, now);
      me.jump = Math.max(0, (8 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) - lift) * me.s);
      me.pose.eyes = t < 0.5 ? 'up' : 'down';
      if (t >= 1) break;
    }
    me.jump = 0;
    me.pose.variant = null;
    pulse(me, 'squash');
    bits(me, 4, 1);
  },
  async frog(g) {
    const me = g.me, here = () => ({ x: me.x, y: me.y });
    await spring(here, g, me.s, { over: 5 });
    await wait(260, g);
    await spring(here, g, me.s, { over: 13, turns: 1 });
    fx.star(me.x - 7.5 * me.s, me.y - 9 * me.s, 380);
    fx.star(me.x + 7.5 * me.s, me.y - 9 * me.s, 460);
  },
  async boat(g) {
    const me = g.me, s = me.s, sea = wavesProp(me);
    try {
      await animate(420, g, t => { sea.level = easeOut(t); me.jump = 1.5 * s * t; });
      drops(me, me.x, me.y - 2 * s, SEA, { n: 6, speed: 12 });
      let splashed = 0;
      await animate(SAIL, g, t => {
        // Little waves, a big one in the middle, and little ones again.
        const big = Math.exp(-(((t - 0.5) / 0.16) ** 2)), k = t * SAIL / 330;
        me.rot = (0.09 + 0.3 * big) * Math.sin(k);
        me.jump = (1.5 + (1 + 4 * big) * (0.5 + 0.5 * Math.sin(k * 2 + 1))) * s;
        me.pose.eyes = big > 0.5 ? 'wide' : me.rot > 0 ? 'right' : 'left';
        if (big > 0.6 && splashed < 3 && t > 0.42 + splashed * 0.07) {
          splashed++;
          drops(me, me.x + (splashed % 2 ? 1 : -1) * 7.5 * s, me.y - 3 * s, SEA, { n: 9, speed: 26 });
        }
      });
      const j = me.jump, r = me.rot;
      me.pose.eyes = 'closed';
      await animate(420, g, t => { sea.level = 1 - t; me.jump = j * (1 - t); me.rot = r * (1 - t); });
    } finally { props.delete(sea); }
  },
  async fox(g) {
    const me = g.me, p = me.pose, s = me.s, dir = me.face || 1;
    setShape(me, 'normal', 'side', dir);
    snapShape(me);
    // It hears something under there: down low, a wiggle...
    p.eyes = 'down';
    await wait(500, g);
    await animate(520, g, t => { me.rot = dir * 0.07 * Math.sin(t * 6 * Math.PI); });
    // ...up in a high arc, over, and down on its nose.
    me.rotAround = 'center';
    p.variant = 'trot1';
    await animate(620, g, t => {
      me.jump = 18 * s * Math.sin(Math.PI * t * 0.99);
      me.rot = dir * (-0.35 * Math.sin(Math.PI * Math.min(1, t * 2)) + NOSE * easeInOut(Math.max(0, (t - 0.35) / 0.65)));
    });
    const down = me.jump;
    bits(me, 9, 1);
    pulse(me, 'sideSquash');
    me.rot = dir * NOSE;
    // Stuck. Its legs paddle in the air.
    p.eyes = 'closed';
    for (let k = 0; k < 6; k++) { p.variant = k % 2 ? 'trot1' : 'trot2'; me.rot = dir * (NOSE + (k % 2 ? 0.08 : -0.08)); await wait(120, g); }
    // Out it pops, and shakes itself.
    await animate(340, g, t => { me.rot = dir * NOSE * (1 - easeInOut(t)); me.jump = down * (1 - t) + 7 * s * Math.sin(Math.PI * t); });
    Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
    p.variant = null;
    setShape(me, 'normal', 'front', dir);
    await animate(420, g, t => { me.rot = 0.12 * Math.sin(t * 8 * Math.PI) * (1 - t); });
    p.eyes = 'center';
  },
};

export default {
  label: 'Plays at being what it is folded into',
  async idle(g) {
    const me = g.me;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      await wait(180, g);
      await PLAYS[shapeOf(me)](g);
      await wait(350, g);
    } finally {
      Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(me.pose, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
