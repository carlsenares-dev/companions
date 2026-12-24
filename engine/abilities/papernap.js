// Napping under a sheet of paper, Clippy's way: a sheet of its yellow writing paper slides out
// onto the ground, it tips over onto it (a smooth quarter turn), and pulls the sheet up over
// itself like a blanket, only its head peeking out. The blanket rises and falls as it breathes.
// Waking, it throws the blanket off and springs upright, eyebrows up, and the sheet is gone.

import { wait, animate, easeInOut, chance } from '../core.js';
import { pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { groundLift } from './roll.js';
import { raiseBrows } from './brows.js';
import { PAPER_COLORS } from './paperplane.js';

// Its yellow writing paper (the same as its paper plane's), a lighter fold and a shaded edge.
const { Y, l: LINE, m: MARGIN } = PAPER_COLORS, FOLD = '#FFFFE8', EDGE = '#E2DB9C';
const DUST = [Y, '#F4EFB4', '#FFFFFF'];
const SHEET = 2;                  // the sheet on the ground is this many pixels thick; it lies on it
const naps = new WeakMap();       // a napper's sheet and blanket

// The sheet flat on the ground under it, seen from the front (a thin strip of paper), and the
// blanket in front of it once it's pulled up.
function sheetProp(me, nap) {
  const w = 24, px = [];
  for (let c = 0; c < w; c++) { px.push([c - w / 2, -2, Y]); if (c > 0) px.push([c - w / 2 - 1, -1, EDGE]); }
  return { kind: 'papersheet', redraw: () => me.sleeping && 'calm', owner: me, alpha: 1,
    draw: now => blit(px, me.x, me.y, me.s, now, null),
    drawFront: now => {
      const breathIn = me.sleeping && Math.floor(now / 1800) % 2 === 1;
      if (nap.cover > 0) blit(blanketPx(nap.dir, nap.cover, breathIn), me.x, me.y, me.s, now, null);
    } };
}

// The blanket: the rest of the sheet pulled up over its body, up to its neck (its head is on the
// `dir` side), `cover` of the way up (0..1), a row higher while it breathes in. Ruled lines and the
// margin like the sheet, the fold along its top.
function blanketPx(dir, cover, breathIn) {
  const w = 10, h = Math.max(1, Math.round((10 + (breathIn ? 1 : 0)) * cover)), px = [];
  for (let r = 0; r < h; r++) {
    for (let j = 0; j < w; j++) {
      if (r === 0 && (j === 0 || j === w - 1)) continue;                 // rounded top corners
      const color = r === 0 ? FOLD : r === 1 ? EDGE : j === w - 2 ? MARGIN : (h - r) % 3 === 0 ? LINE : Y;
      const c = j - w + 1;                                               // -9 to 0, its head beyond
      px.push([dir > 0 ? c : -1 - c, -SHEET - h + r, color]);
    }
  }
  return px;
}

// Turns it from one angle to another around its middle, lying on the sheet.
const turn = (g, from, to, ms) => animate(ms, g, t => {
  const me = g.me, angle = from + (to - from) * easeInOut(t);
  me.rot = angle;
  me.jump = (groundLift(me, angle) + SHEET * Math.min(1, Math.abs(angle) / (Math.PI / 4))) * me.s;
});

export default {
  label: 'Naps under a sheet of paper',
  sleep: {
    // Its z's rise from its head, sticking out of the blanket.
    zeds: me => ({ x: me.x + (naps.get(me)?.dir ?? 1) * 8 * me.s, y: me.y - 10 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
      const nap = { dir, cover: 0 };
      nap.sheet = sheetProp(me, nap);
      naps.set(me, nap);
      Object.assign(p, { sit: false, eyes: 'closed' });
      fx.puff(me.x, me.y - s, s);
      props.add(nap.sheet);
      await wait(350, g);
      // Over onto the sheet, head first to the `dir` side...
      me.rotAround = 'center';
      await turn(g, me.rot, dir * Math.PI / 2, 700);
      pulse(me, 'squash');
      await wait(300, g);
      // ...and the sheet pulled up over it.
      await animate(450, g, t => { nap.cover = easeInOut(t); });
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, nap = naps.get(me);
      if (!nap) return;
      // The blanket goes flying, and up it springs, eyebrows up.
      nap.cover = 0;
      fx.burst(me.x - nap.dir * 4 * s, me.y - 6 * s, s, DUST, 12, 12, 40, 500);
      p.eyes = 'wide';
      await turn(g, me.rot, 0, 380);
      me.rot = 0; me.rotAround = 'feet'; me.jump = 0;
      pulse(me, 'stretch');
      await raiseBrows(g, 600);
      await animate(250, g, t => { nap.sheet.alpha = 1 - t; });
      fx.puff(me.x, me.y - s, s);
      props.delete(nap.sheet);
      naps.delete(me);
    },
  },
};
