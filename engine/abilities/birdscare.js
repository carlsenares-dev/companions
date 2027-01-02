// Birds come to the Scarecrow. He does what he can: arms up, his most terrible face. The first one sits down on his hand. Then one on the
// other, and one on his hat. Now he holds quite still, so as not to scare them. One of them takes a straw along for its nest.

import { animate, clockNow, easeInOut, env, lerp, tick, wait } from '../core.js';
import { pulse, setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { birdVisit } from './birds.js';
import { cheers, inOrder } from './strawparts.js';
import { topAt } from './ontop.js';

const OUT = 9.5;                                 // how far out on his arms they sit (his pixels)

// The straw in that bird's beak, from when it leaves its place at perch().
function nestStraw(me, bird, perch) {
  let sat = false;
  const o = { kind: 'neststraw', owner: me, draw() {}, drawFront(now) {
    const s = me.s, off = Math.abs(bird.x - perch().x);
    sat ||= bird.x && off < s / 4;
    if (!sat || off < s / 2 || bird.gone) return;
    const { ctx } = env, x = bird.x + bird.dir * 4 * s, y = bird.y - 2 * s;
    ctx.globalAlpha = bird.alpha;
    for (let i = -2; i <= 2; i++) { ctx.fillStyle = me.look.color(i === 2 ? '@y' : '@S', 0, 0, now); ctx.fillRect(Math.round(x + i * s / 2 - s / 2), Math.round(y + Math.abs(i) * s / 4), s, Math.ceil(s * 0.7)); }
    ctx.globalAlpha = 1;
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Scares no birds',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const mine = [], angle = { L: 1.5708, R: 1.5708 };
    // Where one sits on his arm, however he holds it.
    const arm = side => () => { const s = me.s, a = angle[side], way = side === 'R' ? 1 : -1; return { x: me.x + way * (3.5 + (OUT - 3.5) * Math.sin(a)) * s, y: me.y - me.jump - (4.5 - (OUT - 3.5) * Math.cos(a) + 1) * s }; };
    const comes = (perch, more) => { const o = birdVisit(me, perch, more); mine.push(o); return o; };
    const raises = (ms, a, b) => animate(ms, g, t => { angle.L = angle.R = lerp(a, b, easeInOut(t)); p.armL = angle.L; p.armR = angle.R; });
    try {
      // One comes. Now!
      p.eyes = 'right';
      const first = comes(arm('R'), { kind: 'bluebird', from: 1, stay: 5600 }), straw = nestStraw(me, first, arm('R'));
      mine.push(straw);
      await wait(260, g);
      p.variant = 'boo'; p.eyes = 'wide';
      await raises(180, 1.5708, 2.1);
      await animate(560, g, t => { me.rot = 0.045 * Math.sin(t * 8 * Math.PI); });
      me.rot = 0;
      await wait(260, g);
      // It has sat down on him.
      p.variant = null; p.eyes = 'right';
      await raises(420, 2.1, 1.5708);
      await wait(500, g);
      comes(arm('L'), { kind: 'chick', from: -1, stay: 4300 });
      await wait(700, g);
      p.eyes = 'left';
      await wait(700, g);
      comes(() => topAt(me, 0.1), { kind: 'sparrow', from: 1, stay: 2900 });
      await wait(800, g);
      p.eyes = 'up';
      await wait(900, g);
      // Not a move now.
      p.eyes = 'center';
      await wait(700, g);
      for (const eyes of ['right', 'center', 'left', 'center']) { p.eyes = eyes; await wait(eyes === 'center' ? 260 : 420, g); }
      p.eyes = 'right';
      const until = clockNow() + 2600;
      while (!mine.every(o => o === straw || o.gone) && clockNow() < until) await tick(g);
      // He waves after them.
      p.eyes = 'closed';
      pulse(me, 'squash');
      await animate(640, g, t => { cheers(me, t); me.jump = 2 * me.s * 4 * t * (1 - t); });
      me.jump = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      await wait(160, g);
    } finally {
      for (const o of mine) props.delete(o);
      inOrder(g);
    }
  },
};
