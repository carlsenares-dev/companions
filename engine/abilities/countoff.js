// Counting, like a certain Count: in a puff of smoke it's the vampire (if it was a bat:
// shapeshift.js), and it counts whoever is on screen, a finger up, looking at each in turn while a
// number pops up over its head ("one! two! three!"). With nobody else around it counts the little
// bats that flit past instead. Then it throws its head back and laughs, "ah ah ah!", while
// lightning flickers in the sky beside it.
//
// The design's "vcount" look: a finger up and its mouth open.

import { clockNow } from '../clock.js';
import { env, rand, wait, animate, lerp, readable } from '../core.js';
import { whileHere } from './recipient.js';
import { setShape, pulse, cast } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { drawText, textWidth } from '../pixelfont.js';
import { spoken } from '../speech.js';
import { shift } from './shapeshift.js';
import { bolt } from './lightning.js';

const MOST = 6;
const LIGHTNING = ['#FFFFFF', '#F3EEFF', '#C9B8F0', '#9E86E0', '#6B55B5'];
// A little bat, wings up and wings down, in its own colors (its wings and fur).
const LITTLE = [
  [[-2, -1, '@W'], [2, -1, '@W'], [-1, 0, '@W'], [0, 0, '@F'], [1, 0, '@W'], [0, 1, '@F']],
  [[0, -1, '@F'], [-1, 0, '@W'], [0, 0, '@F'], [1, 0, '@W'], [-2, 1, '@W'], [2, 1, '@W']],
];

// Words popping up and floating off: each { text, x, y, at } drawn in front of everyone.
function wordsProp(me) {
  const prop = { kind: 'count', owner: me, alpha: 1, words: [], drawFront(now) {
    const r = readable(me.s), k = Math.max(1, Math.round(r * 0.5)), color = me.look.color('@R', 0, 0, now);
    for (const w of prop.words) {
      const age = (now - w.at) / 1000;
      if (age > 1.4) continue;
      env.ctx.globalAlpha = age > 1 ? (1.4 - age) / 0.4 : 1;
      drawText(env.ctx, w.text, Math.round(w.x - textWidth(w.text, k) / 2), Math.round(w.y - 2.5 * (r - me.s) - Math.min(1, age * 5) * 3 * k - age * 4 * k), k, age < 0.15 ? '#FFFFFF' : color);
    }
    env.ctx.globalAlpha = 1;
  } };
  props.add(prop);
  return prop;
}

// Little bats flitting past over its head, one after another, from `dir`'s side to the other.
function batsProp(me, n, dir) {
  const s = me.s, u = Math.max(1, Math.round(s * 0.6)), t0 = clockNow(), every = 900, cross = 1700;
  const prop = { kind: 'bats', owner: me, alpha: 1, n, every, draw(now) {
    for (let i = 0; i < n; i++) {
      const t = (now - t0 - i * every) / cross;
      if (t < 0 || t > 1) continue;
      const x = me.x - dir * lerp(46, -46, t) * s, y = me.y - (24 + 4 * Math.sin(t * 9 + i)) * s;
      blit(LITTLE[Math.floor(now / 110 + i) % 2], x, y, u, now, me.look);
    }
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Counts friends',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    await shift(g, 'vampire');
    const head = () => me.y - (me.shape.bh + me.shape.leg + 3) * s;
    const words = wordsProp(me);
    const say = (text, x = me.x) => words.words.push({ text, x, y: head(), at: clockNow() });
    let bats = null;
    try {
      const others = cast.filter(o => o !== me && o.alpha >= 0.5 && !o.atHome).sort((a, b) => a.x - b.x).slice(0, MOST);
      p.variant = 'vcount';
      if (others.length) {
        let count = 0;
        for (const { o, here } of others.map(o => ({ o, here: whileHere(o) }))) {
          if (!here() || o.alpha < 0.5 || o.atHome) continue;
          p.eyes = o.x < me.x - 4 * s ? 'left' : o.x > me.x + 4 * s ? 'right' : 'up';
          say(String(++count));
          pulse(me, 'stretch');
          await wait(rand(650, 850), g);
        }
      } else {
        const dir = Math.random() < 0.5 ? 1 : -1, n = 3;
        bats = batsProp(me, n, dir);
        for (let i = 0; i < n; i++) {
          await wait(i ? bats.every : bats.every * 0.9, g);
          p.eyes = 'up';
          say(String(i + 1));
          pulse(me, 'stretch');
        }
        await wait(500, g);
      }
      // Ah ah ah! Lightning flickers beside it.
      const side = me.x > env.W / 2 ? -1 : 1, sky = { x: me.x + side * 16 * s, y: me.y - 40 * s };
      bolt(me, () => sky, () => ({ x: sky.x + side * 3 * s, y: me.y - 20 * s }), { colors: LIGHTNING, forks: 1, width: 1, hold: 200 });
      p.eyes = 'closed';
      say(spoken('AH AH AH!'));
      for (let k = 0; k < 3; k++) {
        await animate(260, g, t => { me.jump = 2 * s * Math.sin(Math.PI * t); });
        me.jump = 0;
        await wait(60, g);
      }
      await wait(300, g);
      // And a dramatic bow, side-on, the cape swept up behind it.
      setShape(me, 'side', 'side', me.x > env.W / 2 ? -1 : 1);
      await wait(150, g);
      p.variant = 'vbow';
      pulse(me, 'sideSquash');
      await wait(900, g);
      p.variant = 'vcount';
      setShape(me, 'normal', 'front');
      await wait(200, g);
    } finally {
      props.delete(words);
      if (bats) props.delete(bats);
      me.jump = 0;
    }
    p.variant = null; p.eyes = 'center';
  },
};
