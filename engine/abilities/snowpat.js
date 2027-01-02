// A snowman in fresh snow: he takes some from either side and pats it onto himself, and more, and more, until he is nice and round, and very
// pleased with that. Then a bit of it slides off. And one on the other side. He keeps quite still... Phew. And there goes the rest.

import { wait, animate, lerp, rand } from '../core.js';
import { setShape, snapShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { snowOn, snowUnder } from './insnow.js';
import { settleDown, snowBurst } from './snowdive.js';

const PATS = 3;                  // how often he takes some: his looks "round1" to "round3"
const CLUMP = ['.WWW.', 'WWWWw', '.wwb.'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - 3, { W: '#FFFFFF', w: '#E6EFFA', b: '#C6D8EE' }[ch]]])));
const REACH = 8;                 // how far beside him he takes it, his pixels
const HEAP = 3;                  // how high the snow is that he brings along where none lies: his body can still be seen over it

// So round, at once (0: as ever).
function round(me, k) {
  const { body } = designOf(me), { art } = k ? body.variants[`round${k}`] : body;
  me.pose.variant = k ? `round${k}` : null;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}

export default {
  label: 'Gets rounder',
  snowSize: 'medium',
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g);
    if (!snow) return false;
    setShape(me, 'normal', 'front');
    const { bw } = me.shapes.normal, rest = designOf(me).body.arms?.rest ?? 0, heap = snow.heap(me.x);
    let units = 0, on = null;
    const arms = (from, to, ms) => animate(ms, g, t => { p.armL = p.armR = lerp(from, to, t); });
    const beside = side => me.x + side * (bw / 2 + REACH / 2) * s;
    // What he has put on last comes loose on that side, under his shoulder, and slides down: `k` is how round he is without it.
    async function slides(side, k) {
      const share = units / (k + 1), from = me.shape.bw / 2 - 2, at = { side: side * from, up: 0 };
      units -= share;
      round(me, k);
      const high = me.shape.bh - designOf(me).body.arms.row - 3;
      at.up = high;
      on = snowOn(me, () => [[CLUMP, me.x + at.side * s, me.y - at.up * s]]);
      await animate(260, g, t => { at.up = high * (1 - 0.3 * t); });
      await animate(190, g, t => { at.up = 0.7 * high * (1 - t * t); at.side = side * (from + 1.5 * t); });
      props.delete(on); on = null;
      const x = me.x + at.side * s;
      snowBurst(x, me.y - 2 * s, s, 10, 0.75);
      snow.strew(share, x - 4 * s, x + 4 * s);
    }
    try {
      if (heap) {
        heap.most = HEAP;
        animate(350, g, t => { heap.w = (bw + 2 * REACH) * t; }).catch(() => {});
      }
      // Oh, fresh snow!
      for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(240, g); }
      p.eyes = 'down';
      for (let k = 1; k <= PATS; k++) {
        // Some from either side...
        await arms(k > 1 ? -0.5 : rest, 0.7, 170);
        for (const side of [-1, 1]) {
          units += snow.dig(beside(side) - REACH / 2 * s, beside(side) + REACH / 2 * s, { to: 1.2, most: 1.3 });
          snowBurst(beside(side), me.y - 2 * s, s, 5, 0.6);
        }
        await wait(60, g);
        // ... and pat, pat.
        p.armsFront = true;
        await arms(0.7, -0.5, 150);
        round(me, k);
        if (heap) heap.w = (bw + 2 * REACH) * (1 - k / PATS);
        for (let n = 0; n < 2; n++) {
          for (const hand of ['L', 'R']) { const q = handPoint(me, hand); for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: q.x, y: q.y, vx: rand(-5, 5) * s, vy: -rand(1, 5) * s, g: 50 * s, life: 300, size: rand(0.4, 0.7), color: '#FFFFFF', fade: 1 }); }
          await arms(-0.5, -0.2, 65);
          await arms(-0.2, -0.5, 65);
        }
        p.armsFront = false;
      }
      // Look at him!
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'closed' });
      fx.star(me.x + (bw / 2 + 5) * s, me.y - (me.shape.bh - 3) * s, 500);
      // (He rocks on his round bottom: no side of it goes into the ground.)
      const edge = (me.shape.bw / 2 - 2) * s;
      await animate(1000, g, t => { me.rot = 0.09 * Math.sin(4 * Math.PI * t) * (1 - t * 0.5); me.jump = edge * Math.abs(Math.sin(me.rot)); });
      Object.assign(me, { rot: 0, jump: 0 });
      p.eyes = 'center';
      await wait(300, g);
      // Whoops.
      await slides(1, 2);
      p.eyes = 'right';
      await wait(400, g);
      await slides(-1, 1);
      p.eyes = 'left';
      await wait(400, g);
      // Not a move now... Phew. Oh.
      p.eyes = 'wide';
      await wait(550, g);
      p.eyes = 'closed';
      await wait(320, g);
      p.eyes = 'wide';
      await slides(1, 0);
      await wait(300, g);
      p.eyes = 'center';
      await wait(400, g);
    } finally {
      settleDown(me);
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
      if (heap) props.delete(heap);
      if (on) props.delete(on);
      setShape(me, 'normal', 'front');
    }
  },
};
