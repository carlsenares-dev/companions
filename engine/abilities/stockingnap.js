// Napping in a Christmas stocking or a gift box. Up on an edge, a big red stocking with a white cuff
// and a sprig of holly unrolls down from it, hung there as on a mantelpiece, and the elf hops in:
// only its hat and its sleepy face peek out over the cuff, and the stocking sways a little with
// its breath. On the floor, or where nothing can hang, a gift box with its lid leaning beside it
// appears in a shower of tissue paper and it curls up in it, its hat and ears over the rim. Waking,
// it pops up out of either like a jack-in-the-box, and the stocking rolls up (or the box is gone in
// a puff of paper).

import { wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, standOnly } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { FLOOR, floorY, visibleOn } from '../world.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { PAPERS } from './sack.js';

const COLORS = { F: '#FFFFFF', f: '#DCE2EA', R: '#D7262E', r: '#A2141E', W: '#FFFFFF', G: '#2FA04A', g: '#1E7A36', h: '#2E8C3E', b: '#E8303A' };
// The stocking hanging from (0, 0) on the edge (its cuff just over it), its toe to the right.
const STOCKING = [
  'fFFFFFFFFFFFFf...',
  'FhhbFFfFFFFfFF...',
  'fFhFFFFFFFFFFf...',
  '.RRRRRRRRRRRRr...',
  '.RRRRRRRRRRRRr...',
  '.RRWRRRRRWRRRr...',
  '.RRRRRRRRRRRRr...',
  '.RRRRRWRRRRRRr...',
  '.RRRRRRRRRRRRr...',
  '.RRRRRRRRRWRRr...',
  '.GGRRRRRRRRRRRr..',
  '.GGGRRRRRRRRRRRRr',
  '..GGRRRRRRRRRRGGG',
  '...rrrrrrrrrrrGG.',
];
const STOCKING_PX = STOCKING.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 7, r - 1, COLORS[ch]]])));
const TISSUE = ['#FFFFFF', '#FFE3EC', '#E6F4FF', '#FFF6CF'];
// How far down in each it is (of its height): in the stocking only its face peeks out; in the box,
// its eyes over the rim.
const IN_STOCKING = 8 / 21, IN_BOX = 2 / 21;
const BOX_W = 16, BOX_H = 9;
const naps = new WeakMap();      // what it's sleeping in

// ---------- the stocking ----------
// Hung on an edge (not the floor, nor a line of text it may only stand on) with room under it.
function canHang(me) {
  const a = me.anchor, base = a && baseOf(a), q = base?.geom();
  return !!q && base !== FLOOR && !standOnly(a) && q.y + (STOCKING.length + 2) * me.s < floorY() && visibleOn(base, me.x, q.y, me.s);
}

function stockingProp(me, dir) {
  const st = { kind: 'stocking', owner: me, shown: 0, shake: 0, alpha: 1, x: me.x, y: me.y };
  st.drawFront = now => {
    const s = me.s, n = Math.round(st.shown * STOCKING.length), jig = st.shake ? Math.round(Math.sin(now / 40) * st.shake) * s : 0;
    const px = STOCKING_PX.filter(([, r]) => r < n - 1);
    blit(dir > 0 ? px : mirror(px), st.x - s / 2 + jig, st.y, s, now, null);
  };
  props.add(st);
  return st;
}

// ---------- the gift box ----------
// Its front (in front of it), and its lid leaning against its side, in paper `paper`.
function boxPx(paper) {
  const [P, L, p, b] = PAPERS[paper], half = BOX_W / 2, px = [];
  for (let r = 0; r < BOX_H; r++) for (let c = -half; c < half; c++) {
    const ribbon = c === -1 || c === 0 || r === 4, color = ribbon ? b : r === 0 ? L : r === BOX_H - 1 || c === half - 1 ? p : P;
    px.push([c, r - BOX_H, color]);
  }
  return px;
}
// The lid, from its end at (0, 0) along its length, its outside (and bow) toward positive rows: stood
// up on its end, leaning on the box, its bow faces out.
function lidPx(paper) {
  const [P, L, p, b] = PAPERS[paper], rows = ['pppppppppppppppppp', 'PPPPPPPPbbPPPPPPPP', 'LLLLLLLLbbLLLLLLLL', '.......bbb........', '......bb.bb.......'];
  return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, { P, L, p, b }[ch]]])));
}
const LEAN = 1.45;               // how upright the lid stands (radians up from the ground)
function boxProp(me, dir) {
  const paper = Math.floor(rand(0, PAPERS.length)), front = boxPx(paper), lid = lidPx(paper);
  const box = { kind: 'giftBox', redraw: 'still', owner: me, x: me.x, y: me.y, alpha: 1 };
  box.drawFront = now => {
    const s = me.s;
    blit(front, box.x - s / 2, box.y, s, now, null);
    // The lid on its end, leaning on its side.
    const x = box.x + dir * (BOX_W / 2 + 3) * s, y = box.y - s / 2;
    drawTurned(dir > 0 ? lid : mirror(lid), x, y, s, dir * -(Math.PI - LEAN), null, now);
  };
  props.add(box);
  return box;
}

// Up in a little jump and down again (h: its pixels), fn(t) alongside.
const hop = (g, h, ms, fn = () => {}) => animate(ms, g, t => { g.me.jump = 4 * h * g.me.s * t * (1 - t); fn(t); }).then(() => { g.me.jump = 0; });

export default {
  label: 'Naps in a stocking or a gift box',
  sleep: {
    zeds: me => ({ x: me.x + 4 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 3 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      naps.delete(me);
      standHere(me);
      setShape(me, 'normal', 'front');
      Object.assign(p, { sit: false, legs: 'stand' });
      const dir = Math.random() < 0.5 ? 1 : -1;
      if (canHang(me)) {
        // Down rolls the stocking from the edge, and in it hops.
        const st = stockingProp(me, dir);
        naps.set(me, { st, depth: IN_STOCKING });
        fx.star(me.x - 5 * s, me.y + s, 420);
        await animate(420, g, t => { st.shown = easeOut(t); });
        st.shown = 1;
        await wait(200, g);
        await hop(g, 7, 560, t => { me.sink = t < 0.5 ? 0 : IN_STOCKING * easeInOut((t - 0.5) / 0.5); });
        me.sink = IN_STOCKING;
        st.shake = 1;
        await wait(380, g);
        st.shake = 0;
      } else {
        // A gift box in a shower of tissue paper, and in it hops and curls up.
        const box = boxProp(me, dir);
        naps.set(me, { box, depth: IN_BOX });
        box.alpha = 0;
        fx.puff(me.x, me.y - 4 * s, s);
        fx.burst(me.x, me.y - BOX_H * s, s, TISSUE, 12, 12, 30, 520);
        await animate(260, g, t => { box.alpha = t; });
        await hop(g, 8, 560, t => { me.sink = t < 0.5 ? 0 : IN_BOX * easeInOut((t - 0.5) / 0.5); });
        me.sink = IN_BOX;
        fx.burst(me.x, me.y - BOX_H * s, s, TISSUE, 6, 6, 30, 380);
        await wait(300, g);
      }
    },
    // It breathes: up and down a little in it.
    sleeping(me, now) {
      const nap = naps.get(me);
      if (nap && props.has(nap.st || nap.box)) me.sink = nap.depth + 0.015 * Math.sin(now / 900);
    },
    async wakeUp(g) {
      const me = g.me, s = me.s, nap = naps.get(me);
      naps.delete(me);
      if (!nap) return;
      // Up it pops, like a jack-in-the-box.
      me.pose.eyes = 'wide';
      pulse(me, 'stretch');
      const from = me.sink;
      await hop(g, 10, 620, t => {
        me.sink = from * (1 - easeOut(Math.min(1, t * 2.2)));
        if (nap.box && t > 0.45 && props.has(nap.box)) {
          props.delete(nap.box);
          fx.puff(nap.box.x, nap.box.y - 4 * s, s);
          fx.burst(nap.box.x, nap.box.y - 5 * s, s, [...TISSUE, ...PAPERS[0]], 14, 12, 30, 520);
        }
      });
      me.sink = 0;
      pulse(me, 'squash');
      if (nap.st) {
        // The stocking rolls up and is gone in a twinkle.
        await animate(320, g, t => { nap.st.shown = 1 - t; });
        fx.star(nap.st.x, nap.st.y + s, 380);
        props.delete(nap.st);
      }
      props.delete(nap.box);
      setShape(me, 'normal', 'front');
    },
  },
};
