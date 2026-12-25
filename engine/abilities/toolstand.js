// Put away for the night (Kratt): its work is done, so it takes itself apart, neatly this time. The bucket
// is put down, and into it go the broom, the rake, the ladle and the spoons, handles first. There stands a
// bucket with tools in it, as in any barn. It snores, though, and now and then a light comes on in it, looks
// about whether there's something to do, and goes out again.

import { wait, animate } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { piecesOf, clatter, HOME, STOWED } from './toolpieces.js';

const INTO = ['bucket', 'legL', 'legR', 'ladle', 'rake', 'broom'];
const LOOKS = 11000, LIT = 1700;         // ms from one look about to the next, and how long it takes

function stow(me) {
  Object.assign(me.pose, { variant: 'stowed', legs: 'none', eyes: 'closed' });
  me.shape = { ...me.shapes.normal, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

export default {
  label: 'Asleep, put away',
  sleep: {
    zeds: me => ({ x: me.x + 6 * me.s, y: me.y - 11 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      Object.assign(p, { sit: false, eyes: 'closed', variant: 'oh' });
      setShape(me, 'normal', 'front');
      await wait(700, g);
      p.variant = null;
      const tools = piecesOf(me);
      try {
        tools.eyes = 'closed';
        await tools.move(g, STOWED, { ms: 420, gap: 170, high: 7, order: INTO, land: (n, q) => clatter(me, me.x + q.x * me.s, me.y - (n === 'bucket' ? 0 : 7 * me.s), n === 'bucket' ? 5 : 2) });
      } finally { tools.done(); }
      stow(me);
    },
    sleeping(me, now) {
      const t = now % LOOKS;
      me.pose.eyes = t > LIT ? 'closed' : t < 500 ? 'center' : t < 1100 ? 'left' : 'right';
      me.bob = me.pose.eyes === 'closed' && Math.floor(now / 1000) % 2 ? 0 : -Math.round(me.s * 0.5);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      me.bob = 0;
      p.eyes = 'wide';
      me.rotAround = 'feet';
      await animate(320, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 7); });
      me.rot = 0;
      Object.assign(p, { variant: null, legs: 'stand' });
      setShape(me, 'normal', 'front'); snapShape(me);
      const tools = piecesOf(me, STOWED);
      try { tools.eyes = 'wide'; await tools.build(g, HOME, 90); } finally { tools.done(); }
      p.eyes = 'center';
      pulse(me, 'stretch');
    },
  },
};
