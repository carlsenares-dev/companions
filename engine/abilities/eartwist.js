import { animate, wait } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { props } from '../stage.js';
import { onFeet, strike } from './catposes.js';
import { cellPoint } from './heads.js';
import { drawTurned } from './weapons.js';

const CENTERS = [6, 9];
const CURL = 'side.curl';

export default {
  label: 'Listens',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes, variant, legs, patch } = p, { target } = me;
    const body = (me.look.design || me.design).body, art = body.side.variants.curl.art;
    const cut = [[], [], []];
    const ears = CENTERS.map(c => art.slice(0, 3).flatMap((row, r) =>
      [-1, 0, 1].flatMap(dc => {
        const col = c + dc, ch = row[col];
        if (ch === '.') return [];
        cut[r][col] = '.';
        return [[dc, r - 2, '@' + ch, inkAt(body, CURL, col, r)]];
      })));
    const turns = [0, 0];
    const listening = { kind: 'eartwist', owner: me, draw(now) {
      for (const [i, c] of CENTERS.entries()) {
        const q = cellPoint(me, [c, 2]);
        const px = ears[i].map(([col, row, tag, ink]) => [col * me.face, row, tag, ink]);
        drawTurned(px, q.x, q.y, me.s, me.face * turns[i], me.look, now);
      }
    } };
    try {
      p.sit = false;
      setShape(me, 'side', 'side', me.face);
      await wait(850, g);
      if (!strike(me, 'curl')) return;
      p.patch = { col: 0, row: 0, rows: cut };
      props.add(listening);
      await wait(1150, g);
      for (const [i, angle] of [[0, -0.5], [1, 0.62], [0, -0.25]]) {
        await animate(i === 1 ? 1850 : 1550, g, t => { turns[i] = angle * Math.sin(Math.PI * t) ** 2; });
        await wait(400, g);
      }
      await wait(900, g);
      props.delete(listening);
      p.patch = patch;
      onFeet(me);
      await wait(650, g);
    } finally {
      props.delete(listening);
      Object.assign(p, { sit, eyes, variant, legs, patch });
      me.target = target;
      snapShape(me);
    }
  },
};
