// Artemis's hind, one of the golden-horned deer of Ceryneia that draw her chariot: a spotted deer
// with golden antlers, drawn side-on, its legs rods that turn at the hip (standing, walking,
// galloping, or stretched out in a leap), its head up or lowered to graze. For her chariot
// (deerchariot.js), her idle with it (feeddeer.js) and its charge (hind.js), and in a reindeer's
// colors for Santa's sleigh (sleigh.js). Not an ability itself.
//
// Its colors come from letters of her look (D, d: its coat; E: its belly and tail, and its spots,
// unless they have a color of their own, e; G, y: its antlers; n: eye and nose), so her outfits have deer of their own (a white deer in winter).

import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';
import { letterColor } from './fire.js';

// Facing right, its legs left out (they're drawn turned): the far antler (y) behind the near one (G).
const ART = [
  '.........y.y.G.G.',
  '.........yyy.GGG.',
  '..........y...G..',
  '..........dDDD...',
  '..........DDnDDD.',
  '..........DDDDDDn',
  '..........EDDE...',
  '.........DDD.....',
  '.E.......DDD.....',
  'EEDDDDDDDDDD.....',
  '.DDeDDeDDeDd.....',
  '.DDDDDDDDDDd.....',
  '..EEEEEEEEE......',
];
// Grazing: its neck down and its muzzle at the grass in front of its forelegs (past its belly row).
const GRAZE = [
  '.E...............',
  'EEDDDDDDDDDDD....',
  '.DDeDDeDDeDDDD...',
  '.DDDDDDDDDDdDDD..',
  '..EEEEEEEEE..DD..',
  '............GdD..',
  '...........yGDDD.',
  '............GDnDD',
  '..............DDn',
];
const W = 17, H = 13, LEG = 5;                      // its drawing's size (without legs), and its legs' length
const GRAZE_TOP = 8;                                // the grazing drawing starts at this row of the other
const HIPS = [[2.5, 13.5], [4.5, 13.5], [8.5, 13.5], [10.5, 13.5]];   // hind far, hind near, fore far, fore near
const PLAIN = { D: '#C98A4E', d: '#93602F', E: '#F4E2C4', G: '#F4C84A', y: '#B8891C', n: '#2A1A12' };

// Its colors in her look.
export const deerColors = me => Object.fromEntries(Object.entries(PLAIN).map(([k, c]) => [k, letterColor(me, k) || c]));

const pixels = (art, colors, r0 = 0) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r + r0, colors[ch] ?? colors.E]])));
const cache = new WeakMap();
function bodyPx(colors, graze) {
  if (!cache.has(colors)) cache.set(colors, { up: pixels(ART, colors), down: pixels(GRAZE, colors, GRAZE_TOP) });
  return cache.get(colors)[graze ? 'down' : 'up'];
}

// How each leg is turned (radians, back is positive as it faces right) in a gait at a phase.
function legAngle(gait, phase, i) {
  const fore = i >= 2, far = i % 2 === 0;
  if (gait === 'gallop') return -((fore ? 0.75 : 0.6) * Math.sin(phase + (fore ? 0 : Math.PI * 0.85) + (far ? 0.5 : 0)) + (fore ? 0.2 : -0.15));
  if (gait === 'walk') return 0.35 * Math.sin(phase + [0, Math.PI, Math.PI / 2, Math.PI * 1.5][i]);
  if (gait === 'leap') return fore ? -1.15 + (far ? 0.2 : 0) : 1.05 - (far ? 0.2 : 0);   // stretched out, forelegs reaching ahead
  if (gait === 'rear') return fore ? -1.3 + (far ? 0.3 : 0) : 0.1;                       // up on its hind legs
  return 0;
}

// A point of a deer's drawing ([col, row] facing right, row 0 its antlers' tips) on screen, for a
// deer standing on (x, y) (the ground under its middle) facing dir, pitched `rot` around its hind
// feet (radians, its nose up is negative facing right).
export function deerPoint(d, c, r, s = d.s) {
  const lift = d.gait === 'gallop' && Math.sin(d.phase * 2) > 0.2 ? s : 0;
  const dx = (c - W / 2) * s * d.dir, dy = (r - H - LEG) * s - lift, rot = d.rot || 0;
  const px = (HIPS[0][0] - W / 2) * s * d.dir, cos = Math.cos(rot), sin = Math.sin(rot);   // it turns around its hind feet
  return { x: d.x + px + (dx - px) * cos - dy * sin, y: d.y + (dx - px) * sin + dy * cos };
}
// Where its antlers are.
export const antlersOf = d => deerPoint(d, 14.5, 0.5);

// The deer d (x, y: the ground under its middle; dir; gait 'stand', 'walk', 'gallop', 'leap' or
// 'rear' at phase; graze; rot) drawn at scale s. Its body rises a little as it pushes off.
export function drawDeer(d, s, colors, now) {
  HIPS.forEach(([hc, hr], i) => {
    const far = i % 2 === 0, leg = Array.from({ length: LEG }, (_, k) => [0, k, k === LEG - 1 ? colors.n : far ? colors.d : colors.D]);
    const hip = deerPoint(d, hc, hr, s);
    drawTurned(leg, hip.x, hip.y, s, d.dir * legAngle(d.gait, d.phase, i) + (d.rot || 0), null, now);
  });
  const px = bodyPx(colors, d.graze).map(([c, r, col]) => [d.dir > 0 ? c : W - 1 - c, r, col]);
  if (Math.abs(d.rot || 0) < 0.005) {
    const top = deerPoint(d, d.dir > 0 ? 0 : W, 0, s);
    blit(px, top.x, top.y, s, now, null);
  } else {
    const mid = deerPoint(d, W / 2, H / 2, s), cx = W / 2 - 0.5, cy = H / 2 - 0.5;
    drawTurned(px.map(([c, r, col]) => [c - cx, r - cy, col]), mid.x, mid.y, s, d.rot, null, now);
  }
}

// A deer as a prop of its own, behind the companions (or in front: front): x, y (the ground under
// its middle), dir, gait, phase (moved on as it's drawn, `speed` times as fast), graze, rot, alpha.
export function deerProp(me, { x, y, dir = 1, gait = 'stand', speed = 1, front = false } = {}) {
  const d = { kind: 'deer', owner: me, x, y, dir, gait, speed, phase: 0, graze: false, rot: 0, alpha: 1, s: me.s, colors: deerColors(me), last: null };
  const draw = now => {
    const dt = d.last === null ? 0 : Math.min(0.05, (now - d.last) / 1000);
    d.last = now;
    d.phase += dt * (d.gait === 'gallop' ? 15 : d.gait === 'walk' ? 7 : 0) * d.speed;
    drawDeer(d, d.s, d.colors, now);
  };
  if (front) d.drawFront = draw; else d.draw = draw;
  props.add(d);
  return d;
}
