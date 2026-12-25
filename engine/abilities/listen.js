// Listening to music, like Spotify: it puts its headphones on and a song plays only it can hear:
// it nods along on every beat and sways, its sound waves swell with the music, little notes float
// up, and for a while it closes its eyes and is lost in it. It sleeps with them on too: a quiet
// song plays on, a note drifting up now and then among the z's.
//
// The design draws its looks: "phones" (headphones on) and "phonesBeat" (on, with its sound
// waves swelling on the beat). Without them it listens all the same, just without headphones.

import { wait, animate, rand, pick } from '../core.js';
import { setShape, applyRest } from '../companion.js';
import { FLOOR } from '../world.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';

const BEAT = 560;                                     // ms a beat (107 BPM)
const BEATS = 12;
const NOTE_COLORS = ['#1ED760', '#FFFFFF', '#B9F6CF'];

// A music note floating up from just above its head (size: how big its pixels are, times its own).
export function noteUp(me, color, size = 0.6) {
  const s = me.s, top = me.bbox ? me.bbox.t : me.y - 14 * s;
  const art = pick(NOTES).map(([c, r]) => [c, r, color]);
  fx.emit({ kind: 'sprite', art, x: me.x + rand(-6, 3) * s, y: top - 3 * s, vx: rand(-3, 3) * s, vy: -8 * s,
    life: 1500, scale: Math.max(1, Math.round(s * size)), wobble: true, redraw: 'drift' });
}

const has = (me, look) => !!me.design.body.variants?.[look];

// A hand up to its head, and the headphones are on (or off).
async function headphones(g, on) {
  const me = g.me, p = me.pose;
  if (!has(me, 'phones')) return;
  p.armR = 'up'; await wait(240, g);
  p.variant = on ? 'phones' : null;
  if (on) fx.star(me.x + 6 * me.s, (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 4 * me.s, 380);
  await wait(200, g);
  p.armR = 'side';
}

export default {
  label: 'Listens to music',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await headphones(g, true);
    await wait(300, g);
    const on = has(me, 'phones') ? 'phones' : null, beat = has(me, 'phonesBeat') ? 'phonesBeat' : on;
    me.rotAround = 'feet';
    try {
      let last = -1;
      await animate(BEAT * BEATS, g, t => {
        const k = t * BEATS, n = Math.min(BEATS - 1, Math.floor(k)), f = k - n;
        if (n !== last) {                                   // a new beat
          last = n;
          if (n % 2 === 0) noteUp(me, NOTE_COLORS[(n / 2) % NOTE_COLORS.length]);
          p.eyes = n >= 3 && n < 9 ? 'closed' : 'center';  // lost in the music for a while
        }
        p.variant = f < 0.3 ? beat : on;                     // its sound waves swell on the beat
        me.bob = f < 0.25 ? Math.max(1, Math.round(s * 0.6)) : 0;   // a nod on every beat
        me.rot = 0.06 * Math.sin(Math.PI * k / 2);          // and a sway, one way every two beats
      });
    } finally {
      me.rot = 0; me.bob = 0; p.eyes = 'center';
      if (on) p.variant = on;
    }
    await wait(300, g);
    await headphones(g, false);
    await wait(300, g);
  },
  sleep: {
    // On an edge it sits down to sleep; on the floor it stays on its feet (like the nightcap nap).
    async fallAsleep(g) {
      const me = g.me;
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      await headphones(g, true);
    },
    sleeping(me, now) {
      if (now < (me.nextLullaby || 0)) return;
      me.nextLullaby = now + rand(2600, 4200);
      noteUp(me, '#B9F6CF', 0.5);
    },
    zeds: me => ({ x: me.x + 6 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 3 * me.s }),
    async wakeUp(g) { await headphones(g, false); },
  },
};
