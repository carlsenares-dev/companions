// Termi's command line: a line of its own over its head, dark as its screen, with a prompt and a cursor,
// that it types on letter by letter. What it types there happens (typeaway, pipeworks, lettertrain,
// remotecontrol). Its cursor goes up into the line for as long as that is there, so its own place on the body
// is empty meanwhile. Also the letters the font hasn't got (| and the like). Not an ability itself.

import { env, clamp, wait, animate, clockNow, isCurrent, readable } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { drawText, textWidth, reach, glyph } from '../pixelfont.js';

const H = 11, PAD = 3, ROW = 3;                        // the line in font pixels: how high, its rim, where its letters start
const PROMPT = [[0, 1], [1, 2], [0, 3]], PROMPT_W = 4;    // as on its own drawing
const BLINK = 530;                                     // on and off, like its cursor

// One font pixel on screen: like its speech bubble's, never smaller than half of its own.
export const unitOf = () => Math.max(1, Math.round(readable() * 0.45));

// The letters its font hasn't got ('#' where one is drawn; ~ is a small arch).
const MORE = {
  '|': ['#', '#', '#', '#', '#'], '\\': ['#..', '#..', '.#.', '..#', '..#'], '[': ['##', '#.', '#.', '#.', '##'], ']': ['##', '.#', '.#', '.#', '##'],
  '>': ['#..', '.#.', '..#', '.#.', '#..'], '<': ['..#', '.#.', '#..', '.#.', '..#'], '~': ['...', '###', '#.#', '#.#', '#.#'],
};
const rowsOf = ch => MORE[ch] ?? glyph(ch);
// One letter as pixels from its top left corner: [column, row].
const drawn = new Map();
export function letterPx(ch) {
  if (!drawn.has(ch)) drawn.set(ch, rowsOf(ch).flatMap((row, r) => [...row].flatMap((bit, c) => (bit === '#' ? [[c, r]] : []))));
  return drawn.get(ch);
}

// A text for the line, with | in it: that is a stroke as high as the line.
const parts = text => text.split(/(\|)/).filter(Boolean);
const lineWidth = text => parts(text).reduce((w, q) => w + (q === '|' ? 2 : textWidth(q) + 1), 0);
// As much of the end of it as fits `most` font pixels: a line that gets too long runs out at its left.
function lineEnd(text, most) {
  let end = text;
  while (end.length > 1 && lineWidth(end) > most) end = end.slice(1);
  return end;
}
function drawLine(ctx, text, x, y, u, color) {
  for (const q of parts(text)) {
    if (q === '|') { ctx.fillStyle = color; ctx.fillRect(x, y - u, u, 7 * u); x += 2 * u; } else x += drawText(ctx, q, x, y, u, color);
  }
}

// Its cursor on its own drawing: gone from there while `away`.
export const cursorAway = (me, away) => { me.pose.swap = away ? { C: 'D' } : null; };

const latest = new WeakMap();                          // companion -> its line now (a move cut short lets go of an older one a moment later)

// The line over `me`: text (what's typed), k (0..1: how far it has popped up), tilt. Its head pushes it up when it
// hops. `by` types on it (`me`, if nobody else), at() is a place for it elsewhere (the middle of its lower edge on
// screen), and box says where it was drawn.
export function commandLine(me) {
  let last = 0;
  const line = { kind: 'commandLine', owner: me, text: '', k: 0, tilt: 0, box: null, by: me, at: null, drawFront(now) {
    if (line.k <= 0 || !me.bbox || me.alpha <= 0) return;
    const ctx = env.ctx, u = unitOf(), s = me.s, frame = PAD * 2 + PROMPT_W + 4, text = lineEnd(line.text, env.W / u - frame - 4);
    const up = reach(text).up, h = (H + up) * u, w = (frame + lineWidth(text)) * u, rest = me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 2) * s;
    // Over its head, or beside it where there's no room up there.
    const own = line.at?.(), bottom = own ? own.y : Math.min(rest, me.y - me.jump - (me.shape.bh + me.shape.leg + 1) * s), above = !!own || bottom - h >= 1;
    const right = env.W - me.bbox.r > me.bbox.l, X = above ? (own ?? me).x - w / 2 : right ? me.bbox.r + 2 * s : me.bbox.l - 2 * s - w;
    const x = Math.round(clamp(X, 1, Math.max(1, env.W - w - 1))), y = Math.round(above ? Math.max(1, bottom - h) : Math.max(1, me.bbox.t));
    const paint = tag => me.look.color(tag, 0, 0, now), box = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(c * u, r * u, cw * u, ch * u); };
    const W = w / u, T = H + up;
    ctx.save();
    ctx.translate(x + w / 2, y + h);
    if (line.tilt) ctx.rotate(line.tilt);
    if (line.k !== 1) ctx.scale(1, line.k);
    ctx.translate(-w / 2, -h);
    box(1, 0, W - 2, T, paint('@L')); box(0, 1, W, T - 2, paint('@L'));
    box(1, 1, W - 2, T - 2, paint('@D'));
    const ink = paint('@P'), ty = ROW + up;
    for (const [c, r] of PROMPT) box(PAD + c, ty + r, 1, 1, ink);
    drawLine(ctx, text, (PAD + PROMPT_W) * u, ty * u, u, ink);
    if (now - last < 260 || Math.floor(now / BLINK) % 2 === 0) box(PAD + PROMPT_W + lineWidth(text), ty, 3, 5, paint('@C'));
    ctx.restore();
    line.box = { x, y, w, h, u, end: x + (PAD + PROMPT_W + lineWidth(text)) * u };
  } };

  // Another letter (or the whole text at once): the cursor stays on for a moment.
  line.write = text => { line.text = text; last = clockNow(); };
  line.open = async g => {
    cursorAway(me, true);
    await animate(170, g, t => { line.k = t; });
    await wait(180, g);
  };
  // Typed letter by letter, one hand and the other. pace: ms a letter.
  line.type = async (g, text, pace = 130) => {
    const p = line.by.pose;
    for (const [i, ch] of [...text].entries()) {
      line.write(line.text + ch);
      if (ch !== ' ') { p.armL = i % 2 ? 'hold' : 'side'; p.armR = i % 2 ? 'side' : 'hold'; }
      await wait(pace * (ch === ' ' ? 0.7 : 1), g);
    }
    p.armL = p.armR = 'side';
  };
  // Enter: a firm press, and it's sent.
  line.enter = async g => {
    line.by.pose.armR = 'down';
    pulse(line.by, 'squash');
    await wait(150, g);
    line.by.pose.armR = 'side';
  };
  line.close = async g => {
    await animate(140, g, t => { line.k = 1 - t; });
    line.done();
  };
  line.done = () => { props.delete(line); if (latest.get(me) === line) { latest.delete(me); cursorAway(me, false); } };
  latest.set(me, line);
  props.add(line);
  return line;
}

// Back to itself at the end of a move of this family, cut short or not.
export function putAway(g, line) {
  line?.done();
  if (isCurrent(g)) cursorAway(g.me, false);
}
