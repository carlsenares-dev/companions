// The laurel, Daphne's tree: the nymph Apollo loved fled from him and was turned into a laurel tree,
// and he made its leaves his own crown. Now and then a glint in the ground beside him becomes a shoot
// that grows, in a shimmer, into a little laurel tree with cream flowers. He looks at it a long
// moment and reaches out to it; a leaf drifts down into his hand and he tucks it into his wreath,
// with a glint. The tree rustles once, and fades.
//
// The tree is drawn in his own palette letters (the laurel's L and l, the sandals' brown N and n for
// its trunk, Y for its flowers), so it follows his skins: in gold it's a golden laurel.

import { wait, animate, rand, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { sparkle } from './sunlight.js';

// The tree as it grows: a shoot, a sapling, the laurel. Its trunk's foot is at the bottom middle.
const STAGES = [
  ['.L.',
   'lL.',
   '.N.'],
  ['..L..',
   '.LlL.',
   'LlLlL',
   '.lNl.',
   '..N..',
   '..N..'],
  ['...LlL...',
   '..LYLLlL.',
   '.LlLLlLYl',
   'LLlLlLLlL',
   'lYLLlLLlL',
   '.lLLlLYl.',
   '..lLNLl..',
   '....N....',
   '...NN....',
   '....Nn...',
   '...nNn...'],
];
const pxOf = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - (row.length >> 1), r - rows.length + 1, '@' + ch]])));
const TREES = STAGES.map(pxOf);
const LEAF = ['#79AE4E', '#46793A'];

export default {
  label: 'Remembers Daphne by her laurel',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const room = roomBeside(me, 9, { gap: 3 });
    if (!room) {
      // No room for a tree: he only touches his wreath, and it glints.
      p.armR = 'head'; await wait(500, g);
      fx.star(me.x, me.y - 13 * s, 520);
      await wait(500, g); p.armR = 'side';
      return;
    }
    const side = room.side, look = side > 0 ? 'right' : 'left';
    const tree = { kind: 'laurel', owner: me, alpha: 1, stage: -1, sway: 0, draw(now) {
      if (tree.stage < 0) return;
      const base = room.ledge.geom();
      if (!base) return;
      blit(TREES[tree.stage], room.x - s / 2 + Math.round(tree.sway * s), base.y - s, s, now, me.look);
    } };
    props.add(tree);
    try {
      // A glint in the ground, and up it grows in a shimmer.
      p.eyes = look;
      fx.star(room.x, me.y - s, 420);
      await wait(380, g);
      for (let k = 0; k < STAGES.length; k++) {
        tree.stage = k;
        sparkle(me, room.x, me.y - (2 + k * 4) * s, 6 + k * 3, 7);
        await wait(k < 2 ? 360 : 500, g);
      }
      // He looks at it a long moment, and reaches out.
      p.eyes = 'up'; await wait(700, g);
      p.eyes = look; await wait(500, g);
      p.armR = 'reach';
      // A leaf drifts down into his hand...
      const from = { x: room.x - side * 2 * s, y: me.y - 9 * s }, hand = { x: me.x + side * 6 * s, y: me.y - 7 * s };
      const leaf = { kind: 'laurelLeaf', owner: me, alpha: 1, x: from.x, y: from.y, drawFront(now) {
        blit([[0, 0, LEAF[0]], [1, 0, LEAF[1]]], leaf.x, leaf.y, Math.max(1, Math.round(s * 0.7)), now, null);
      } };
      props.add(leaf);
      try {
        await animate(1000, g, t => {
          leaf.x = from.x + (hand.x - from.x) * easeOut(t) + Math.sin(t * 9) * s;
          leaf.y = from.y + (hand.y - from.y) * t - Math.sin(t * Math.PI) * 3 * s;
        });
      } finally { props.delete(leaf); }
      // ...and he tucks it into his wreath, with a glint.
      p.armR = 'head'; p.eyes = 'closed';
      await wait(420, g);
      fx.star(me.x + side * 4 * s, me.y - 13 * s, 560);
      p.armR = 'side';
      await wait(500, g);
      // The tree rustles once, and fades.
      p.eyes = look;
      await animate(600, g, t => {
        tree.sway = Math.sin(t * Math.PI * 4) * 0.6;
        if (Math.random() < 0.25) fx.emit({ kind: 'square', x: room.x + rand(-4, 4) * s, y: me.y - rand(6, 10) * s, vx: rand(-2, 2) * s, vy: rand(1, 3) * s, life: 700, size: 0.7, color: LEAF[Math.random() < 0.5 ? 0 : 1], fade: 0.9 });
      });
      await animate(700, g, t => { tree.alpha = 1 - t; });
      p.eyes = 'center';
    } finally {
      props.delete(tree);
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
  },
};
