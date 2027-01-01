// Almost's fill and its number, for its moves (fillup, transfer, lastpercent, fillsnore, stuck99,
// timeleft, needapush, fullatlast). Its drawing is the bar at 99 %, as it is whenever it does nothing:
// every column of its fill has a letter of its own (a to k, A to K for the shade below), and the number
// stands above it in the air, three little letters wide. filled() shows another amount for as long as a
// move says so: the columns' letters drawn as others (pose.swap), and another number laid over that one
// (pose.patch). Also the tag that pops up over its head for numbers too long for it. Not an ability itself.

import { temporary } from './temporary.js';
import { env, clamp, isCurrent, readable } from '../core.js';
import { props } from '../stage.js';
import { glyph, textWidth, drawText } from '../pixelfont.js';

export const COLS = 11;          // its columns
const FULL = 10;                 // how many of them are full at 99 %
const NUM = { col: 1, row: 0, h: 5, text: '99%' };    // where the number stands, how high it is, and what it is as it's drawn
const mid = c => String.fromCharCode(96 + c), low = c => String.fromCharCode(64 + c);
// Its other letters: the bright edge where the fill ends, the empty track, the number and its percent sign.
const EDGE = ['[', '{'], INK = '8', SIGN_INK = '9';
export const TRACK = [']', '}'];

export const textOf = pct => (pct >= 100 ? '100' : `${Math.floor(Math.max(0, pct))}%`.padStart(3));
const fullOf = pct => (pct >= 100 ? COLS : Math.round(clamp(pct / 99, 0, 1) * FULL));

// The letters that show `full` columns filled, a glint on column `glint`.
let kept = { key: null, swap: null };
function letters(full, glint) {
  const key = `${full},${glint}`;
  if (kept.key === key) return kept.swap;
  const swap = {}, edge = full < COLS ? full : 0;
  for (let c = 1; c <= COLS; c++) {
    const own = Math.min(c, FULL - 1);                 // (the last columns are drawn empty: filled, they're like the one before)
    const [m, l] = c > full ? TRACK : c === edge || c === glint ? EDGE : [mid(own), low(own)];
    swap[mid(c)] = m; swap[low(c)] = l;
  }
  kept = { key, swap };
  return swap;
}
// The number `text` in its place (none for the one that's drawn there). Turned to the left the drawing is
// mirrored, and a number still has to read: its rows go the other way round (as in "left" in its side view).
let laid = { key: null, patch: null };
function number(text, left) {
  if (text === NUM.text) return null;
  const key = `${text},${left}`;
  if (laid.key === key) return laid.patch;
  const signs = [...text].map(ch => glyph(ch).map(row => row.replaceAll('#', ch === '%' ? SIGN_INK : INK)));
  const rows = Array.from({ length: NUM.h }, (_, r) => signs.map(sign => sign[r]).join('.'));
  laid = { key, patch: { col: NUM.col, row: NUM.row, rows: left ? rows.map(row => [...row].reverse().join('')) : rows } };
  return laid.patch;
}

// It shows another amount for as long as this run goes on: read() gives { pct, text (three letters, its
// percent if not given), glint (a column that shines) }, or null for as it's drawn. It's asked whenever
// it's drawn, and once the run is over (cut short, too) it's as it's drawn.
export function filled(g, read) {
  const me = g.me, now = () => (isCurrent(g) ? read() : null);
  const swap = temporary(me.pose, 'swap', () => { const q = now(); return q ? letters(fullOf(q.pct), q.glint ?? 0) : null; });
  const patch = temporary(me.pose, 'patch', () => { const q = now(); return q ? number(q.text ?? textOf(q.pct), me.view === 'side' && me.face < 0) : null; });
  return () => { swap(); patch(); };
}

// ---------- the tag over its head ----------
// A little dark sign with a number on it, its left end over `from` (its columns): it grows to the right as
// the number gets longer. `k` pops it up (0..1). It can tip over its right end (`turn`) and fall (`drop`,
// screen pixels).
const SIGN = '#23304A', RIM = '#8C97BC';
const unitOf = me => Math.max(1, Math.round(readable(me.s) * 0.5));
export function tagProp(me, text, { from = 1, compact = false } = {}) {
  const packed = str => {
    let c = 0;
    const cells = [...str].flatMap(ch => {
      const x = c;
      c += ch === '.' ? 0 : 4;
      return glyph(ch).flatMap((line, r) => [...line].flatMap((bit, col) => bit === '#' ? [ch === '.' ? [x - 1, r + 1] : [x + col, r]] : []));
    });
    return { cells, width: c - 1 };
  };
  const tag = { kind: 'percentTag', owner: me, text, k: 1, turn: 0, drop: 0, alpha: 1, next: null, blend: 0, drawFront() {
    if (tag.k <= 0 || !me.bbox) return;
    if (compact) {
      const ctx = env.ctx, s = me.s, w = 21, x = Math.round(clamp(me.x - 10 * s, 0, Math.max(0, env.W - w * s))), y = Math.round(me.bbox.t - 9 * s);
      ctx.save(); ctx.globalAlpha *= tag.alpha;
      ctx.fillStyle = RIM; ctx.fillRect(x, y, w * s, 8 * s);
      ctx.fillStyle = SIGN; ctx.fillRect(x + s, y + s, (w - 2) * s, 6 * s);
      const ink = (str, alpha) => {
        const { cells, width } = packed(str), left = x + Math.floor((w - width) / 2) * s;
        ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = '#FFFFFF';
        for (const [c, r] of cells) ctx.fillRect(left + c * s, y + (r + 1) * s, s, s);
        ctx.restore();
      };
      ink(tag.text, 1 - tag.blend);
      if (tag.next) ink(tag.next, tag.blend);
      ctx.restore();
      return;
    }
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
