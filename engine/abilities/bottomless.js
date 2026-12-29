// There's something at the bottom of it (Foldi). It opens up and digs. Out comes a floor lamp, taller than itself.
// Not that. A ladder, taller still. Not that. A giraffe puts its head out, chews, looks at Foldi, looks at you. Not that
// either. Right down at the bottom it finds what it was after: a small old photo of a paper folder. That's Foldi,
// when it was young. Then everything goes back in, much faster than it came out, and it takes two goes to shut.

import { may, wait, animate, clockNow, clamp, easeOut, easeInOut, lerp, isCurrent } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { art, SHADE, SHADE_OFF, LAMP_POLE, edgeOf, insideProp, openUp, shut, dig, paper } from './folderparts.js';

const AGAIN = 5 * 60000;                               // ms before it does this again on its own

const pole = n => [...Array(n).keys()].map(r => [0, -r - 1, LAMP_POLE]);
const LAMP = { up: 18, dx: -5, px: on => [...pole(13), ...(on ? SHADE : SHADE_OFF).map(([c, r, color]) => [c, r - 12, color])] };
const RAIL = '#B9793C', RUNG = '#E0AA6C';
const LADDER = { up: 27, dx: 4, px: () => [...Array(31).keys()].flatMap(r => [[-2, -r - 1, RAIL], [2, -r - 1, RAIL], ...(r % 4 === 2 ? [-1, 0, 1].map(c => [c, -r - 1, RUNG]) : [])]) };
// The giraffe's head, from the front end of its neck; its mouth goes round as it chews.
const FUR = { Y: '#F3C04B', b: '#A8652B', S: '#F9E6BC', K: '#2A1B12', W: '#FFFFFF', m: '#7A4A22', G: '#6FB34A' };
const HEAD = [
  ['.b.b......', '.Y.Y......', 'YYYYY.....', '.YWKYYYY..', '.YYYYYSSS.', '.YYYYSSSm.', '.YYb.SSS..'],
  ['.b.b......', '.Y.Y......', 'YYYYY.....', '.YWKYYYY..', '.YYYYYSSS.', '.YYYYSmmSG', '.YYb..SS..'],
  ['.b.b......', '.Y.Y......', 'YYYYY.....', '.YbbYYYY..', '.YYYYYSSS.', '.YYYYSSSm.', '.YYb.SSS..'],
];
const NECK = ['.YYY......', '.YbY......', '.Ybb......', '.YYY......'];
const heads = HEAD.map(rows => art([...rows, ...Array(5).fill(NECK).flat()], FUR, 2));
const GIRAFFE = { up: 23, dx: -1 };
// The photo, held by its lower edge.
const PHOTO = art(['WWWWWWWWWW', 'WaaaaaaaaW', 'WaTTaaaaaW', 'WaMMMMMMaW', 'WaMKMMKMaW', 'WaMMMMMMaW', 'WaaaaaaaaW', 'WWWWWWWWWW', '.wwwwwwwww'],
  { W: '#FFFDF6', w: '#CDBFA3', a: '#C9A878', T: '#A87B45', M: '#EFD9A7', K: '#4A3018' });

// It opens up, peeks at its old photo and slips it back inside.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, variant } = p, { target, view, face } = me;
  if (!me.anchor) return;
  const shape = { ...me.shape };
  setShape(me, 'normal', 'front');
  let up = -9;
  const inside = insideProp(me, at => at(PHOTO, 0, up));
  try {
    await wait(750, g);
    openUp(me, false);
    p.eyes = 'down';
    await wait(1050, g);
    await animate(1400, g, t => { up = lerp(-9, 1, easeInOut(t)); });
    p.eyes = 'up';
    await wait(1150, g);
    p.eyes = 'closed';
    await wait(1050, g);
    await animate(1450, g, t => { up = lerp(1, -9, easeInOut(t)); });
    shut(me, false);
    await wait(450, g);
  } finally {
    props.delete(inside);
    Object.assign(me, { target, shape, view, face });
    Object.assign(p, { eyes, variant });
  }
}

export default {
  label: 'Digs deep',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    if (me.idle && clockNow() - (me.dugAt ?? -Infinity) < AGAIN) return;
    standHere(me);
    if (!me.anchor) return;
    me.dugAt = clockNow();
    setShape(me, 'normal', 'front');
    // How far each is out (0..1), how it leans, and which head the giraffe has on.
    const out = { ladder: 0, giraffe: 0, lamp: 0, lit: false, head: 0, lean: 0 };
    // (Never higher than there's screen over it.)
    const high = item => Math.min(item.up, Math.max(6, (edgeOf(me).y - 2) / me.s - 1));
    const inside = insideProp(me, at => {
      const show = (item, k, px, tall, tilt = 0) => { if (k > 0) at(px, item.dx, high(item) * k - tall, tilt); };
      show(LADDER, out.ladder, LADDER.px(), 31, 0.05 + out.lean);
      show(GIRAFFE, out.giraffe, heads[out.head], 27);
      show(LAMP, out.lamp, LAMP.px(out.lit), 18, -0.06 - out.lean);
    });
    // Up it comes, in pulls.
    const pull = async (what, pulls, ms) => {
      for (let k = 1; k <= pulls; k++) {
        p.armL = p.armR = 'up';
        pulse(me, 'stretch');
        const from = out[what];
        await animate(ms, g, t => { out[what] = from + (k / pulls - from) * easeOut(t); });
        p.armL = p.armR = 'hold';
        await wait(50, g);
      }
      p.armL = p.armR = 'side';
    };
    let photo = null;
    try {
      p.eyes = 'up';
      await wait(300, g);
      openUp(me);
      await wait(200, g);
      await dig(g, 700);
      await pull('lamp', 3, 170);
      out.lit = true;
      p.eyes = 'up';
      await wait(650, g);
      p.eyes = 'closed';                                 // not that
      await wait(300, g);
      await dig(g, 520);
      await pull('ladder', 5, 130);
      p.eyes = 'up';
      await wait(500, g);
      p.eyes = 'closed';
      await wait(300, g);
      await dig(g, 520);
      // Nobody pulls at this one.
      p.eyes = 'wide';
      await animate(1300, g, t => { out.giraffe = t; });
      p.eyes = 'up';
      for (let k = 0; k < 6; k++) { out.head = k === 3 ? 2 : k % 2; await wait(240, g); }
      out.head = 0;
      p.eyes = 'center';
      await wait(600, g);
      p.eyes = 'closed';
      await wait(300, g);
      // Right at the bottom.
      await dig(g, 800);
      p.armR = 'up';
      p.eyes = 'up';
      photo = { kind: 'photo', owner: me, k: 0, drawFront(now) {
        const h = handPoint(me, 'R');
        blit(PHOTO, h.x + me.s, h.y + (1 - photo.k) * 5 * me.s, me.s, now, null);
      } };
      props.add(photo);
      await animate(200, g, t => { photo.k = t; });
      fx.star(me.x + 11 * me.s, me.y - 16 * me.s, 500);
      await wait(700, g);
      p.eyes = 'closed';
      fx.heart(me.x + 8 * me.s, me.y - 17 * me.s, me.s);
      await wait(1100, g);
      // Back in with it, and with everything else.
      props.delete(photo); photo = null;
      p.armR = 'side'; p.eyes = 'wide';
      out.lit = false;
      await animate(330, g, t => { const k = 1 - t * t; out.lamp = k; out.ladder = clamp(k * 1.1, 0, 1); out.giraffe = clamp(k * 1.2, 0, 1); });
      out.lamp = out.ladder = out.giraffe = 0;
      shut(me);
      await wait(260, g);
      // It doesn't quite shut.
      openUp(me);
      out.ladder = 0.14; out.lean = 0.12;
      for (let k = 0; k < 4; k++) paper(me);
      await wait(420, g);
      p.armL = p.armR = 'up'; p.eyes = 'closed';
      await wait(160, g);
      out.ladder = 0;
      shut(me);
      p.armL = p.armR = 'side';
      await animate(240, g, t => { me.jump = Math.round(4 * 2 * t * (1 - t)) * me.s; });
      pulse(me, 'squash');
      await wait(420, g);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      props.delete(inside);
      if (photo) props.delete(photo);
      if (isCurrent(g)) {
        me.jump = 0;
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', variant: null });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
