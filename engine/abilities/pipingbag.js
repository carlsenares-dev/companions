// A piping bag of white icing, the Gingerbread Man's: held in his hand and pointed at something, it
// pipes a line of icing from its nozzle (to fill a bite out of him, or squirt a pest), and leaves
// dollops of icing where it lands. Not an ability itself.

import { clamp, lerp, rand, pick } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';

export const ICING = ['#FFFFFF', '#F7F2EC', '#E9DED4'];
// The bag pointing right, held at (0, 0): its tied end (a pink ribbon), the bag with the icing
// showing through, and the metal nozzle.
const C = { T: '#F27E9A', L: '#EAF2F9', b: '#BACBDB', W: '#FFFFFF', n: '#D3D8DE', N: '#8E97A3' };
const BAG = ['TLLL...', 'TLWLLnN', 'Tbbb...'].flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 1, r - 1, C[ch]]])));
const TIP = 5.5;                  // from where it's held to the end of the nozzle, its pixels

// The bag in its hand on `arm`, pointing at the screen angle aim() gives (radians; 0 is right).
// It pipes while `stream` is set: { to() (a point), t (how far the icing has got, 0..1) }.
export function bagProp(me, arm = 'R', aim = () => 0) {
  const bag = { kind: 'pipingBag', owner: me, arm, aim, stream: null, alpha: 1 };
  bag.drawFront = now => {
    if (me.alpha <= 0) return;
    const h = handPoint(me, bag.arm), s = me.s;
    if (bag.stream) drawStream(bag, s, now);
    drawTurned(BAG, h.x, h.y, s, bag.aim(), null, now);
  };
  props.add(bag);
  return bag;
}

// The end of its nozzle on screen.
export function tipOf(bag) {
  const h = handPoint(bag.owner, bag.arm), a = bag.aim(), k = TIP * bag.owner.s;
  return { x: h.x + Math.cos(a) * k, y: h.y + Math.sin(a) * k };
}

// The aim from its hand at a point.
export const aimAt = (me, arm, at) => () => { const h = handPoint(me, arm), q = at(); return Math.atan2(q.y - h.y, q.x - h.x); };

// The line of icing from the nozzle as far as it has got, sagging a little, shaded underneath (so
// it shows on a light background too).
function drawStream(bag, s, now) {
  const from = tipOf(bag), to = bag.stream.to(), t = clamp(bag.stream.t, 0, 1);
  if (t <= 0) return;
  const n = Math.max(2, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / s)), cells = [];
  for (let k = 0; k <= n * t; k++) {
    const u = k / n, sag = Math.sin(Math.PI * u) * Math.min(3, n * 0.08);
    cells.push([Math.round((lerp(from.x, to.x, u) - from.x) / s), Math.round((lerp(from.y, to.y, u) + sag * s - from.y) / s), k]);
  }
  const px = [...cells.map(([c, r]) => [c, r + 1, ICING[2]]), ...cells.map(([c, r, k]) => [c, r, (k + Math.floor(now / 90)) % 5 ? ICING[0] : ICING[1]])];
  blit(px, from.x - s / 2, from.y - s / 2, s, now, null);
}

// A dollop of icing, its bottom middle at (0, 0): a swirl with a curl on top, shaded on its right
// and underneath.
const DOLLOP = ['...W...', '..WWw..', '.WWWWw.', 'WWWWWWw', 'WwWWWww', '.wwwww.'];
const DOLLOP_PX = DOLLOP.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 3, r - DOLLOP.length, ch === 'W' ? ICING[0] : ICING[2]]])));

// A dollop of icing standing at (x, y) (its bottom middle): it piles up from the bottom (size
// 0..1) and fades out (alpha). For a pest it buries; it goes when its owner's action ends.
export function dollopProp(owner, x, y) {
  const d = { kind: 'icingDollop', owner, x, y, size: 0, alpha: 1 };
  d.drawFront = now => {
    const rows = Math.round(d.size * DOLLOP.length);
    if (rows > 0) blit(DOLLOP_PX.filter(([, r]) => r >= -rows), d.x - owner.s / 2, d.y, owner.s, now, null);
  };
  props.add(d);
  return d;
}

// Little drops of icing flicked off at (x, y).
export function splatter(x, y, s, n = 6) {
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x, y, vx: rand(-9, 9) * s, vy: -rand(4, 12) * s, g: 60 * s, life: rand(300, 520), size: rand(0.4, 0.75), color: pick(ICING), fade: 1 });
  }
}
