// A nap in a flower bud (Persephone): a great flower comes up out of the ground in front of her
// and opens. She climbs in and sits down in it, and its petals close up around her, tucking her
// in, only her sleepy face peeking out over the top. It rocks gently as she sleeps, a petal
// drifting down now and then. Waking, the flower opens up again, she climbs out and stretches, and
// it sinks back into the ground.
//
// The flower is her blooms' (blossoms.js): pink in spring, the cold glow of the underworld in winter.

import { env, wait, animate, rand, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { bloomOf, petals, blitRaw } from './blossoms.js';

// The flower, its stem's foot at the bottom middle (column 7), open and closed round her. A: its
// petals, I: their light edges, V, v: its sepals and stem.
const OPEN = [
  'I.............I',
  'AI...........IA',
  '.AAI.......IAA.',
  '..AAAI.I.IAAA..',
  '...AAAAIAAAA...',
  '....vAAAAAv....',
  '.....vVVVv.....',
  '......vVv......',
  '.......V.......',
  '.......V.......',
];
const SHUT = [
  '.I...........I.',
  '.AI.........IA.',
  '.AAI.......IAA.',
  '.AAA.I...I.AAA.',
  '.AAAIAI.IAIAAA.',
  '..AAAAAIAAAAA..',
  '...AAAAAAAAA...',
  '....vAAAAAv....',
  '.....vVVVv.....',
  '......vVv......',
  '.......V.......',
  '.......V.......',
];
const SEAT = 4;          // how high she sits in it, her pixels over the ground
const cells = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 7, r - rows.length, ch]])));
const LOOKS = { open: cells(OPEN), shut: cells(SHUT) };

// The flower in front of her at (x, y), `look` open or shut, `up` (0..1) of it out of the ground.
function budProp(me, x, y) {
  const colors = bloomOf(me);
  const b = { kind: 'bud', redraw: 'still', owner: me, alpha: 1, x, y, up: 0, look: 'open', rock: 0, drawFront(now) {
    const ctx = env.ctx, s = me.s, px = LOOKS[b.look], h = b.look === 'open' ? OPEN.length : SHUT.length;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, b.y + 1e5); ctx.clip();          // it comes up out of the ground
    blitRaw(px.map(([c, r, ch]) => [c, r, colors[ch]]), b.x - s / 2, b.y + Math.round((1 - b.up) * h) * s + b.rock, s, now);
    ctx.restore();
  } };
  props.add(b);
  return b;
}

export default {
  label: 'Naps in a flower bud',
  sleep: {
    zeds: me => ({ x: me.x + 5 * me.s, y: me.y - me.jump - (me.shape.bh - 2) * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, s = me.s;
      me.rot = 0;
      setShape(me, 'normal', 'front');
      await wait(200, g);
      // Up comes a great flower, and it opens.
      const bud = budProp(me, me.x, me.y);
      me.napGear = { bud, next: 0 };
      p.eyes = 'down';
      await animate(700, g, t => { bud.up = easeOut(t); });
      petals(me, me.x, me.y - 8 * s, { n: 6, vy: -8, spread: 8 });
      await wait(250, g);
      // In she climbs, and sits down in it.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'center' });
      await animate(320, g, t => { me.jump = SEAT * s * easeOut(t) + Math.sin(Math.PI * t) * 3 * s; });
      Object.assign(p, { sit: true, legs: 'none', armL: 'side', armR: 'side' });
      me.jump = SEAT * s;
      snapShape(me);
      pulse(me, 'squash');
      await wait(300, g);
      // Its petals close up round her.
      bud.look = 'shut';
      petals(me, me.x, me.y - 12 * s, { n: 5, vy: -4, spread: 6, fall: 6 });
      p.eyes = 'closed';
      await wait(300, g);
    },
    // It rocks gently, and a petal drifts down now and then.
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      const s = me.s, rock = Math.round(Math.sin(now / 1400) * 0.6 * s);
      gear.bud.rock = rock;
      me.jump = SEAT * s - rock;
      if (now > gear.next) {
        gear.next = now + rand(1800, 3200);
        petals(me, me.x + rand(-8, 8) * s, me.y - rand(18, 24) * s, { n: 1, vy: 2, spread: 2, fall: 3, life: 1800 });
      }
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, bud = me.napGear?.bud;
      // It opens up, and out she climbs.
      if (bud) { bud.rock = 0; bud.look = 'open'; }
      petals(me, me.x, me.y - 10 * s, { n: 8, vy: -8, spread: 8 });
      await wait(300, g);
      Object.assign(p, { sit: false, legs: 'stand', armL: 'up', armR: 'up' });
      const j0 = me.jump;
      await animate(320, g, t => { me.jump = j0 * (1 - t) + Math.sin(Math.PI * t) * 3 * s; });
      me.jump = 0;
      pulse(me, 'squash');
      Object.assign(p, { armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      // The flower sinks back into the ground.
      if (bud) {
        await animate(600, g, t => { bud.up = 1 - easeInOut(t); });
        props.delete(bud);
      }
      me.napGear = null;
    },
  },
};
