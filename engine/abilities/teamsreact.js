// The three meeting reactions, one after another: thumbs up, a heart and a clap.
import { wait, animate, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { popIn } from './badge.js';
import { mark, THUMB, HEART, CLAP, above } from './teamsui.js';

export async function reaction(g, pixels, at = () => above(g.me, 5)) {
  const me = g.me;
  let rise = 0;
  const icon = mark(me, pixels, () => { const q = at(); return { x: q.x, y: q.y - rise * me.s }; });
  icon.k = 0;
  try {
    await animate(240, g, t => { icon.k = popIn(t); });
    await wait(620, g);
    await animate(520, g, t => { rise = 3 * easeOut(t); icon.k = 1 - t; });
  } finally { props.delete(icon); }
}

export default {
  label: 'Thumbs up',
  size: 'small',
  async idle(g) {
    const me = g.me;
    standHere(me); setShape(me, 'normal', 'front');
    try {
      for (const pixels of [THUMB, HEART, CLAP]) {
        me.pose.armL = me.pose.armR = pixels === CLAP ? 'hold' : 'up';
        me.pose.eyes = pixels === HEART ? 'closed' : 'up';
        await reaction(g, pixels); await wait(180, g);
      }
    } finally { Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center' }); }
  },
};
