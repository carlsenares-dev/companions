// A bonk with the shillelagh, the leprechaun's knobbly blackthorn stick (the design's "shillelagh"
// item): he gives it a twirl, lets the pest come close, raises it over his head and brings its knob
// down on it: BONK, stars fly and dust jumps, and he grins. In a duel it's a good knock on the head.

import { wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { holdAt, gripAngle, fist, along, itemPx, reachOf, groundOf, stepUp } from './weapons.js';
import { slash } from './swordslash.js';
import { turnTo } from './jump.js';

const STICK = 'shillelagh';
const DUST = ['#EDE7DF', '#D8CFC2', '#C9BFB1'], STARS = ['#FFFFFF', '#FFF3A8', '#FFD93D'];
const KNOB = 9;                  // so far in front of his middle the knob comes down (his pixels)
const READY = [Math.PI * 0.3, Math.PI * 0.25], UP = [Math.PI * 0.95, -0.35], DOWN = [Math.PI * 0.38, Math.PI * 0.72];   // held up in front, raised over his head, brought down

export default {
  label: 'Stick hit',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1;
    turnTo(me, dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    p.grip = STICK;
    me.rotAround = 'feet';
    try {
      // A twirl of the stick in his hand.
      await animate(420, g, t => holdAt(me, READY[0], READY[1] + 2 * Math.PI * easeOut(t)));
      await miteTo(g, mite, me.x + dir * 13 * s, 600);
      // Up over his head, leaning back... (In a duel he steps up to the other for it.)
      await Promise.all([slash(g, STICK, READY, UP, 300, { trail: false, ease: easeOut }), stepUp(g, mite, dir, KNOB, 300)]);
      await animate(120, g, t => { me.rot = -dir * 0.08 * t; });
      // ...and BONK.
      await slash(g, STICK, UP, DOWN, 130, { ease: t => t * t });
      me.rot = dir * 0.06;
      pulse(me, 'sideSquash');
      const knob = me.rig ? along(me, fist(me), gripAngle(me), reachOf(itemPx(me, STICK))) : { x: mite.x, y: mite.y };
      const ground = groundOf(mite);
      fx.burst(knob.x, ground - s, s, DUST, 8, 8, 20, 380);
      fx.burst(knob.x, knob.y, s, STARS, 9, 12, 0, 440);
      fx.star(knob.x - 3 * s, knob.y - 4 * s, 460);
      fx.star(knob.x + 3 * s, knob.y - 2 * s, 460);
      killMite(mite);
      await wait(320, g);
    } finally { Object.assign(p, { grip: null, wrist: 0, armR: 'side', variant: null }); me.rot = 0; }
    // A pleased grin, the stick back in its place.
    setShape(me, 'normal', 'front');
    p.variant = 'cheer';
    try { await wait(600, g); } finally { p.variant = null; }
  },
};
