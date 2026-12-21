// Napping curled up in a cardboard box (the raccoon): a box turns up around it with a puff, flaps open,
// and it turns round once inside and curls up, sinking down until only its ears and its sleepy mask
// show over the rim, its ringed tail hanging out over the front. It rises and falls a little with its
// breath. Waking, it pops up out of the box, has a stretch, and the box folds away.

import { wait, animate, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const CARD = { C: '#C99A62', c: '#A87A45', b: '#B5884F', k: '#4A3420', f: '#D9AE76', m: '#7A5530' };
// The box, 17 wide, its bottom middle at (0, 0). Behind whoever is in it: the back flap and the dark
// inside; in front: the side flaps, and the front with its "this way up" arrows.
const BACK = sprite(['...bbbbbbbbbbb...', '..bkkkkkkkkkkkb..'].join('\n'), CARD, -8, -8);
const FRONT = sprite([
  'ff.............ff',
  '.f.............f.',
  '..CCCCCCCCCCCCC..',
  '..CcCCCCCCCCCcC..',
  '..CcCCmCCCmCCcC..',
  '..CcCmmmCmmmCcC..',
  '..CcCCCCCCCCCcC..',
  '..ccccccccccccc..',
].join('\n'), CARD, -8, -8);
// Its tail hanging out over the front, from the rim down (its look's ring colors).
const TAIL = sprite(['tTt', 'TtT', 'tTt', 'TtT', '.T.'].join('\n'), { t: '@t', T: '@T' }, -1, -6);
const CURLED = 0.2;              // how far down into the box it sinks, curled up (of its height)
const naps = new WeakMap();

function boxProp(me, ledge, x) {
  const q = ledge.geom(), box = { kind: 'box', owner: me, ledge, dx: x - q.x1, x, y: q.y, s: me.s, open: 0, tail: false };
  const shown = px => px.filter(([, r]) => r >= -8 + Math.round((1 - box.open) * 8));
  box.draw = now => blit(shown(BACK), box.x, box.y, box.s, now, null);
  box.drawFront = now => {
    blit(shown(FRONT), box.x, box.y, box.s, now, null);
    if (box.tail) blit(TAIL, box.x + 4 * box.s * box.tail, box.y, box.s, now, me.look);
  };
  props.add(box);
  return box;
}

export default {
  label: 'Naps curled up in a cardboard box',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: me.y - (1 - me.sink) * (me.shape.bh + me.shape.leg) * me.s + me.s }),
    async fallAsleep(g) {
      const me = g.me, s = me.s, base = me.anchor && baseOf(me.anchor);
      naps.delete(me);
      if (!base?.geom() || me.pose.sit) return;               // nowhere to put it: it naps as it is
      setShape(me, 'normal', 'front');
      // The box goes up round it with a puff, flaps open.
      const box = boxProp(me, base, me.x);
      fx.puff(me.x, me.y - 3 * s, s, '#E3C79C');
      await animate(300, g, t => { box.open = easeOut(t); });
      naps.set(me, box);
      // A turn round inside, and down it curls, its tail over the side.
      for (const dir of [-1, 1]) { setShape(me, 'side', 'side', dir); await wait(280, g); }
      setShape(me, 'normal', 'front');
      await wait(200, g);
      me.pose.eyes = 'closed';
      me.pose.variant = 'snug';                               // (its tail goes over the side instead)
      await animate(700, g, t => { me.sink = CURLED * easeInOut(t); });
      box.tail = 1;
      await wait(250, g);
    },
    // Snug: it rises and falls a little with its breath.
    sleeping(me, now) {
      if (props.has(naps.get(me))) me.sink = CURLED * (0.85 + 0.15 * Math.sin(now / 900));
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, box = naps.get(me);
      naps.delete(me);
      if (!box) return;
      box.tail = false;
      me.pose.variant = null;
      // Up out of it, a stretch, and the box folds away.
      const sunk = me.sink;
      await animate(420, g, t => { me.sink = sunk * (1 - easeOut(t)); me.jump = 4 * s * Math.sin(Math.PI * t); });
      me.sink = 0; me.jump = 0;
      pulse(me, 'stretch');
      await animate(260, g, t => { box.open = 1 - t; });
      props.delete(box);
      fx.puff(me.x, me.y - 2 * s, s, '#E3C79C');
      await wait(150, g);
    },
  },
};
