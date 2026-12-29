// His carrot nose falls off now and then (the Snowman): a sniff, a wobble, and plop, off drops the
// carrot (his "nonose" look) and bounces on the ground beside him. He stares at it, then at you;
// leans over, picks it up in a twig hand, brings it up and pushes it back on, pop, and blinks as if
// nothing had happened. It drops on the side where there's room for it on what he stands on.

import { wait, animate, lerp, easeInOut } from '../core.js';
import { setShape, snapShape, pulse, pointOf, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { inkAt } from '../ink.js';
import { arc } from './pebble.js';
import { sprinkle } from './snowfall.js';

const NOSE = ['O', 'o'];         // the carrot's letters in its drawing

// The carrot's pixels in its drawing (front view), from its top-left cell, and that cell.
function carrotOf(me) {
  const { body } = designOf(me), { art } = body, cells = [];
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (NOSE.includes(ch)) cells.push([c, r, '@' + ch, inkAt(body, 'front', c, r)]); }));
  if (!cells.length) return null;
  const c0 = Math.min(...cells.map(q => q[0])), r0 = Math.min(...cells.map(q => q[1]));
  return { at: [c0, r0], px: cells.map(([c, r, t, ink]) => [c - c0, r - r0, t, ink]) };
}

// The carrot as a prop in its skin's colors: at x, y (its top-left), or held (a function giving where).
function carrotProp(me, px) {
  const k = { kind: 'carrot', owner: me, x: 0, y: 0, held: null };
  k.drawFront = now => {
    const q = k.held ? k.held() : k, s = me.s;
    blit(px, q.x, q.y, s, now, me.look);
  };
  props.add(k);
  return k;
}

export default {
  label: 'Loses nose',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, carrot = carrotOf(me);
    if (!carrot || !designOf(me).body.variants?.nonose) return;
    setShape(me, 'normal', 'front');
    snapShape(me);
    me.rotAround = 'feet';
    let prop = null;
    try {
      // A sniff, a wobble...
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(300, g);
      await animate(320, g, t => { me.rot = 0.05 * Math.sin(t * 4 * Math.PI); });
      me.rot = 0;
      // ...and plop, off it drops and bounces, on the side with room for it.
      const q = me.anchor && baseOf(me.anchor).geom(), dir = !q || q.x2 - me.x > 12 * s || me.x - q.x1 < 12 * s ? 1 : -1;
      const hand = dir > 0 ? 'R' : 'L', arm = 'arm' + hand;
      const top = pointOf(me, carrot.at), start = { x: top.x - s / 2, y: top.y - s / 2 };
      p.variant = 'nonose';
      p.eyes = 'wide';
      prop = carrotProp(me, carrot.px);
      Object.assign(prop, start);
      const ground = me.y - 2 * s, land = { x: me.x + (dir > 0 ? 8 : -11) * s, y: ground };
      await arc(g, prop, start, land, 420, 4);
      sprinkle(me, land.x + s, me.y - s, 3, 0.5);
      await arc(g, prop, land, { x: land.x + dir * 2 * s, y: ground }, 220, 2);
      // He stares at it, then at you.
      p.eyes = 'down';
      await wait(800, g);
      p.eyes = 'center';
      await wait(500, g);
      p.blink = true; await wait(120, g); p.blink = false;
      await wait(300, g);
      // Over he leans, picks it up...
      p.eyes = 'down';
      await animate(420, g, t => { me.rot = dir * 0.22 * easeInOut(t); p[arm] = lerp(2, 0.5, easeInOut(t)); });
      await wait(150, g);
      prop.held = () => { const h = handPoint(me, hand); return { x: h.x - 2 * s, y: h.y - s }; };
      sprinkle(me, prop.x + s, me.y - s, 2, 0.4);
      await wait(200, g);
      // ...brings it up to his face and pushes it back on.
      p.armsFront = true;
      p.eyes = 'center';
      await animate(560, g, t => { me.rot = dir * 0.22 * (1 - easeInOut(t)); p[arm] = lerp(0.5, -2.45, easeInOut(t)); });
      me.rot = 0;
      props.delete(prop); prop = null;
      p.variant = null;
      const tip = pointOf(me, carrot.at);
      fx.star(tip.x + 3 * s, tip.y, 420);
      pulse(me, 'squash');
      await wait(250, g);
      Object.assign(p, { armsFront: false, [arm]: 'side' });
      p.blink = true; await wait(130, g); p.blink = false;
      await wait(400, g);
    } finally {
      if (prop) props.delete(prop);
      me.rot = 0;
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center', blink: false });
    }
  },
};
