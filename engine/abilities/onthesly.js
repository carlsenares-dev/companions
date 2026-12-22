// On the sly (Heinzel), his walk: a quick dash on his toes, and he stands still and looks round whether
// anybody noticed. Nobody did. On he goes. In a hurry he doesn't look round.

import { clockNow } from '../clock.js';
import { tick, wait, rand, isCurrent } from '../core.js';
import { setShape } from '../companion.js';

const SPEED = 34;                // his pixels a second
const DASH = [15, 26];           // how far he dashes, his pixels
const STILL = [260, 520];        // ms he stands there

export default {
  label: 'Dashes along on the sly',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, len = Math.abs(toX - me.x), dir = Math.sign(toX - me.x);
    if (!dir) return true;
    const quick = (me.hurry ? 1.35 : 1) * (me.design.moves?.pace ?? 1);
    let d = 0;
    const place = () => {
      geo = ledge.geom();
      if (!geo) return false;
      me.x = geo.x1 + from + dir * d; me.y = geo.y;
      return true;
    };
    try {
      setShape(me, 'side', 'side', dir);
      p.stride = 0;
      await wait(120, g);
      while (len - d > 0.5) {
        // (Not a last dash of a step or two.)
        const next = me.hurry ? len : d + rand(...DASH) * s, to = len - next < 9 * s ? len : next;
        p.legs = 'walk'; p.eyes = 'center';
        for (let last = clockNow(); to - d > 0.5;) {
          await tick(g);
          const now = clockNow(), step = Math.min(to - d, SPEED * s * quick * Math.min(0.1, (now - last) / 1000));
          last = now; d += step;
          if (!place()) return false;
          p.stride += step / (1.7 * s);
          me.bob = -Math.round(Math.abs(Math.sin(p.stride)) * s);
        }
        d = to;
        if (!place()) return false;
        me.bob = 0; p.legs = 'stand'; p.stride = 0;
        if (len - d <= 0.5) break;
        // He stands still. Did anybody see him?
        const looks = ['left', 'wide', 'center'], ms = rand(...STILL) / 2;
        if (Math.random() < 0.5) setShape(me, 'side', 'side', -dir);
        for (const eyes of looks.slice(0, 2)) {
          p.eyes = eyes;
          for (const until = clockNow() + ms; clockNow() < until;) { await tick(g); if (!place()) return false; }
        }
        setShape(me, 'side', 'side', dir);
      }
    } finally {
      if (isCurrent(g)) { me.bob = 0; Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' }); }
    }
    if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(110, g); }
    return true;
  },
};
