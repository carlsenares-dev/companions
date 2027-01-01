import { animate, clamp, easeInOut, env, lerp, wait } from '../core.js';
import { hatAbove, pointOf, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { capProp } from './usbparts.js';

export default {
  label: 'Polishes plug',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, eyes } = p;
    const { target, view, jump } = me, shape = { ...me.shape };
    let cap, polish, rise = 3, wipe = 0, crumb = 0, shine = 0, crumbRise = 0;
    const side = me.face < 0 ? -1 : 1;
    try {
      setShape(me, 'normal', 'front');
      await wait(650, g);
      const lifted = 16 + Math.min(5, hatAbove(me));
      cap = capProp(me);
      cap.up = false;
      cap.at = () => ({ x: Math.round(clamp(me.x, 5 * me.s, env.W - 5 * me.s)),
        y: Math.round(me.y + me.bob - rise * me.s) });
      p.variant = 'nocap';
      me.jump = jump + 3 * me.s;
      const body = (me.look.design || me.design).body;
      const plug = body.variants.nocap.art;
      const metal = (r, c) => plug[r]?.[c];

      polish = { owner: me, kind: 'plugPolish', drawFront(now) {
        const s = me.s, at = pointOf(me, [2, 3]);
        if (crumb > 0) {
          const ctx = env.ctx;
          ctx.save();
          ctx.globalAlpha *= crumb;
          blit([[1, -crumbRise, '@k'], [4, 1 - crumbRise, '@n']], at.x - s / 2, at.y - s / 2, s, now, me.look);
          ctx.restore();
        }
        if (shine <= 0) return;
        const ctx = env.ctx, col = 2 + Math.round(4 * wipe);
        const px = [3, 4, 5].flatMap(r => [col, col + side].filter(c => /^[Mgn]$/.test(metal(r, c))).map(c => [c - 2, r - 3, '#FFFFFF']));
        ctx.save();
        ctx.globalAlpha *= shine;
        blit(px, at.x - s / 2, at.y - s / 2, s, now, null);
        ctx.restore();
      } };
      props.add(polish);

      await animate(1950, g, t => {
        rise = Math.round(lerp(3, lifted, easeInOut(t)));
        me.jump = jump + Math.round(3 * (1 - easeInOut(t))) * me.s;
      });
      p.eyes = 'up';
      await animate(1000, g, t => { crumb = easeInOut(t); });
      await animate(2050, g, t => {
        crumbRise = Math.round((lifted - 12) * easeInOut(t));
        crumb = 1 - easeInOut(t);
      });
      await animate(2150, g, t => {
        wipe = easeInOut(t);
        rise = lifted - Math.round((lifted - 13) * Math.sin(Math.PI * t));
        shine = 0.4 * Math.sin(Math.PI * t);
      });
      p.eyes = eyes;
      await animate(1900, g, t => {
        rise = Math.round(lerp(lifted, 3, easeInOut(t)));
        me.jump = jump + Math.round(3 * easeInOut(t)) * me.s;
      });
      cap.shown = false;
      p.variant = variant;
      me.jump = jump;
      await wait(600, g);
    } finally {
      if (cap) props.delete(cap);
      if (polish) props.delete(polish);
      Object.assign(p, { variant, eyes });
      Object.assign(me, { shape, target, view, jump });
    }
  },
};
