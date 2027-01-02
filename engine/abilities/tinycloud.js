import { env, animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { blendHex } from '../color.js';
import { inkAt } from '../ink.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';

const TUFT = sprite(['..LL...', '.LWWLL.', 'LWWWWWW', 'wWWWWWw', '.wwwww.'].join('\n'), { L: '@l', W: '@W', w: '@w' }, -3, -5);

export default {
  label: 'Tiny cloud',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { eyes, nod } = p;
    const face = me.x < 9 * me.s ? 1 : me.x > env.W - 9 * me.s ? -1 : me.face;
    let dx = -2, up = 10, round = 0;
    const cloud = { kind: 'woolTuft', owner: me, alpha: 0, draw(now) {
      const { s, look } = me, { body } = look.design || me.design;
      const shade = { color(tag, c, r, now, ink) {
        const color = look.color(tag, c, r, now, ink);
        return tag === '@w' && (!ink || ink === '.') ? blendHex(color, '#514762', 0.35) : color;
      } };
      const rows = Math.round(2 + round * 3);
      const wool = [];
      for (const [c, r, tag] of TUFT) {
        if (r < -rows) continue;
        // The tuft comes from the wool on its back.
        const col = c + 5, row = r + 7, ch = body.side.art[row][col];
        const source = ch === me.design.body.side.art[row][col] ? tag : '@' + ch;
        wool.push([c, r, source, inkAt(body, 'side', col, row)]);
      }
      blit(wool, me.x + Math.round(dx) * face * s,
        Math.max(5 * s, me.y - Math.round(up) * s), s, now, shade);
    } };
    props.add(cloud);
    try {
      setShape(me, 'side', 'side', face);
      await wait(600, g);
      if (!me.anchor) return;
      p.eyes = face > 0 ? 'left' : 'right';
      await animate(1600, g, t => {
        cloud.alpha = easeInOut(t);
        p.nod = -0.26 * Math.sin(Math.PI * t);
        round = t * 0.5;
        up = lerp(10, 12, t);
      });
      // One more roll of the tuft and it floats on its own.
      await animate(2700, g, t => {
        round = 0.5 + 0.5 * easeInOut(t);
        p.nod = -0.3 * Math.sin(Math.PI * t) ** 2;
        p.eyes = 'up';
        dx = -2 + Math.sin(2 * Math.PI * t);
        up = lerp(12, 14, easeInOut(t));
      });
      p.nod = 0;
      await animate(3900, g, t => {
        up = lerp(14, 21, t);
        dx = lerp(-2, 1, easeInOut(t));
        cloud.alpha = 1 - easeInOut(clamp((t - 0.5) * 2, 0, 1));
      });
      p.eyes = 'sleep';
      await wait(850, g);
    } finally {
      props.delete(cloud);
      Object.assign(p, { eyes, nod });
      me.target = target;
      snapShape(me);
    }
  },
};
