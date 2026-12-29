// Singing notes of fire: side-on, it lifts its head and sings (its side look "sing", the beak open),
// and little notes made of flame float up from its beak, swaying, and burn out; a few bars of a
// song, and a long last note with its eyes closed.

import { wait, rand } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import * as fx from '../particles.js';
import { fireOf } from './fire.js';

// A note and two notes joined, as rows (top down), colored from a bright flame at the top to a
// deeper one at the bottom.
const NOTES = [
  ['.##', '.#.', '.#.', '##.', '##.'],
  ['####', '#..#', '#..#', '#.##', '#.##', '..##'],
];
// The song: how long each note is held (ms); the last one long.
const SONG = [260, 260, 420, 260, 260, 900];

// A note of fire rising from its beak at (x, y), drifting up and swaying, its flame colors flickering.
function note(me, fire, x, y, dir) {
  const rows = NOTES[Math.random() < 0.7 ? 0 : 1], scale = Math.max(1, Math.round(me.s * 0.6));
  const art = rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '#' ? [[c, r, fire[Math.min(4, 1 + Math.floor(r * 3 / rows.length))]]] : [])));
  fx.emit({ kind: 'sprite', art, x, y, vx: dir * rand(2, 5) * me.s, vy: -rand(6, 9) * me.s, life: rand(1100, 1500), scale, wobble: true });
}

export default {
  label: 'Fire song',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    const dir = me.view === 'side' ? me.face : Math.random() < 0.5 ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(300, g);
    try {
      for (const [i, ms] of SONG.entries()) {
        const last = i === SONG.length - 1;
        p.variant = 'sing';
        if (last) p.eyes = 'closed';
        me.bob = -Math.max(1, Math.round(me.s / 2));      // (it lifts with each note)
        const beak = me.design.body.side?.variants?.sing?.beak;   // (where its open beak is, in that look)
        const at = beak ? pointOf(me, beak) : { x: me.x + dir * 8 * me.s, y: me.y - 15 * me.s };
        note(me, fire, at.x, at.y, dir);
        await wait(Math.min(ms, 160), g);
        me.bob = 0;
        await wait(ms - Math.min(ms, 160), g);
        if (!last) { p.variant = null; await wait(90, g); }
      }
    } finally { p.variant = null; p.eyes = 'center'; me.bob = 0; }
    await wait(300, g);
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
