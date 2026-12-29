// Lunch, the sea otter way: a little pond wells up where it is (pond.js), it hops in and floats on
// its back, ducks under and bobs up again with a clam, lays it on its chest and knocks it with its
// pebble, clack, clack, clack, until it cracks open. It eats it up, happily, tosses the empty shell
// away and climbs out and shakes itself dry, and the pond drains away. With no room for a pond it
// does it all lying on its back where it is.

import { wait, animate, rand, lerp } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { splash } from './water.js';
import { cellPoint } from './heads.js';
import { pond, pondRoom, walkOver, rise, sink, waterLine, waterOf, shakeDry, LOOKS } from './pond.js';
import { floatIn, floatOut } from './backfloat.js';
import { thing, arc, clack, SHELL_BITS } from './pebble.js';

const R = 14;                         // its pond's size (its pixels either side of the middle)

// Its chest, lying on its back: where the clam goes ("paws" of its float look).
const chest = me => cellPoint(me, me.design.body.side?.variants?.float?.paws || [7, 4]);

export default {
  label: 'Opens shell',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (me.anchor?.rest !== 'stand') return;
    const face = me.view === 'side' ? me.face : Math.random() < 0.5 ? 1 : -1;
    const room = pondRoom(me, R);
    let prop = null, clam = null, peb = null;
    try {
      if (room && await walkOver(g, room.ledge, room.x)) {
        setShape(me, 'normal', 'front');
        snapShape(me);
        prop = pond(me, room.ledge, me.x, { r: R, look: 'pond' });
        await rise(g, prop);
      }
      const h = await floatIn(g, prop, face);
      await wait(500, g);
      // It ducks under, and bobs up again with a clam in its paws.
      if (prop) {
        await animate(300, g, t => { me.jump = lerp(h, 0, t); });
        await wait(500, g);
        clam = thing(me, 'clam');
        await animate(300, g, t => { me.jump = lerp(0, h, t); });
        splash(me, me.x, waterLine(prop), waterOf(prop), 0.6);
      } else {
        clam = thing(me, 'clam');
        fx.star(chest(me).x, chest(me).y - 3 * s, 400);
      }
      await wait(500, g);
      // On its chest, and the pebble comes out: clack, clack, clack, crack.
      clam.held = false;
      const onChest = () => { const q = chest(me); clam.x = q.x; clam.y = q.y; };
      onChest();
      peb = thing(me, 'pebble');
      for (let k = 0; k < 4; k++) {
        p.variant = 'floatup';
        await animate(260, g, () => onChest());
        p.variant = 'float';
        onChest();
        clack(me, clam.x, clam.y - s);
        if (k === 3) { clam.look = 'open'; fx.burst(clam.x, clam.y - s, s, SHELL_BITS, 8, 8, 40, 420); }
        await animate(220, g, () => onChest());
      }
      props.delete(peb); peb = null;                              // the pebble goes back under its arm
      // Lunch: it eats it up, happily.
      for (let k = 0; k < 3; k++) {
        p.variant = 'floatup';
        await animate(300, g, () => onChest());
        p.variant = 'float';
        fx.burst(clam.x, clam.y - 2 * s, s, ['#F7B9B0', '#F2A0A0'], 3, 4, 30, 260);
        await animate(300, g, () => onChest());
      }
      fx.heart(me.x, me.y - me.jump - 9 * s, s);
      await wait(500, g);
      // The empty shell, tossed away past its feet (into the water).
      const from = { x: clam.x, y: clam.y }, to = { x: me.x - me.face * rand(prop ? 8 : 14, prop ? 11 : 18) * s, y: prop ? waterLine(prop) : me.y };
      await arc(g, clam, from, to, 520, 10);
      if (prop) splash(me, clam.x, waterLine(prop), waterOf(prop), 0.4);
      else fx.burst(clam.x, clam.y, s, SHELL_BITS, 6, 6, 40, 360);
      props.delete(clam); clam = null;
      await wait(500, g);
      // Out it climbs, and shakes itself dry.
      await floatOut(g, prop);
      await shakeDry(g, prop ? waterOf(prop) : LOOKS.pond.water);
      if (prop) { await sink(g, prop); prop = null; }
    } finally {
      for (const o of [prop, clam, peb]) if (o) props.delete(o);
      p.variant = null;
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
