// Drawing with its steam (Mocha): its wisps stop, and the steam gathers over the mug into a picture
// of how it feels: a heart, a note, a sun, or on a bad morning a little rain cloud with its rain. It
// looks up at it, pleased (or not), and the picture drifts up and comes apart.

import { env, wait, animate, clamp, lerp, hash, pick, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { brim, puffs, steamInks } from './mugparts.js';

const PICTURES = {
  heart: ['.ss...ss.', 'ssss.ssss', 'sssssssss', 'sssssssss', '.sssssss.', '..sssss..', '...sss...', '....s....'],
  note: ['...ssssss', '...ssssss', '...s....s', '...s....s', '...s....s', '.sss..sss', 'ssss.ssss', '.ss...ss.'],
  sun: ['....s....', '.s.....s.', '...sss...', '..sssss..', 's.sssss.s', '..sssss..', '...sss...', '.s.....s.', '....s....'],
  cloud: ['...sss...', '.sssssss.', 'sssssssss', 'sssssssss', '.........', '.r..r..r.', '..r..r..r', '.r..r..r.'],
};
const RAIN = '#7FB4D8';
const UP = 4;                      // the gap between the brim and the picture, its pixels

export default {
  label: 'Draws pictures with its steam',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const name = pick(Object.keys(PICTURES).filter(k => k !== me.lastPicture)), art = PICTURES[name], H = art.length, W = art[0].length;
    me.lastPicture = name;
    const cells = art.flatMap((row, r) => [...row].flatMap((k, c) => (k === '.' ? [] : [{ c, r, k, h: hash(c, r, 7) }])));
    // Each cell comes up off the coffee to its place, the top of the picture first.
    const picture = { kind: 'steamart', owner: me, up: 0, gone: 0, alpha: 1, drawFront(now) {
      const ctx = env.ctx, a = ctx.globalAlpha, at = brim(me), [thick] = steamInks(me), bob = Math.round(Math.sin(now / 420)) * (picture.up >= 1 ? 1 : 0);
      for (const { c, r, k, h } of cells) {
        if (h < picture.gone) continue;
        const t = easeInOut(clamp(picture.up * 1.9 - (r / H) * 0.6 - h * 0.3, 0, 1));
        if (t <= 0 || (k === 'r' && (picture.up < 1 || (Math.floor(now / 130) + c) % 3 === 0))) continue;
        const wave = Math.sin(now / 160 + r) * 1.5 * (1 - t), rise = picture.gone * 6 * h;
        const x = lerp(0, c - (W - 1) / 2, t) + wave, y = lerp(0, r - H - UP - rise, t) - bob;
        ctx.globalAlpha = a * (k === 'r' ? 0.9 : 0.85);
        ctx.fillStyle = k === 'r' ? RAIN : thick;
        ctx.fillRect(Math.round(at.x + x * s - s / 2), Math.round(at.y + y * s), s, s);
      }
      ctx.globalAlpha = a;
    } };
    try {
      p.variant = 'thin';
      await wait(350, g);
      p.variant = 'still';
      props.add(picture);
      p.eyes = 'up';
      await animate(1300, g, t => { picture.up = t; });
      picture.up = 1;
      await wait(700, g);
      p.eyes = name === 'cloud' ? 'up' : 'closed';
      if (name === 'cloud') p.variant = 'cold';
      await wait(1500, g);
      await animate(900, g, t => { picture.gone = t; });
      props.delete(picture);
      p.variant = 'still'; p.eyes = 'center';
      puffs(me, 3);
      await wait(350, g);
      p.variant = 'thin';
      await wait(300, g);
    } finally {
      props.delete(picture);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
