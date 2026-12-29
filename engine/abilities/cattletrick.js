// Apollo's cattle walked backwards to hide their tracks. Two horned, red-and-white cows face
// one way and back the other, with Hermes; then he sweeps their cleft hoofprints away.
import { may, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite, mirror } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { roomFor } from './hermesparts.js';
import { shove, drawTurned } from './weapons.js';
import { turnTo } from './jump.js';

const COW = sprite(`
.............H..H..
.............hWWh..
............bWWWWb.
.W.WWRRWWWWWWWWWEW.
.WWWRRRWWWWRWWWWPPP
.W.WRRWWWWRRWWWWPpP
.wwWWWWWWWWRwwWWPPP
...wwwwwwwwwwwww...
`, { W: '#FFFDF4', w: '#D7D0BD', R: '#A9533C', b: '#864632', H: '#E4C58B', h: '#B69C71', P: '#E4B2A0', p: '#B8796C', E: '#49382D' }, -9, -11);
const COW_LEFT = mirror(COW);
const LEG = [[0, 0, '#F4EEDD'], [0, 1, '#F4EEDD'], [0, 2, '#D7D0BD'], [0, 3, '#786455']];
const FAR_LEG = LEG.map(([c, r, col]) => [c, r, col === '#F4EEDD' ? '#C1B9A7' : col]);

export default {
  label: 'Hides tracks',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    const room = may(g, 'big') && await roomFor(g, 48);
    if (!room) { await say(g, 'Who, me?', 900); return; }
    const s = me.s;
    const dir = room.side, base = baseOf(me.anchor), q0 = base.geom(), start = me.x - q0.x1, cowStart = room.dx, marks = [];
    const cow = { kind: 'apollosCow', owner: me, alpha: 0, dx: cowStart, step: 0, draw(now) {
      const q = base.geom(); if (!q) return;
      for (const m of marks) {
        // Cleft hoofprints point the wrong way, disappearing when he brushes them away.
        const x = q.x1 + m, col = '#AE9272';
        blit([[0, -1, col], [2 * dir, -1, col], [dir, 0, col]], x, q.y, Math.max(1, Math.round(s * 0.5)), now, null);
      }
      for (let i = 0; i < 2; i++) {
        const x = q.x1 + cow.dx + dir * (i * 22 - 14) * s, y = q.y, step = cow.step + i * Math.PI;
        for (const far of [true, false]) for (let leg = 0; leg < 2; leg++) {
          const dx = leg ? 3 : -5, angle = Math.sin(step + leg * Math.PI + (far ? Math.PI : 0)) * 0.35;
          drawTurned(far ? FAR_LEG : LEG, x - dir * (dx + (far ? 1 : 0)) * s, y - 3.5 * s, s, angle, null, now);
        }
        blit(dir > 0 ? COW_LEFT : COW, x, y, s, now, null);
      }
    } };
    props.add(cow);
    try {
      await animate(250, g, t => { cow.alpha = t; });
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left'; p.legs = 'walk';
      await wait(220, g);
      // Both travel backwards, with rigid swinging legs.
      turnTo(me, -dir);
      const x0 = me.x;
      await shove(g, x0 + dir * 8 * s, 1300, t => t, t => {
        p.stride = -t * Math.PI * 6;
        cow.dx = cowStart + dir * t * 6 * s; cow.step = -t * Math.PI * 6;
        if (marks.length < Math.floor(t * 6) * 2) {
          for (let i = 0; i < 2; i++) marks.push(cow.dx + dir * (i * 22 - 24) * s);
        }
      });
      p.legs = 'stand';
      await say(g, 'No tracks. No trouble.', 1100);
      p.armL = 'hold';
      await animate(500, g, t => {
        p.armL = 1.1 + Math.sin(t * Math.PI * 2) * 0.35;
        while (marks.length > Math.ceil((1 - t) * 12)) {
          const m = marks.shift(), q = base.geom();
          if (q) fx.burst(q.x1 + m, q.y, s, ['#E9DECA', '#D9C5A5'], 3, 4, 0, 240);
        }
      });
      marks.length = 0;
      setShape(me, 'normal', 'front'); p.eyes = 'closed';
      await animate(300, g, t => { cow.alpha = 1 - t; });
      const q = base.geom();
      if (q && me.anchor) await shove(g, q.x1 + start, 550, t => t, t => { p.legs = 'walk'; p.stride = t * Math.PI * 3; });
    } finally {
      props.delete(cow);
      Object.assign(p, { armL: 'side', legs: 'stand', stride: 0, eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  },
};
