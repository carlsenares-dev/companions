// The little mine goes to bed under a tile, which it pulls up to its chin. The tile next door says 1, so that nobody steps on it in the
// night. The lamp on its head goes on for a moment now and then, very slowly. That's all: it's switched on, but asleep.

import { wait, animate, easeInOut } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { changesBy, setTo } from '../changes.js';
import { roomBeside } from './roombeside.js';
import { tileRow, lamp, TALL } from './tiles.js';

const EVERY = 3400, ON = 420;    // the lamp's pace (ms)
const shines = now => now % EVERY < ON;
// How far in it has breathed at a time (0..1), and how far up the tile over it is then.
const breathes = now => 0.5 + 0.5 * Math.sin(now / 1100);
const lifted = now => 0.58 + 0.12 * breathes(now);

export default {
  label: 'Sleeps under a tile, with its lamp on',
  sleep: {
    zeds: () => false,
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      if (me.anchor && me.anchor.rest !== 'stand') { me.anchor.rest = 'stand'; p.sit = false; }
      me.rot = 0; setShape(me, 'normal', 'front'); snapShape(me);
      Object.assign(p, { variant: null, eyes: 'center' });
      const base = me.anchor && baseOf(me.anchor), q = base?.geom(), room = q && !q.at && roomBeside(me, 9, { gap: 0, prefer: 1 });
      if (q && !q.at) {
        const side = room ? room.side : 1, row = tileRow(me, base, me.x, side, room ? 2 : 1, [0]);
        row.small = false; row.tiles[0].high = 0.62;
        me.napGear = { row, lean: room ? -side : 1 };
        changesBy(row, now => `${shines(now)}|${setTo(t => Math.round((1 - lifted(t)) * TALL * me.s), now)}`);
        if (room) {
          p.eyes = side > 0 ? 'right' : 'left'; row.rise(1); await wait(420, g);
          row.open(1); await wait(620, g);
        }
        p.eyes = 'down'; row.rise(0); await wait(420, g);
      }
      p.variant = 'asleep';
      for (const k of [1, 0.6]) { p.eyes = 'closed'; await wait(260 * k, g); p.eyes = 'center'; await wait(420 * k, g); }
      p.eyes = 'closed';
      me.rotAround = 'feet';
      const lean = me.napGear?.lean ?? 1;
      await animate(500, g, t => { me.rot = lean * 0.09 * easeInOut(t); });
    },
    sleeping(me, now) {
      const { row, lean = 1 } = me.napGear || {};
      me.rotAround = 'feet'; me.rot = lean * (0.09 + 0.012 * breathes(now));
      if (row) row.tiles[0].high = lifted(now);
      lamp(me, shines(now));
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, row = me.napGear?.row, r = me.rot;
      lamp(me, false); p.variant = null;
      await animate(260, g, t => { me.rot = r * (1 - t); });
      me.rot = 0; me.napGear = null;
      if (row) { const gone = () => props.delete(row); wait(row.drop(), g).then(gone, gone); }
      await wait(250, g);
    },
    cutShort(me) {
      if (me.napGear) props.delete(me.napGear.row);
      me.rot = 0; lamp(me, false); me.pose.variant = null;
    },
  },
};
