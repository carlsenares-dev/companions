// The Mouse King wants a moustache too. It tickles.
import { may, wait, animate, easeInOut, lerp, isCurrent } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';

const KING = sprite(`
.....g.....
...g.g.g...
.aa.ggg.aa.
appaaaaappa
appaawaappa
..akaaaka..
..aawpwaa..
...awwwa...
....aaa....
...p...p...`, { a: '#858199', p: '#FF9A99', k: '#201D32', g: '#FFB51E', w: '#FFF4E3' }, -5, -10);
const WHISKERS = sprite('K.KKKKKKK.K\n.KK.....KK.', { K: '@K' }, -5, 0);
const BARE = { col: 0, row: 9, rows: ['WFFFFFFFFFW', '.FFWWPWWFF.'] };

export default {
  label: 'Mouse King',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const room = roomBeside(me, 12, { gap: 4 });
    if (!room || !may(g, 'medium')) {
      // Only a rustle. He makes quite sure it's still there.
      for (const eyes of ['left', 'right', 'down']) { p.eyes = eyes; await wait(340, g); }
      p.armsFront = true;
      await animate(200, g, t => { p.armR = 3.45 * easeInOut(t); });
      await wait(520, g);
      await animate(240, g, t => { p.armR = 3.45 * (1 - easeInOut(t)); });
      p.armsFront = false; p.armR = 'side'; p.eyes = 'center';
      return;
    }
    const away = (room.x - me.x) / s, look = away > 0 ? 'right' : 'left';
    let x = away, y = 0, loose = false, dx = 0, dy = 0;
    const king = { kind: 'mouseking', owner: me, alpha: 0 };
    king.drawFront = now => {
      const draw = (art, u, v) => blit(art, me.x + u * s, me.y + v * s, s, now, me.look);
      draw(KING, x, y);
      if (loose) draw(WHISKERS, x + dx, y - 3 + dy);
    };
    props.add(king);
    try {
      p.eyes = 'closed';
      await wait(420, g);
      await animate(480, g, t => { king.alpha = Math.min(1, t * 3); y = -3 * Math.sin(Math.PI * t); });
      await wait(540, g);
      // A flying snatch. The ends curl up under the king's nose.
      await animate(480, g, t => { x = away * (1 - t); y = -7 * t - 8 * 4 * t * (1 - t); });
      p.patch = BARE; loose = true;
      await animate(520, g, t => { x = away * t; y = -7 * (1 - t) - 6 * 4 * t * (1 - t); });
      p.eyes = 'down';
      await wait(560, g);
      p.eyes = look;
      await wait(740, g);
      // It twitches. Once. Twice. A sneeze throws it clean over his eyes.
      for (const n of [1, 2]) {
        await animate(280, g, t => { dx = n * Math.sin(4 * Math.PI * t); y = -n * Math.sin(Math.PI * t); });
        await wait(300, g);
      }
      p.eyes = 'wide';
      fx.burst(me.x + away * s, me.y - 3 * s, s, ['#B4DBE8', '#FFF7C6'], 8, 14, 14, 460);
      await animate(620, g, t => {
        y = -4 * 4 * t * (1 - t);
        dx = -away * t;
        dy = -10 * t - 10 * 4 * t * (1 - t);
      });
      p.eyes = 'closed';
      await wait(640, g);
      await animate(360, g, t => { dy = lerp(-10, -7, t * t); });
      p.patch = null; loose = false;
      p.eyes = look;
      await wait(460, g);
      await animate(160, g, t => { p.armR = p.armL = 1.5 * easeInOut(t); });
      await animate(560, g, t => { y = -5 * Math.abs(Math.sin(2 * Math.PI * t)); king.alpha = Math.min(1, (1 - t) * 2); });
      await animate(320, g, t => { p.armR = p.armL = 1.5 * (1 - easeInOut(t)); });
      p.eyes = 'down';
      await wait(460, g);
    } finally {
      props.delete(king);
      p.patch = null;
      if (isCurrent(g)) Object.assign(p, { eyes: 'center', armR: 'side', armL: 'side' });
    }
  },
};
