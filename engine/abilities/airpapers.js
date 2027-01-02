import { animate, easeInOut, wait } from '../core.js';
import { FILE } from '../game-art.js';
import { props } from '../stage.js';
import { insideProp, openUp, shut } from './folderparts.js';

const sheet = [
  ...[-2, -1, 0, 1, 2].map(r => [3, r, '#8995AE']),
  ...[0, 1, 2].map(c => [c, 2, '#8995AE']),
  ...FILE,
];

export default {
  label: 'Airs papers',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { variant, eyes } = p;
    let rise = 0, wave = 0;
    const papers = insideProp(me, put => {
      for (const [i, dx] of [[0, -4], [2, 1], [1, -2]]) {
        const lift = Math.round(rise * (i === 1 ? 8 : 6) - 4 + wave * (i - 1));
        put(sheet, dx, lift);
      }
    });
    try {
      await wait(800, g);
      openUp(me, false);
      p.eyes = 'up';
      await animate(1950, g, t => { rise = easeInOut(t); });
      await animate(4650, g, t => { wave = 1.8 * Math.sin(t * Math.PI * 2); });
      p.eyes = 'closed';
      await animate(1950, g, t => { rise = 1 - easeInOut(t); });
      shut(me, false);
      await wait(850, g);
    } finally {
      props.delete(papers);
      Object.assign(p, { variant, eyes });
    }
  },
};
