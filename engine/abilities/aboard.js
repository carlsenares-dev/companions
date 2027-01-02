// Getting into something to ride in, and out of it again: the chariots, the sleigh.
import { hopTo } from '../travel.js';

// A hop into something to ride in (c; inside: true) or out of it. Its front is in front of whoever is in it (c.inside) and behind
// whoever isn't: that changes at the top of the hop, when they're over its rim.
export async function stepOver(g, c, inside, target, toScale) {
  const me = g.me;
  let high = 0;
  await hopTo(() => { if (me.jump < high) c.inside = inside; high = me.jump; return target(); }, g, toScale);
  c.inside = inside;
}
