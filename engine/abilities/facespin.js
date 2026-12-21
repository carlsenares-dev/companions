// Turning round to show its other faces (Voxel): every face of the cube has a look of its own. Now
// and then it turns round on the spot, narrowing as its front turns away and widening again with the
// next face to the front: surprised ("!"), then a wink with its tongue out, rocking with glee, then
// heart eyes (a heart floats up), and round to its own happy face again, with a little hop.
//
// spinTo() turns it round to a face (its design's looks "surprised", "silly", "love", "sleepy",
// "grumpy", or null: its own), for its other moves too (its nap).

import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';

const THIN = 3;                  // how narrow it gets, turned edge-on (its pixels)
const STEP_MS = 22;              // ms per column it narrows or widens

// Its width set to w columns (the rest of its shape as it is), at once.
function width(me, w) {
  const n = me.shapes.normal;
  me.shape = { bw: w, bh: n.bh, leg: n.leg };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// It turns round to `face`: narrowing to an edge, the new face to the front, and widening again.
export async function spinTo(g, face) {
  const me = g.me, W = me.shapes.normal.bw;
  turn(me, 0);
  for (let w = W - 1; w >= THIN; w -= 2) { width(me, w); await wait(STEP_MS, g); }
  me.pose.variant = face;
  for (let w = THIN + 1; w < W; w += 2) { width(me, w); await wait(STEP_MS, g); }
  width(me, W);
  setShape(me, 'normal', 'front');
}

export default {
  label: 'Turns round to show its other faces',
  async idle(g) {
    const me = g.me, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const top = () => me.y - (me.shapes.normal.bh + 4) * s;
    try {
      // Surprised: "!".
      await spinTo(g, 'surprised');
      me.pose.eyes = 'wide';
      fx.emit({ kind: 'sprite', art: BANG, x: me.x + 3 * s, y: top(), vx: 0, vy: -4 * s, life: 700, scale: s });
      await wait(800, g);
      me.pose.eyes = 'center';
      // A wink with its tongue out, rocking with glee.
      await spinTo(g, 'silly');
      await animate(800, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 4); });
      me.rot = 0;
      // Heart eyes.
      await spinTo(g, 'love');
      fx.heart(me.x, top(), s);
      await wait(900, g);
      // And round to its own face again, with a hop.
      await spinTo(g, null);
      await happyHop(g, 1);
    } finally {
      me.pose.variant = null;
      me.pose.eyes = 'center';
      me.rot = 0;
      setShape(me, 'normal', 'front');
    }
    await wait(300, g);
  },
};
