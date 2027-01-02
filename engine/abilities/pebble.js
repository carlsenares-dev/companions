// The otter's favorite pebble, the smooth grey stone it keeps tucked under its arm (as sea otters
// do): a prop it holds in its paws, tosses and catches, throws, and knocks a shell open with. And a
// clam for it to crack. Not an ability itself.
//
// Where its paws are: "paws" ([col, row]) in its design's body, and in each look it holds things in
// ("paws" in a variant: lying on its back, its paws on its chest; [[col, row], [col, row]] for
// each paw on its own, apart).

import { env, lerp, animate, easeInOut } from '../core.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { ownPart } from './anybody.js';
import { drawTurned } from './weapons.js';

// A pebble, 4 wide, its middle at (0, 0): light on top, a shine, darker underneath.
const PEBBLE = [[-1, -1, '#CFCAC3'], [0, -1, '#E6E2DC'], [-2, 0, '#B3AEA7'], [-1, 0, '#A29D96'], [0, 0, '#A29D96'], [1, 0, '#8A857E'], [-1, 1, '#79746D'], [0, 1, '#6B6660']];
// A clam, 5 wide, its middle at (0, 0): shut, and opened up (its meat showing).
const CLAM = [[-1, -1, '#E9D5C2'], [0, -1, '#F2E2D2'], [1, -1, '#E9D5C2'], [-2, 0, '#C9A98E'], [-1, 0, '#E0C3A8'], [0, 0, '#C9A98E'], [1, 0, '#E0C3A8'], [2, 0, '#C9A98E'],
  [-2, 1, '#9C7B62'], [-1, 1, '#B08E73'], [0, 1, '#B08E73'], [1, 1, '#B08E73'], [2, 1, '#9C7B62']];
const OPEN = [[-3, -2, '#E9D5C2'], [-2, -1, '#C9A98E'], [2, -2, '#E9D5C2'], [1, -1, '#C9A98E'], [-1, 0, '#F2A0A0'], [0, 0, '#F7B9B0'], [1, 0, '#F2A0A0'],
  [-2, 1, '#9C7B62'], [-1, 1, '#B08E73'], [0, 1, '#B08E73'], [1, 1, '#B08E73'], [2, 1, '#9C7B62']];
export const SHELL_BITS = ['#E9D5C2', '#C9A98E', '#F2E2D2', '#9C7B62'];

// Its paws on screen: where the look it's in (or its body) says. A look with its paws apart lists
// both ([[col, row], [col, row]]): `which` (0 or 1) picks one, else it's between them.
export function pawsOf(me, which = null) {
  const body = me.design.body, v = me.pose.variant, side = me.view === 'side';
  const drawn = side ? body.side : body, at = ((v && drawn?.variants?.[v]?.paws) ?? ownPart(drawn, 'paws')) || [body.art[0].length / 2, body.art.length / 2];
  if (!Array.isArray(at[0])) return cellPoint(me, at);
  if (which !== null) return cellPoint(me, at[which]);
  const a = cellPoint(me, at[0]), b = cellPoint(me, at[1]);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

// A thing it has (the pebble, a clam) as a prop in front of it: at its paws (held: true), or at
// x, y (thrown, falling). look: 'pebble', 'clam' or 'open'.
export function thing(me, look = 'pebble', open = null) {
  const o = { kind: 'otterThing', owner: me, look, open, held: true, x: me.x, y: me.y, alpha: 1, lift: 0 };
  o.drawFront = now => {
    if (me.alpha <= 0 && o.held) return;
    const q = o.held ? pawsOf(me) : o;
    if (o.open) {
      const ctx = env.ctx, alpha = ctx.globalAlpha, x = q.x - me.s / 2, y = q.y - (o.lift + 0.5) * me.s;
      ctx.globalAlpha = alpha * (1 - o.open);
      blit(CLAM, x, y, me.s, now, null);
      ctx.globalAlpha = alpha * o.open;
      blit(OPEN, x, y, me.s, now, null);
      ctx.globalAlpha = alpha;
      return;
    }
    const art = o.look === 'pebble' ? PEBBLE : o.look === 'open' ? OPEN : CLAM;
    if (o.spin) {
      drawTurned(art, q.x, q.y - o.lift * me.s, me.s, o.spin, null, now);
    } else blit(art, q.x - me.s / 2, q.y - me.s / 2 - o.lift * me.s, me.s, now, null);
  };
  props.add(o);
  return o;
}

// It flies from a to b (screen points, or functions giving them live) in an arc `height` of its
// pixels high, over ms.
export async function arc(g, o, a, b, ms, height = 10, gentle = false) {
  const s = g.me.s, at = p => (typeof p === 'function' ? p() : p);
  const from = at(a);
  Object.assign(o, { held: false, x: from.x, y: from.y });       // (there at once, not for a frame where it was last)
  await animate(ms, g, t => {
    const p = at(a), q = at(b), u = gentle ? easeInOut(t) : t;
    o.x = lerp(p.x, q.x, u); o.y = lerp(p.y, q.y, u) - 4 * height * s * u * (1 - u);
  });
}

// A clack: little sparks off a pebble knocking on something.
export function clack(me, x, y) {
  fx.burst(x, y, me.s, ['#FFFFFF', '#E6E2DC', '#CFCAC3'], 4, 6, 20, 220);
}
