// Nines (Almost): it pushes, and there is progress! A little sign pops up over its head: 99.9 %. Then
// 99.99 %. Then 99.999 %. With every nine the sign gets longer, and it's a little prouder, until the sign
// sticks out so far that it tips over the end, falls and breaks into its nines, which roll away. It looks
// after them. 99 %.

import { wait, animate, rand, isCurrent, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { glyph } from '../pixelfont.js';
import * as fx from '../particles.js';
import { filled, tagProp } from './percent.js';
import { push, letGo } from './fullatlast.js';

const MOST = 9;                  // so many nines after the point at most
const DARK = '#23304A';
const digit = ch => glyph(ch).flatMap((row, r) => [...row].flatMap((c, x) => (c === '#' ? [[x - 1, r - 5, DARK]] : [])));

// Almost watches the nines build up on a little sign and settle back to 99%.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, variant } = p;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const tag = tagProp(me, '99.9%', { compact: true });
  tag.alpha = 0;
  const show = async text => {
    tag.next = text;
    await animate(800, g, t => { tag.blend = t; });
    Object.assign(tag, { text, next: null, blend: 0 });
  };
  try {
    p.eyes = 'up';
    await animate(850, g, t => { tag.alpha = t; });
    await wait(2100, g);
    await show('99.99%');
    p.variant = 'grin';
    await wait(2200, g);
    await show('99%');
    p.variant = variant;
    await wait(2700, g);
    await animate(850, g, t => { tag.alpha = 1 - t; });
  } finally {
    props.delete(tag);
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'More nines',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, q = { pct: 99, glint: 0 };
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const x = me.x;
    const endDrawing = filled(g, () => q);
    let tag = null;
    try {
      await wait(250, g);
      await push(g, q, 1500);
      setShape(me, 'normal', 'front');
      Object.assign(p, { eyes: 'up', variant: 'oh', legs: 'stand' });
      tag = tagProp(me, '99.9%', { from: 1 });
      await animate(180, g, t => { tag.k = t; });
      await wait(650, g);
      p.variant = null;
      // Nine after nine, quicker and quicker.
      for (let n = 2; n <= MOST; n++) {
        tag.text = `99.${'9'.repeat(n)}%`;
        pulse(me, 'squash');
        if (n === 4) p.variant = 'grin';
        await wait(Math.max(130, 460 - n * 45), g);
      }
      await wait(350, g);
      // It's too long: it dips, comes back, and goes.
      p.variant = 'oh'; p.eyes = 'wide';
      await animate(260, g, t => { tag.turn = 0.09 * Math.sin(t * Math.PI); });
      await wait(160, g);
      p.eyes = 'right';
      await animate(420, g, t => { tag.turn = 0.75 * t * t; });
      const fall = me.bbox ? me.y - me.bbox.t : 14 * me.s;
      await animate(260, g, t => { tag.turn = 0.75 + 0.5 * t; tag.drop = fall * t * t; });
      const b = tag.box, end = (b?.x ?? me.x) + (b?.w ?? 0) * 0.62;
      props.delete(tag); tag = null;
      for (let i = 0; i < MOST; i++) {
        fx.emit({ kind: 'sprite', art: digit('9'), x: end + rand(-3, 6) * me.s, y: me.y - rand(0, 5) * me.s, vx: rand(2, 15) * me.s, vy: -rand(8, 20) * me.s,
          g: 48 * me.s, life: rand(650, 1000), scale: b?.u ?? 2 });
      }
      p.eyes = 'down';
      await wait(900, g);
      p.variant = 'flat'; p.eyes = 'center';
      await wait(800, g);
      p.eyes = 'closed';
      await wait(300, g);
    } finally {
      endDrawing();
      if (tag) props.delete(tag);
      if (isCurrent(g)) { me.x = x; letGo(me); }
    }
  },
};
