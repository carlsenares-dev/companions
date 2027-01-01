import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { bubblePx } from './goo.js';
import { endsOf } from './endsof.js';

const film = ['#489DCA', '#9AE4F688', '#F3FFFF'];
const round = bubblePx(2, film), small = bubblePx(1, film);

function room(me) {
  const q = endsOf(me);
  return !!q && Math.min(me.x - q.x1, q.x2 - me.x) >= 15 * me.s && Math.min(me.y, q.base.geom()?.room ?? Infinity) >= 18 * me.s;
}

export default {
  label: 'Blows bubbles',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { pose: p, target, sink, veil } = me, { armL, armR, eyes } = p;
    const rest = me.design.body.arms.rest;
    let fold = 0, time = 0;
    const foam = { kind: 'bubbles', owner: me, drawFront(now) {
      for (let i = 0; i < 4; i++) {
        const t = (time - 1550 * i) / 3400;
        if (t <= 0 || t >= 1) continue;
        const side = i % 2 ? -1 : 1;
        const x = Math.round(side * 10 * easeInOut(Math.min(1, t * 2.4)));
        const y = Math.round(3 + 12 * t * t);
        const px = t < 0.19 || i === 2 ? small : round;
        const radius = px === small ? 1 : 2;
        // (It pops: for a moment four drops fly off where it was.)
        const far = radius + (t > 0.965 ? 1 : 0), drops = [[-far, -far], [far, -far], [-far, far], [far, far]];
        blit(t > 0.93 ? drops.map(([c, r]) => [c, r, film[0]]) : px, me.x + (x - 0.5) * me.s, me.y - (y + 0.5) * me.s, me.s, now, null);
      }
    } };
    const settle = k => {
      fold = k;
      p.armL = p.armR = lerp(rest, 0.35, k);
      // Keep the outer corners of the feet clipped at the ground.
      me.sink = Math.max(Number.EPSILON, Math.round(2 * k) / 12);
    };
    try {
      setShape(me, 'normal');
      // Fold the feet back behind the shell, each about its own hip.
      me.veil = rig => rig.layers.map(layer => {
        const leg = layer.limb;
        if (leg?.kind !== 'leg') return layer;
        const low = Math.acos((2.5 - 2 * fold) / leg.n);
        const turn = easeInOut(Math.max(0, 4 * fold - 3));
        return { limb: { ...leg, angle: Math.sign(leg.angle) * lerp(low, Math.PI, turn) } };
      });
      settle(0);
      await animate(1950, g, t => settle(easeInOut(t)));
      await wait(450, g);
      props.add(foam);
      await animate(8050, g, t => {
        time = 8050 * t;
        p.eyes = time < 800 ? 'down' : time < 6300 ? 'closed' : 'up';
      });
      await animate(1900, g, t => settle(1 - easeInOut(t)));
    } finally {
      props.delete(foam);
      Object.assign(me, { target, sink, veil });
      Object.assign(p, { armL, armR, eyes });
    }
  },
};
