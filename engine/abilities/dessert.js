// A sweet, like the ones Android's versions were named after: now and then a cupcake, a donut, an
// eclair, a frozen yogurt, an ice cream sandwich or a lollipop pops into its hand with a twinkle. It
// looks at it, then holds it in front of it and lifts it to its face for bite after bite, crumbs
// flying, until it's gone; it shuts its eyes, very pleased, and a heart floats up.

import { wait, animate, pick, rand, lerp } from '../core.js';
import { setShape, pulse, handPoint, aboveHead } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const COLORS = {
  r: '#E53935', p: '#F48FB1', P: '#FCE4EC', l: '#E7C08A', L: '#C68B4A',     // cupcake: cherry, frosting, its paper
  s: '#FFF176', S: '#64B5F6', d: '#D9A066',                                // donut: sprinkles, dough
  c: '#5D3A1A', C: '#3E2410', t: '#F3D29A', v: '#FFF8E7', V: '#F1E4C8',     // chocolate, pastry, vanilla
  w: '#FFFFFF', k: '#E8C27A', K: '#C9953F', o: '#FF7043', y: '#B39DDB', h: '#EDE7DF',   // froyo and its cone, lollipop, its stick
};
// Each drawn as rows, the bottom row resting in its hand; `from`: the side it's eaten from.
const SWEETS = {
  cupcake: { from: 'right', rows: ['...r...', '..pPp..', '.pPppp.', 'ppppppp', '.lLlLl.', '.lLlLl.', '..lLl..'] },
  donut: { from: 'right', rows: ['..ppp..', '.psPSp.', 'pS...sp', 'dp...pd', '.ddddd.'] },
  eclair: { from: 'right', rows: ['.cCcCcc.', 'cccccccc', 'tttttttt', '.tttttt.'] },
  froyo: { from: 'top', rows: ['...w...', '..wVw..', '.wwVww.', 'wwwwVww', '.kKkKk.', '..kKk..', '...k...'] },
  sandwich: { from: 'right', rows: ['cCcCcCc', 'ccccccc', 'vvvvvvv', 'vVvvvVv', 'ccccccc', 'cCcCcCc'] },
  lollipop: { from: 'top', rows: ['.ooo.', 'oyoyo', 'ooyoo', 'oyoyo', '.ooo.', '..h..', '..h..', '..h..'] },
};
const BITES = 4;
const HOLD = -0.9, BITE = -2.35;   // its arm (turned out from hanging down: here in across its front), holding it and up at its face
const CRUMBS = { cupcake: ['#F48FB1', '#E7C08A'], donut: ['#F48FB1', '#D9A066', '#FFF176'], eclair: ['#5D3A1A', '#F3D29A'],
  froyo: ['#FFFFFF', '#E8C27A'], sandwich: ['#5D3A1A', '#FFF8E7'], lollipop: ['#FF7043', '#B39DDB'] };

// Its pixels after `bites` bites: from the right, a column-wide bite at a time with a ragged edge;
// from the top, row by row (a lollipop's stick is left for last).
function pixelsOf(kind, bites) {
  const { rows, from } = SWEETS[kind], W = rows[0].length, H = rows.length, px = [];
  const keep = (c, r) => {
    if (from === 'right') { const edge = W - Math.round((bites * W) / BITES); return c < edge - (r % 2 && bites ? 1 : 0); }
    const eaten = Math.round((bites * H) / BITES);
    return r >= eaten && !(bites && r === eaten && c % 2);
  };
  rows.forEach((line, r) => [...line].forEach((ch, c) => { if (ch !== '.' && keep(c, r)) px.push([c - Math.floor(W / 2), r - H, COLORS[ch]]); }));
  return px;
}

export default {
  label: 'Eats sweets',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, kind = pick(Object.keys(SWEETS)), k = Math.max(1, Math.round(s * 0.7));
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    // In its hand, always.
    const sweet = { kind: 'sweet', owner: me, bites: 0, drawFront(now) {
      const h = handPoint(me, 'R');
      blit(pixelsOf(kind, sweet.bites), h.x, h.y + k, k, now, null);
    } };
    try {
      // Out it comes, with a twinkle, held out to the side.
      p.armR = 'hold';
      await wait(200, g);
      props.add(sweet);
      const h0 = handPoint(me, 'R');
      fx.star(h0.x, h0.y - 4 * k, 420);
      fx.burst(h0.x, h0.y - 3 * k, s, ['#FFFFFF', '#FFF3B0'], 6, 5, 0, 260);
      p.eyes = 'right';
      await wait(700, g);
      // In front of it (its arm drawn over its body), and up to its face for each bite.
      p.armsFront = true;
      await animate(300, g, t => { p.armR = lerp(Math.PI / 2, HOLD, t); });
      p.eyes = 'center';
      for (let b = 1; b <= BITES; b++) {
        await wait(rand(250, 450), g);
        await animate(220, g, t => { p.armR = lerp(HOLD, BITE, t); });
        p.eyes = 'closed';
        for (let m = 0; m < 2; m++) {
          pulse(me, 'squash');
          const h = handPoint(me, 'R');
          for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: h.x + rand(-2, 2) * k, y: h.y - 2 * k, vx: rand(-8, 8) * s, vy: -rand(4, 10) * s,
            g: 60 * s, life: rand(300, 480), size: rand(0.35, 0.55), color: pick(CRUMBS[kind]), fade: 1 });
          await wait(170, g);
        }
        sweet.bites = b;
        await animate(220, g, t => { p.armR = lerp(BITE, HOLD, t); });
        p.eyes = 'center';
      }
      props.delete(sweet);
      p.armsFront = false;
      p.armR = 'side';
      // All gone. Mmm.
      p.eyes = 'closed';
      const top = aboveHead(me) || { x: me.x, y: me.y - 18 * s };
      fx.heart(top.x, top.y + 2 * s, s);
      await wait(900, g);
    } finally {
      props.delete(sweet);
      p.armsFront = false;
      p.armR = 'side';
    }
    p.eyes = 'center';
  },
};
