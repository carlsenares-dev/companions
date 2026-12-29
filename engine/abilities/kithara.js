// The golden lyre (Apollo, god of music and leader of the Muses): he holds it up before him and plays
// two little phrases, golden notes rising and swaying off it, listening with his eyes shut between
// them; then a sweep across all seven strings, and seven notes rise in the colors of the rainbow.
//
// playLyre() is the playing itself, for any lyre's pixels: lyregift.js has him play the
// tortoise-shell lyre Hermes gives him. The gold is his outfit's (apollosun.js).

import { wait, animate, rand } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { bounds } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { EMPTY, itemPx, drawTurned } from './weapons.js';
import { sunOf } from './apollosun.js';

// His seven strings, low to high.
const RAINBOW = ['#FF5A5A', '#FF9F3A', '#FFD93A', '#5BD66B', '#3FB6FF', '#6A72FF', '#B45CFF'];

// A note rising off the lyre, `i` picking its shape, in `color`; dx (his pixels) from his middle.
function note(me, i, color, dx = rand(-5, 5), { rise = 8, life = 1100 } = {}) {
  const s = me.s;
  fx.emit({ kind: 'sprite', art: NOTES[i % NOTES.length].map(([c, r]) => [c, r, color]),
    x: me.x + dx * s, y: me.y - 9 * s, vy: -rise * s, vx: Math.sign(dx || 1) * rand(1, 3) * s, life, scale: Math.max(1, Math.round(s * 0.65)), wobble: true });
}

// Playing the lyre `px` (an item's pixels) held up before him, its middle before his chest: `phrases`
// little phrases, and the rainbow sweep at the end if `sweep`. `look`: whose colors the lyre's
// letters are (another's lyre is drawn in its owner's look).
export async function playLyre(g, px, { phrases = 2, sweep = true, look = null } = {}) {
  const me = g.me, p = me.pose, s = me.s, gold = sunOf(me).slice(1, 4);
  setShape(me, 'normal', 'front');
  const { c0, c1, r0, r1 } = bounds(px), middle = [(c0 + c1) / 2, (r0 + r1) / 2];
  const lyre = { kind: 'goldenLyre', owner: me, alpha: 0, drawFront(now) {
    drawTurned(px, me.x - middle[0] * me.s, me.y - (4.5 + middle[1]) * me.s, me.s, -0.12, look || me.look, now);
  } };
  props.add(lyre);
  try {
    Object.assign(p, { grip: EMPTY, armL: 'hold', armR: 'hold', eyes: 'down' });
    await animate(250, g, t => { lyre.alpha = t; });
    for (let ph = 0, i = 0; ph < phrases; ph++) {
      for (let k = 0; k < 4; k++, i++) {
        await animate(ph ? 170 : 230, g, t => { p.armR = 1.3 + 0.35 * Math.sin(t * Math.PI * 2); });
        note(me, i, gold[i % gold.length]);
        if (k === 3) fx.star(me.x + rand(-3, 3) * s, me.y - 8 * s, 260);
        await wait(ph ? 120 : 170, g);
      }
      p.eyes = 'closed';
      await wait(520, g);
      p.eyes = 'down';
    }
    if (sweep) {
      // A sweep across all seven strings: seven notes in the colors of the rainbow.
      p.eyes = 'closed';
      await animate(420, g, t => {
        p.armR = 0.9 + 0.9 * t;
        const n = Math.floor(t * 7.99);
        while ((lyre.swept ?? -1) < n) { lyre.swept = (lyre.swept ?? -1) + 1; note(me, lyre.swept, RAINBOW[lyre.swept], (lyre.swept - 3) * 2, { rise: 10, life: 1400 }); }
      });
      fx.star(me.x, me.y - 12 * s, 520);
      await wait(900, g);
    }
    await animate(250, g, t => { lyre.alpha = 1 - t; });
  } finally {
    props.delete(lyre);
    Object.assign(p, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Plays lyre',
  size: 'small',
  async idle(g) {
    standHere(g.me);
    await playLyre(g, itemPx(g.me, 'lyre'));
  },
};
