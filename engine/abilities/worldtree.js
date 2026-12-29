// The world tree, the size of a bush: Ratatoskr stamps his foot, and up comes Yggdrasil out of the
// ground, the eagle in its top with a pale little hawk on its head and the dragon Nidhogg between its
// roots. He runs up the trunk with a letter, vanishes in the leaves, comes down the other side head
// first, and up again with the answer. Every time both of them get crosser and swear louder, till the
// whole tree shakes. Then he comes home, very innocent, and it sinks back into the ground.
//
// It needs room beside him and above; without it, or on text, he works on his post (poisonpen.js).

import { may, during, env, wait, animate, lerp, clamp, easeInOut, easeOut, rand, hash } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { swear } from './grawlix.js';
import { asDrawn } from './insultscroll.js';
import { STREAM } from './scurry.js';
import { writeOne } from './poisonpen.js';

const W = 42, TALL = 42;             // the tree's room, its owner's pixels: the trunk is OFF from its middle, nearer to him
const OFF = 5, DRAGON_AT = 18;
const RUN = 46;                      // how fast he runs on it (his pixels a second), quicker every time
const QUARTER = Math.PI / 2;
const BARK = { a: '#8A5A34', b: '#6B4325', c: '#A8733F' };
const LEAF = ['#A6D05A', '#6FB044', '#458C3C', '#2D6B37'];
const SOIL = ['#8A6A4A', '#6B4F36', '#B09070'];
const rows = (art, ink, ox, oy) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + ox, r + oy, ink[ch]]])));

// The trunk and its roots, (0, 0) at the middle of its foot on the ground.
const TRUNK = rows([
  '....cabb....', '....cabb....', '....caab....', '....caab....', '....cabb....', '....caab....', '....caab....', '....cabb....',
  '....caab....', '....caab....', '....caab....', '....cabb....', '....caab....', '....caab....', '....caabb...', '...ccaaab...',
  '...caaabbb..', '..ccaaabbbb.', '.cca.aab.abb', 'ca...ca...ab'], BARK, -6, -20);
// The leaves: round clumps, lit from the top left.
const CLUMPS = [[0, -29, 8], [-9, -25, 6], [9, -25, 6], [-5, -21, 5], [5, -21, 5]];
const LEAVES = (() => {
  const px = [];
  for (let r = -38; r <= -15; r++) for (let c = -17; c <= 17; c++) {
    let shade = null;
    for (const [x, y, R] of CLUMPS) {
      const d = Math.hypot(c + 0.5 - x, (r + 0.5 - y) * 1.1) / R;
      if (d > 1) continue;
      const k = (c - x + (r - y) * 1.6) / R + (hash(c, r, 5) - 0.5) * 0.7;      // from the light (below 0) to the shade
      shade = k < -1.1 ? 0 : k < 0.1 ? 1 : k < 1.1 ? 2 : 3;
    }
    if (shade != null) px.push([c, r, LEAF[shade]]);
  }
  return px;
})();
// The eagle (looking left), its wings folded and up; the hawk sits between its eyes.
const BIRD = { h: '#8FB7CC', w: '#FFFFFF', W: '#DDD6C8', K: '#2A2020', y: '#F2B630', B: '#7A5030', b: '#5B3A22' };
const EAGLE = [
  rows(['..hh......', '.wwww.....', 'ywKwww....', 'y.wwwwBB..', '..wwBBBBB.', '...BBBbBBB', '...BBBBbBb', '....BBB.bb', '....y.y..b'], BIRD, -5, -9),
  rows(['..hh......', 'Bwwww....B', 'BBwKww..BB', 'yBBwwwBBBB', '..BwBBBBB.', 'y..BBBBBb.', '...BBBBb..', '....BBB...', '....y.y...'], BIRD, -5, -9),
];
// Nidhogg (looking left), his mouth shut and open.
const WYRM = { G: '#3F9A6B', g: '#2A6F4D', l: '#BFE58A', H: '#E8C84A', E: '#FFE680', K: '#17352A', r: '#D64545', w: '#FFFFFF' };
const DRAGON = [
  rows(['....H..H..', '...GGGGG..', '..GEKGGGG.', '.GGGGGGGGg', 'GGGGGGGGGg', '.KKKKGGGgg', '..lll.GGGg', '......lGGg', '......lGGg', '.....llGGg'], WYRM, -5, -10),
  rows(['....H..H..', '...GGGGG..', '..GEKGGGG.', 'GGGGGGGGGg', 'GGGGGGGGGg', 'w.wrrGGGgg', '..rrrGGGGg', '.wllllGGGg', '......lGGg', '.....llGGg'], WYRM, -5, -10),
];

// The tree on `ledge`, dx from its left end, on his side `side` (1: to his right). Grown 0..1 out of
// the ground; `cross` of the eagle and the dragon: how angry they are, 0..1.
function treeProp(me, { ledge, dx, side }) {
  const s = me.s, face = side > 0 ? px => px : mirror;
  const trunk = face(TRUNK), leaves = face(LEAVES), eagle = EAGLE.map(face), dragon = DRAGON.map(face);
  const tree = { kind: 'worldtree', owner: me, ledge, dx: dx - side * OFF * s, x: 0, y: 0, grown: 0, shake: 0, eagle: 0, dragon: 0, words: [] };
  const paint = (px, x, y, now) => {
    const ctx = env.ctx, down = Math.round((1 - tree.grown) * TALL) * s;
    ctx.save();
    ctx.beginPath(); ctx.rect(tree.x - W * s, tree.y - 2 * TALL * s, 2 * W * s, 2 * TALL * s); ctx.clip();   // what's under the ground doesn't show
    blit(px, Math.round(tree.x + x * s), Math.round(tree.y + y * s + down), s, now, null);
    ctx.restore();
  };
  const jitter = (now, k) => (k > 0.4 ? (Math.floor(now / 60) % 2 ? 1 : 0) : 0);
  tree.top = () => ({ x: tree.x + side * 2 * s, y: tree.y - 47 * s });         // over the eagle's head
  tree.root = () => ({ x: tree.x + side * (DRAGON_AT + 2) * s, y: tree.y - 12 * s });       // over the dragon's
  tree.draw = now => {
    paint(dragon[tree.dragon > 0.4 ? 1 : 0], side * DRAGON_AT + jitter(now, tree.dragon), 0, now);
    paint(trunk, 0, 0, now);
  };
  tree.drawFront = now => {
    const sway = tree.shake > 0 ? Math.round(Math.sin(now / 45) * tree.shake) : 0;
    paint(eagle[tree.eagle > 0.4 && Math.floor(now / 110) % 2 ? 1 : 0], side * 3 + sway, -36 - jitter(now, tree.eagle), now);
    paint(leaves, sway, 0, now);
  };
  props.add(tree);
  return tree;
}

const rustle = (tree, s, n = 6) => {
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: tree.x + rand(-13, 13) * s, y: tree.y - rand(20, 34) * s, vx: rand(-4, 4) * s, vy: rand(-3, 3) * s, g: 14 * s, life: rand(700, 1200), size: 0.8, color: LEAF[i % 4], fade: 1 });
};

export async function post(g, room) {
  const me = g.me, p = me.pose, s = me.s, { side } = room;
  const { bh, leg, bw } = me.shapes.side, off = (bh / 2 + leg) * s, half = (bw / 2) * s;
  const tree = treeProp(me, room), home = { x: me.x, y: me.y };
  let run = 0;
  // His middle from where it is to (x, y), turned to rot on the way, legs flying.
  const go = async (x, y, rot, speed) => {
    const a = { x: me.x, y: me.y - off }, r0 = me.rot, dist = Math.hypot(x - a.x, y - a.y), run0 = run;
    await animate(Math.max(90, (dist / (speed * s)) * 1000), g, t => {
      me.x = lerp(a.x, x, t); me.y = lerp(a.y, y, t) + off;
      me.rot = lerp(r0, rot, easeInOut(t));
      run = run0 + dist * t;
      Object.assign(p, { legs: 'walk', stride: run / (1.6 * s), tail: STREAM + 0.12 * Math.sin(run / (1.6 * s)) });
    });
  };
  const near = -side, far = side;                                      // the trunk's side toward him, and the other
  const at = (which, rise) => [tree.x + which * (2 * s + off), tree.y - rise * s];
  const quit = [];
  const words = (where, n) => { const b = swear(me, where, n); quit.push(b); return b; };
  try {
    // A stamp of his foot, and up it comes.
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(250, g);
    pulse(me, 'squash');
    fx.burst(me.x, me.y, s, SOIL, 5, 5, 0, 280);
    await wait(260, g);
    await animate(900, g, t => {
      tree.grown = easeOut(t);
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: tree.x + rand(-8, 8) * s, y: tree.y - s, vx: rand(-6, 6) * s, vy: -rand(4, 12) * s, g: 50 * s, life: 420, size: rand(0.6, 1), color: SOIL[Math.floor(rand(0, 3))], fade: 1 });
    });
    rustle(tree, s, 8);
    await wait(350, g);
    // Off with the first letter: to the foot of the trunk and up it.
    me.moving = true;
    asDrawn(me, side);
    me.rotAround = 'center';
    await go(tree.x - side * (half + 5 * s), home.y - off, 0, RUN);
    await go(...at(near, 8), -side * QUARTER, RUN);
    await go(...at(near, 22), -side * QUARTER, RUN);
    for (let k = 0; k < 2; k++) {
      const speed = RUN * (1.15 + k * 0.35);
      // Into the leaves. The eagle hears what's new, and says what it thinks of it.
      me.alpha = 0;
      rustle(tree, s, 5);
      tree.eagle = 0.3 + 0.4 * k;
      const up = words(tree.top, 2 + k);
      await animate(620, g, t => { tree.shake = (0.6 + k * 0.6) * Math.sin(Math.PI * t); });
      // Down the other side, head first.
      asDrawn(me, far);
      me.rotAround = 'center'; me.rot = far * QUARTER;
      [me.x, me.y] = at(far, 22); me.y += off;
      me.alpha = 1;
      rustle(tree, s, 4);
      props.delete(up);
      await go(...at(far, 18), far * QUARTER, speed);
      Object.assign(p, { legs: 'stand', tail: -0.3 });
      // The dragon isn't pleased at all.
      tree.dragon = 0.5 + 0.5 * k;
      const down = words(tree.root, 2 + k);
      for (let i = 0; i < 6 + 6 * k; i++) {
        const q = tree.root();
        fx.emit({ kind: 'square', x: q.x - side * 7 * s, y: q.y + 6 * s, vx: -side * rand(1, 5) * s, vy: -rand(5, 11) * s, life: rand(420, 700), size: rand(0.7, 1.2), color: i % 3 ? '#C9C4CE' : '#F28C38', shrink: true, fade: 0.9 });
        await wait(55, g);
      }
      await wait(260, g);
      props.delete(down);
      // Turned round on the bark, and up again with the answer.
      asDrawn(me, near);
      me.rotAround = 'center'; me.rot = far * QUARTER;
      await go(...at(far, 23), far * QUARTER, speed * 1.1);
    }
    // Now both of them are at it, over his head, and the tree shakes.
    me.alpha = 0;
    tree.eagle = tree.dragon = 1;
    words(tree.top, 4); words(tree.root, 4);
    rustle(tree, s, 10);
    const row = animate(1500, g, t => { tree.shake = 1.6 * Math.sin(Math.PI * clamp(t * 1.1, 0, 1)); });
    row.catch(() => {});
    await wait(420, g);
    // He comes down on the near side, and home.
    asDrawn(me, near);
    me.rotAround = 'center'; me.rot = near * QUARTER;
    [me.x, me.y] = at(near, 22); me.y += off;
    me.alpha = 1;
    await go(...at(near, 10), near * QUARTER, RUN);
    await go(home.x, home.y - off, 0, RUN);
    Object.assign(me, { rot: 0, rotAround: 'feet', x: home.x, y: home.y });
    Object.assign(p, { legs: 'stand', stride: 0, tail: 0 });
    me.moving = false;
    setShape(me, 'normal', 'front');
    await row;
    tree.shake = 0;
    p.eyes = side > 0 ? 'right' : 'left';
    await wait(300, g);
    p.eyes = 'center';
    await say(g, 'Just the mail!', 1200);
    for (const b of quit) props.delete(b);
    // Back into the ground with it.
    await animate(700, g, t => { tree.grown = 1 - t * t; });
    fx.burst(tree.x, tree.y, s, SOIL, 8, 6, 0, 320);
  } finally {
    for (const b of quit) props.delete(b);
    props.delete(tree);
    Object.assign(me, { rot: 0, rotAround: 'feet', alpha: 1, moving: false });
    Object.assign(p, { legs: 'stand', stride: 0, tail: 0, variant: null, eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

export default {
  label: 'World tree',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me);
    const room = me.anchor && roomBeside(me, W, { gap: 3 });
    if (!room || me.y - (TALL + 14) * me.s < 0 || !may(g, 'big')) { await during(g, 'poisonpen', () => writeOne(g)); return; }
    await post(g, room);
  },
};
