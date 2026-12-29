// A polite greeting (a zombie): others tip their hats, he tips his head. He turns to whoever is
// near, takes hold of it, and lifts it clean off his collar, a bit of neck bone showing underneath:
// "Good evening!" Down it goes again, a little askew, and he sets it straight.
//
// The lift is the design's neck joint (the side view's "neck", pose.nod) and its "tip" look.

import { wait, animate, pick, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { sameSurface } from './company.js';

const NEAR = 60;                 // how far away someone is still greeted (its pixels)
const HELLO = [saying('Good evening!'), saying('How do you do?'), saying('Charmed!')];

export async function tipHead(g, dir, words = pick(HELLO)) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  try {
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    // A little bow, a hand up to his head...
    me.rotAround = 'feet';
    await animate(280, g, t => { p.armR = 2.9 * easeOut(t); me.rot = dir * 0.07 * easeOut(t); });
    p.variant = 'tip';
    pulse(me, 'sideSquash');
    // ...and off it comes.
    await animate(260, g, t => { p.nod = easeOut(t); me.rot = dir * 0.07 * (1 - t); });
    const q = { x: me.x, y: me.y - 5 * s };
    fx.emit({ kind: 'square', x: q.x, y: q.y, vx: -dir * 4 * s, vy: -3 * s, g: 30 * s, life: 420, size: 0.6, color: '#CFC3A8', fade: 1 });
    await say(g, words, 1100);
    // Back on, a bit askew...
    await animate(220, g, t => { p.nod = 1 - 0.78 * easeInOut(t); });
    await wait(240, g);
    // ...and straight.
    await animate(140, g, t => { p.nod = 0.22 * (1 - easeInOut(t)); });
    p.nod = 0; p.variant = null;
    fx.star(me.x + dir * 4 * s, me.y - 13 * s, 300);
    await animate(200, g, t => { p.armR = 2.9 * (1 - easeOut(t)); });
  } finally {
    me.rot = 0;
    Object.assign(p, { nod: 0, variant: null, armR: 'side' });
  }
}

export default {
  label: 'Takes head off',
  size: 'small',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const near = cast.filter(o => o !== me && o.alpha > 0.5 && !o.sleeping && !o.atHome && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    await tipHead(g, near ? Math.sign(near.x - me.x) || 1 : chance(0.5) ? 1 : -1);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
