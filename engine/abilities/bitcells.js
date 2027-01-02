// A body made of cells that light on and off like bits (Byte): eight Bit-like cells, 4 by 2, each
// filled with its own letter, bit 7 top left to bit 0 bottom right ("7" ... "0"). A value lights
// the cells of its 1 bits and switches the others off (drawn as letter "o", pose.swap in rig.js);
// a cell can also flash white ("W"). And each cell on its own as a little Bit with two dot eyes,
// for the moves that take it apart (cellsProp). Not an ability itself.

import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { inkAt, inked } from '../ink.js';

export const ALL = 255;
export const CELL = 5;           // a cell's size, its pixels, with the line to the next one
const FACE = { m: true, p: true };   // its face's letters, left out of a cell on its own

// The letters that show `value` on its cells (white: those flash white instead of lighting), as
// pose.swap takes them, or null when they're all lit.
export function bitLetters(value, white = 0) {
  const swap = {};
  for (let b = 0; b < 8; b++) {
    if (white >> b & 1) swap[b] = 'W';
    else if (!(value >> b & 1)) swap[b] = 'o';
  }
  return Object.keys(swap).length ? swap : null;
}

// It shows `value` on its cells from now on.
export function showBits(me, value, { white = 0 } = {}) { me.pose.swap = bitLetters(value, white); }

// Where cell `bit` is in its drawing: its left column and top row.
export const cellAt = bit => ({ col: (bit >= 4 ? 7 - bit : 3 - bit) * CELL, row: (bit >= 4 ? 0 : 1) * CELL });

// Where cell `bit`'s top left corner is on screen when it stands at (x, y) at size s (front on).
export function cellOrigin(me, bit, x = me.x, y = me.y, s = me.s) {
  const W = me.shapes.normal.bw, H = me.shapes.normal.bh, at = cellAt(bit);
  return { x: x + (-Math.floor(W / 2) + at.col) * s, y: y + (-H + at.row) * s };
}

// Cell `bit` on its own, as a little Bit: its pixels from the drawing it wears now (its face's
// letters filled in with the cell's own), with two dot eyes; eyes: 'open', 'shut' or 'wide'.
export function cellPixels(me, bit, eyes = 'open') {
  const { body } = me.look.design || me.design, { art } = body, at = cellAt(bit), px = [];
  for (let r = 0; r < CELL; r++) for (let c = 0; c < CELL; c++) {
    let ch = art[at.row + r]?.[at.col + c];                 // (the ones at its right end and at the bottom have no line there)
    if (!ch || ch === '.') continue;
    const ink = inked(inkAt(body, 'front', at.col + c, at.row + r), !FACE[ch]);
    if (FACE[ch]) ch = String(bit);
    px.push([c, r, '@' + ch, ink]);
  }
  if (eyes === 'shut') px.push([1, 2, 'E'], [3, 2, 'E']);
  else if (eyes !== 'none') for (const c of [1, 3]) { px.push([c, 1, 'E'], [c, 2, 'E']); if (eyes === 'wide') px.push([c, 0, 'E']); }
  return px;
}

// Its cells drawn on their own, each where where(bit, now) says ({ x, y, s, eyes } for its top left
// corner, or null: not drawn), in its look, in front of everyone.
export function cellsProp(me, where, draw = (px, x, y, s, now, look) => blit(px, x, y, s, now, look)) {
  const prop = { kind: 'bitCells', owner: me, drawFront(now) {
    for (let bit = 0; bit < 8; bit++) {
      const q = where(bit, now);
      if (q) draw(cellPixels(me, bit, q.eyes), q.x, q.y, q.s, now, me.look, q);
    }
  } };
  props.add(prop);
  return prop;
}
