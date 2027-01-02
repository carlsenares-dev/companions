// A hello from the original software agent. No invented eyes: gesture and nose do the acting.
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';

export default {
  label: 'Waves',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me); setShape(me, 'normal', 'front');
    await wait(220, g);
    const hello = say(g, 'Hello, World!', 2200);
    hello.catch(() => {});
    p.armsFront = true;
    try {
      for (let k = 0; k < 3; k++) {
        await animate(260, g, t => { p.armR = 2.25 + Math.sin(t * Math.PI * 2) * 0.4; });
      }
      p.armR = 2.25;
      await hello;
    } finally { p.armR = 'side'; p.armsFront = false; }
  }
};
