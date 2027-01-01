import { animate, wait, easeInOut, clamp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { mixHex } from '../color.js';
import { sprite, blit } from '../pixels.js';
import { diskPx } from './sunlight.js';
import { springOf } from './seasons.js';
import { bodyPoint } from './snooze.js';
import { drawTurned } from './weapons.js';

const sun = diskPx(2.2, ['#FFF4A2', '#FFDF55', '#FFB832', '#E98719', '#E98719']);
for (const x of [-3, 3]) for (const y of [-3, 3]) sun.push([x, y, '#F5AD2D']);
const petals = sprite(`
...AAA...
.AAIOIAA.
AOIIIIIOA
.AICCCIA.
..AICIA..
.AIAAAIA.
.AA...AA.
`, { A: '@A', I: '@I', O: '@O', C: '@C' }, -4, -4);

export default {
  label: 'Sun turn',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target, rot, rotAround, jump } = me;
    const { eyes, variant, patch, armL, armR } = p;
    const sky = { kind: 'sun', owner: me, alpha: 0, across: -1, drawFront(now) {
      const { x, s } = me;
      const top = Math.min(me.y - 14 * s, me.bbox?.t ?? me.y);
      blit(sun, x + Math.round(3 * sky.across) * s, top - (9 - Math.round(sky.across ** 2)) * s, s, now);
    } };
    const flower = { kind: 'bloom', owner: me, alpha: 0, open: 0, drawFront(now) {
      const hat = me.outfit.head !== 'none' || me.look.wear?.head;
      const q = bodyPoint(me, [5, hat && me.rig ? me.rig.seatTop - me.rig.top : 1]);
      const n = Math.round(2 * flower.open);
      const shown = petals.filter(([c, r]) => c >= -2 - n && c <= 2 + n && r >= -2 - n && r <= n);
      const spring = springOf(me);
      const shaded = shown.map(([c, r, tag]) => {
        const color = spring.color(tag, c, r, now);
        return [c, r, r >= 0 && tag === '@A' && color.startsWith('#') ? mixHex(color, 0.72) : color];
      });
      drawTurned(shaded, q.x, q.y, me.s, me.rot, null, now);
    } };
    const turn = (k, stripe) => {
      me.rot = 0.1 * k;
      me.jump = Math.ceil(4 * me.s * Math.abs(Math.sin(me.rot)));
      p.armR = Math.PI / 2 + 0.35 * k;
      p.armL = Math.PI / 2 - 0.35 * k;
      // The bright stripe on the clay travels round with the pot.
      const rows = me.design.body.art.slice(10).map(row => [...row]);
      for (const row of rows) {
        const c = row.indexOf('U');
        if (c < 0) continue;
        row[c] = 'T';
        row[c + Math.round(6 * stripe)] = 'U';
      }
      p.patch = { col: 0, row: 10, rows };
    };
    props.add(sky);
    props.add(flower);
    try {
      setShape(me, 'normal');
      me.rotAround = 'feet';
      p.eyes = 'up';
      await animate(1650, g, t => {
        sky.alpha = easeInOut(t);
        turn(-sky.alpha, 0);
      });
      await animate(6800, g, t => {
        sky.across = 2 * easeInOut(t) - 1;
        turn(sky.across, easeInOut(t));
        flower.open = easeInOut(clamp(t * 2, 0, 1));
        flower.alpha = Math.min(1, 2 * flower.open);
        if (t > 0.45) p.variant = 'bliss';
      });
      await wait(800, g);
      await animate(2500, g, t => {
        sky.alpha = 1 - easeInOut(t);
        flower.open = flower.alpha = sky.alpha;
        turn(sky.alpha, sky.alpha);
      });
    } finally {
      props.delete(sky);
      props.delete(flower);
      Object.assign(me, { target, rot, rotAround, jump });
      Object.assign(p, { eyes, variant, patch, armL, armR });
    }
  },
};
