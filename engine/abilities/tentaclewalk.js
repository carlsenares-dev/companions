// Walking on curling tentacles, an octopus's way: facing you, its tentacles swishing one way and the
// other under it in turn as it scuttles along (its looks "walk1" and "walk2", with the engine's
// shuffle), its round head bobbing a little. Its hops ("hop" in its moves) are its tentacles' too:
// up onto something higher a tentacle reaches up and pulls it up, down a good way it lets itself
// down on one (tentacleswing.js), and the rest are squishy little springs (tentacle.js).

import { tick } from '../core.js';
import { walkOn } from '../travel.js';
import { springTo } from './tentacle.js';
import { pullUp, lowerDown } from './tentacleswing.js';

export default {
  label: 'Walks on curling tentacles',
  async walk(ledge, toX, g, opts) {
    const me = g.me, p = me.pose;
    let done = false;
    const walk = walkOn(ledge, toX, g, { ...opts, style: 'walk' }).finally(() => { done = true; });
    walk.catch(() => {});
    try {
      while (!done) {
        await tick(g);
        if (!done) p.variant = p.legs === 'walkB' ? 'walk2' : p.legs === 'walkA' ? 'walk1' : null;
      }
    } finally { if (p.variant === 'walk1' || p.variant === 'walk2') p.variant = null; }
    return walk;
  },
  async hop(target, g, toScale) {
    const me = g.me, s = me.s, end = target();
    if (end && end.y < me.y - 8 * s) return pullUp(g, target, toScale);
    if (end && end.y > me.y + 16 * s) return lowerDown(g, target, toScale);
    return springTo(target, g, toScale);
  },
};
