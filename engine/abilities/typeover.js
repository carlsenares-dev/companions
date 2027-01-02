// Typed in over there, a letter's way of getting somewhere far (Glyph): a text caret blinks at its
// side and it's deleted, squeezed into the caret column by column like a letter backspaced away.
// The caret jumps to where it's going, the way it does when you click somewhere else in a text (a
// click ring there), blinks a moment, and it's typed in: it comes out of the caret, widening column
// by column as the caret is pushed along, lands with a little clack, and the caret blinks out.

import { wait, rand } from '../core.js';
import { spotPoint, spotScale, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { clickRing } from './cursorshapes.js';
import { caretProp, sizeTo, colorOf } from './glyphlooks.js';

const COLUMN = 26;               // ms for each column deleted or typed
const NARROW = 4;                // its narrowest, deleted (the drawing's smallest)

// A few of its pixels flying off the caret.
function specks(me, x, y, n) {
  for (let i = 0; i < n; i++) {
    fx.emit({ kind: 'square', x, y: y - rand(2, 10) * me.s, vx: rand(-5, 5) * me.s, vy: -rand(3, 8) * me.s, life: rand(220, 380),
      size: rand(0.4, 0.7), color: i % 2 ? '#FFFFFF' : colorOf(me, 'L'), shrink: true, fade: 0.9 });
  }
}

export default {
  label: 'Gets typed',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, base = me.shapes.normal, W = base.bw, H = base.bh;
    let end = spotPoint(me, spot);
    if (!end) return;
    turn(me, 0);
    let s = me.s, left = me.x - (W / 2) * s;           // its left edge stays put as it's deleted
    const caret = caretProp(me, left + (W + 1) * s, me.y, H + 1);
    try {
      me.pose.eyes = 'right';
      await wait(760, g);                               // the caret blinks beside it
      // Backspaced: into the caret, column by column.
      me.pose.eyes = 'closed';
      caret.steady = true;
      for (let bw = W - 1; bw >= NARROW; bw--) {
        sizeTo(me, bw, H);
        me.x = left + (bw / 2) * s;
        caret.x = left + (bw + 1) * s;
        await wait(COLUMN, g);
      }
      me.alpha = 0;
      specks(me, left + s, me.y, 6);
      caret.x = left;
      caret.steady = false;
      await wait(420, g);
      // A click over there, and the caret is where it's going.
      end = spotPoint(me, spot) || end;
      me.s = s = spotScale(me, spot);
      left = end.x - (W / 2) * s;
      Object.assign(me, { x: left + (NARROW / 2) * s, y: end.y });
      caret.x = left; caret.y = end.y;
      clickRing(left, end.y - (H / 2) * s, s);
      await wait(620, g);
      // Typed in: out of the caret, column by column, pushing it along.
      caret.steady = true;
      me.alpha = 1;
      for (let bw = NARROW; bw <= W; bw++) {
        end = spotPoint(me, spot) || end;
        left = end.x - (W / 2) * s;
        sizeTo(me, bw, H);
        Object.assign(me, { x: left + (bw / 2) * s, y: end.y });
        caret.x = left + (bw + 1) * s; caret.y = end.y;
        await wait(COLUMN, g);
      }
      // Clack: in place, a little squash, and the caret blinks out.
      me.pose.eyes = 'center';
      pulse(me, 'squash');
      specks(me, caret.x, end.y, 4);
      caret.steady = false;
      await wait(520, g);
    } finally {
      props.delete(caret);
      me.alpha = 1;
      sizeTo(me, W, H);
      me.pose.eyes = 'center';
    }
  },
};
