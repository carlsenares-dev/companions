import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape, handPoint, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import { inkAt } from '../ink.js';
import { drawTurned } from './weapons.js';
import { WOOD } from './workshop.js';

const BARE = sprite('NS..\nNSSS\n.SNS', { N: '@N', S: '@S' }, -1, 0);
const CHIPS = sprite('.Tt..\n.ttTt\n.t..t', WOOD, -2, -3);

export default {
  label: 'Shoe break',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, dir = me.face || 1;
    const shape = { ...me.shape }, { target, view, face } = me;
    const { eyes, armR, grip, legHide, sit, variant } = p;
    const body = (me.look.design || me.design).body;
    const shoe = body.legs.sideArt.flatMap((row, r) =>
      [...row].flatMap((ch, c) => ch === '.' ? [] : [[c - 1, r, '@' + ch, inkAt(body, 'legSide', c, r)]]));
    const cuff = sprite('GG.\nggG\n..Y', { G: '@G', g: '@g', Y: '@Y' }, -1, -3);
    let out = 0, tip = 0, toes = 0, fallen = 0, sweep = 0;
    const prop = { kind: 'shoe', owner: me, drawFront(now) {
      if (p.legHide !== 1) return;
      const s = me.s;
      const foot = pointOf(me, [8, 11]), x = foot.x + dir * s, y = me.y - 2 * s;
      const hand = handPoint(me, 'R');
      const cx = lerp(x, hand.x + dir * s, out), cy = lerp(y + s / 2, hand.y, out);
      drawTurned(dir > 0 ? BARE : mirror(BARE), x, y - 3 * s, s, dir * (0.25 + toes), me.look, now);
      const boot = [...cuff.filter(([, r]) => r >= -Math.round(3 * out)), ...shoe];
      drawTurned(dir > 0 ? boot : mirror(boot), cx, cy, s, dir * tip, me.look, now);
      if (fallen > 0) {
        const px = CHIPS.filter(([, r]) => r >= -Math.ceil(3 * fallen));
        blit(dir > 0 ? px : mirror(px), me.x + dir * (5 - Math.round(sweep * 4)) * s, me.y, s, now, null);
      }
    } };
    props.add(prop);
    try {
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      p.grip = false;
      await animate(950, g, t => { p.armR = 0.45 * easeInOut(t); });
      p.legHide = 1;
      await animate(1550, g, t => { out = easeInOut(t); p.armR = lerp(0.45, 2, out); });
      await animate(1550, g, t => {
        tip = 2.8 * easeInOut(t);
        fallen = Math.max(0, (t - 0.45) / 0.55);
      });
      p.variant = 'cheer';
      await animate(4100, g, t => { toes = 0.5 * Math.sin(6 * Math.PI * t); });
      p.variant = variant;
      await animate(1050, g, t => {
        const k = easeInOut(t);
        tip = lerp(2.8, 0, k);
        sweep = k;
        fallen = 1 - k;
        p.armR = lerp(2, 0.55, k);
      });
      await animate(1450, g, t => {
        out = 1 - easeInOut(t);
        p.armR = 0.55 * out;
      });
      p.legHide = legHide;
      await wait(550, g);
    } finally {
      props.delete(prop);
      Object.assign(p, { eyes, armR, grip, legHide, sit, variant });
      Object.assign(me, { target, shape, view, face });
    }
  },
};
