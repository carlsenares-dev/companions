// He sends the kernel in a high arc to a friend. With nobody there he has to catch it himself.
import { wait, animate, lerp, isCurrent } from '../core.js';
import { standHere, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { mouthOf } from './anybody.js';
import { withFriend } from './monaparts.js';
import { sameSurface } from './company.js';
import { jaw, walnut, load } from './woodenjaw.js';

export async function shareWalnut([g, guest]) {
  const me = g.me, p = me.pose, friend = guest?.me, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  const dir = friend ? Math.sign(friend.x - me.x) || 1 : me.face || 1;
  if (friend) {
    standHere(friend);
    setShape(friend, 'normal', 'front');
    friend.pose.eyes = dir > 0 ? 'left' : 'right';
  }
  setShape(me, 'side', 'side', dir);
  await wait(340, g);
  const nut = walnut(me);
  try {
    await load(g, nut);
    await wait(260, g);
    p.eyes = 'up';
    if (friend) friend.pose.eyes = 'up';
    await animate(1280, g, t => {
      const up = 4 * t * (1 - t);
      const q = friend && sameSurface(me, friend) && mouthOf(friend);
      nut.x = q ? lerp(4, dir * (q.x - me.x) / s, t) : 4 + 7 * Math.sin(Math.PI * t);
      nut.y = lerp(-8, q ? (q.y - me.y) / s : -6, t) - 19 * up;
      if (!q) jaw(me, Math.max(0, t * 3 - 2));
      if (t > 0.6) p.eyes = q ? (dir > 0 ? 'right' : 'left') : 'up';
    });
    props.delete(nut);
    jaw(me, 0);
    const eater = friend && sameSurface(me, friend) ? friend : me;
    eater.pose.eyes = 'closed';
    for (let i = 0; i < 2; i++) { pulse(eater, 'squash'); await wait(270, g); }
    fx.heart(eater.x, eater.y - (eater.shape.bh + eater.shape.leg + 2) * eater.s, eater.s);
    await wait(540, g);
    if (friend) friend.pose.eyes = 'center';
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(300, g);
    p.armsFront = true;
    await animate(160, g, t => { p.armR = 2.85 * t; });
    await wait(480, g);
    await animate(220, g, t => { p.armR = 2.85 * (1 - t); });
  } finally {
    props.delete(nut);
    jaw(me, 0);
    if (isCurrent(g)) { Object.assign(p, { armR: 'side', armsFront: false, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (guest && isCurrent(guest)) friend.pose.eyes = 'center';
  }
}

export default {
  label: 'Cracks a nut',
  size: ['small', 'medium'],
  idle: g => withFriend(g, shareWalnut),
};
