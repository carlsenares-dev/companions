// Writing a line as the text cursor (Cursor): it turns into the I-beam and types a few words beside
// it, letter by letter, a caret blinking after them; then it selects them (they go white on blue)
// and deletes them, and it's the arrow again.

import { clockNow } from '../clock.js';
import { env, wait, pick, readable } from '../core.js';
import { props } from '../stage.js';
import { spoken, saying } from '../speech.js';
import { drawText, textWidth } from '../pixelfont.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { become, asArrow } from './cursorshapes.js';

const LINES = [saying('Hello!'), saying('Hi there'), saying('Lorem ipsum'), saying('Brb'), saying('Click me'), saying('Ok!')];
const INK = '#26324A', PICK = '#3D7FE0', WHITE = '#FFFFFF';
const TYPE = 140;                // ms a letter

// The line beside it: `shown` letters of `text`, the caret after them, and (picked) selected.
function lineProp(me, text, dir) {
  const k = Math.max(1, Math.round(readable(me.s) / 2)), w = textWidth(text, k), h = 5 * k;
  const line = { kind: 'typed', owner: me, shown: 0, picked: 0, caret: true, drawFront(now) {
    const ctx = env.ctx, gap = 3 * me.s, y = Math.round(me.y - 11 * me.s);
    const x = dir > 0 ? me.x + 4 * me.s + gap : me.x - 4 * me.s - gap - w;
    const part = text.slice(0, line.shown), pw = textWidth(part, k);
    if (line.picked) { ctx.fillStyle = PICK; ctx.fillRect(Math.round(x) - k, y - k, Math.round(pw * line.picked) + 2 * k, h + 2 * k); }
    drawText(ctx, part, x, y, k, line.picked ? WHITE : INK);
    if (line.caret && Math.floor(now / 400) % 2 === 0) { ctx.fillStyle = INK; ctx.fillRect(Math.round(x + pw + k), y - k, k, h + 2 * k); }
  } };
  props.add(line);
  return line;
}

export default {
  label: 'Writes',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s, text = spoken(pick(LINES));
    // It writes toward the side with more room (on what it stands on, else on the screen).
    const q = me.anchor && baseOf(me.anchor).geom(), lo = q ? q.x1 : 0, hi = q ? q.x2 : env.W;
    const dir = hi - me.x >= me.x - lo ? 1 : -1;
    fx.puff(me.x, me.y - 9 * s, s);
    become(me, 'ibeam');
    me.pose.eyes = dir > 0 ? 'right' : 'left';
    const line = lineProp(me, text, dir);
    try {
      await wait(300, g);
      for (let i = 1; i <= text.length; i++) { line.shown = i; await wait(text[i - 1] === ' ' ? TYPE / 2 : TYPE, g); }
      await wait(900, g);
      line.caret = false;
      for (const t0 = clockNow(); line.picked < 1;) { await wait(16, g); line.picked = Math.min(1, (clockNow() - t0) / 500); }
      await wait(500, g);
      line.shown = 0; line.picked = 0; line.caret = true;    // deleted
      await wait(600, g);
    } finally { props.delete(line); me.pose.eyes = 'center'; }
    fx.puff(me.x, me.y - 9 * s, s);
    asArrow(me);
    await wait(250, g);
  },
};
