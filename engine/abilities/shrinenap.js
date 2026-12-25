// Keeping watch on his shrine (Anubis), as in Tutankhamun's tomb: he turns side-on, gold glimmers
// round him, and there he lies, the black jackal stretched out on top of a gilded chest, head up,
// ears tall, forepaws out in front. His eyes close; now and then the gold of the shrine catches the
// light. Waking, his ears prick up first, a glimmer, and he's on his feet again.
//
// The look is his side view's "shrine" drawing (catposes.js strikes it at its own size). shrineAt()
// is where a point of that drawing is on screen, for his other moves (templeguard.js).

import { wait, chance, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { strike, onFeet } from './catposes.js';
import { glints } from './gilded.js';
import * as fx from '../particles.js';

const LOOK = 'shrine';
export const EAR = [12, 1];     // the tip of his ear in that drawing (also templeguard.js)
const LID = 9;                  // the shrine's lid row

// Where [col, row] of his shrine drawing is on screen while he's lying on it.
export function shrineAt(me, [c, r]) {
  const art = me.design.body.side.variants[LOOK].art, s = me.s;
  return { x: me.x + me.face * (c + 0.5 - art[0].length / 2) * s, y: me.y - (art.length - r - 0.5) * s };
}

// Onto the shrine, facing `face`: a glimmer of gold, and he's lying on it. False if he can't.
export async function lieOnShrine(g, face) {
  const me = g.me, s = me.s;
  onFeet(me, face);
  await wait(220, g);
  fx.burst(me.x, me.y - 6 * s, s, ['#FFF1A0', '#FFD23F', '#F0CE68'], 12, 9, 0, 420);
  if (!strike(me, LOOK, face)) return false;
  pulse(me, 'sideSquash');
  const w = me.design.body.side.variants[LOOK].art[0].length;
  for (let k = 0; k < 3; k++) glints(shrineAt(me, [rand(1, w - 2), LID]).x, shrineAt(me, [0, LID]).y, s, 2, 1);
  return true;
}

// Up off the shrine: the ears prick up, a glimmer, and he stands.
export async function riseFromShrine(g) {
  const me = g.me, s = me.s, p = me.pose;
  p.eyes = 'center';
  const ear = shrineAt(me, EAR);
  glints(ear.x, ear.y, s, 3, 1);
  await wait(380, g);
  fx.burst(me.x, me.y - 6 * s, s, ['#FFF1A0', '#FFD23F', '#F0CE68'], 10, 9, 0, 380);
  onFeet(me, me.face);
  pulse(me, 'stretch');
}

const last = new WeakMap();       // when the gold last glinted, per sleeper

export default {
  label: 'Sleeps on his shrine',
  sleep: {
    zeds: me => (me.pose.variant === LOOK ? shrineAt(me, [14, 0]) : { x: me.x + me.face * 4 * me.s, y: me.y - 14 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, face = me.view === 'side' ? me.face : chance(0.5) ? 1 : -1;
      // A last look round...
      setShape(me, 'normal', 'front');
      p.eyes = face > 0 ? 'right' : 'left';
      await wait(420, g);
      p.eyes = face > 0 ? 'left' : 'right';
      await wait(420, g);
      // ...and he lies down on his shrine, keeping watch, until his eyes close.
      await lieOnShrine(g, face);
      p.eyes = 'center';
      await wait(900, g);
      p.eyes = 'closed';
      last.set(me, 0);
    },
    sleeping(me, now) {
      if (me.pose.variant !== LOOK || now - (last.get(me) || 0) < 2600 || Math.random() > 0.02) return;
      last.set(me, now);
      const w = me.design.body.side.variants[LOOK].art[0].length, q = shrineAt(me, [Math.floor(rand(1, w - 1)), LID]);
      glints(q.x, q.y, me.s, 1, 1);
    },
    async wakeUp(g) {
      const me = g.me;
      if (me.pose.variant === LOOK) await riseFromShrine(g);
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'center';
      await wait(150, g);
    },
  },
};
