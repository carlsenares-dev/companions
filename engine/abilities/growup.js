// Trying to be grown up. Axolotls never do: they stay babies, gills and all, their whole lives. Now and
// then this one gives it a go. It stretches up as tall as it can, and on go a bowler hat and a curly
// moustache, very serious. It holds it as long as it can, a wobble, a twitch... the moustache slides
// off, the hat pops into the air, and it giggles and blows a string of bubbles instead.

import { clockNow } from '../clock.js';
import { may, wait, animate, rand, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { bubble } from './swim.js';
import { headTop } from './ontop.js';

const HAT = sprite(['..HHHHH..', '.HHhHHHH.', '.HHhHHHH.', '.RRRRRRR.', 'HHHHHHHHH'].join('\n'), { H: '#3A3346', h: '#5C5370', R: '#C93A55' }, -4, -5);
const TACHE = sprite(['M.......M', 'MMMM.MMMM', '.MMMMMMM.'].join('\n'), { M: '#5A3A2E' }, -4, -1);

// The bowler settles on its head and it stands very straight to look both ways.
async function dressUp(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { target } = me, { eyes } = p, shape = { ...me.shape };
  setShape(me, 'normal');
  const hat = { kind: 'grownup', owner: me, alpha: 0, drawFront(now) {
    const top = headTop(me), s = me.s;
    const x = Math.round((top.x - me.x) / s - 0.5), y = Math.round((top.y - me.y) / s) + 1;
    blit(HAT, me.x + x * s, me.y + (y - Math.round(3 * (1 - hat.alpha))) * s, s, now, null);
  } };
  props.add(hat);
  try {
    p.eyes = 'up';
    await animate(1600, g, t => { hat.alpha = t; });
    setShape(me, 'tall');
    p.eyes = 'center'; await wait(1100, g);
    p.eyes = 'left'; await wait(1400, g);
    p.eyes = 'right'; await wait(1400, g);
    p.eyes = 'center'; await wait(900, g);
    setShape(me, 'normal');
    await animate(1600, g, t => { hat.alpha = 1 - t; });
  } finally {
    props.delete(hat);
    Object.assign(me, { target, shape });
    p.eyes = eyes;
  }
}

export default {
  label: 'Acts grown-up',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return dressUp(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(200, g);
    // On its head and under its nose, wherever those are as it stretches; let go, each falls its own way.
    const dress = { kind: 'grownup', owner: me, hat: 1, tache: 1, on: 0, fly: null, slip: 0, drawFront(now) {
      const top = headTop(me), nose = pointOf(me, me.design.body.nose), drop = (1 - dress.on) * 7 * s;
      const f = dress.fly;
      if (!f) blit(HAT, top.x - s / 2, top.y + s - drop, s, now, null);
      else if (f.t < 1) blit(HAT, f.x + f.t * 9 * s, f.y - 4 * 13 * s * f.t * (1 - f.t) + (me.y - f.y) * f.t * f.t, s, now, null);
      if (dress.slip < 1) blit(TACHE, nose.x - s / 2 + dress.slip * s, Math.min(nose.y + s + drop * 0.4 + dress.slip * dress.slip * 9 * s, me.y - 2 * s), s, now, null);
    } };
    try {
      props.add(dress);
      p.eyes = 'up';
      await animate(260, g, t => { dress.on = easeOut(t); });
      fx.star(me.x + 6 * s, headTop(me).y - 3 * s, 380);
      setShape(me, 'tall');
      p.eyes = 'center';
      await say(g, 'I am very grown up.', 1500);
      // Holding it... holding it...
      p.eyes = 'right'; await wait(420, g);
      p.eyes = 'left'; await wait(420, g);
      me.rotAround = 'feet';
      await animate(620, g, t => { me.rot = 0.035 * t * Math.sin(t * 34); });
      me.rot = 0;
      // The moustache slides, the hat pops off, and that was that.
      p.eyes = 'down';
      await animate(420, g, t => { dress.slip = t; });
      const top = headTop(me);
      dress.fly = { t: 0, x: top.x - s / 2, y: top.y };
      setShape(me, 'normal');
      pulse(me, 'squash');
      p.eyes = 'closed';
      const fall = animate(620, g, t => { dress.fly.t = t; });
      fall.catch(() => {});
      await say(g, 'Hihi!', 620);
      await fall;
    } finally { props.delete(dress); me.rot = 0; setShape(me, 'normal', 'front'); }
    // Bubbles are more fun.
    p.variant = 'open';
    for (const end = clockNow() + 700; clockNow() < end;) {
      const m = pointOf(me, me.design.body.mouths[0]);
      bubble(m.x + rand(-2, 2) * s, m.y, s, Math.random() < 0.5);
      await wait(110, g);
    }
    p.variant = null;
    p.eyes = 'center';
    await happyHop(g, 2);
  },
};
