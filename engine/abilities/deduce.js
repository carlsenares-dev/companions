// Sherlock Holmes looks at you, through his lens, with one very large eye. Then he knows it all.

import { wait, animate, pick, lerp, easeInOut, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import { bigLens, takeLens, putLens, larger, eyeOf } from './lens.js';

const SEEN = [saying('You have too many tabs open.'), saying('You said five minutes. An hour ago.'), saying('You put off the update again.'),
  saying('You meant to go to bed early.'), saying('There is a cup of cold tea beside you.'), saying('You were about to click on something else.')];

export default {
  label: 'Looks at you through his lens',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    let lens = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g); p.eyes = 'center'; await wait(350, g);
      // Up it goes, before one eye, and it wanders over to the other.
      let k = 0;
      const at = () => { const a = eyeOf(me, 1), b = eyeOf(me, -1), y = easeInOut(k); return { x: lerp(a.x, b.x, y), y: lerp(a.y, b.y, y) - 0.5 * s * Math.sin(Math.PI * y) }; };
      lens = bigLens(me, at);
      lens.show = larger(me, at, { grip: 'none' });
      p.armR = 1.9;
      await takeLens(g, lens, 320);
      await wait(700, g);
      p.eyes = 'closed'; await wait(140, g); p.eyes = 'center'; await wait(500, g);
      p.eyes = 'up'; await wait(450, g); p.eyes = 'down'; await wait(450, g); p.eyes = 'center';
      await animate(700, g, t => { k = t; });
      await wait(350, g);
      p.eyes = 'left'; await wait(380, g); p.eyes = 'right'; await wait(380, g); p.eyes = 'center';
      await wait(300, g);
      p.eyes = 'closed'; await wait(140, g); p.eyes = 'wide'; await wait(420, g);
      await putLens(g, lens); lens = null;
      p.eyes = 'center';
      p.variant = 'aha'; p.armR = 2.3; pulse(me, 'stretch');
      await wait(260, g);
      await say(g, pick(SEEN), 2000);
      p.variant = null; p.armR = 'side'; p.eyes = 'closed';
      await wait(500, g);
    } finally {
      if (lens) props.delete(lens);
      if (isCurrent(g)) Object.assign(p, { eyes: 'center', variant: null, armR: 'side', grip: null });
    }
  },
};
