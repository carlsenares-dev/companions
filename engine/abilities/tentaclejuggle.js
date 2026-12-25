// Juggling, an octopus's way: with a tentacle held out on each side it juggles three little things
// from the sea (a pearl, a starfish and a pink shell), up over its head from one tentacle to the
// other and quickly back underneath, its eyes following them. Then, proudly, it catches them all
// and takes a bow; or now and then one comes down on its head, bonk, and it catches that last.

import { wait, animate, lerp, rand, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { tentacleProp, rootOf, reachOut, pullBack } from './tentacle.js';

// The three things, each with its bottom middle at (0, 0).
const THINGS = [
  sprite('.w.\nwWw\n.w.', { W: '#FFFFFF', w: '#E6E1F0' }, -1, -3),               // a pearl
  sprite('.Y.\nYyY\nY.Y', { Y: '#FFA94D', y: '#F07F2A' }, -1, -3),               // a starfish
  sprite('.P.\nPpP\nppp', { P: '#FFC2D2', p: '#EE92AC' }, -1, -3),               // a shell
];
const CYCLE = 1500;               // ms for one thing to go round once
const HIGH = 15;                  // how high they go over its head (its pixels)

// Where a tentacle holds up what it juggles, on side `dir`, dipping `dip` of its pixels as it catches.
const tipOf = (me, dir, dip = 0) => ({ x: me.x + dir * (me.shape.bw / 2 + 4) * me.s, y: me.y - (8 - dip) * me.s });

export default {
  label: 'Juggles with its tentacles',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const dips = { '-1': 0, 1: 0 };
    const tip = dir => tipOf(me, dir, dips[dir]);
    const arms = [-1, 1].map(dir => tentacleProp(me, { from: () => rootOf(me, dir), to: () => tip(dir), bend: dir * 0.3 }));
    // Each thing at a share u of its way round: up from the right over its head to the left (most of
    // the way), then quickly back underneath.
    const along = u => {
      const R = tip(1), L = tip(-1);
      if (u < 0.75) { const k = u / 0.75; return { x: lerp(R.x, L.x, k), y: lerp(R.y, L.y, k) - Math.sin(Math.PI * k) * HIGH * s }; }
      const k = (u - 0.75) / 0.25;
      return { x: lerp(L.x, R.x, k), y: lerp(L.y, R.y, k) - Math.sin(Math.PI * k) * 2 * s };
    };
    const things = THINGS.map((art, i) => ({ art, u: i / 3, x: 0, y: 0, show: true }));
    const juggled = { kind: 'juggled', owner: me, drawFront: now => { for (const o of things) if (o.show) blit(o.art, o.x - s / 2, o.y, s, now, null); } };
    try {
      await Promise.all(arms.map(a => reachOut(g, a, 260)));
      props.add(juggled);
      const bonk = Math.random() < 0.35, rounds = rand(2.5, 3.5);
      // Round and round, its eyes on the one at the top, each tentacle dipping as one lands on it.
      await animate(rounds * CYCLE, g, t => {
        const turns = t * rounds;
        for (const o of things) Object.assign(o, along((turns + o.u) % 1));
        const top = things.reduce((a, b) => (a.y < b.y ? a : b));
        p.eyes = top.x < me.x - 3 * s ? 'left' : top.x > me.x + 3 * s ? 'right' : 'up';
        for (const dir of [-1, 1]) dips[dir] = Math.max(0, ...things.map(o => {
          const u = (turns + o.u) % 1, at = dir < 0 ? 0.75 : 0;   // where it lands on that side
          const d = Math.min(Math.abs(u - at), 1 - Math.abs(u - at));
          return d < 0.06 ? (0.06 - d) / 0.06 * 1.5 : 0;
        }));
      });
      if (bonk) {
        // One comes down on its head: bonk! It blinks and catches it on a tentacle.
        const o = things[0], head = { x: me.x, y: me.y - (me.shape.bh + 1) * s }, x0 = o.x, y0 = o.y;
        for (const q of things.slice(1)) q.show = false;
        await animate(320, g, t => { o.x = lerp(x0, head.x, t); o.y = lerp(y0, head.y, t * t); });
        pulse(me, 'squash');
        fx.star(head.x - 3 * s, head.y - 2 * s, 420);
        fx.star(head.x + 3 * s, head.y - 3 * s, 420);
        p.eyes = 'closed';
        await animate(380, g, t => { o.y = head.y - 4 * s * Math.sin(Math.PI * t); o.x = lerp(head.x, tip(1).x, t); });
        await wait(300, g);
        p.eyes = 'center';
      } else {
        // All three caught, and a bow.
        for (const o of things) o.show = false;
        fx.star(tip(-1).x, tip(-1).y - 3 * s, 380);
        fx.star(tip(1).x, tip(1).y - 3 * s, 380);
        p.eyes = 'closed';
        for (let k = 0; k < 2; k++) { pulse(me, 'squash'); await wait(260, g); }
      }
      props.delete(juggled);
      await Promise.all(arms.map(a => pullBack(g, a, 220)));
      p.eyes = 'center';
      await happyHop(g, 1);
    } finally {
      props.delete(juggled);
      for (const a of arms) props.delete(a);
      me.rot = 0;
      p.eyes = 'center';
    }
  },
};
