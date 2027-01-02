// Milk and cookies: a plate of cookies and a glass of milk appear in his hand in a twinkle. He eats a
// cookie or two, crumbs flying, drinks the milk down in big gulps, pats his belly, very pleased, and
// the plate is gone again.

import { wait, animate, rand, pick } from '../core.js';
import { setShape, pointOf, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { EMPTY } from './weapons.js';

const C = { W: '#FFFFFF', w: '#D8DCE6', D: '#D9A066', d: '#B87A40', k: '#5A3418', g: '#CFE3F0', M: '#FFFFFF', m: '#EEF2F8' };
const art = (rows, at) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + at[0], r + at[1], C[ch]]])));
const PLATE = art(['wWWWWWWWw', '.wwwwwww.'], [-4, -2]);
// A cookie (its middle bottom at (0, 0)), whole and bitten.
export const COOKIE = [art(['DkD', 'dDk'], [-1, -2]), art(['Dk.', 'dD.'], [-1, -2])];
const CRUMBS = ['#D9A066', '#B87A40', '#5A3418'];
const ON_PLATE = [[-2, -2], [2, -2], [0, -4]];   // where its cookies sit on the plate
const GLASS_AT = [5, -2];                        // where the glass stands on it
const MOUTH = [5.5, 9];                          // his mouth, from the front
const FOLD = -0.55;                              // his hands on his belly

// A glass of milk (its bottom middle at (0, 0)), full `level` rows of 4.
const glassPx = level => {
  const px = [];
  for (let r = 0; r < 5; r++) for (let c = -2; c <= 1; c++) {
    const side = c === -2 || c === 1 || r === 4, row = 4 - r;
    if (side) px.push([c, r - 5, C.g]);
    else if (row <= level) px.push([c, r - 5, row === level ? C.m : C.M]);
  }
  return px;
};

// The plate in his hand on `arm`, with what's left on it.
function plateProp(me, arm) {
  const pl = { kind: 'cookies', owner: me, cookies: 3, glass: true, level: 4, alpha: 1 };
  pl.at = () => { const h = handPoint(me, arm); return { x: h.x, y: h.y }; };
  pl.drawFront = now => {
    const q = pl.at(), s = me.s;
    blit(PLATE, q.x - s / 2, q.y, s, now, null);
    ON_PLATE.slice(0, pl.cookies).forEach(([c, r]) => blit(COOKIE[0], q.x - s / 2 + c * s, q.y + r * s, s, now, null));
    if (pl.glass) blit(glassPx(pl.level), q.x - s / 2 + GLASS_AT[0] * s, q.y + GLASS_AT[1] * s, s, now, null);
  };
  props.add(pl);
  return pl;
}
// Something at his mouth (a cookie, the glass), drawn in front of him.
function atMouth(me, px) {
  const m = { kind: 'snackInHand', owner: me, px, alpha: 1, lift: 0 };
  m.drawFront = now => { const q = pointOf(me, MOUTH), s = me.s; blit(m.px, q.x - s / 2, q.y + (2 - m.lift) * s, s, now, null); };
  props.add(m);
  return m;
}
const crumbs = (me, n = 4) => {
  const q = pointOf(me, MOUTH), s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: q.x + rand(-1, 1) * s, y: q.y + s, vx: rand(-7, 7) * s, vy: -rand(2, 7) * s, g: 60 * s, life: rand(300, 500), size: rand(0.35, 0.55), color: pick(CRUMBS), fade: 1 });
};

export default {
  label: 'Eats cookies',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.grip = EMPTY;                                        // (whatever he carries, put away: his hands are full)
    let plate = null, bite = null;
    try {
      // The plate appears in his hand (the one away from his sack).
      p.armR = 'hold';
      await wait(250, g);
      plate = plateProp(me, 'R');
      const q = plate.at();
      fx.star(q.x, q.y - 5 * s, 420);
      fx.burst(q.x, q.y - 3 * s, s, ['#FFFFFF', '#FFF3B0'], 6, 6, 0, 300);
      p.eyes = 'right';
      await wait(500, g);
      // A cookie or two, in two bites each.
      p.eyes = 'center';
      for (let k = 0; k < 2; k++) {
        plate.cookies--;
        Object.assign(p, { armsFront: true, armL: -1.9 });
        bite = atMouth(me, COOKIE[0]);
        await wait(350, g);
        for (let b = 0; b < 2; b++) {
          p.eyes = 'closed';
          await animate(160, g, t => { me.bob = Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
          crumbs(me);
          bite.px = b === 0 ? COOKIE[1] : [];
          await wait(260, g);
        }
        props.delete(bite); bite = null;
        Object.assign(p, { armsFront: false, armL: 'side', eyes: 'center' });
        await wait(300, g);
      }
      // The milk, in big gulps.
      plate.glass = false;
      Object.assign(p, { armsFront: true, armL: -1.9 });
      let level = 4;
      bite = atMouth(me, glassPx(level));
      await wait(300, g);
      p.eyes = 'closed';
      for (let k = 0; k < 4; k++) {
        await animate(220, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
        bite.px = glassPx(--level);
      }
      await wait(250, g);
      props.delete(bite); bite = null;
      Object.assign(p, { armsFront: false, armL: 'side', eyes: 'center' });
      plate.level = 0; plate.glass = true;
      await wait(300, g);
      // Gone in a twinkle, and he pats his belly.
      const end = plate.at();
      fx.star(end.x, end.y - 4 * s, 420);
      props.delete(plate); plate = null;
      Object.assign(p, { armsFront: true, armL: FOLD, armR: FOLD, eyes: 'closed' });
      for (let k = 0; k < 2; k++) {
        await animate(220, g, t => { p.armL = FOLD + 0.25 * Math.sin(Math.PI * t); });
      }
      fx.heart(me.x, me.y - 17 * s, s);
      await wait(500, g);
    } finally {
      if (plate) props.delete(plate);
      if (bite) props.delete(bite);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
      me.bob = 0;
    }
  },
};
