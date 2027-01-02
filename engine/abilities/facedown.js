// Down the wall, face down (Dracula): "I saw the whole man slowly emerge from the window and begin to crawl down the
// castle wall over that dreadful abyss, face down with his cloak spreading out around him like great wings", says the
// book. The screen is his wall. He turns his back, his cloak opens, he turns his head to where he's going, and there he
// crawls, like a lizard, a hand and a foot at a time. Half way he stops and looks round at you.

import { wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, snapShape, spotPoint, spotScale, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { placeOn } from './footing.js';

const SPEED = 46;                // his pixels a second, his stops left out
const REACH = 150;               // ms for a hand and a foot
const FACE = 60;                 // how far a way is for him to stop on it (his pixels)

export default {
  label: 'Wall crawl',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot), here = placeOn(from, me.x, me.y);
    let end = spotPoint(me, spot);
    if (!end) return;
    const there = () => (end = spotPoint(me, spot) || end);
    const dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'normal', 'front', dir);
    p.eyes = end.y > me.y ? 'down' : end.y < me.y - 10 * s0 ? 'up' : dir > 0 ? 'right' : 'left';
    await wait(260, g);
    // (As large as it's drawn: his cloak is wide open.)
    const { art } = me.design.body.variants.crawl, bw = art[0].length, bh = art.length;
    // Turned, his cloak reaches so much further down than his feet (his pixels).
    const edge = art.flatMap((row, r) => [row.search(/[^.]/), row.replace(/\.+$/, '').length].flatMap(c => [[c - bw / 2, r - bh / 2], [c - bw / 2, r + 1 - bh / 2]]));
    const below = rot => Math.max(...edge.map(([x, y]) => x * Math.sin(rot) + y * Math.cos(rot))) - bh / 2;
    // How far along he is (0..1), turned by rot. (Where he sets out and where he gets to, his cloak stays above the ground.)
    const at = (k, rot) => {
      const a = here(), b = there(), y = lerp(a.y, b.y, k), s = k < 0.5 ? s0 : s1;
      Object.assign(me, { x: lerp(a.x, b.x, k), y, s, rot, jump: Math.max(0, below(rot) * s - Math.min(Math.abs(y - a.y), Math.abs(y - b.y))) });
    };
    const way = () => { const a = here(), b = there(); return Math.atan2(b.x - a.x, a.y - b.y); };       // (0: up)
    const hold = ms => animate(ms, g, () => at(k0, me.rot));
    let k0 = 0;
    try {
      me.rotAround = 'center';
      p.variant = 'crawl';
      me.target = { bw, bh, leg: 0, view: 'front', face: 1 };
      snapShape(me);
      fx.puff(me.x, me.y - 2 * s0, s0, '#8A8499');
      await hold(220);
      await animate(420, g, t => at(0, way() * easeInOut(t)));
      const pixels = Math.hypot(end.x - me.x, end.y - me.y) / s0, steps = Math.max(4, Math.round(clamp((pixels / SPEED) * 1000, 700, 4600) / REACH));
      const stop = pixels > FACE ? Math.round(steps * 0.45) : -1;
      for (let i = 0; i < steps; i++) {
        if (i === stop) {
          p.variant = 'crawl'; await hold(200);
          p.variant = 'peek'; p.eyes = 'center'; await hold(620);
          p.eyes = 'closed'; await hold(130);
          p.eyes = 'center'; await hold(320);
        }
        p.variant = i % 2 ? 'crawl2' : 'crawl3';
        await animate(REACH, g, t => { k0 = (i + easeInOut(t)) / steps; at(k0, way() + (i % 2 ? 1 : -1) * 0.07 * Math.sin(Math.PI * t)); });
      }
      k0 = 1;
      p.variant = 'crawl';
      await hold(120);
      const r0 = way();
      await animate(Math.abs(r0) > 0.4 ? 380 : 120, g, t => at(1, r0 * (1 - easeInOut(t))));
    } finally {
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      p.variant = null; p.eyes = 'center';
      setShape(me, 'normal', 'front'); snapShape(me);
    }
    Object.assign(me, { x: end.x, y: end.y, s: s1 });
    pulse(me, 'squash');
    await wait(200, g);
  },
};
