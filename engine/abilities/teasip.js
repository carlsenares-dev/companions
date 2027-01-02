import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite, shift } from '../pixels.js';
import { EMPTY, drawTurned, itemPx } from './weapons.js';
import { THINGS } from './pooldip.js';
import { endsOf } from './endsof.js';

const pot = shift(THINGS.teapot, 0, 2);
const china = sprite('WWWWW..\nWGGGdGG\n.GGdd.G\n..ddGG.', {
  W: '#FFDF84', G: '#3FA79A', d: '#216E72',
}, -5, -2);
const tea = '#AE582B';

function room(me) {
  const q = endsOf(me);
  return !!q && me.x - q.x1 >= 12 * me.s && q.x2 - me.x >= 11 * me.s;
}

export default {
  label: 'Tea time',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { target, pose: p } = me, { armL, armR, grip, armsFront, eyes } = p;
    const watch = itemPx(me, 'watch');
    let placed = 0, tilt = 0, sip = 0, fill = 0, flow = 0;
    const time = { kind: 'watch', owner: me, drawFront(now) {
      const { x, y, s } = me, h = handPoint(me, 'R');
      const dx = Math.round(lerp((h.x - x) / s - 0.5, 5, placed));
      const dy = Math.round(lerp((h.y - y) / s - 0.5, -2, placed));
      blit(watch, x + dx * s, y + dy * s, s, now, me.look);
    } };
    const tray = { kind: 'tea', owner: me, alpha: 0, drawFront(now) {
      const { s } = me, h = handPoint(me, 'L'), cup = handPoint(me, 'R');
      const x = h.x - 2 * s, y = h.y - (1.5 + tilt / 0.72) * s;
      drawTurned(pot, x, y, s, tilt, null, now);
      const stream = [];
      for (let i = 0; i < Math.round(4 * flow); i++) stream.push([Math.min(i, 2), Math.max(0, i - 1), tea]);
      blit(stream, x + 3 * s, y + 2 * s, s, now, null);
      const px = china.concat(Array.from({ length: Math.round(fill * 3) }, (_, i) => [i - 4, -2, tea]));
      drawTurned(px, cup.x, cup.y, s, -sip * 0.15, null, now);
    } };
    const lift = (k, angle = 2.35) => {
      p.armL = angle * k;
      p.armR = -0.75 * k;
      tray.alpha = k;
    };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      await wait(400, g);
      p.grip = EMPTY;
      p.armsFront = true;
      props.add(time);
      await animate(950, g, t => { placed = easeInOut(t); });
      props.add(tray);
      await animate(1250, g, t => lift(easeInOut(t)));
      await animate(1000, g, t => { tilt = 0.72 * easeInOut(t); });
      await animate(1800, g, t => {
        flow = Math.min(1, t * 4, (1 - t) * 4);
        fill = easeInOut(t);
      });
      await animate(1200, g, t => {
        tilt = 0.72 * (1 - easeInOut(t));
        p.armL = 2.35 - 1.55 * easeInOut(t);
      });
      p.eyes = 'closed';
      await animate(2450, g, t => {
        sip = Math.sin(Math.PI * t) ** 2;
        p.armR = -0.75 - 1.8 * sip;
        if (t > 0.5) fill = sip;
      });
      p.eyes = 'right';
      await wait(600, g);
      await animate(1200, g, t => {
        lift(1 - easeInOut(t), 0.8);
      });
      await animate(950, g, t => { placed = 1 - easeInOut(t); });
      await animate(1300, g, t => { p.armR = 1.3 * Math.sin(Math.PI * t) ** 2; });
    } finally {
      props.delete(tray);
      props.delete(time);
      Object.assign(p, { armL, armR, grip, armsFront, eyes });
      me.target = target;
    }
  },
};
