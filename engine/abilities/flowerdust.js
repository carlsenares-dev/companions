// Head first into a flower: one comes up right under her, down she dives into it until only her
// striped tail sticks out, wiggling, pollen flying. Up she comes yellow all over. She looks about,
// rather pleased; her nose tickles... Achoo! And off it all flies.

import { wait, animate, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { bloomProp, blossomOf, PETALS } from './beebloom.js';

const POLLEN = ['#FF9A1F', '#FFC83D', '#FFE98A'];
const UP = 17, IN = 9;               // how high she hovers over the flower, and how high she is in it (her pixels)

export default {
  label: 'Dives into a flower and sneezes',
  async idle(g) {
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
        fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y - me.jump - rand(6, 14) * s, vx: rand(-30, 30) * s, vy: rand(-22, 6) * s, g: 34 * s, life: rand(500, 900), size: rand(0.45, 0.8), color: pick(POLLEN), fade: 1 });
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
