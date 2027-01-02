import { animate, clamp, easeInOut, wait } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { layOver, takeOff } from '../look-over.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { SMOKE } from './hutparts.js';

const WINDOW = [
  null,
  { col: 3, row: 11, rows: ['QQqgqQQ'] },
  { col: 3, row: 10, rows: ['QQQQQQQ', 'QqgGgqQ'] },
  { col: 3, row: 9, rows: ['QQQQQQQ', 'QnnnnnQ', 'QqgGgqQ'] },
];

function openWindow(me, opening) {
  if (!opening) return null;
  const body = (me.look.design || me.design).body, row = 11;
  const rows = [...opening.rows], inks = rows.map(() => []);
  const sill = rows.length - 1;
  rows[sill] = [...rows[sill]].map((ch, i) => {
    if (ch !== 'g' && ch !== 'G') return ch;
    const col = opening.col + i, drawn = body.art[row][col];
    inks[sill][i] = inkAt(body, 'front', col, row);
    return drawn === me.design.body.art[row][col] ? ch : drawn;
  });
  return { ...opening, rows, inks };
}

export default {
  label: 'Soup steam',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, patch, variant } = p, { target } = me;
    let rise = 0, curl = 0;
    const quiet = { make(own, design) {
      const shown = own.design || design;
      return Object.assign(Object.create(own), { design: { ...shown, body: { ...shown.body, flicker: null, aura: null } } });
    } };
    const steam = { kind: 'soupsteam', owner: me, alpha: 0, drawFront(now) {
      const { x, y } = pointOf(me, [6, 10]), s = me.s, pixels = [];
      for (let r = 0; r < Math.round(rise); r++) {
        const up = Math.max(0, r - 2);
        const col = Math.round(up / 2 + Math.sin(up * 0.85 - curl) * Math.min(up / 2, 2));
        pixels.push([col, -r, '#9A8174'], [col + 1, -r, SMOKE[2]]);
      }
      blit(pixels, x - s, y - s / 2, s, now, null);
    } };
    try {
      p.sit = false;
      layOver(me, quiet);
      setShape(me, 'normal', 'front');
      p.variant = null;
      p.eyes = 'center';
      await wait(600, g);
      const windows = WINDOW.map(opening => openWindow(me, opening));
      await animate(1650, g, t => { p.patch = windows[Math.round(t * 3)] || patch; });
      props.add(steam);
      await animate(5800, g, t => {
        rise = 9 * clamp(t * 4, 0, 1);
        curl = t * Math.PI * 2;
        steam.alpha = 0.93 * easeInOut(clamp(Math.min(t * 6, (1 - t) * 5), 0, 1));
      });
      await animate(1650, g, t => { p.patch = windows[Math.round((1 - t) * 3)] || patch; });
      await wait(500, g);
    } finally {
      props.delete(steam);
      takeOff(me, quiet);
      Object.assign(p, { sit, eyes, patch, variant });
      me.target = target;
    }
  },
};
