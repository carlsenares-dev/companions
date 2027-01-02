// The Tin Woodman listens whether there is anything in his chest. He knocks on the plate, tilts his head and listens. Nothing. Once more.
// Nothing. So he looks away, and as soon as he does, it shines through the plate, slow and steady. He looks down: it's gone. That
// happens every time.

import { animate, easeInOut, isCurrent, wait } from '../core.js';
import { setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { GLOWS, axeProp, chest, glow, picksUp, putsDown, shoulder } from './tinparts.js';

const BEAT = 760;                                // one beat grows that long, and goes again as long

const grows = g => animate(BEAT, g, t => glow(g.me, GLOWS * easeInOut(t)));
const goes = g => animate(BEAT, g, t => glow(g.me, GLOWS * (1 - easeInOut(t))));

// Knock, knock: his fist on the plate, and a little sound that comes off it.
async function knocks(g, times) {
  const me = g.me, p = me.pose, s = me.s;
  p.armR = 'none';
  p.variant = 'lifted';
  await wait(260, g);
  for (let i = 0; i < times; i++) {
    p.variant = 'fist';
    const q = chest(me);
    for (const up of [-1, 0, 1]) fx.emit({ kind: 'square', x: q.x - 3 * s, y: q.y + up * s, vx: -7 * s, vy: up * 3 * s, life: 380, size: 0.6, color: '#7C93AD', fade: 0.9 });
    await wait(190, g);
    p.variant = 'lifted';
    await wait(210, g);
  }
}
// Head to one side, and quite still.
async function listens(g, ms) {
  const me = g.me, p = me.pose;
  p.eyes = 'closed';
  await animate(360, g, t => { p.nod = -easeInOut(t); });
  await wait(ms, g);
  p.eyes = 'down';
  await animate(360, g, t => { p.nod = -1 + easeInOut(t); });
  p.nod = 0;
}

export default {
  label: 'Heartbeat?',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const axe = axeProp(me), away = axe.side > 0 ? 'left' : 'right';
    try {
      await putsDown(g, axe);
      p.eyes = 'down';
      await knocks(g, 2);
      await listens(g, 1100);
      await knocks(g, 2);
      await listens(g, 900);
      // Nothing.
      p.variant = null; p.armR = 'side';
      p.eyes = 'center';
      await wait(460, g);
      // He looks away, and there it is.
      p.eyes = away;
      await wait(300, g);
      await grows(g);
      await goes(g);
      await grows(g);
      await animate(640, g, t => { glow(me, GLOWS * (1 - easeInOut(t))); if (t > 0.55) p.eyes = 'down'; });
      glow(me, 0);
      await wait(620, g);
      // Well. He shuts his eyes and rests, and it beats on.
      p.eyes = 'closed';
      await wait(240, g);
      await grows(g);
      await goes(g);
      glow(me, 0);
      p.eyes = 'center';
      await picksUp(g, axe);
    } finally {
      props.delete(axe);
      glow(me, 0);
      shoulder(me);
      p.variant = null; p.nod = 0;
      if (isCurrent(g)) p.eyes = 'center';
    }
  },
};
