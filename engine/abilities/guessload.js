// Guessing what is loading (Chromie). A picture stands there in a frame, and all there is of it so far is four big
// squares. Its ring turns round its face while it waits. "Cheese?" More squares, smaller ones. "A sunset?" Smaller
// still. "A hat?" And then the picture is all there, and it's somebody who is on the screen right now, or with
// nobody about, itself: "Oh, it's me!"
//
// The squares are made from whoever it is, just as they look at the moment, so anybody who watches can guess along,
// and what it guesses goes by the picture's color.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, pick, isCurrent, easeOut, still, may } from '../core.js';
import { cast, setShape, pulse, rigOf } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { colorOf, bounds } from '../pixels.js';
import { blendHex, hexToRgb, rgbToHex, toLab, opaque } from '../color.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { bubbleOf, saying } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { popIn } from './badge.js';
import { ringAt, ringHome, half, EDGE } from './chromeparts.js';

const SIZE = 24, RIM = 2;                    // the picture and the frame round it, in half pixels
const SKY = '#E3ECF7', FRAME = '#FFFFFF', BAR = '#4285F4', REST = '#D8DCE2';
const LOADS = [2, 4, 8];                     // squares across, until it's all there
const GUESSES = {
  warm: [saying('Cheese?'), saying('A sunset?')], blue: [saying('The sea?'), saying('The sky?')], green: [saying('A meadow?'), saying('A frog?')],
  pink: [saying('Jam?'), saying('A flower?')], gray: [saying('Fog?'), saying('A stone?')],
};
const AT_LAST = saying('A hat?');

// Somebody as a picture `side` squares wide and high, standing at its bottom: rows of colors, null where there's nobody.
function portraitOf(o) {
  const look = o.look, now = clockNow(), n = o.shapes.normal;
  const rig = buildCompanion(look.design || o.design, { sit: false, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', view: 'front', face: o.face, outfit: o.outfit,
    extra: look.extra, eyeColors: look.eyes, bw: n.bw, bh: n.bh, leg: n.leg }, now);
  const b = bounds(rig.px), w = b.c1 - b.c0 + 1, h = b.r1 - b.r0 + 1, side = Math.max(w, h) + 2, dc = Math.floor((side - w) / 2) - b.c0, dr = side - 1 - b.r1;
  const rows = Array.from({ length: side }, () => Array(side).fill(null));
  for (const [c, r, tag, ink] of rig.px) { const color = colorOf(tag, c, r, now, look, ink); if (!color.startsWith('#') || color.endsWith('00') && color.length === 9) continue; rows[r + dr][c + dc] = color.slice(0, 7); }
  return rows;
}
const mean = colors => rgbToHex([0, 1, 2].map(i => colors.reduce((a, c) => a + c[i], 0) / colors.length));
// The same picture in n by n squares, each the mean of what is in it.
function coarse(rows, n) {
  const side = rows.length, sky = hexToRgb(SKY);
  if (n >= side) return rows.map(row => row.map(c => c || SKY));
  const edge = i => Math.round((i * side) / n);
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => {
    const inside = [];
    for (let y = edge(r); y < edge(r + 1); y++) for (let x = edge(c); x < edge(c + 1); x++) inside.push(rows[y][x] ? hexToRgb(rows[y][x]) : sky);
    return mean(inside);
  }));
}
// What color it is, all in all.
function tintOf(rows) {
  const all = rows.flat().filter(Boolean).map(hexToRgb);
  if (!all.length) return 'gray';
  const [, a, b] = toLab(mean(all)), hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  if (Math.hypot(a, b) < 0.035) return 'gray';
  return hue < 25 || hue > 300 ? 'pink' : hue < 105 ? 'warm' : hue < 190 ? 'green' : 'blue';
}

function pictureRim(box, L, T, W, R, u, foot = 3) {
  box(L - R - u, T - R, W + 2 * R + 2 * u, W + 2 * R + foot * u, EDGE); box(L - R, T - R - u, W + 2 * R, W + 2 * R + (foot + 2) * u, EDGE);
  box(L - R, T - R, W + 2 * R, W + 2 * R + foot * u, FRAME);
}

// Its own portrait comes into focus above its head while the ring turns.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, variant, swap } = p, veil = me.veil;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const rows = portraitOf(me), side = 8, W = side + 4;
  const loads = [2, 4, side, rows.length].map(n => {
    const art = coarse(rows, n), edge = i => Math.round(i * side / art.length), cells = [];
    art.forEach((row, r) => row.forEach((color, c) => {
      for (let y = edge(r); y < edge(r + 1); y++) for (let x = edge(c); x < edge(c + 1); x++) cells[y * side + x] = color;
    }));
    return cells;
  });
  const frame = { kind: 'loadingPicture', owner: me, alpha: 0, shown: 0, part: 0, drawFront() {
    const s = me.s, ctx = env.ctx, x = Math.round(clamp(me.x - W / 2 * s, 0, Math.max(0, env.W - W * s))), y = Math.round((me.bbox?.t ?? me.y - 14 * s) - 13 * s);
    const box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x + c * s, y + r * s, w * s, h * s); };
    ctx.save(); ctx.globalAlpha *= frame.alpha;
    pictureRim(box, 2, 2, side, 1, 1, 0);
    const a = loads[frame.shown], b = loads[frame.shown + 1];
    a.forEach((color, i) => box(2 + i % side, 2 + Math.floor(i / side), 1, 1, b ? blendHex(color, b[i], frame.part) : color));
    ctx.restore();
  } };
  let step = 0, mix = 0;
  const ring = /^@[RGY]$/;
  if (!veil) me.veil = (rig, now) => {
    if (!mix) return null;
    const { variant, swap } = p;
    let next;
    try {
      ringAt(me, (step + 1) / 12);
      next = rigOf(me, now);
    } finally { Object.assign(p, { variant, swap }); }
    return rig.layers.map((layer, i) => {
      if (!layer.px) return layer;
      const to = new Map((next.layers[i]?.px ?? []).filter(([, , tag]) => ring.test(tag)).map(cell => [cell[0] + ',' + cell[1], cell]));
      return { ...layer, px: layer.px.map(cell => {
        const [c, r, tag, ink] = cell, other = to.get(c + ',' + r);
        if (!other || !ring.test(tag)) return cell;
        const a = colorOf(tag, c, r, now, me.look, ink), b = colorOf(other[2], c, r, now, me.look, other[3]);
        if (a === b) return cell;
        const alpha = Math.round(opaque(a) + (opaque(b) - opaque(a)) * mix);
        return [c, r, blendHex(a, b, mix) + (alpha === 255 ? '' : alpha.toString(16).padStart(2, '0'))];
      }) };
    });
  };
  props.add(frame);
  try {
    p.eyes = 'up';
    await animate(950, g, t => { frame.alpha = t; });
    await wait(800, g);
    for (let i = 0; i < loads.length - 1; i++) {
      await animate(2600, g, t => {
        frame.part = easeOut(t);
        const turn = 4 * (i + t);
        step = Math.floor(turn); mix = turn - step;
        ringAt(me, step / 12);
      });
      frame.shown++; frame.part = 0;
    }
    p.eyes = 'closed';
    await wait(2000, g);
    await animate(950, g, t => { frame.alpha = 1 - t; });
  } finally {
    props.delete(frame);
    me.veil = veil;
    Object.assign(p, { eyes, variant, swap });
  }
}

export async function guessing(g, who = null) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const others = cast.filter(o => o !== me && o.alpha > 0.5 && !o.atHome && !o.held && !o.evil), whom = who || (others.length ? pick(others) : me);
  const rows = portraitOf(whom), loads = [...LOADS.filter(n => n < rows.length), rows.length].map(n => coarse(rows, n)), guesses = [...GUESSES[tintOf(rows)], AT_LAST];
  const u = half(), wide = (SIZE + 2 * RIM) * u, on = side => others.filter(o => Math.sign(o.x - me.x) === side && Math.abs(o.x - me.x) < wide * 1.7 && Math.abs(o.y - me.y) < wide).length;
  const place = roomBeside(me, wide / s, { gap: 3, ...(on(1) !== on(-1) && { prefer: on(1) < on(-1) ? 1 : -1 }) });   // (rather where nobody stands)
  // On the ground beside it, else over its head.
  const at = () => {
    const q = place?.ledge.geom();
    if (q) return { x: q.x1 + place.dx, y: q.y };
    return { x: clamp(me.x, wide / 2 + 2, Math.max(wide / 2 + 2, env.W - wide / 2 - 2)), y: Math.max(wide + 6 * u, me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 2) * s) };
  };
  // Row by row the next one comes in over the one before.
  const frame = { kind: 'loadingPicture', owner: me, k: 0, shown: 0, part: 0, alpha: 1, drawFront() {
    const ctx = env.ctx, { x, y } = at();
    if (frame.k <= 0) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.scale(frame.k, frame.k);
    const box = (l, t, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(l, t, w, h); };
    const W = SIZE * u, L = -Math.round(W / 2), T = -(SIZE + RIM + 5) * u, R = RIM * u;
    if (place) for (const side of [-1, 1]) box(side * 8 * u - u, -2 * u, 2 * u, 2 * u, EDGE);
    pictureRim(box, L, T, W, R, u);
    const paint = (squares, down) => {
      const n = squares.length, e = i => Math.round((i * W) / n);
      squares.forEach((row, r) => { if ((r + 0.5) / n <= down || down >= 1) row.forEach((color, c) => box(L + e(c), T + e(r), e(c + 1) - e(c), e(r + 1) - e(r), color)); });
    };
    box(L, T, W, W, REST);
    if (frame.shown > 0) paint(loads[frame.shown - 1], 1);
    if (frame.shown < loads.length) paint(loads[frame.shown], frame.part);
    // How far it is.
    const done = clamp((frame.shown + frame.part) / loads.length, 0, 1);
    box(L, T + W + 2 * u, W, u, REST); box(L, T + W + 2 * u, Math.round(W * done), u, BAR);
    ctx.restore();
  } };
  props.add(frame);
  // It says something: over its head, or over the frame when that hangs there.
  const speaker = { alpha: 1, get bbox() { return place || !me.bbox ? me.bbox : { ...me.bbox, t: at().y - (SIZE + 2 * RIM + 6) * u }; } };
  const tell = async (text, ms, vars) => {
    still(g);
    const bubble = bubbleOf(speaker, text, { vars });
    bubble.owner = me;
    props.add(bubble);
    await animate(120, g, t => { bubble.alpha = t; });
    await wait(ms, g);
    await animate(140, g, t => { bubble.alpha = 1 - t; });
    props.delete(bubble);
  };
  const eyes = place ? (place.side > 0 ? 'right' : 'left') : 'up';
  let turned = 0;
  // The next squares come in, and its ring goes round.
  const load = async ms => {
    const from = turned;
    await animate(ms, g, t => { frame.part = t; turned = from + t; ringAt(me, turned); });
    frame.shown++; frame.part = 0;
    turned = Math.round(turned);
    ringHome(me);
  };
  try {
    p.eyes = eyes;
    await animate(240, g, t => { frame.k = popIn(t); });
    await wait(160, g);
    for (let i = 0; i < loads.length - 1; i++) {
      await load(i ? 720 : 900);
      p.eyes = i === 1 ? 'closed' : eyes;
      me.rot = [0.07, -0.07, 0.1][i];
      await wait(160, g);
      p.eyes = eyes;
      await tell(guesses[i], 820);
      me.rot = 0;
    }
    await load(900);
    p.eyes = 'wide';
    pulse(me, 'stretch');
    await wait(520, g);
    if (whom === me) {
      p.armL = p.armR = 'up';
      await Promise.all([tell(saying('Oh, it\'s me!'), 1200), happyHop(g, 2)]);
    } else {
      p[whom.x > me.x ? 'armR' : 'armL'] = 'up';
      p.eyes = whom.x > me.x ? 'right' : 'left';
      await Promise.all([tell(saying('{name}!'), 1200, { name: whom.design.name }), happyHop(g, 2)]);
    }
    const c = at();
    fx.star(c.x + 9 * u, c.y - 26 * u, 420, { color: '#FFD25A' });
    p.armL = p.armR = 'side'; p.eyes = 'closed';
    await wait(500, g);
    await animate(200, g, t => { frame.k = 1 - easeOut(t); });
  } finally {
    props.delete(frame);
    ringHome(me);
    if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); }
  }
}

export default {
  label: 'Picture quiz',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    return guessing(g);
  },
};
