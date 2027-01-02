// The workshop: a little workbench comes up in front of the elf in a puff, and it hammers a toy
// together on it, tap, tap, the toy growing with every blow (a teddy, a train, a top, a duck, a
// rocking horse or a toy soldier, as Santa gives them: sack.js). Mostly it wraps it then: a sheet of
// paper floats down over it and folds into a present with ribbon and bow, it admires its work, and
// off the present goes to the North Pole with a jingle. Now and then the toy is a wind-up one: it
// winds the key in its back, click, click, and the toy hops down and marches off along the edge, its
// key turning, until it runs down and is gone in a twinkle. The bench folds away again.

import { may, easeInOut, env, wait, animate, lerp, clamp, rand, pick, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { holdAt, EMPTY } from './weapons.js';
import { TOYS } from './sack.js';
import { sheetProp, wrapUp, sendOff } from './giftwrap.js';
import { jingle, GOLD } from './jingle.js';

// The bench, side-on, from its near end (column 0) out in front of the elf: its top (T, the edge t),
// its legs (d), a paint pot (P, its rim p) and a few nails (n) at the far end.
const BENCH = [
  '.........pp',
  '.......n.PP',
  'TTTTTTTTTTT',
  'ttttttttttt',
  '.d.......d.',
];
export const WOOD = { T: '#C99A62', t: '#8C5E34', d: '#6E4626', P: '#E23B3B', p: '#FFFFFF', n: '#8A939D' };
const BENCH_PX = BENCH.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r - BENCH.length, WOOD[ch]]])));
const NEAR = 6;                  // where the bench starts in front of it (its pixels from its middle)
const TOP = 3;                   // how high the bench's top is
const TOY_AT = 9;                // where the toy stands on it
const FIST = [3, -4.3];          // where its fist is with its arm raised forward (RAISE), facing right
const RAISE = 2.1;
const KINDS = ['teddy', 'train', 'top', 'duck', 'horse', 'soldier'];
const CHIPS = ['#E8C79A', '#C99A62', '#FFFFFF'];
// The key in a wind-up toy's back, turning: its bow face-on, and edge-on.
const KEY = [[[-1, -1, GOLD[1]], [1, -1, GOLD[1]], [-1, 0, GOLD[2]], [0, 0, GOLD[1]], [1, 0, GOLD[2]], [0, 1, GOLD[2]]],
  [[0, -1, GOLD[0]], [0, 0, GOLD[1]], [0, 1, GOLD[2]]]];

// The bench as a prop on its surface (it stays there if the window moves), facing `dir`, rising
// `up` (0..1) out of it.
function benchProp(me, ledge, x, dir, { follows = false } = {}) {
  const q = ledge?.geom(), b = { kind: 'workbench', owner: me, ledge, dx: x - (q?.x1 ?? 0), x, y: q?.y ?? me.y, up: 0, alpha: 1 };
  b.drawFront = now => {
    const s = me.s, g = ledge?.geom(), ctx = env.ctx;
    if (follows) { b.x = me.x; b.y = me.y; }
    else if (g) { b.x = g.x1 + b.dx; b.y = g.y; }
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, b.y + 1e5); ctx.clip();
    blit(dir > 0 ? BENCH_PX : mirror(BENCH_PX), b.x - (follows ? 0 : s / 2), b.y + (follows ? Math.round((1 - b.up) * BENCH.length) : (1 - b.up) * BENCH.length) * s, s, now, null);
    ctx.restore();
  };
  props.add(b);
  return b;
}

// A toy of `kind` standing at x, y (its bottom middle), `built` of its rows done so far (from the
// bottom), with a key in its back when it's a wind-up one (key: which way it faces, 1 or -1).
function madeToyProp(me, kind, x, y) {
  const t = { kind: 'madeToy', owner: me, toy: kind, x, y, built: 0, key: 0, turn: 0, lift: 0, alpha: 1 };
  const rows = Math.max(...TOYS[kind].map(([, r]) => -r));
  t.rows = rows;
  t.drawFront = now => {
    const s = me.s, px = TOYS[kind].filter(([, r]) => -r <= t.built);
    blit(px, t.x - s / 2, t.y - t.lift * s, s, now, null);
    if (t.key) blit(KEY[Math.floor(t.turn) % 2], t.x - s / 2 - t.key * 4 * s, t.y - (t.lift + Math.ceil(rows / 2)) * s, s, now, null);
  };
  props.add(t);
  return t;
}

// The hammer: back over its shoulder, then down onto the top of the toy so far (a chip flies).
async function blow(g, toy, dir) {
  const me = g.me, s = me.s;
  holdAt(me, 2.9, -1.3);
  await wait(170, g);
  // Down onto the toy: the hammer from its fist toward the top of it (as if facing right).
  const top = [TOY_AT - 1, -(TOP + toy.built + 0.5)];
  holdAt(me, RAISE, Math.atan2(top[0] - FIST[0], FIST[1] - top[1]));
  await wait(60, g);
  const x = toy.x - dir * s, y = toy.y - (toy.built + 1) * s;
  fx.burst(x, y, s, CHIPS, 4, 7, 30, 260);
  fx.emit({ kind: 'square', x, y, life: 160, size: 0.8, color: '#FFFFFF', fade: 1 });
  pulse(me, 'sideSquash');
  await wait(150, g);
}

// Its toy marches off along the surface, stiffly, its key turning, until it runs down and is gone.
async function marchOff(g, toy, ledge, dir) {
  const me = g.me, s = me.s, q = ledge.geom();
  if (!q) return;
  const x0 = toy.x, far = clamp(x0 + dir * rand(26, 40) * s, q.x1 + 4 * s, q.x2 - 4 * s), dist = Math.abs(far - x0);
  const ms = clamp(dist / s * 75, 1200, 3200);
  await animate(ms, g, t => {
    const k = t < 0.8 ? t / 0.8 * 0.92 : 0.92 + 0.08 * easeOut((t - 0.8) / 0.2);   // it runs down at the end
    const step = Math.floor(k * dist / (1.5 * s));
    toy.x = x0 + dir * step * 1.5 * s;
    toy.lift = step % 2 && t < 0.95 ? 1 : 0;
    toy.turn = t * 14 * (1 - t * 0.6);
    if (q) toy.y = (ledge.geom() || q).y;
  });
  await wait(300, g);
  fx.star(toy.x, toy.y - 5 * s, 480);
  fx.burst(toy.x, toy.y - 3 * s, s, ['#FFFFFF', ...GOLD], 6, 7, 0, 320);
  await animate(250, g, t => { toy.alpha = 1 - t; });
  props.delete(toy);
}

// Which way it has room for its bench (and for a toy to march off, if it can), on its surface: 1 or -1, or 0.
function roomFor(me, ledge, need) {
  const q = ledge.geom(), s = me.s;
  if (!q) return 0;
  for (const dir of [chance(0.5) ? 1 : -1].flatMap(d => [d, -d])) {
    const far = me.x + dir * need * s;
    if (far > q.x1 + 2 * s && far < q.x2 - 2 * s && visibleOn(ledge, me.x + dir * (NEAR + 5.5) * s, q.y, s)) return dir;
  }
  return 0;
}

// The workshop, its toy a wind-up one (if there's room for it to march off) or one it wraps.
export async function workshop(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const ledge = me.anchor && baseOf(me.anchor);
  if (!ledge?.geom()) return;
  let dir = 0;
  const windUp = another(me, 'workshop', { winds: 0.35, wraps: 0.65 }, toy => !!(dir = roomFor(me, ledge, toy === 'winds' ? 50 : NEAR + 13))) === 'winds';
  if (!dir) return;
  const s = me.s;
  let bench = null, toy = null, sheet = null, box = null;
  try {
    // Up comes the bench in a puff, and it turns to it, hammer in hand.
    setShape(me, 'side', 'side', dir);
    bench = benchProp(me, ledge, me.x + dir * NEAR * s, dir);
    fx.puff(me.x + dir * (NEAR + 5.5) * s, me.y - 2 * s, s);
    await animate(320, g, t => { bench.up = easeOut(t); });
    bench.up = 1;
    Object.assign(p, { grip: 'hammer', eyes: dir > 0 ? 'right' : 'left' });
    holdAt(me, 1.4, 0.4);
    await wait(300, g);
    // Tap, tap: the toy grows with every blow.
    const kind = windUp ? 'soldier' : pick(KINDS.filter(k => k !== 'soldier'));
    toy = madeToyProp(me, kind, me.x + dir * TOY_AT * s, me.y - TOP * s);
    fx.star(toy.x, toy.y - 2 * s, 300);
    while (toy.built < toy.rows) {
      await blow(g, toy, dir);
      toy.built = Math.min(toy.rows, toy.built + 2);
    }
    holdAt(me, 1.4, 0.4);
    fx.star(toy.x + dir * 2 * s, toy.y - (toy.rows + 1) * s, 460);
    p.variant = 'cheer';
    await wait(450, g);
    p.variant = null;
    Object.assign(p, { grip: EMPTY, armR: 'side', wrist: 0 });
    if (windUp) {
      // A key in its back, wound up, click, click...
      toy.key = dir;
      p.armR = 'hold';
      for (let k = 0; k < 3; k++) {
        await animate(260, g, t => { toy.turn = k + t; });
        fx.emit({ kind: 'square', x: toy.x - dir * 4 * s, y: toy.y - 5 * s, vy: -4 * s, life: 220, size: 0.5, color: '#FFFFFF', fade: 1 });
      }
      p.armR = 'side';
      // ...and down it hops off the far end, and off it marches.
      const x0 = toy.x, y0 = toy.y, x1 = me.x + dir * (NEAR + 14) * s;
      await animate(380, g, t => { toy.x = lerp(x0, x1, t); toy.y = lerp(y0, me.y, t) - Math.sin(Math.PI * t) * 6 * s; });
      toy.y = me.y;
      jingle(me);
      await marchOff(g, toy, ledge, dir);
      toy = null;
    } else {
      // A sheet of paper floats down over it and folds into a present...
      sheet = sheetProp(me, { look: 'draped', x: toy.x, y: toy.y - 16 * s });
      const y1 = toy.y;
      await animate(420, g, t => { sheet.y = lerp(y1 - 16 * s, y1, t * t); sheet.x = toy.x + Math.sin(t * 6) * s; });
      sheet.x = toy.x;
      props.delete(toy); toy = null;
      box = await wrapUp(g, sheet);
      sheet = null;
      // ...it admires its work...
      Object.assign(p, { eyes: 'closed', variant: 'cheer' });
      fx.heart(me.x + dir * 3 * s, me.y - 16 * s, s);
      jingle(me);
      await wait(700, g);
      Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', variant: null });
      // ...and off it goes to the North Pole.
      await sendOff(g, box, dir);
      box = null;
    }
    // The bench folds away.
    await wait(250, g);
    await animate(280, g, t => { bench.up = 1 - t; });
    fx.puff(bench.x + dir * 5.5 * s, bench.y - 2 * s, s);
    props.delete(bench); bench = null;
  } finally {
    for (const o of [bench, toy, sheet, box]) if (o) props.delete(o);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', variant: null, eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
  await wait(150, g);
}

// He taps a teddy together, lifts it for a look and puts it under the bench.
async function quiet(g) {
  const me = g.me, p = me.pose, dir = me.face;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'side', 'side', dir);
  const bench = benchProp(me, null, me.x, dir, { follows: true });
  let toy = null;
  const place = (out, up) => {
    toy.x = me.x + (dir * out + 0.5) * me.s;
    toy.y = me.y - up * me.s;
  };
  try {
    await animate(1250, g, t => { bench.up = easeInOut(t); });
    p.grip = 'hammer';
    p.eyes = dir > 0 ? 'right' : 'left';
    toy = madeToyProp(me, 'teddy', me.x, me.y);
    place(6, TOP);
    await animate(800, g, t => { holdAt(me, (RAISE + 0.4) * easeInOut(t), -0.5); });
    for (let k = 0; k < 3; k++) {
      const touch = Math.atan2(5 - FIST[0], FIST[1] + TOP + toy.built + 1);
      await animate(1400, g, t => {
        const tap = Math.sin(Math.PI * t) ** 2;
        holdAt(me, lerp(RAISE + 0.4, RAISE, tap), lerp(touch - 0.7, touch, tap));
        toy.built = 2 * k + (t >= 0.5 ? 2 : 0);
        place(6, TOP);
      });
    }
    Object.assign(p, { grip: EMPTY, wrist: 0 });
    await animate(1000, g, t => {
      const k = easeInOut(t);
      p.armR = lerp(RAISE + 0.4, 1.9, k);
      place(6 + Math.round(2 * k), TOP + Math.round(3 * k));
    });
    p.eyes = 'up';
    await animate(1550, g, t => {
      me.rot = dir * 0.08 * Math.sin(Math.PI * t) ** 2;
      me.jump = Math.abs(me.rot) * 5 * me.s;
      place(8, TOP + 3);
    });
    p.eyes = 'down';
    props.delete(bench);
    props.add(bench);
    await animate(1500, g, t => {
      const k = easeInOut(t);
      p.armR = lerp(1.9, 0, k);
      place(8 - Math.round(2 * k), Math.round((TOP + 3) * (1 - k)));
      toy.alpha = Math.min(1, 2 * (1 - t));
    });
    await animate(1100, g, t => { bench.up = 1 - easeInOut(t); });
  } finally {
    props.delete(bench);
    if (toy) props.delete(toy);
    Object.assign(me, { rot: 0, jump: 0 });
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    setShape(me, 'normal', 'front');
  }
}

export default {
  label: 'Toy workshop',
  size: 'small',
  idle: g => may(g, 'big') ? workshop(g) : quiet(g),
};
