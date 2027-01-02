// Mending a shoe, the leprechaun being the fairies' shoemaker: he plants his shillelagh in the ground,
// a little cobbler's last pops up in front of him with a tiny buckled shoe on it, and he taps away at
// it with his little hammer (the design's "hammer" item), sparks off every tack; turns it round and
// taps the other side; then holds it up, a glint on its buckle, and he's pleased. One shoe, never a
// pair, as the old tales say. It goes in a twinkle, and he takes up his stick again.

import { wait, animate, lerp, rand, pick } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { holdAt, gripAngle, fist, along, itemPx, reachOf, plantSpear, pullSpear, EMPTY } from './weapons.js';
import { turnTo } from './jump.js';

const C = { K: '#2A2024', k: '#4A3E40', Y: '#FFD23F', i: '#5A5A64', I: '#7C7C88' };
// The shoe, its toe forward (to the right), and the iron last it sits on; bottom middle at (0, 0).
const SHOE = ['.KYK.', 'KKKKK'];
const LAST = ['.iII.', '..I..', '.iII.'];
const px = (rows, up) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - rows.length - up, C[ch]]])));
const SHOE_PX = px(SHOE, 0), LAST_PX = px(LAST, 0), ON_LAST = px(SHOE, LAST.length);
const RAISED = [Math.PI * 0.6, Math.PI * 0.2], STRUCK = [Math.PI * 0.6, Math.PI * 0.62];   // his arm out in front, the hammer up, and down on the shoe
const SPARKS = ['#FFF6C8', '#FFD23F', '#FFFFFF'];

export default {
  label: 'Fixes shoe',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    standHere(me);
    const at = { x: me.x + dir * 8 * s, y: me.y };
    let stuck = null;
    const bench = { kind: 'last', owner: me, alpha: 1, held: false, turned: false, drawFront(now) {
      const flip = q => (bench.turned !== (dir < 0) ? q.map(([c, r, col]) => [-1 - c, r, col]) : q);
      if (!bench.held) { blit(LAST_PX, at.x - s / 2, at.y, s, now, null); blit(flip(ON_LAST), at.x - s / 2, at.y, s, now, null); }
      else { const h = handPoint(me, 'R'); blit(LAST_PX, at.x - s / 2, at.y, s, now, null); blit(flip(SHOE_PX), h.x - s / 2, h.y - s, s, now, null); }
    } };
    try {
      stuck = await plantSpear(g, -dir * 8);
      turnTo(me, dir);
      await wait(200, g);
      props.add(bench);
      fx.puff(at.x, at.y - 2 * s, s);
      fx.star(at.x, at.y - 7 * s, 400);
      p.eyes = 'down';
      // Tap tap tap, and the other side.
      p.grip = 'hammer';
      holdAt(me, ...RAISED);
      await wait(300, g);
      for (const side of [0, 1]) {
        bench.turned = !!side;
        for (let k = 0; k < 4; k++) {
          await animate(110, g, t => holdAt(me, lerp(RAISED[0], STRUCK[0], t * t), lerp(RAISED[1], STRUCK[1], t * t)));
          if (me.rig) {
            const head = along(me, fist(me), gripAngle(me), reachOf(itemPx(me, 'hammer')));
            for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: head.x, y: head.y, vx: rand(-6, 6) * s, vy: -rand(4, 9) * s, g: 40 * s, life: rand(200, 320), size: 0.5, color: pick(SPARKS), fade: 1 });
          }
          await animate(170, g, t => holdAt(me, lerp(STRUCK[0], RAISED[0], t), lerp(STRUCK[1], RAISED[1], t)));
          await wait(rand(40, 120), g);
        }
        if (!side) { fx.puff(at.x, at.y - 3 * s, s); await wait(260, g); }
      }
      // He holds it up, pleased: a glint on its buckle.
      p.grip = EMPTY;
      turnTo(me, 0);
      Object.assign(p, { armR: 'up', eyes: 'up', variant: 'cheer' });
      bench.held = true;
      await wait(200, g);
      const h = handPoint(me, 'R');
      fx.star(h.x + s, h.y - 2 * s, 520);
      await wait(800, g);
      p.armR = 'side';
      bench.held = false;
      p.variant = null;
      await wait(200, g);
      fx.puff(at.x, at.y - 2 * s, s, '#FFF3C4');
      fx.star(at.x, at.y - 6 * s, 400);
      props.delete(bench);
      await pullSpear(g, stuck);
      stuck = null;
    } finally {
      props.delete(bench);
      if (stuck) props.delete(stuck);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
