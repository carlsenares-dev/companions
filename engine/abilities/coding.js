// Writing code, like VS Code: a little dark editor pops up over its head and it types away, its
// arms going, while lines of code appear in it one character at a time in syntax-highlighting
// colors, a cursor blinking at the end. Then it runs it: a green play button pops up and, after a
// moment, a green check, and it hops for joy. Now and then the run fails instead: a red cross and
// a red squiggle under the last line; it squints, retypes that line, and the second run passes.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, chance } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { CHECK } from './quickfix.js';

// The editor (VS Code's Dark+ colors), in its own small pixels: W x H, a line every other row.
const W = 24, H = 16, LINES = 6, TEXT = 3;
const BG = '#1E1E1E', TITLE = '#323233', GUTTER = '#6E7681', CURSOR = '#AEAFAD', STATUS = '#007ACC', SQUIGGLE = '#F85149';
const SYNTAX = ['#C586C0', '#9CDCFE', '#DCDCAA', '#CE9178', '#B5CEA8', '#569CD6', '#4EC9B0'];
const COMMENT = '#6A9955';
const PLAY = sprite(`
G...
GGG.
GGGG
GGG.
G...
`, { G: '#3FB950' }, -2, -2);
const CROSS = sprite(`
R...R
.R.R.
..R..
.R.R.
R...R
`, { R: '#F85149' }, -2, -2);

// One line of code: its characters' colors (null for a space), indented, a few words long; now
// and then a comment, all in green.
function codeLine(indent, width = W) {
  const line = Array(indent).fill(null), room = width - TEXT - 1;
  if (chance(0.15)) { for (let i = 0, n = 6 + Math.floor(rand(0, 6)); i < n && line.length < room; i++) line.push(COMMENT); return line; }
  for (let w = 0, n = 2 + Math.floor(rand(0, 3)); w < n && line.length < room - 2; w++) {
    const color = pick(SYNTAX);
    for (let i = 0, len = 2 + Math.floor(rand(0, 4)); i < len && line.length < room; i++) line.push(color);
    line.push(null);
  }
  return line;
}

// The editor over its head: `typed` characters shown so far, `open` how far it has popped up (0..1).
export function editor(me, { compact = false } = {}) {
  const width = compact ? 14 : W, height = compact ? 11 : H, count = compact ? 4 : LINES;
  const lines = Array.from({ length: count }, (_, i) => codeLine(i === 0 || chance(0.4) ? 0 : 2, width));
  const ed = { kind: 'editor', owner: me, lines, typed: 0, open: 0, squiggle: false, drawFront(now) {
    if (ed.open <= 0) return;
    const k = compact ? me.s : Math.max(1, Math.round(me.s * 0.5)), ctx = env.ctx, h = Math.max(1, Math.round(height * ed.open));
    const top = (me.bbox ? me.bbox.t : me.y - 14 * me.s) - me.s - h * k;
    const x0 = Math.round(compact ? Math.max(0, Math.min(env.W - width * k, me.x - 7 * k)) : me.x + me.s - (width / 2) * k);
    const y0 = Math.round(compact && top < 0 ? Math.max(0, me.y - h * k) : top);
    const box = (c, r, w, hh, color) => { ctx.fillStyle = color; ctx.fillRect(x0 + c * k, y0 + r * k, w * k, hh * k); };
    box(0, 0, width, h, BG);
    if (!compact && ed.open < 1) return;
    box(0, 0, width, 2, TITLE);
    box(0, h - 1, width, 1, STATUS);
    if (compact) {
      lines.forEach((line, i) => {
        const r = 2 + 2 * i, hidden = Math.max(0, Math.min(1, ed.fold - (count - 1 - i)));
        if (r >= h - 1) return;
        const n = Math.round((1 - hidden) * line.length);
        box(1, r, 1, 1, GUTTER);
        for (let c = 0; c < n; c++) if (line[c]) box(TEXT + c, r, 1, 1, line[c]);
        if (hidden >= 1) box(TEXT, r, 2, 1, GUTTER);
      });
      return;
    }
    let left = ed.typed, cursor = null;
    lines.forEach((line, i) => {
      const r = 3 + 2 * i;
      box(1, r, 1, 1, GUTTER);
      const n = Math.min(line.length, left);
      for (let c = 0; c < n; c++) if (line[c]) box(TEXT + c, r, 1, 1, line[c]);
      if (left > 0 && left <= line.length) cursor = [TEXT + n, r];
      left -= line.length;
      if (ed.squiggle && i === LINES - 1) for (let c = 0; c < line.length; c++) box(TEXT + c, r + 1, 1, 1, c % 2 ? BG : SQUIGGLE);
    });
    if (cursor && Math.floor(now / 400) % 2 === 0) box(cursor[0], cursor[1] - 0.5, 0.5, 2, CURSOR);
  } };
  if (compact) {
    ed.fold = 0;
    ed.draw = ed.drawFront;
    delete ed.drawFront;
  }
  props.add(ed);
  return ed;
}
const total = ed => ed.lines.reduce((n, line) => n + line.length, 0);

// Over the editor, popping up and drifting a little higher.
function pop(me, art, life = 900) {
  const s = me.s, k = Math.max(1, Math.round(s * 0.8)), top = (me.bbox ? me.bbox.t : me.y - 14 * s) - s - H * Math.max(1, Math.round(s * 0.5));
  fx.emit({ kind: 'sprite', art, x: me.x + s - k / 2, y: top - 4 * s, vy: -2 * s, life, scale: k });
}

// Typing characters from..to over ms, arms going up and down in turn.
async function type(g, ed, from, to, ms) {
  const p = g.me.pose;
  let flip = false, next = 0;
  await animate(ms, g, t => {
    ed.typed = Math.round(from + (to - from) * t);
    const now = clockNow();
    if (now < next) return;
    next = now + 110;
    flip = !flip;
    p.armL = flip ? 'down' : 'side'; p.armR = flip ? 'side' : 'down';
  });
  p.armL = p.armR = 'side';
}

export default {
  label: 'Writes code',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    const ed = editor(me);
    try {
      p.armR = 'up';
      await animate(200, g, t => { ed.open = t; });
      p.armR = 'side';
      p.eyes = 'up';
      await type(g, ed, 0, total(ed), 2800);
      // Run it.
      await wait(250, g);
      pop(me, PLAY, 700);
      await wait(750, g);
      if (chance(0.3)) {                                 // a failing run: the last line is wrong
        pop(me, CROSS);
        ed.squiggle = true;
        p.eyes = 'closed';
        await wait(600, g);
        p.eyes = 'up';
        const last = ed.lines[LINES - 1].length, end = total(ed);
        await type(g, ed, end, end - last, 300);         // deleted...
        ed.squiggle = false;
        ed.lines[LINES - 1] = codeLine(0);
        await type(g, ed, end - last, total(ed), 700);   // ...and typed again
        await wait(200, g);
        pop(me, PLAY, 700);
        await wait(750, g);
      }
      pop(me, CHECK);
      p.eyes = 'closed';
      await animate(320, g, t => { me.jump = Math.sin(t * Math.PI) * 2 * s; });
      me.jump = 0;
      await wait(400, g);
      p.eyes = 'center';
      await animate(200, g, t => { ed.open = 1 - t; });
      fx.puff(me.x + s, (me.bbox ? me.bbox.t : me.y - 14 * s) - 3 * s, s);
      await wait(250, g);
    } finally {
      props.delete(ed);
      p.armL = p.armR = 'side'; p.eyes = 'center'; me.jump = 0;
    }
  },
};
