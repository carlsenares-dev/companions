// The olive tree, Athena's gift to Athens: when she and Poseidon contended for the city, she struck
// the rock of the Acropolis with her spear and an olive tree sprang up, and the city was hers. Now
// and then she drives her spear into the ground beside her, and where it struck a shoot comes up
// and grows, in a shimmer of light, into an olive tree hung with olives. One drops into her hand;
// she eats it, pleased, takes up her spear and admires the tree a while; then its leaves drift
// down and it's gone.
//
// The tree is shared with olivestrike.js (it bursts up out of the ground under a pest): oliveTree,
// grow and fade. It needs block arms and a spear among its own items (weapons.js).

import { wait, animate, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { standHere } from '../acts.js';
import { plantSpear, pullSpear } from './weapons.js';
import { starlightOf, sparkle } from './starlight.js';
import { painted } from './anybody.js';

const COLORS = { K: '#4A3B2E', k: '#6E5A46', j: '#93806A', L: '#4E6B3A', l: '#7C9A5E', m: '#B7C9A2', O: '#3A2440' };
export const LEAVES = ['#7C9A5E', '#B7C9A2', '#4E6B3A'];
const DIRT = ['#8C7B6B', '#6E5F51', '#A89584'];
// How it grows, stage by stage: rows of letters, and where the foot of its trunk is.
const STAGES = [
  [['l.l', '.k.'], [1.5, 2]],
  [['.l.', 'lml', '.k.', 'lk.', '.k.'], [1.5, 5]],
  [['..lml..', '.lLlLl.', 'lLmkLml', '.l.k.l.', '...k...', '...kj..', '...k...'], [3.5, 7]],
  [['...lmlm...', '.lmLLlLml.', 'lLLlmLLLml', 'lmLLLLlLLl', '.lLlkLLLl.', '..l.kK.l..', '.....kj...', '....kK....', '....kj....', '...kKkj...'], [4.5, 10]],
  [['.....lmlm.......', '...lmLLlLml.....', '..lLLmLLLLlmml..', '.lLLLLlLOLLLLml.', 'lmLLOLLLLLlLLLLl', 'lLLLLLmLLLLLOLLl',
    '.lLlLLLLLmLLLLl.', '..llLOLkLLLLll..', '....l.kKk.Ll....', '.......kKj......', '........kj......', '.......kKj......',
    '.......Kkj......', '......kKKj......', '.....kKkKjk.....', '....k..Kj..kk...'], [8, 16]],
].map(([rows, at]) => ({ at, h: rows.length, px: rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - at[0], r - at[1], COLORS[ch]]]))) }));
export const GROWN = STAGES.length - 1;
// Where the olives hang on the grown tree, from the foot of its trunk (its pixels).
const OLIVES = STAGES[GROWN].px.filter(([, , t]) => t === COLORS.O).map(([c, r]) => [c + 0.5, r + 0.5]);

// The tree as a prop, drawn behind the companions: the foot of its trunk at where() (a point that
// stays on its surface when a window moves), at a stage of its growth (0 a sprout .. GROWN), with
// some of its olives picked.
export function oliveTree(me, where) {
  const tree = { kind: 'olive', owner: me, alpha: 1, stage: 0, picked: 0, s: me.s, ...where() };
  tree.draw = now => {
    Object.assign(tree, where());
    const st = STAGES[tree.stage], gone = tree.stage === GROWN ? OLIVES.slice(0, tree.picked) : [];
    const px = gone.length ? st.px.filter(([c, r]) => !gone.some(([oc, or]) => oc === c + 0.5 && or === r + 0.5)) : st.px;
    blit(px, tree.x, tree.y, tree.s, now, null);
  };
  props.add(tree);
  return tree;
}

// Where an olive hangs on the grown tree, on screen.
export const olive = (tree, i) => ({ x: tree.x + OLIVES[i][0] * tree.s, y: tree.y + OLIVES[i][1] * tree.s });

// It grows from where it is to stage `to`, `ms` a stage, shimmering, leaves and light flying.
export async function grow(g, tree, to = GROWN, ms = 420, light = starlightOf(tree.owner)) {
  const s = tree.s;
  while (tree.stage < to) {
    tree.stage++;
    const h = STAGES[tree.stage].h;
    sparkle(tree.owner, tree.x, tree.y - h * s * 0.6, 3 + tree.stage, h * 0.45, light);
    fx.burst(tree.x, tree.y - h * s * 0.7, s, LEAVES, 3 + tree.stage, 6, 10, 320);
    await wait(ms, g);
  }
}

// Its leaves drift down and it fades away over ms.
export async function fade(g, tree, ms = 900) {
  const s = tree.s, h = STAGES[tree.stage].h;
  await animate(ms, g, t => {
    tree.alpha = 1 - easeOut(t);
    if (Math.random() < 0.35) fx.emit({ kind: 'square', x: tree.x + rand(-6, 6) * s, y: tree.y - rand(0.5, 1) * h * s, vx: rand(-4, 4) * s, vy: rand(1, 4) * s, g: 6 * s,
      life: rand(600, 900), size: 0.6, color: pick(LEAVES), fade: 1 });
  });
  props.delete(tree);
}

// A spot on her surface for something `half` of her pixels wide either side of its middle (a
// tree, a loom), `at` of her pixels to one side of her (the one with room, the other if there's
// none): which side and a where() for it that stays on the surface, or null. (Also loom.js.)
export function besideHer(me, at, half = 8) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q) return null;
  const pref = Math.random() < 0.5 ? 1 : -1;
  for (const side of [pref, -pref]) {
    const x = me.x + side * at * s;
    if (x - half * s < q.x1 || x + half * s > q.x2) continue;
    const dx = x - q.x1;
    let last = { x, y: q.y };
    return { side, where: () => { const g = base.geom(); if (g) last = { x: g.x1 + dx, y: g.y }; return last; } };
  }
  return null;
}

export default {
  label: 'Grows tree',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    const { bw, bh, leg } = me.shapes.normal, spot = besideHer(me, Math.max(12, bw / 2 + 4));
    if (!spot) return;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    let tree = null, stuck = null, drop = null;
    const spear = !painted(me);                              // (it's hers; for anybody else the shoot comes up by itself)
    try {
      // Her spear strikes the ground, and where it struck a shoot comes up.
      p.eyes = spot.side > 0 ? 'right' : 'left';
      if (spear) stuck = await plantSpear(g, spot.side * 9);
      tree = oliveTree(me, spot.where);
      sparkle(me, tree.x, tree.y - s, 6, 3);
      fx.burst(tree.x, tree.y, s, DIRT, 5, 5, 20, 300);
      await wait(400, g);
      if (spear) await pullSpear(g, stuck);
      stuck = null;
      // It grows, shimmering, into an olive tree.
      await grow(g, tree, GROWN, 520);
      p.eyes = 'up';
      pulse(me, 'stretch');
      await wait(700, g);
      // An olive drops into her hand, and she eats it, pleased.
      const at = olive(tree, 0), hand = () => ({ x: me.x + spot.side * Math.max(9, bw / 2 + 2) * s, y: me.y - 5 * s });
      p.armR = spot.side > 0 ? 'hold' : 'side'; p.armL = spot.side < 0 ? 'hold' : 'side';
      p.eyes = spot.side > 0 ? 'right' : 'left';
      tree.picked = 1;
      drop = { kind: 'olive-fruit', owner: me, alpha: 1, ...at, drawFront: now => blit([[0, 0, COLORS.O], [0, -1, '#5E4466']], drop.x - s / 2, drop.y, s, now, null) };
      props.add(drop);
      await animate(420, g, t => { const h = hand(); drop.x = lerp(at.x, h.x, t); drop.y = lerp(at.y, h.y, t * t); });
      props.delete(drop); drop = null;
      await wait(250, g);
      Object.assign(p, { armR: 'side', armL: 'side', eyes: 'closed' });
      fx.heart(me.x, me.y - (bh + leg + 1) * s, s);
      await wait(700, g);
      // A last look at it, and its leaves drift down.
      p.eyes = spot.side > 0 ? 'right' : 'left';
      await wait(1100, g);
      await fade(g, tree); tree = null;
    } finally {
      if (tree) props.delete(tree);
      if (drop) props.delete(drop);
      if (stuck) props.delete(stuck);
      Object.assign(p, { armR: 'side', armL: 'side', eyes: 'center', grip: null });
    }
    await wait(200, g);
  },
};
