// A snowball lies there, and Dino would so like to pick it up. It leans down to it, its little arms going... but its snout gets there first and
// shoves it on. After it! And again, and the ball gets bigger every time. In the end the snout gets hold of it, right up to its eyes, and those arms
// don't get as far as there, either.

import { clockNow } from '../clock.js';
import { wait, animate, easeInOut, easeOut, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { bigSnowball } from './snowball.js';
import { cellPoint } from './heads.js';
import { pinned, snowUnder } from './insnow.js';
import { runLook, showLook } from './runner.js';
import { settleDown, shake, snowBurst } from './snowdive.js';

const AHEAD = 14;                // how far before its middle the ball lies, its pixels
const SHOVES = 2, FAR = 9, NEAR = 5;   // so often it goes on, and how far each time (the least that is worth it)
const SIZES = [2.2, 3.2, 4.2];     // how big it is, and gets
const SHIFT = 1.5;               // leaning down it is longer, and its middle not over its feet
const SNOUT = [18, 3], NOSE = [13, 3];   // the tip of its snout, down there and up here

export default {
  label: 'Wants snowball',
  snowSize: 'medium',
  always: true, wide: SHOVES * FAR + AHEAD + 8,
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), face = me.face || 1, room = d => snow.room(d, (SHOVES * FAR + SHIFT) * s, AHEAD + SIZES.at(-1));
    const dir = snow && [face, -face].find(d => room(d) >= (SHOVES * NEAR + SHIFT) * s);
    if (!dir || !me.design.body.variants?.stoop) return false;
    const step = Math.min(FAR, (room(dir) / s - SHIFT) / SHOVES), heap = snow.heap(me.x + dir * AHEAD * s), start = snow.at(me.x + dir * AHEAD * s);
    const ball = pinned(bigSnowball(me, { r: 0 }), start);
    let units = 0, at = 0, here = 0;
    // Up here on its feet it is `way` of its pixels on; leaning down it has its feet where they were.
    const look = (name, way = here) => { showLook(me, name); snow.foot.by(dir * (way + (name?.startsWith('stoop') ? SHIFT : 0)) * s); here = way; };
    const paddles = () => Math.floor(clockNow() / 85) % 2;
    // The ball rolls on, and takes the snow in its way with it.
    const rolls = (to, r, ms) => {
      const from = at, was = ball.r;
      return animate(ms, g, t => {
        at = lerp(from, to, easeOut(t));
        Object.assign(ball, { off: dir * at * s, angle: dir * at / 3, r: lerp(was, r, easeOut(t)) });
        const { x } = start();
        units += snow.dig(x + dir * from * s, x + dir * (at * s + 2 * s), { to: 1.2, most: 2 });
      });
    };
    // Down to it, with a snout that is longer than any arm.
    async function leans(ms) {
      await animate(ms, g, t => { me.rot = dir * 0.3 * easeInOut(t); p.armR = -(0.9 + 0.5 * Math.sin(clockNow() / 45)); });
      look('stoop');
      me.rot = -dir * 0.1;
      await animate(ms, g, t => { p.variant = paddles() ? 'stoop' : 'stoop2'; me.rot = dir * lerp(-0.1, 0.07, easeInOut(t)); });
    }
    try {
      // Is that a...?
      setShape(me, 'side', 'side', dir);
      if (heap) animate(300, g, t => { heap.w = 11 * t; }).catch(() => {});
      const { x } = start();
      units += snow.dig(x - 3 * s, x + 3 * s, { to: 1.2, most: 1.5 });
      await animate(260, g, t => { ball.r = SIZES[0] * easeOut(t); });
      p.blink = true; await wait(110, g); p.blink = false;
      await animate(420, g, t => { me.jump = 3 * s * Math.abs(Math.sin(2 * Math.PI * t)); p.armR = -(1.2 + 0.5 * Math.sin(clockNow() / 45)); });
      Object.assign(me, { jump: 0 });
      for (let k = 1; k <= SHOVES; k++) {
        await leans(k > 1 ? 190 : 240);
        if (heap && k === 1) animate(500, g, t => { heap.w = 11 * (1 - t); }).catch(() => {});
        const rolling = rolls(step * k, SIZES[k], 480);
        rolling.catch(() => {});
        await animate(480, g, () => { p.variant = paddles() ? 'stoop' : 'stoop2'; });
        await rolling;
        // Hey!
        me.rot = 0;
        look(null);
        await wait(230, g);
        await animate(300, g, t => { const way = step * (k - 1 + t); p.variant = runLook(way / 3); snow.foot.by(dir * way * s); here = way; });
        look(null);
        await wait(90, g);
      }
      // Now very, very slowly...
      await leans(420);
      await animate(500, g, () => { p.variant = paddles() ? 'stoop' : 'stoop2'; });
      const snout = () => { const { x: nx, y: ny } = cellPoint(me, p.variant?.startsWith('stoop') ? SNOUT : NOSE); return { x: nx, y: ny + ball.r * s }; };
      Object.defineProperties(ball, { x: { get: () => snout().x }, y: { get: () => snout().y } });
      p.variant = 'stoop';
      await wait(280, g);
      me.rot = 0;
      look(null);
      snowBurst(snout().x, me.y - 2 * s, s, 6, 0.6);
      // It has got it. It can't see a thing, and the arms...
      await wait(350, g);
      await animate(850, g, t => { p.armR = -(2.2 + 0.55 * Math.sin(clockNow() / 45)); me.rot = dir * 0.12 * Math.sin(Math.PI * t); });
      Object.assign(p, { armR: 'side' });
      me.rot = 0;
      await wait(200, g);
      const { x: bx, y: by } = snout();
      const shaking = shake(g, 480);
      shaking.catch(() => {});
      await wait(200, g);
      props.delete(ball);
      snow.fling(units, bx, { dir, far: [0, 13], high: [2, 8], n: 20, y: by - ball.r * s, size: [0.7, 1.4] });
      await shaking;
      p.blink = true; await wait(110, g); p.blink = false;
      await wait(250, g);
    } finally {
      props.delete(ball);
      if (heap) props.delete(heap);
      settleDown(me);
      p.blink = false;
      showLook(me, null);
    }
    setShape(me, 'normal', 'front');
  },
};
