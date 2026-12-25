// Lunch: a crisp lettuce leaf turns up in front of it, and it nibbles its way through, bite after
// bite (mouth open, shut), the leaf getting smaller with ragged bites out of its near side and bits
// of green flying, until it's all gone. Then a happy sigh: eyes shut, a big smile and a heart.

import { rand, chance, wait, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { mouthOf } from './firebreath.js';
import { shove } from './weapons.js';

const GREENS = { L: '#9BD86A', l: '#6DB648', v: '#E6F8C8', d: '#4E9A3A' };
const LEAF = [
  '.lLlLlL.',
  'lLLvLLLl',
  'LlLvLvLL',
  'lLvvLLlL',
  'LLLvLLLl',
  '.dlvldd.',
];
const BITES = 4;
const BITS = ['#9BD86A', '#6DB648', '#E6F8C8'];

// The leaf with `bites` taken out of its near side (`dir`: the side the snail is on, -1 or 1),
// ragged where it was bitten, as cells standing on (0, 0).
function leafPx(bites, dir) {
  const W = LEAF[0].length, H = LEAF.length, gone = Math.round((bites / BITES) * W), px = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const near = dir > 0 ? W - 1 - c : c;                   // 0 at the side nearest its mouth
    const ragged = gone + ((r * 7 + bites * 3) % 3 === 0 ? 1 : 0) - ((r + bites) % 4 === 0 ? 1 : 0);
    if (near < ragged || LEAF[r][c] === '.') continue;
    px.push([c - Math.floor(W / 2), r - H, GREENS[LEAF[r][c]]]);
  }
  return px;
}

export default {
  label: 'Munches a lettuce leaf',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    if (!geo) return;
    setShape(me, 'normal', 'front');
    await wait(200, g);
    const dir = me.face || 1, m = mouthOf(me);
    const x = m.x + dir * 5 * s;
    if (x < geo.x1 + 3 * s || x > geo.x2 - 3 * s) return;
    const leaf = { kind: 'lettuce', owner: me, ledge: base, dx: x - geo.x1, x, y: geo.y, bites: 0 };
    leaf.draw = now => { if (leaf.bites < BITES) blit(leafPx(leaf.bites, -dir), leaf.x, leaf.y, s, now, null); };
    props.add(leaf);
    try {
      fx.star(x, geo.y - 5 * s, 500);
      fx.burst(x, geo.y - 2 * s, s, ['#FFFFFF', '#E6F8C8'], 5, 5, 0, 260);
      // Ooh.
      pulse(me, 'stretch');
      await wait(600, g);
      // Bite after bite.
      const x0 = me.x;
      for (let b = 0; b < BITES; b++) {
        await shove(g, x0 + dir * s, 160);
        for (let k = 0; k < 2; k++) {
          p.variant = 'munch'; await wait(150, g);
          p.variant = null; await wait(130, g);
          const q = mouthOf(me);
          for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: q.x + dir * 2 * s, y: q.y, vx: rand(-8, 8) * s, vy: -rand(4, 10) * s, g: 60 * s,
            life: rand(300, 450), size: rand(0.35, 0.55), color: pick(BITS), fade: 1 });
        }
        leaf.bites++;
        await shove(g, x0, 160);
        await wait(rand(250, 450), g);
      }
      // All gone: a happy sigh.
      p.variant = 'bliss'; p.eyes = 'closed';
      fx.heart(me.x, me.y - 16 * s, s);
      await wait(900, g);
      if (chance(0.5)) { pulse(me, 'squash'); await wait(300, g); }
    } finally {
      props.delete(leaf);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
