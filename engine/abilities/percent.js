// Almost's fill and its number, for its moves (fillup, transfer, lastpercent, fillsnore, stuck99,
// timeleft, needapush, fullatlast). Its drawing is the bar at 99 %, as it is whenever it does nothing:
// every column of its fill has a letter of its own (a to z, A to Z for the shade below), and so has every
// square the number stands on, three little letters wide. filled() shows another amount for as long as a
// move says so, by drawing those letters as others (pose.swap). Also the tag that pops up over its head
// for numbers too long for it. Not an ability itself.

import { env, clamp, isCurrent, readable } from '../core.js';
import { props } from '../stage.js';
import { glyph, textWidth, drawText } from '../pixelfont.js';

const COLS = 26, FULL = 24;      // its columns, and how many of them are full at 99 %
const NUM = { col: 2, w: 11, h: 5 };                  // where the number stands: its first column, its size
const mid = c => String.fromCharCode(96 + c), low = c => String.fromCharCode(64 + c);
const cell = (i, r) => String.fromCharCode(0xC0 + r * NUM.w + i);
// Its other letters: the bright edge where the fill ends, the empty track, and the number on both.
const EDGE = ['[', '{'], TRACK = [']', '}'], INK = '8', PALE = '9';

export const textOf = pct => (pct >= 100 ? '100' : `${Math.floor(Math.max(0, pct))}%`.padStart(3));
const fullOf = pct => (pct >= 100 ? COLS : Math.round(clamp(pct / 99, 0, 1) * FULL));

// The letters that show `full` columns filled and `text` on it, a glint on column `glint`. A number is
// never mirrored (its design's "reads"), so facing left its squares stand on the columns in reverse.
let kept = { key: null, swap: null };
function letters(full, text, left, glint) {
  const key = `${full},${text},${left},${glint}`;
  if (kept.key === key) return kept.swap;
  const swap = {}, edge = full < COLS ? full : 0;
  for (let c = 1; c <= COLS; c++) {
    const own = Math.min(c, FULL - 1);                 // (the last columns are drawn empty: filled, they're like the one before)
    const [m, l] = c > full ? TRACK : c === edge || c === glint ? EDGE : [mid(own), low(own)];
    swap[mid(c)] = m; swap[low(c)] = l;
  }
  for (let i = 0; i < NUM.w; i++) {
    const c = left ? NUM.col + NUM.w - 1 - i : NUM.col + i, rows = i % 4 < 3 ? glyph(text[Math.floor(i / 4)]) : null;
    for (let r = 0; r < NUM.h; r++) swap[cell(i, r)] = rows?.[r][i % 4] === '#' ? (c > full ? PALE : INK) : swap[mid(c)];
  }
  kept = { key, swap };
  return swap;
}

// It shows another amount for as long as this run goes on: read() gives { pct, text (three letters, its
// percent if not given), glint (a column that shines) }, or null for as it's drawn. It's asked whenever
// it's drawn, and once the run is over (cut short, too) it's as it's drawn.
export function filled(g, read) {
  const me = g.me;
  me.pose.swap = () => {
    const q = isCurrent(g) ? read() : null;
    return q ? letters(fullOf(q.pct), q.text ?? textOf(q.pct), me.face < 0, q.glint ?? 0) : null;
  };
}
export const asDrawn = me => { me.pose.swap = null; };

// ---------- the tag over its head ----------
// A little dark sign with a number on it, its left end over `from` (its columns): it grows to the right as
// the number gets longer. `k` pops it up (0..1). It can tip over its right end (`turn`) and fall (`drop`,
// screen pixels).
const SIGN = '#23304A', RIM = '#8C97BC';
const unitOf = me => Math.max(1, Math.round(readable(me.s) * 0.5));
export function tagProp(me, text, { from = 3 } = {}) {
  const tag = { kind: 'percentTag', owner: me, text, k: 1, turn: 0, drop: 0, drawFront() {
    if (tag.k <= 0 || !me.bbox) return;
    const ctx = env.ctx, u = unitOf(me), w = textWidth(tag.text) + 6, h = 11;
    const x = clamp(me.x + (from - me.shape.bw / 2) * me.s, 2, Math.max(2, env.W - (w + 1) * u)), y = me.bbox.t - 4 * u + tag.drop;
    const box = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(c * u, r * u, cw * u, ch * u); };
    const end = Math.min(w, Math.round((me.bbox.r - x) / u));      // (where it tips: over the bar's end)
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (tag.turn) { ctx.translate(end * u, 0); ctx.rotate(tag.turn); ctx.translate(-end * u, 0); }
    if (tag.k !== 1) ctx.scale(tag.k, tag.k);
    box(1, -h, w - 2, h, RIM); box(0, 1 - h, w, h - 2, RIM);
    box(2, 1 - h, w - 4, h - 2, SIGN); box(1, 2 - h, w - 2, h - 4, SIGN);
    if (!tag.drop) { box(3, -1, 5, 1, SIGN); box(4, 0, 3, 1, SIGN); box(5, 1, 1, 1, SIGN); }      // its point, down at the bar
    drawText(ctx, tag.text, 3 * u, (3 - h) * u, u, '#FFFFFF');
    ctx.restore();
    tag.box = { x, y: y - h * u, w: w * u, h: h * u, u };
  } };
  props.add(tag);
  return tag;
}

// ---------- pushing at the last percent ----------
// It gathers itself and pushes at the last percent, shaking: `k` 0..1 how hard.
export function strain(me, k) {
  const base = me.shapes.normal, d = Math.round(k * 2);
  me.shape = { bw: base.bw + (d > 1 ? 1 : 0), bh: base.bh - (d > 0 ? 1 : 0), leg: base.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}
