// Athena's owl, the little owl of the Athenian coins, her bird and the bird of wisdom. Now and then
// it comes flying in and lands on her shoulder: it ruffles its feathers, blinks, turns its head
// right round the way owls do, and nestles against her cheek; she shuts her eyes, fond of it, and
// off it flies. Called against a pest it comes flying in high over it, hangs there flapping and
// drops on it talons first: it carries a bug off into the sky; in a duel it strikes the other
// twice and wheels away.
//
// The bird is shared with the moves that need it (owlwatch.js: it keeps watch while she sleeps;
// owlform.js: she turns into it): owlProp, flyOwl and shoulder.

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, holdAt, carryAngle, groundOf } from './weapons.js';

const COLORS = { B: '#8C6A48', b: '#5C4330', d: '#3A2A1E', C: '#EFE4CC', c: '#C2A57E', Y: '#FFD23F', k: '#1A120C', o: '#E8A23A' };
export const FEATHERS = ['#8C6A48', '#5C4330', '#EFE4CC'];
// Each look: rows of letters, facing right (or you), and the point between its feet that sits at
// the prop's (x, y).
const ART = {
  perch: [[
    '.b...b.',
    '.bBBBb.',
    'BCCBCCB',
    'BYkBkYB',
    'BCCoCCB',
    '.BcCcB.',
    '.BCcCB.',
    '..bBb..',
    '..o.o..',
  ], [3.5, 9]],
  blink: [[
    '.b...b.',
    '.bBBBb.',
    'BCCBCCB',
    'BbbBbbB',
    'BCCoCCB',
    '.BcCcB.',
    '.BCcCB.',
    '..bBb..',
    '..o.o..',
  ], [3.5, 9]],
  // Its head turned right round: the back of it.
  turned: [[
    '.b...b.',
    '.bBBBb.',
    'BBBBBBB',
    'BBcBcBB',
    'BBBcBBB',
    '.BcCcB.',
    '.BCcCB.',
    '..bBb..',
    '..o.o..',
  ], [3.5, 9]],
  // Wings half open, shaking out its feathers.
  ruffle: [[
    '.b...b.',
    '.bBBBb.',
    'BCCBCCB',
    'BYkBkYB',
    'BCCoCCBb',
    'bBcCcBb.',
    '.BCcCB..',
    '..bBb...',
    '..o.o...',
  ], [3.5, 9]],
  up: [[
    'db..........',
    '.dbB........',
    '..dbBB...b..',
    '...bBBBBBBB.',
    '...BBBBBBCCC',
    '..dbBBBBBCkY',
    '.d..bBBBBCCo',
    '.....bcC....',
    '.....o......',
  ], [5.5, 9]],
  glide: [[
    '.........b..',
    '...bBBBBBBB.',
    'dbbBBBBBBCCC',
    '.ddBBBBBBCkY',
    '...bBBBBBCCo',
    '.....bcC....',
    '.....o......',
  ], [5.5, 7]],
  down: [[
    '.........b..',
    '.....BBBBBB.',
    '...bBBBBBCCC',
    '..dBBBBBBCkY',
    '.dbBBBBBBCCo',
    'db..bBcC....',
    'd....o......',
  ], [5.5, 7]],
  // Dropping on something, wings up and talons out, seen from the front.
  swoop: [[
    'b..........b',
    'Bb...bb...bB',
    'BBb.bBBb.bBB',
    '.BBbBCCBbBB.',
    '..BBYkkYBB..',
    '...BCCoCB...',
    '....BcCB....',
    '....oo.o....',
  ], [6, 8]],
};
const LOOKS = Object.fromEntries(Object.entries(ART).map(([k, [rows, at]]) => [k, {
  at, w: rows[0].length, px: rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, COLORS[ch]]]))),
}]));
const FLAPS = ['up', 'glide', 'down', 'glide'];

// The owl as a prop, drawn in front of everyone: the point between its feet at (x, y), facing dir
// (1 right, -1 left; the front looks face you either way), in a look, flapping its wings (flap:
// `beat` ms a stroke) or not, at `scale` times her pixel size.
export function owlProp(me, opts = {}) {
  const o = { kind: 'owl', redraw: () => me.sleeping && !o.flap && 'calm', owner: me, x: me.x, y: me.y, dir: 1, look: 'perch', flap: false, beat: 80, alpha: 1, scale: 1, ...opts };
  o.drawFront = now => {
    const L = LOOKS[o.flap ? FLAPS[Math.floor(now / o.beat) % FLAPS.length] : o.look], s = Math.max(1, Math.round(me.s * o.scale));
    const [ax, ay] = L.at, px = o.dir < 0 ? L.px.map(([c, r, t]) => [2 * ax - 1 - c, r, t]) : L.px;
    blit(px, o.x - ax * s, o.y - ay * s, s, now, null);
  };
  props.add(o);
  return o;
}

// A few feathers drifting down from it.
export function molt(o, n = 2) {
  const s = o.owner.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: o.x + rand(-3, 3) * s, y: o.y - rand(2, 6) * s, vx: rand(-5, 5) * s, vy: -rand(1, 4) * s, g: 18 * s, life: rand(600, 900), size: 0.5, color: pick(FEATHERS), fade: 1 });
}

// The owl flies to `to` (a point, or a function read every frame: something that moves) over ms,
// in an arc `lift` of her pixels high, flapping and facing the way it goes; landing, it glides in
// over the last part and brakes with its wings. fn(t) runs alongside.
export async function flyOwl(g, o, to, ms, { lift = 0, land = false, fn = () => {} } = {}) {
  const s = o.owner.s, x0 = o.x, y0 = o.y, goal = typeof to === 'function' ? to : () => to;
  Object.assign(o, { flap: true });
  await animate(ms, g, t => {
    const q = goal(), k = easeInOut(t), x = lerp(x0, q.x, k), y = lerp(y0, q.y, k) - Math.sin(Math.PI * t) * lift * s;
    if (Math.abs(x - o.x) > 0.2) o.dir = Math.sign(x - o.x);
    Object.assign(o, { x, y });
    if (land && t > 0.75) { o.flap = false; o.look = t > 0.9 ? 'down' : 'glide'; }
    fn(t);
  });
}

// Where it perches on her: on the shoulder on her shield's side, as she's drawn now.
export const shoulder = me => { const q = pointOf(me, [-1.5, 9]); return { x: q.x, y: q.y - 0.5 * me.s }; };

// Somewhere up in the sky on one side of her, where it comes from and goes.
const skyBy = (me, side) => ({ x: me.x + side * rand(70, 95) * me.s, y: Math.max(-20 * me.s, me.y - rand(80, 100) * me.s) });

export default {
  label: 'Owl visit',
  size: 'big',
  range: 'far',
  // It lands on her shoulder for a while.
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const side = Math.random() < 0.5 ? 1 : -1, o = owlProp(me, { ...skyBy(me, side) });
    try {
      // In it comes, in a wide curve, and lands.
      p.eyes = 'up';
      await flyOwl(g, o, () => shoulder(me), 1800, { lift: -14 * side, land: true, fn: () => { p.eyes = o.x < me.x - 6 * s ? 'left' : o.x > me.x + 6 * s ? 'right' : 'up'; } });
      Object.assign(o, shoulder(me), { look: 'ruffle', dir: 1 });
      molt(o, 3);
      p.eyes = 'left';
      await wait(300, g);
      // Perched: a blink, a look round, its head turned right round and back.
      const sit = async (look, ms) => { o.look = look; await animate(ms, g, () => Object.assign(o, shoulder(me))); };
      await sit('perch', 700);
      await sit('blink', 140);
      await sit('perch', 500);
      await sit('turned', 900);
      await sit('perch', 400);
      await sit('blink', 140);
      // It nestles up against her; she shuts her eyes, fond of it.
      p.eyes = 'closed';
      await animate(700, g, t => { Object.assign(o, shoulder(me)); o.x += Math.sin(Math.PI * t) * 1.2 * s; });
      fx.heart(o.x + 2 * s, o.y - 10 * s, s);
      await sit('perch', 500);
      p.eyes = 'left';
      await sit('ruffle', 220);
      // Off again, up and away.
      const away = Math.random() < 0.5 ? 1 : -1;
      p.eyes = 'up';
      await flyOwl(g, o, skyBy(me, away), 1500, { lift: 6, fn: t => { o.alpha = t > 0.75 ? (1 - t) / 0.25 : 1; } });
    } finally {
      props.delete(o);
      p.eyes = 'center';
    }
    await wait(200, g);
  },
  // Called against a pest: it drops on it out of the sky.
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    const over = () => ({ x: mite.x, y: Math.min(ground(), mite.y) - 26 * s });
    const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y + 0.5 * s) });
    setShape(me, 'side', 'side', dir);
    await wait(180, g);
    const o = owlProp(me, { ...skyBy(me, -dir), alpha: 1 });
    let carried = false;
    try {
      // She raises her spear to the sky: the owl comes, high over the pest.
      p.eyes = 'up'; p.grip = weaponOf(me);
      await animate(260, g, t => holdAt(me, lerp(0, 2.6, easeOut(t)), lerp(a0, 0.2, easeOut(t))));
      await flyOwl(g, o, over, 1100, { lift: 10 });
      p.eyes = dir > 0 ? 'right' : 'left';
      await animate(260, g, t => holdAt(me, lerp(2.6, 0, easeInOut(t)), lerp(0.2, a0, easeInOut(t))));
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      // It hangs there flapping a moment, sizing it up...
      o.flap = true; o.beat = 60;
      const hang = over();
      await animate(420, g, t => { const q = over(); Object.assign(o, { x: q.x, y: hang.y + Math.sin(t * Math.PI * 4) * s }); });
      // ...and drops on it, talons first.
      const strike = async () => {
        Object.assign(o, { flap: false, look: 'swoop' });
        const from = { x: o.x, y: o.y };
        await animate(230, g, t => { const q = target(); o.x = lerp(from.x, q.x, t); o.y = lerp(from.y, q.y, t * t); });
        fx.burst(o.x, o.y - 2 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 10, 30, 320);
        fx.star(o.x, o.y - 4 * s, 300);
        molt(o, 3);
      };
      await strike();
      if (mite.foe) {
        // In a duel: it strikes the other, wheels up, and strikes again.
        mite.hit = 1;
        const up = { x: o.x - dir * 10 * s, y: o.y - 18 * s };
        await flyOwl(g, o, up, 420, { lift: 4 });
        mite.hit = 0;
        o.flap = true; await wait(200, g);
        await strike();
        killMite(mite);
      } else {
        // A pest it takes in its talons and carries off into the sky.
        mite.hit = 1;
        mite.ledge = null; carried = true;
        await wait(160, g);
        mite.hit = 0;
      }
      await flyOwl(g, o, skyBy(me, dir), 1500, { lift: 4, fn: t => {
        if (carried) { mite.x = o.x; mite.y = o.y + 0.5 * s; }
        o.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
        if (carried) mite.alpha = o.alpha;
        p.eyes = 'up';
      } });
      if (carried) { mite.alive = false; props.delete(mite); carried = false; }
    } finally {
      props.delete(o);
      if (carried) killMite(mite);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
