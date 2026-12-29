// Donkey ears! (King Midas). Apollo gave him a donkey's ears for saying Pan played better than he
// did, and he hides them under his crown. Now and then they pop out anyway: boing, two long grey
// ears spring up from under it and twitch. He freezes, wide-eyed, glances this way and that to see
// if anyone saw, claps both hands on top of his head and pushes them back down out of sight. Then a
// casual look about, as if nothing happened, and "Phew!".
//
// The ears are drawn behind him (so they come out from under his crown), in his palette's letters
// A (fur), a (inside) and K (the tips), so his outfits color them.

import { wait, animate, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { cellPoint } from './heads.js';
import { letterColor } from './fire.js';

const LONG = 8;                  // the ears out all the way (his pixels)
// Where each ear comes out (a cell of his drawing, front and side) and how it leans (radians, outward).
const FRONT = [[[1.5, 3], -0.6], [[7.5, 3], 0.6]];
const SIDE = [[[3, 3], -0.7]];
const SWEAT = ['#BFE6FF', '#8FD0FF'];

// An ear `len` of his pixels long, its root at (0, 0), pointing up: fur with the pink inside, a
// dark tip.
function earPx(len, [fur, pink, tip]) {
  const px = [];
  for (let k = 0; k < len; k++) {
    if (k === len - 1) { px.push([0, -k, tip]); continue; }
    for (const c of [-1, 0, 1]) px.push([c, -k, k >= len - 3 && c !== 0 ? tip : c === 0 && k > 0 ? pink : fur]);
  }
  return px;
}

// His ears, out `grow` (0..1, a little more as they spring) of the way, leaning `twitch` more.
function earsProp(me) {
  const ears = { kind: 'donkeyEars', owner: me, grow: 0, twitch: 0, alpha: 1 };
  ears.draw = now => {
    const len = Math.round(LONG * ears.grow);
    if (len < 2 || me.alpha <= 0) return;
    const colors = ['A', 'a', 'K'].map(k => letterColor(me, k) || '#A39890');
    const side = me.view === 'side' && !!me.design.body.side, flip = side && me.face < 0 ? -1 : 1;
    for (const [i, [cell, lean]] of (side ? SIDE : FRONT).entries()) {
      const at = cellPoint(me, cell), wag = i % 2 ? -ears.twitch : ears.twitch;
      drawTurned(earPx(len, colors), at.x, at.y, me.s, flip * (lean + Math.sign(lean) * wag), null, now);
    }
  };
  props.add(ears);
  return ears;
}

export default {
  label: 'Donkey ears',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(300, g);
    let ears = null;
    try {
      // Boing!
      ears = earsProp(me);
      await animate(220, g, t => { ears.grow = 1.15 * easeOut(t); });
      for (const [cell] of FRONT) { const q = cellPoint(me, cell); fx.star(q.x, q.y - LONG * s, 420); }
      await animate(120, g, t => { ears.grow = 1.15 - 0.15 * t; });
      p.eyes = 'wide';
      pulse(me, 'stretch');
      // They twitch; he freezes.
      for (let k = 0; k < 2; k++) {
        await animate(180, g, t => { ears.twitch = 0.25 * Math.sin(Math.PI * t); });
        await wait(120, g);
      }
      ears.twitch = 0;
      // Did anyone see? A glance this way and that, a bead of sweat.
      for (const e of ['left', 'right', 'left']) { p.eyes = e; await wait(260, g); }
      const brow = cellPoint(me, [9, 4]);
      fx.emit({ kind: 'square', x: brow.x, y: brow.y, vx: 1.5 * s, vy: 0, g: 40 * s, life: 600, size: 0.7, color: SWEAT[0], fade: 0.9 });
      // Both hands on top of his head, and down they go, out of sight.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
      await wait(200, g);
      await animate(320, g, t => { ears.grow = 1 - t; });
      props.delete(ears); ears = null;
      pulse(me, 'squash');
      await wait(250, g);
      // As if nothing happened.
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'up' });
      await wait(500, g);
      p.eyes = 'left';
      await wait(300, g);
      p.eyes = 'center';
      fx.emit({ kind: 'square', x: brow.x, y: brow.y, vx: 1.5 * s, vy: 0, g: 40 * s, life: 600, size: 0.7, color: SWEAT[1], fade: 0.9 });
      await say(g, 'Phew!', 1000);
    } finally {
      if (ears) props.delete(ears);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
