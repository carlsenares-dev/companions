// What the hand on the ahuizotl's tail finds in the water. The old stories say it drags people under. This one only
// borrows things: a small pool wells up beside him, the hand goes in, and up it comes with somebody's boot. He
// shakes his head, so it puts it back. Somebody's teapot. No! A golden cup. Hmm. No. Then a water lily, which
// nobody is looking for, and that one is for him.

import { wait, animate, rand } from '../core.js';
import { pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { pool, splash, ripple } from './water.js';
import { shakeDry, LOOKS } from './pond.js';
import { onFours } from './bluedye.js';
import { tailHand, goes, waves, goesHome, crownOf } from './tailhand.js';

const WATER = LOOKS.pond.water, R = 9;      // the pool: its colors and how far it reaches either side
// Each thing upright, its lowest row where the fingers hold it.
const thing = (rows, colors) => sprite(rows.join('\n'), colors, -Math.floor(rows[0].length / 2), -rows.length + 1);
const THINGS = {
  boot: thing(['.bbbb....', '.BBBB....', '.BlBB....', '.BlBB....', '.BlBBB...', '.BBBBBBB.', '.BBBBBBBB', 'dddddddd.'], { b: '#C98B4F', B: '#8A5530', l: '#E7C48A', d: '#4B2C1A' }),
  teapot: thing(['....r....', '..WWWWW..', '.WWWWWWWs', 'WWrWrWWs.', 'WWWrWWWs.', 'W.WWWWs..', '..ssss...'], { W: '#3FA79A', s: '#2A7C78', r: '#F7D354' }),
  umbrella: thing(['....y....', '..RRYRR..', '.RRYYYRR.', 'RRYYYYYRR', 'R.Y.h.Y.R', '....h....', '....h....', '..h.h....', '...h.....'], { R: '#D8433B', Y: '#F7D354', y: '#8A5530', h: '#8A5530' }),
  cup: thing(['gGGGGGg', 'gGrGbGg', '.gGGGg.', '..gGg..', '...G...', '..gGg..', '.gGGGg.'], { G: '#FFD84A', g: '#D9A021', r: '#E0506A', b: '#4FC3E8' }),
};
const LILY = thing(['...P...', '.P.W.P.', 'PWPYPWP', '.PWWWP.', 'gGGGGGg'], { P: '#F7A6C8', W: '#FFF3F8', Y: '#F7D354', G: '#5FA84A', g: '#3F7E38' });

export default {
  label: 'His tail pulls things out of the water',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const room = roomBeside(me, 2 * R + 2, { gap: 5, prefer: 1 });
    if (!room) return;
    const x = room.x, y = me.y, there = room.side > 0 ? 'right' : 'left';
    let hand = null, water = null, lily = null;
    const up = { x, y: y - 9 * s }, low = { x, y: y + 13 * s };
    const no = async () => {
      p.eyes = 'closed'; me.rotAround = 'feet';
      try { await animate(560, g, t => { me.rot = 0.08 * Math.sin(t * Math.PI * 4); }); } finally { me.rot = 0; }
    };
    const down = async () => { await goes(g, hand, low, 260); splash(me, x, y, WATER, 0.5); hand.held = null; await wait(rand(260, 420), g); };
    const comes = async px => { Object.assign(hand, { rot: 0, look: 'fist', held: px }); splash(me, x, y, WATER, 0.7); await goes(g, hand, up, 420); };
    try {
      onFours(me);
      p.eyes = there;
      water = pool(me, x, y - s, WATER, { r: 0 });
      await animate(500, g, t => { water.r = R * t; });
      hand = tailHand(me, { front: true });
      hand.side = room.side;
      await waves(g, hand, 1);
      // In it goes.
      await goes(g, hand, { x, y: y - 13 * s }, 420, { rot: Math.PI, arc: 3 });
      hand.under = y;
      await goes(g, hand, { x, y: y + 9 * s }, 240);
      splash(me, x, y, WATER, 0.8);
      hand.y = low.y;
      await wait(500, g);
      const names = ['boot', 'teapot', 'umbrella'], first = Math.floor(rand(0, 3)), two = [names[first], names[(first + 1 + Math.floor(rand(0, 2))) % 3]];
      for (const name of two) {
        ripple(me, x, y - s, WATER, 8);
        await comes(THINGS[name]);
        p.eyes = there; await wait(620, g);
        p.variant = 'oops'; await wait(420, g);
        await no();
        p.variant = null; p.eyes = there;
        await down();
      }
      // Oh.
      await comes(THINGS.cup);
      p.eyes = 'wide'; p.variant = 'smile';
      for (const [c, r] of [[-3, 19], [4, 16], [0, 21]]) { fx.star(x + c * s, y - r * s, 520); await wait(260, g); }
      p.eyes = room.side > 0 ? 'left' : 'right'; await wait(420, g);     // Is anybody looking?
      p.eyes = there; await wait(600, g);
      p.variant = null; p.eyes = 'closed'; await wait(450, g);
      await no();
      p.eyes = there;
      await down();
      await wait(400, g);
      // This one isn't anybody's.
      await comes(LILY);
      p.eyes = there; await wait(600, g);
      hand.under = null;
      const top = () => { const q = crownOf(me); return { x: q.x, y: q.y - 6 * s }; };
      await goes(g, hand, top, 620, { rot: 0, arc: 5 });
      p.eyes = 'up';
      await wait(160, g);
      hand.held = null;
      lily = { kind: 'waterlily', owner: me, drawFront(now) { const q = crownOf(me); if (me.alpha > 0) blit(LILY, q.x - s / 2, q.y, s, now, null); } };
      props.add(lily);
      pulse(me, 'squash');
      const home = goesHome(g, hand, 480);
      home.catch(() => {});
      await wait(300, g);
      p.variant = 'smile'; p.eyes = 'closed';
      fx.heart(me.x - 5 * s, me.y - 20 * s, s);
      await home;
      await waves(g, hand, 2);
      await animate(420, g, t => { water.r = R * (1 - t); });
      props.delete(water); water = null;
      await wait(700, g);
      hand.end(); hand = null;
      props.delete(lily); lily = null;
      fx.puff(me.x, me.y - 20 * s, s, '#F7A6C8');
      p.variant = null;
      await shakeDry(g, WATER);
      p.eyes = 'center';
      await wait(250, g);
    } finally {
      if (water) props.delete(water);
      if (lily) props.delete(lily);
      hand?.end();
      me.rot = 0;
      onFours(me); p.eyes = 'center';
    }
  },
};
