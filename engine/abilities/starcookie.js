// A star-shaped cookie (the Unicorn): one turns up on the ground before it with a twinkle, golden
// with pink icing and sprinkles. It turns side-on to it, lowers its head and nibbles it, point by
// point, down to the last crumb, then lifts its head and chews, very pleased.

import { wait, animate, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { headPoint } from './headglow.js';

const C = { G: '#F2B84B', g: '#C98A2E', I: '#FFC2D6', W: '#FFFFFF', b: '#8FCBFF', m: '#9EEA9A' };
// The cookie lying on the ground, whole and nibbled down from its front point (its bottom middle at (0, 0)).
const STAGES = [
  ['...G...', '..GIG..', 'GGIWIGG', '.GIbIG.', '.GImIG.', 'Gg...gG'],
  ['...G...', '..GIG..', 'GGIWIG.', '.GIbI..', '.GImI..', 'Gg.....'],
  ['...G...', '..GI...', 'GGIW...', '.GI....', '.GI....', 'Gg.....'],
  ['.......', '.......', 'GG.....', '.G.....', '.......', '.......'],
].map(rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - rows.length, C[ch]]]))));
const BITS = [C.G, C.g, C.I, C.b, C.m];

// The cookie lying at (x, y), its bitten side toward whoever eats it (who faces `dir`).
function cookieProp(me, x, y, dir) {
  const c = { kind: 'starCookie', owner: me, x, y, bites: 0, alpha: 1 };
  c.drawFront = now => {
    const px = STAGES[Math.min(STAGES.length - 1, c.bites)].map(([cc, r, k]) => [dir > 0 ? cc : -1 - cc, r, k]);
    blit(px, c.x, c.y, me.s, now, null);
  };
  props.add(c);
  return c;
}

// Head down, and it nibbles the cookie down to its last point, crumbs flying; then up comes its head
// and it chews, very pleased, and the cookie goes. `dir`: the way it faces.
async function nibble(g, cookie, dir) {
  const me = g.me, p = me.pose, s = me.s;
  await animate(380, g, t => { p.nod = 0.9 * t; });
  for (let k = 1; k < STAGES.length; k++) {
    await animate(200, g, t => { p.nod = 0.9 - 0.12 * Math.sin(Math.PI * t); });
    cookie.bites = k;
    const n = headPoint(me, 'nose');
    for (let j = 0; j < 4; j++) fx.emit({ kind: 'square', x: n.x + dir * rand(-1, 1) * s, y: n.y + 2 * s, vx: rand(-6, 6) * s, vy: -rand(3, 8) * s, g: 50 * s,
      life: rand(260, 420), size: rand(0.35, 0.55), color: pick(BITS), fade: 1 });
    await wait(220, g);
  }
  // Up comes its head, and it chews, very pleased.
  await animate(320, g, t => { p.nod = 0.9 * (1 - t); });
  p.nod = 0;
  await animate(260, g, t => { cookie.alpha = 1 - t; });
  props.delete(cookie);
  p.eyes = 'closed';
  for (let k = 0; k < 3; k++) await animate(180, g, t => { me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
  me.bob = 0;
  fx.heart(me.x + dir * 6 * s, me.y - 20 * s, s);
  await wait(400, g);
}

export default {
  label: 'Nibbles a star-shaped cookie',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const dir = Math.random() < 0.5 ? 1 : -1;
    let cookie = null;
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(250, g);
      // One turns up before it, with a twinkle.
      const x = me.x + dir * 11 * s;
      cookie = cookieProp(me, x, me.y, dir);
      fx.star(x, me.y - 5 * s, 420);
      fx.burst(x, me.y - 3 * s, s, ['#FFFFFF', '#FFF3B0', pick(BITS)], 6, 5, 0, 260);
      await wait(400, g);
      await nibble(g, cookie, dir);
      cookie = null;
    } finally {
      if (cookie) props.delete(cookie);
      Object.assign(p, { nod: 0, eyes: 'center' });
      me.bob = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
