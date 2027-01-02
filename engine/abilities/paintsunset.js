import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { blendHex } from '../color.js';
import { groundLift, handPoint } from '../companion.js';
import { inkAt } from '../ink.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { brushProp } from './paintover.js';
import { designOf } from './weapons.js';

const SKY = sprite(`
...PPPPP...
.PPPPPPPPP.
.Poooooooo.
ooRRRRRRRoo
.VVVVVVVVV.
...DDDDD...
`, { P: '#B882A6', o: '#E79289', R: '#CF706B', V: '#786C9D', D: '#625478' }, -5, -6);
const SUN = [[0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [2, 1], [-1, 2], [0, 2], [1, 2], [2, 2]];

export default {
  label: 'Paints sunset',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, eyes, armL, armR } = p, { rot, jump } = me;
    const dir = me.x > env.W - 13 * me.s ? -1 : 1, arm = dir > 0 ? 'R' : 'L';
    const { body } = designOf(me);
    const brush = brushProp(me, arm, (x, y, now) => {
      const col = 11 + x, row = y + 6;
      return me.look.color('@' + body.art[row][col], col, row, now, inkAt(body, 'front', col, row));
    });
    brush.at = () => handPoint(me, arm);
    const tilt = amount => {
      me.rot = dir * amount;
      me.jump = Math.max(0, Math.ceil(groundLift(me, me.rot, { dressed: true, around: 'feet' }) * me.s));
    };
    let painted = 0, dusk = 0, show = 1;
    const sunset = { kind: 'sunset', owner: me, drawFront(now) {
      const s = me.s, x = me.x + dir * 4 * s, y = me.y - (me.shape.bh + me.shape.leg) * s;
      const edge = Math.floor(12 * painted);
      env.ctx.save();
      env.ctx.globalAlpha *= show;
      blit(SKY.filter(([c]) => dir * c + 6 <= edge).map(([c, r, color, ink]) => [
        c, r, blendHex(color, '#514E79', dusk * 0.55), ink,
      ]), x, y, s, now, null);
      const setting = Math.round(dusk * 2);
      const sun = blendHex(me.look.color('@Y', 2, 2, now), '#E58161', dusk);
      blit(SUN.filter(([c, r]) => dir * c + 6 <= edge && r + setting < 4)
        .map(([c, r]) => [c, r - 5 + setting, sun]), x, y, s, now, null);
      env.ctx.restore();
    } };
    try {
      await wait(650, g);
      p.variant = 'nobrush';
      p['arm' + arm] = 'up';
      p.eyes = 'up';
      brush.angle = -dir * 1.05;
      props.add(sunset);
      props.add(brush);
      await animate(3400, g, t => {
        painted = easeInOut(t);
        brush.angle = -dir * lerp(1.05, 0.1, painted) + dir * 0.08 * Math.sin(t * Math.PI * 6);
      });
      p['arm' + arm] = 'side';
      await animate(3750, g, t => {
        dusk = easeInOut(t);
        brush.angle = dir * 0.14;
        tilt(0.085 * Math.sin(Math.PI * t / 2));
      });
      await animate(1800, g, t => {
        show = 1 - easeInOut(t);
        tilt(0.085 * show);
      });
      props.delete(brush);
      p.variant = variant;
      await wait(700, g);
    } finally {
      props.delete(brush);
      props.delete(sunset);
      Object.assign(p, { variant, eyes, armL, armR });
      Object.assign(me, { rot, jump });
    }
  },
};
