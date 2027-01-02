import { animate, easeInOut, env, wait } from '../core.js';
import { props } from '../stage.js';
import { isHeaderInk } from './packetparts.js';
import { squish } from './bounce.js';

export default {
  label: 'Untapes',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes } = p, { veil, shape, target } = me;
    let peel = 0, breath = 0, opacity = 0;
    try {
      me.veil = (rig, now) => {
        if (!peel) return veil?.(rig, now);
        const dir = me.view === 'side' && me.face < 0 ? -1 : 1;
        const edge = dir < 0 ? -rig.L0 - 1 : rig.L0;
        const width = rig.R0 - rig.L0 + 1, seam = rig.top + 3;
        const lift = c => Math.round(peel * Math.max(0, ((c - edge) * dir - 3) / (width - 4)));
        return (veil?.(rig, now) ?? rig.layers).map(layer => {
          if (!layer.px?.some(([, r, tag]) => r === seam && isHeaderInk(tag))) return layer;
          const inside = [];
          const px = layer.px.map(cell => {
            const [c, r, tag, ink] = cell, up = lift(c);
            if (!up || r < rig.top || r > seam || !isHeaderInk(tag)) return cell;
            if (r === seam) for (let k = 0; k < up; k++) inside.push([c, r - k, k ? '@m' : '@d']);
            return [c, r - up, tag, ink];
          });
          return { ...layer, px: [...inside, ...px] };
        });
      };
      await wait(650, g);
      p.eyes = 'up';
      await animate(2100, g, t => { peel = 3.8 * easeInOut(t); });

      const air = { kind: 'packetBreath', owner: me, drawFront() {
        if (!opacity || !me.rig) return;
        const { s, rig } = me, ctx = env.ctx;
        const dir = me.view === 'side' && me.face < 0 ? -1 : 1;
        const x = Math.round(me.x) + dir * (Math.floor(me.shape.bw / 2) - 2) * s;
        const y = Math.round(me.y + me.bob - me.jump) + (rig.top + 2 - breath) * s;
        ctx.save();
        ctx.globalAlpha *= opacity;
        ctx.fillStyle = '#637F8D';
        ctx.fillRect(x - s, y, (breath ? 3 : 2) * s, 2 * s);
        ctx.fillStyle = '#CAE4E3';
        ctx.fillRect(x - s, y, (breath ? 3 : 2) * s, s);
        ctx.restore();
      } };
      props.add(air);
      try {
        await animate(3900, g, t => {
          breath = Math.round(3 * easeInOut(t));
          opacity = 0.75 * Math.sin(Math.PI * t);
          if (t >= 0.55 && me.shape === shape) squish(me, 1);
        });
      } finally {
        props.delete(air);
      }
      await wait(850, g);
      await animate(2400, g, t => { peel = 3.8 * (1 - easeInOut(t)); });
      Object.assign(me, { shape, target });
      await wait(650, g);
    } finally {
      p.eyes = eyes;
      Object.assign(me, { veil, shape, target });
    }
  },
};
