// Nothing to do (Kratt), and that's the worst that can happen to it. It looks left, it looks right: no work.
// "Work?" Its spoon taps, its bucket rattles, it shakes harder and harder, and then it falls to pieces. The
// bucket looks round for the rest of it and calls it together, and up it gets: its broom on its head like
// hair, or upside down with its spoons in the air, or its head at arm's length on the rake. It takes a few
// steps like that. Something isn't right. It falls down once more, and this time it gets it right.
//
// (An empty hour of a kratt is dangerous in the old tales, too: it turns on whoever forgot about it. Ours
// only turns on itself.)

import { clockNow } from '../clock.js';
import { wait, animate, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { piecesOf, clatter, HOME, WRONG } from './toolpieces.js';

// It gets jittery: a rattle through all of it, from hardly any to `most` (its pixels), over ms; each() every frame.
export async function jitter(g, tools, ms, most, each = () => {}) {
  let next = 0;
  await animate(ms, g, t => {
    tools.shake = t * most;
    each();
    const now = clockNow();
    if (t > 0.45 && now > next) { next = now + 130; clatter(g.me, g.me.x, g.me.y, 2); }
  });
}
// Down it comes, lies there, and its lights come on again.
export async function collapse(g, tools) {
  tools.shake = 0;
  tools.eyes = 'wide';
  await tools.fall(g);
  tools.eyes = 'closed';
  await wait(650, g);
  for (const eyes of ['right', 'left', 'center']) { tools.eyes = eyes; await wait(300, g); }
}
export const wrongTurn = new WeakMap();         // companion -> which wrong order is next: one after the other, so none comes twice in a row

// Together again, only not quite, and then right.
export async function wrongThenRight(g, tools) {
  const me = g.me, s = me.s, turn = wrongTurn.get(me) ?? Math.floor(Math.random() * WRONG.length), how = WRONG[turn], onHead = turn === 1;
  wrongTurn.set(me, (turn + 1) % WRONG.length);
  await tools.build(g, how);
  tools.variant = 'grin';
  await wait(450, g);
  // It tries it out: a step this way, a step that way, wobbling.
  await animate(1500, g, t => {
    tools.dx = Math.round(Math.sin(t * Math.PI * 2) * 5);
    tools.hop = Math.abs(Math.sin(t * Math.PI * 8)) > 0.6 ? 1 : 0;
  });
  tools.dx = tools.hop = 0;
  // Hm.
  tools.variant = 'flat';
  for (const eyes of onHead ? ['down', 'up'] : ['up', 'down', 'right']) { tools.eyes = eyes; await wait(380, g); }
  tools.eyes = 'center'; tools.variant = 'oh';
  await wait(420, g);
  await tools.fall(g);
  tools.variant = null; tools.eyes = 'closed';
  await wait(420, g);
  tools.eyes = 'center';
  await tools.build(g, HOME, 110);
  fx.star(me.x + 7 * s, me.y - 18 * s, 420);
}

export default {
  label: 'Falls apart',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    let tools = null;
    try {
      setShape(me, 'normal', 'front');
      for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(480, g); }
      p.eyes = 'up'; p.variant = 'oh';
      await say(g, 'Work?', 1100);
      p.eyes = 'center'; p.variant = null;
      // Its spoon taps on the ground.
      for (let k = 0; k < 5; k++) { p.legs = k % 2 ? 'stand' : 'walkA'; await wait(130, g); }
      p.legs = 'stand';
      tools = piecesOf(me);
      tools.variant = 'flat';
      await jitter(g, tools, 1900, 1.6);
      tools.variant = 'oh';
      await collapse(g, tools);
      await wrongThenRight(g, tools);
      tools.done(); tools = null;
      p.variant = 'grin';
      await animate(260, g, t => { me.jump = 4 * 2.5 * me.s * t * (1 - t); });
      me.jump = 0;
      await wait(350, g);
    } finally {
      if (tools) tools.done();
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, eyes: 'center', legs: 'stand' }); }
    }
  },
};
