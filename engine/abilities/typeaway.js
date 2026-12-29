// What it types, happens (Termi): "HOP 2", Enter, and it hops twice, very pleased with that. The same again.
// Only this time the zero sticks: HOP 2000000. It looks at that, and Enter was pressed already. So it hops,
// and the number counts down, one by one, faster and smaller and more and more tired, until it thinks of ^C.
// Then it lies flat on the ground for a while, and one arm still hops.

import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { commandLine, putAway } from './commandline.js';

const MANY = 2000000, HOPS = 17;                       // so many it's told to do, and so many it does
const command = n => `HOP ${n}`;                       // (a command: the same in every language)

async function hop(g, high, ms) {
  const me = g.me;
  await animate(ms, g, t => { me.jump = Math.round(4 * high * t * (1 - t)) * me.s; });
  me.jump = 0;
  pulse(me, 'squash');
}

export default {
  label: 'Too many hops',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const line = commandLine(me);
    try {
      p.eyes = 'up';
      await line.open(g);
      await line.type(g, command(2));
      await wait(260, g);
      await line.enter(g);
      p.eyes = 'center'; p.armL = p.armR = 'up';
      for (let k = 0; k < 2; k++) { await hop(g, 4, 300); await wait(90, g); }
      p.armL = p.armR = 'side'; p.eyes = 'closed';
      line.write('');
      await wait(480, g);

      // Again. One key sticks.
      p.eyes = 'up';
      await line.type(g, command(2), 110);
      p.armR = 'hold';
      for (let n = 20; n <= MANY; n *= 10) {
        line.write(command(n));
        if (n > 2000) p.eyes = 'wide';
        await wait(95, g);
      }
      await wait(620, g);
      await line.enter(g);
      await wait(260, g);
      let tired = false;
      for (let k = 1; k <= HOPS; k++) {
        const t = k / HOPS;
        p.armL = p.armR = t < 0.35 ? 'up' : t < 0.7 ? 'hold' : 'side';
        p.eyes = t < 0.35 ? 'wide' : t < 0.7 ? 'center' : k % 3 ? 'closed' : 'up';
        await hop(g, lerp(4, 1, clamp(t * 1.25, 0, 1)), lerp(270, 130, clamp(t * 1.6, 0, 1)));
        line.write(String(MANY - k));
        if (k % 3 === 0) fx.emit({ kind: 'square', x: me.x + (k % 2 ? 1 : -1) * 6 * me.s, y: me.y - 10 * me.s, vx: (k % 2 ? 1 : -1) * 7 * me.s, vy: -9 * me.s, g: 40 * me.s, life: 420, size: 0.8, color: '#8FD3FF' });
        if (t > 0.7 && !tired) { tired = true; p.breath = true; }
        await wait(t < 0.7 ? 20 : 60, g);
      }
      // That's how one gets out of it.
      p.eyes = 'up';
      await wait(350, g);
      p.armR = 'down';
      line.write(`${MANY - HOPS} ^C`);
      await wait(520, g);
      p.armR = 'side';
      line.write('');
      p.eyes = 'closed';
      await wait(200, g);
      // Flat on the ground.
      const flat = { bw: me.shapes.normal.bw + 3, bh: 4, leg: 0 };
      p.legs = 'none'; p.armL = p.armR = 'hold';
      await animate(260, g, t => {
        me.shape = { bw: Math.round(lerp(me.shapes.normal.bw, flat.bw, t * t)), bh: Math.round(lerp(me.shapes.normal.bh, flat.bh, t * t)), leg: 0 };
        me.target = { ...me.shape, view: 'front', face: me.face };
      });
      p.armL = p.armR = 'side';
      fx.puff(me.x, me.y, me.s);
      await wait(1100, g);
      for (const arm of ['up', 'side', 'up', 'side']) { p.armR = arm; await wait(260, g); }
      await wait(500, g);
      p.eyes = 'up'; p.legs = 'stand';
      setShape(me, 'normal', 'front');
      await wait(500, g);
      await line.close(g);
      await wait(250, g);
    } finally {
      putAway(g, line);
      if (isCurrent(g)) {
        me.jump = 0;
        Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', breath: false });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
