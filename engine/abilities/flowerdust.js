// Head first into a flower: one comes up right under her, down she dives into it until only her
// striped tail sticks out, wiggling, pollen flying. Up she comes yellow all over. She looks about,
// rather pleased; her nose tickles... Achoo! And off it all flies.

import { may, env, wait, animate, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { drawingOf, squareColor } from '../drawings.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { bloomProp, blossomOf, PETALS } from './beebloom.js';
import { roomierSide, nowhereToPut } from './endsof.js';

const POLLEN = ['#FF9A1F', '#FFC83D', '#FFE98A'];
const UP = 16, IN = 8;               // how high she hovers over the flower, and how high she is in it (her pixels)

// A little flower rises to her face, and she comes back out with a dusting on her nose.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor || nowhereToPut(me)) return lookAround(g);
  const { eyes, pace } = p, { target, steady, rot, rotAround } = me;
  setShape(me, 'normal', 'front');
  const side = roomierSide(me);
  const flower = bloomProp(me, {
    at: () => ({ x: me.x + side * 2.8 * me.s, y: me.y }),
    tall: 10, front: true, scale: 0.65
  });
  const art = drawingOf((me.look.design || me.design).body, 'front.pollen');
  const nose = [6, 7].flatMap(r => [...(art?.[r] ?? '')].flatMap((c, i) => c === 'D' && i >= 4 && i <= 10 ? [[i, r]] : []));
  const draw = flower.drawFront;
  let dust = 0;
  flower.drawFront = now => {
    const ctx = env.ctx, s = me.s;
    if (dust) {
      ctx.save();
      ctx.globalAlpha *= dust;
      ctx.translate(Math.round(me.x), Math.round(me.y)); ctx.rotate(me.rot);
      for (const cell of nose) {
        const q = pointOf(me, cell);
        blit([[0, 0, squareColor(me, 'front.pollen', ...cell, now)]], q.x - me.x - s / 2, q.y - me.y - s / 2, s, now, null);
      }
      ctx.restore();
    }
    draw(now);
  };
  me.steady = true; me.rotAround = 'feet'; p.pace = 0;
  try {
    p.eyes = 'down';
    await animate(1400, g, t => { flower.grown = easeInOut(t); });
    p.eyes = 'closed';
    await animate(1200, g, t => { me.rot = rot + side * 0.34 * easeInOut(t); });
    await animate(1500, g, t => { dust = 0.8 * easeInOut(t); });
    await animate(1200, g, t => { me.rot = rot + side * 0.34 * (1 - easeInOut(t)); });
    await wait(950, g);
    await animate(1650, g, t => {
      const q = 1 - easeInOut(t);
      dust = 0.8 * q; flower.grown = q;
    });
  } finally {
    props.delete(flower);
    Object.assign(p, { eyes, pace });
    Object.assign(me, { target, steady, rot, rotAround });
  }
}

export default {
  label: 'Flower dive',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q || q.at || base.kind === 'text') return lookAround(g);
    const dir = me.view === 'side' ? me.face : Math.random() < 0.5 ? 1 : -1;
    let flower = null;
    try {
      p.eyes = 'down';
      await animate(420, g, t => { me.jump = UP * s * easeInOut(t); });
      flower = bloomProp(me, { ledge: base, x: me.x, colors: pick(PETALS) });
      await animate(600, g, t => { flower.grown = easeOut(t); });
      await wait(200, g);
      // Head down, and in.
      turnTo(me, dir);
      p.eyes = 'closed';
      me.rotAround = 'center';
      await animate(260, g, t => { me.rot = dir * 1.35 * easeInOut(t); });
      await animate(200, g, t => { me.jump = (UP + (IN - UP) * t * t) * s; });
      p.variant = 'pollen';
      for (let k = 0; k < 4; k++) {
        const b = blossomOf(flower);
        fx.burst(b.x, b.y - s, s, POLLEN, 6, 13, 40, 520);
        await animate(330, g, t => { me.rot = dir * 1.35 + 0.16 * Math.sin(t * Math.PI * 6); flower.nod = Math.round(Math.sin(t * Math.PI * 4)); });
      }
      flower.nod = 0;
      // Up again, yellow all over.
      await animate(380, g, t => { me.jump = (IN + (UP - IN) * easeOut(t)) * s; me.rot = dir * 1.35 * (1 - easeInOut(t)); });
      me.rot = 0; me.rotAround = 'feet';
      turnTo(me, 0);
      p.eyes = 'center';
      await wait(350, g);
      p.eyes = 'left'; await wait(280, g);
      p.eyes = 'right'; await wait(280, g);
      // Her nose tickles.
      p.eyes = 'up';
      await animate(620, g, t => { me.jump = (UP + 2 * t) * s; me.rot = -0.08 * t; });
      p.eyes = 'closed';
      const loud = say(g, 'Achoo!', 650);
      loud.catch(() => {});
      p.variant = null;
      pulse(me, 'squash');
      for (let i = 0; i < 26; i++) {
        fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - me.jump - rand(5, 12) * s, vx: rand(-30, 30) * s, vy: rand(-22, 6) * s, g: 34 * s, life: rand(500, 900), size: rand(0.45, 0.8), color: pick(POLLEN), fade: 1 });
      }
      await animate(260, g, t => { me.rot = -0.08 + 0.2 * Math.sin(t * Math.PI); me.jump = (UP + 2 - 4 * Math.sin(t * Math.PI)) * s; });
      me.rot = 0;
      p.eyes = 'wide';
      await loud;
      p.eyes = 'center';
      await animate(520, g, t => { me.jump = (UP + 2) * s * (1 - easeInOut(t)); flower.grown = 1 - t; });
    } finally {
      props.delete(flower);
      Object.assign(p, { variant: null, eyes: 'center' });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      setShape(me, 'normal', 'front');
    }
  },
};
