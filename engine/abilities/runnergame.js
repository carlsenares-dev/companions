// Helpers for Dino's game, after Chrome's offline game. Not an ability itself: the game's things, drawn in the dino's own ink (its main color in the skin it wears, so a
// Night mode dino plays a light game): the ground with its bumps and little dashes and pebbles,
// cacti that pop up out of it, the pterodactyl, a cloud, the score, GAME OVER and its restart
// arrow, and the dust under its feet. Everything is in the dino's pixels.

import { hash } from '../core.js';
import { blit, sprite } from '../pixels.js';
import { glyph } from '../pixelfont.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const INK = '@main';                       // the game's gray, in the dino's skin
const CLOUD = '#DADADA';                   // the game's pale cloud
export const DUST = ['#E9E2D8', '#D8CFC2'];

const art = (rows, legend) => sprite(rows.join('\n'), legend);
const inked = rows => art(rows, { G: INK });

// ---------- the ground ----------
// The game's horizon: a long line with a bump or a dip here and there, and little dashes and
// pebbles strewn under it. Column w of the ground (counted along it, so it can roll by) as pixels
// [row, tag] from the line (row 0) down.
function groundColumn(w) {
  const px = [];
  const k = Math.floor(w / 6), at = w - k * 6, bump = hash(k, 3, 17);
  const lift = bump < 0.12 && at >= 1 && at <= 4 ? -1 : bump > 0.92 && at >= 2 && at <= 3 ? 1 : 0;   // a bump, a dip
  px.push([lift, INK]);
  const d = hash(w, 7, 29), e = hash(Math.floor(w / 3), 11, 5);
  if (e < 0.22 && d < 0.85) px.push([2, INK]);                   // a dash (a few columns long)
  else if (d < 0.07) px.push([3, INK]);                          // a pebble
  if (hash(w, 13, 2) < 0.05) px.push([4, INK]);
  return px;
}

// The ground, len of its pixels long from its left end, rolled along by `scroll` (its pixels: the
// game rolling by), as pixels from where it stands (row 0 is just under the surface). Its line runs
// two rows up, behind the dino's feet, as in the game; its ends come and go dotted, not cut off.
export function groundPx(len, scroll = 0) {
  const base = Math.floor(scroll), px = [];
  for (let c = 0; c < len; c++) {
    const end = Math.min(c, len - 1 - c);
    if (end < 3 && c % (end + 2)) continue;
    for (const [r, tag] of groundColumn(c + base)) px.push([c, r - 2, tag]);
  }
  return px;
}

// The ground as a prop, w long (screen pixels) from x at y, drawn behind everyone. On a ledge it
// keeps its place along it (stage.js sets its x and y); in the air, set x, y and w as it goes, and
// `scroll` to roll it along.
export function groundProp(owner, { ledge = null, x, y, w, s }) {
  const q = ledge?.geom();
  const g = { kind: 'dinoground', owner, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y: q ? q.y : y, w, s, scroll: 0, alpha: 1 };
  g.draw = now => blit(groundPx(Math.round(g.w / s), g.scroll), g.x, g.y, s, now, owner.look);
  props.add(g);
  return g;
}

// ---------- cacti ----------
// The game's cacti in the dino's pixels: a small one and a big one. Each is drawn from its bottom
// middle; `rise` (0..1) is how far it has popped up out of the ground.
export const CACTI = {
  small: inked([
    '...GGG...',
    '...GGG...',
    '...GGG.GG',
    '...GGG.GG',
    'GG.GGG.GG',
    'GG.GGG.GG',
    'GG.GGG.GG',
    'GG.GGGGGG',
    'GG.GGGGG.',
    'GGGGGG...',
    '.GGGGG...',
    '...GGG...',
    '...GGG...',
    '...GGG...',
    '...GGG...',
  ]),
  big: inked([
    '.....GG.....',
    '....GGGG....',
    '....GGGG....',
    '....GGGG....',
    '....GGGG..G.',
    '.G..GGGG.GGG',
    'GGG.GGGG.GGG',
    'GGG.GGGG.GGG',
    'GGG.GGGG.GGG',
    'GGG.GGGG.GGG',
    'GGG.GGGG.GGG',
    'GGGGGGGGGGG.',
    '.GGGGGGGGG..',
    '..GGGGGGG...',
    '....GGGG....',
    '....GGGG....',
    '....GGGG....',
    '....GGGG....',
    '....GGGG....',
  ]),
};
const sizeOf = px => ({ w: Math.max(...px.map(q => q[0])) + 1, h: Math.max(...px.map(q => q[1])) + 1 });
export const cactusSize = type => sizeOf(CACTI[type]);

// Pixels of a cactus standing on (0, 0), its bottom middle, risen `rise` of the way out of the ground.
export function cactusPx(type, rise = 1) {
  const px = CACTI[type], { w, h } = sizeOf(px), sink = Math.round((1 - rise) * h);
  return px.map(([c, r, t]) => [c - Math.floor(w / 2), r - h + sink, t]).filter(([, r]) => r < 0);
}

// ---------- the pterodactyl ----------
// Its two frames, wings down and wings up, facing left (its beak first), drawn from the middle of
// its belly. It flaps six times a second, as in the game.
const PTERO = [
  inked([
    '.....................',
    '.....................',
    '.....................',
    '.....................',
    '....GG...............',
    '...GGG...............',
    '..GGGGG..............',
    '.GGGGGG..............',
    'GGGGGGGGGGGGGG.......',
    '......GGGGGGGGG......',
    '.......GGGGGGGGGGGGGG',
    '........GGGGGGGGGG...',
    '........GGGGGGGGGGGG.',
    '........GGGGGGGGG....',
    '........GGGG.........',
    '........GGG..........',
    '........GG...........',
    '........GG...........',
    '........G............',
  ]),
  inked([
    '.......G.............',
    '.......GG............',
    '.......GGG...........',
    '.......GGG...........',
    '....GG..GGG..........',
    '...GGG..GGGG.........',
    '..GGGGG.GGGGG........',
    '.GGGGGG.GGGGGG.......',
    'GGGGGGGGGGGGGG.......',
    '......GGGGGGGGG......',
    '.......GGGGGGGGGGGGGG',
    '........GGGGGGGGGG...',
    '.........GGGGGGGGGGG.',
    '..........GGGGGGG....',
  ]),
];
// Pixels of the pterodactyl at `now`, flying toward dir (-1: left, as drawn), its belly's middle at (0, 0).
export function pteroPx(now, dir = -1) {
  const px = PTERO[Math.floor(now / 167) % 2];
  return px.map(([c, r, t]) => [dir < 0 ? c - 10 : 10 - c, r - 13, t]);
}

// ---------- the sky ----------
const CLOUD_PX = art([
  '......XXX....',
  '...XXX...X...',
  '..X.......XX.',
  'XXXXXXXXXXXXX',
], { X: CLOUD });
export const cloudPx = () => CLOUD_PX.map(([c, r, t]) => [c - 6, r - 3, t]);

// ---------- the score, GAME OVER and the restart arrow ----------
// Text in the little pixel font, in the dino's ink, its top middle at (0, 0): the score is five
// digits, as in the game. `gap` columns between the letters.
export function textPx(str, { gap = 1 } = {}) {
  const px = [];
  let x = 0;
  for (const ch of str.toUpperCase()) {
    const rows = glyph(ch);
    rows.forEach((row, r) => [...row].forEach((bit, c) => { if (bit === '#') px.push([x + c, r, INK]); }));
    x += rows[0].length + gap;
  }
  const dx = -Math.floor(Math.max(0, x - gap) / 2);
  return px.map(([c, r, t]) => [c + dx, r, t]);
}
export const scoreText = n => String(Math.min(99999, Math.floor(n))).padStart(5, '0');

// The restart button: a round arrow, its top middle at (0, 0).
export const RESTART = inked([
  '..GGGG.G.',
  '.G....GG.',
  'G....GGG.',
  'G........',
  'G.......G',
  '.G.....G.',
  '..GGGGG..',
]).map(([c, r, t]) => [c - 4, r, t]);

// A prop in front of everyone: pixels (px(now)) in the dino's skin, at where() (its top middle).
export function overlay(owner, where, px) {
  const s = owner.s, o = { kind: 'dinotext', owner, alpha: 1, px };
  o.drawFront = now => { const at = where(); if (at) blit(o.px(now), at.x, at.y, s, now, owner.look); };
  props.add(o);
  return o;
}

// Dust kicked up behind its feet (dir: the way it runs).
export function kick(me, dir) {
  const s = me.s;
  fx.emit({ kind: 'square', x: me.x - dir * 5 * s, y: me.y - s, vx: -dir * 9 * s, vy: -6 * s, g: 30 * s, life: 300, size: 0.6, color: DUST[Math.floor(Math.random() * 2)], shrink: true, fade: 0.9 });
}
