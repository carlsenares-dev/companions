import { animate, clamp, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { FILE } from '../game-art.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { art, edgeOf, insideProp, openUp, shut } from './folderparts.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

export default {
  label: 'Flying files',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    const sheet = [...FILE, ...[0, 1, 2].map(x => [x, 2, '#8294B2'])];
    const panel = art(['HHHHHHHHHHHH', 'FFFFFFFFFFFF', 'FWWWWWWWWWWF', 'TTTTTTTTTTTT', 'KKKKKKKKKKKK'],
      { H: '@H', F: '@F', T: '@T', K: '@K', W: '@W' }, 0);
    let papers, spread = 0, lift = 0, time = 0, caught = 0;
    const cover = { kind: 'cover', owner: me, draw(now) {
      if (!me.rig) return;
      const s = me.s, edge = edgeOf(me).y, w = Math.round(12 * spread);
      if (!w) return;
      const y = edge + (me.y + (me.rig.hatTop - 3) * s - edge) * spread;
      for (const d of [-1, 1]) {
        const hand = handPoint(me, d < 0 ? 'L' : 'R');
        const x = Math.round((hand.x - me.x) / s), r = Math.round((hand.y - y) / s);
        const px = panel.filter(([c]) => c < w).map(([c, j, color]) => [d * c, j, color]);
        if (d < 0 && w > 6) for (let k = 1; k < 6; k++) px.push([k - w, 0, '@T'], [k - w, 1, '@K']);
        drawTurned(px, me.x - d * s / 2, y, s, d * 0.21, me.look, now);
        blit(linePx(x, r, d * Math.min(w - 1, 8), -1, '@K'), me.x - s / 2, y - s / 2, s, now, me.look);
      }
    } };
    function unfold(t, open) {
      time = t;
      lift = spread = easeOut(open);
      if (!papers) {
        openUp(me, false);
        props.add(cover);
        papers = insideProp(me, put => {
          for (let i = 0; i < 3; i++) {
            const u = clamp((caught - i) / 2, 0, 1), a = time / 320 + 2 * i;
            const up = (19 + i * 3 + 2 * Math.sin(a)) * lift * (1 - u * u) - 3;
            put(sheet, (i - 1) * 9 * lift * (1 - u), up, Math.cos(a) * 0.42);
          }
        });
      }
      p.armL = p.armR = 2.5;
      p.eyes = 'up';
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 21, sway: [6, 1850],
      leave: g => animate(460, g, t => unfold(0, t)),
      frame({ t, open }) { if (open) unfold(t, open); },
      async lands(g) {
        if (!papers) return;
        const start = time;
        p.eyes = 'up';
        await animate(250, g, t => { spread = 1 - t; time = start + t * 250; });
        props.delete(cover);
        await animate(940, g, t => {
          time = start + 250 + t * 940;
          caught = 4 * t;
        });
        shut(me);
      },
      clean() { props.delete(cover); props.delete(papers); },
    });
  },
};
