// A loose spoon (Kratt), its walk: in a hurry as always, everything on it rattles. Now and then its ladle
// comes off on the way. It takes three more steps, stops, looks at where its hand was, runs back for it,
// sticks it on again and runs on. When it's really in a hurry it holds on to it.

import { clockNow } from '../clock.js';
import { tick, wait, rand, chance, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { clatter, toolArt } from './toolpieces.js';
import { drawTurned } from './weapons.js';

const SPEED = 27;                // its pixels a second
const ON = 11;                   // how far it runs on without it

export default {
  label: 'Hurries along and loses a spoon',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, len = Math.abs(toX - me.x), dir = Math.sign(toX - me.x);
    if (!dir) return true;
    const quick = (me.hurry ? 1.35 : 1) * (me.design.moves?.pace ?? 1);
    let d = 0, spoon = null;
    const place = () => {
      geo = ledge.geom();
      if (!geo) return false;
      me.x = geo.x1 + from + dir * d; me.y = geo.y;
      return true;
    };
    // It runs to `to`, its feet going fast, its bucket hopping on its stick.
    const run = async to => {
      const way = Math.sign(to - d) || 1;
      setShape(me, 'side', 'side', dir * way);
      p.legs = 'walk'; p.stride = 0;
      for (let last = clockNow(); (to - d) * way > 0.5;) {
        await tick(g);
        const now = clockNow(), step = Math.min((to - d) * way, SPEED * s * quick * Math.min(0.1, (now - last) / 1000));
        last = now; d += step * way;
        if (!place()) return false;
        p.stride += step / (1.5 * s);
        me.bob = Math.floor(p.stride / 1.6) % 2 ? 0 : -s;
      }
      d = to; me.bob = 0; p.legs = 'stand'; p.stride = 0;
      return place();
    };
    const pause = async ms => { for (const end = clockNow() + ms; clockNow() < end;) { await tick(g); if (!place()) return false; } return true; };
    try {
      p.eyes = 'center';
      if (!me.hurry && len > 46 * s && chance(0.4)) {
        const lost = rand(0.25, 0.6) * (len - 20 * s);
        if (!await run(lost)) return false;
        p.armR = 'none';
        const t0 = clockNow();
        spoon = { kind: 'ladle', owner: me, drawFront(now) {
          const q = ledge.geom(), t = Math.min(1, (now - t0) / 260), art = toolArt(me);
          if (q) drawTurned(art.ladle, q.x1 + from + dir * lost, q.y - (1.5 + 5 * (1 - t * t)) * s, s, dir * (Math.PI / 2) * t, art.look, now);
        } };
        props.add(spoon);
        clatter(me, me.x, me.y, 4);
        if (!await run(lost + ON * s)) return false;
        p.eyes = 'wide'; if (!await pause(320)) return false;
        p.eyes = 'down'; if (!await pause(420)) return false;
        p.eyes = 'center';
        if (!await run(lost + 3 * s)) return false;
        p.eyes = 'down'; if (!await pause(200)) return false;
        props.delete(spoon); spoon = null;
        p.armR = 'up'; clatter(me, me.x, me.y - 7 * s, 3);
        if (!await pause(260)) return false;
        p.armR = 'side'; p.eyes = 'center';
      }
      if (!await run(len)) return false;
    } finally {
      if (spoon) props.delete(spoon);
      if (isCurrent(g)) { me.bob = 0; Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center', armR: 'side' }); }
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(110, g); }
    return true;
  },
};
