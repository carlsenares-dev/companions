// Counting his coins (King Midas). A fat purse comes out from under his mantle and he counts gold
// coins out of it onto a little stack beside him, a number popping up for each (the leprechaun's
// stack: countgold.js), nodding along. Then he takes the top one and bites it to be sure (his
// teeth clink on it, a glint), holds it up to the light and beams: "Real gold!" It goes back on
// the stack, and the coins hop back into his purse.

import { clockNow } from '../clock.js';
import { wait, animate, rand, lerp, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { stackProp, hopCoin } from './countgold.js';
import { coinPx } from './goldcoin.js';
import { roomBeside } from './roombeside.js';
import { glints, SPARKS } from './gilded.js';

// His purse, its bottom middle at (0, 0): brown leather tied with a gold string.
const PURSE = sprite(['Y...Y', '.YkY.', '.lkl.', 'lLLLl', 'LLLLl', 'lLLLl', '.lll.'].join('\n'),
  { Y: '#FFD23F', k: '#4A2A14', L: '#A86C3A', l: '#7A4A24' }, -2, -7);
const BEFORE = -0.6, UP = -2;    // an arm held in front of him, and brought up to his mouth (radians)

// Something small in his hand on `side` (1 right, -1 left): the purse or a coin, in front of everyone.
function inHandProp(me, side, px, dy = 0) {
  const arm = side > 0 ? 'R' : 'L', o = { kind: 'midasHeld', owner: me, px, alpha: 1 };
  o.drawFront = now => { const h = handPoint(me, arm); blit(o.px, h.x - me.s / 2, h.y + dy * me.s, me.s, now, null); };
  props.add(o);
  return o;
}

export default {
  label: 'Counts coins',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    if (me.anchor?.rest === 'lean') return;
    const room = roomBeside(me, 3, { gap: 6 });
    if (!room) return;
    const side = room.side, arm = 'arm' + (side > 0 ? 'R' : 'L');
    setShape(me, 'normal', 'front');
    let purse = null, coin = null, stack = null;
    try {
      // Out comes his purse.
      p[arm] = 'hold';
      await wait(200, g);
      purse = inHandProp(me, side, PURSE, 1);
      fx.star(handPoint(me, side > 0 ? 'R' : 'L').x, handPoint(me, side > 0 ? 'R' : 'L').y - 6 * s, 380);
      p.eyes = side > 0 ? 'right' : 'left';
      stack = stackProp(me, room.ledge, room.x, s);
      await wait(300, g);
      // Coins hop out onto the stack, counted, a nod for each.
      const mouthOfPurse = () => { const h = handPoint(me, side > 0 ? 'R' : 'L'); return { x: h.x, y: h.y - 5 * s }; };
      const n = 5 + Math.floor(rand(0, 3));
      for (let i = 0; i < n; i++) {
        await hopCoin(g, mouthOfPurse(), () => ({ x: stack.x, y: stack.y - (stack.n + 1) * s }), 260, 5);
        stack.n++;
        stack.counted.push({ n: stack.n, at: clockNow() });
        me.rotAround = 'feet';
        await animate(150, g, t => { me.rot = side * 0.04 * Math.sin(Math.PI * t); });
        me.rot = 0;
        await wait(rand(80, 160), g);
      }
      // The purse away for a moment; the top coin into that hand, and up to his mouth: a bite.
      props.delete(purse); purse = null;
      p[arm] = 'down';
      await wait(160, g);
      stack.n--;
      coin = inHandProp(me, side, coinPx(0), -1);
      Object.assign(p, { armsFront: true, [arm]: BEFORE, eyes: 'center' });
      await wait(250, g);
      await animate(360, g, t => { p[arm] = lerp(BEFORE, UP, easeInOut(t)); });
      p.swap = { m: 'T', M: 'o' };
      const h = handPoint(me, side > 0 ? 'R' : 'L');
      fx.burst(h.x, h.y - s, s, ['#FFFFFF', SPARKS[1]], 5, 7, 0, 240);
      fx.star(h.x, h.y - 2 * s, 360);
      p.eyes = 'closed';
      await wait(380, g);
      // Up to the light: real gold!
      Object.assign(p, { swap: null, armsFront: false, [arm]: 'up', eyes: 'up' });
      await wait(250, g);
      const top = handPoint(me, side > 0 ? 'R' : 'L');
      glints(top.x, top.y - 2 * s, s, 4, 2);
      p.swap = { M: 'o' };
      await say(g, 'Real gold!', 1300);
      p.swap = null;
      // Back on the stack it goes, and they all hop back into his purse.
      p[arm] = 'hold';
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(200, g);
      props.delete(coin); coin = null;
      await hopCoin(g, { ...handPoint(me, side > 0 ? 'R' : 'L') }, () => ({ x: stack.x, y: stack.y - (stack.n + 1) * s }), 240, 4);
      stack.n++;
      purse = inHandProp(me, side, PURSE, 1);
      fx.star(mouthOfPurse().x, mouthOfPurse().y, 300);
      await wait(200, g);
      while (stack.n > 0) {
        const from = { x: stack.x, y: stack.y - stack.n * s };
        stack.n--;
        await hopCoin(g, from, mouthOfPurse, 150, 3);
      }
      props.delete(stack); stack = null;
      pulse(me, 'squash');
      fx.star(mouthOfPurse().x, mouthOfPurse().y, 360);
      await wait(300, g);
    } finally {
      for (const o of [purse, coin, stack]) if (o) props.delete(o);
      me.rot = 0;
      p.swap = null;
      Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
    }
  },
};
