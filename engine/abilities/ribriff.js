// The riff (a skeleton): it turns to the pest, gives its ribs a run, and every note jumps off its bar and
// swoops over, one after the other. Each one knocks the pest a little, and the last, a big chord of all
// four colors, finishes it.

import { clockNow, later } from '../clock.js';
import { wait, animate, tick, lerp, clamp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, killMite } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { barColor } from './bonepieces.js';
import { barAt, strike, handsDown } from './ribtune.js';

const RUN = [3, 2, 1, 0], BEAT = 130;

// Notes in flight: each a sprite in its bar's color, swooping up and down over to the pest.
function notesProp(me) {
  const air = { kind: 'riff', owner: me, list: [], drawFront(now) {
    for (const n of air.list) blit(NOTES[n.k % 2].map(([c, r]) => [c - 2, r - 2, n.color]), n.x, n.y, Math.max(1, me.s * n.big), now, null);
  } };
  props.add(air);
  return air;
}

export default {
  label: 'A riff on its ribs',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const dir = Math.sign(mite.x - me.x) || 1, air = notesProp(me);
    let playing = true, broken = null;
    const aim = () => ({ x: mite.x, y: mite.y - 3 * mite.s });
    const send = (k, big = 0.8, wave = 5) => {
      const from = barAt(me, k), to = aim(), ms = clamp(Math.hypot(to.x - from.x, to.y - from.y) / s * 9, 240, 560);
      air.list.push({ k, big, wave, color: barColor(me, k), from, x: from.x, y: from.y, t0: clockNow(), ms });
    };
    // They fly on their own while it plays.
    const flight = (async () => {
      while (playing || air.list.length) {
        await tick(g);
        const to = aim();
        for (const n of [...air.list]) {
          const t = clamp((clockNow() - n.t0) / n.ms, 0, 1);
          n.x = lerp(n.from.x, to.x, t); n.y = lerp(n.from.y, to.y, t) - Math.sin(t * Math.PI * 2) * n.wave * s * (1 - t * 0.5);
          if (t < 1) continue;
          air.list.splice(air.list.indexOf(n), 1);
          fx.burst(to.x, to.y, s, [n.color, '#FFFFFF'], 4, 7, 0, 260);
          mite.hit = 1;
          if (!n.last) later(() => { if (mite.alive) mite.hit = 0; }, 70);
        }
      }
    })().catch(e => { broken = e; });
    try {
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      p.eyes = 'closed';
      let hand = 'R';
      for (const k of RUN) { const hit = strike(g, k, hand, BEAT); hit.catch(() => {}); send(k); await hit; }
      // The chord.
      p.variant = 'sing'; p.eyes = 'center';
      me.rotAround = 'feet';
      await animate(200, g, t => { p.armR = 1.2 + 1.2 * easeOut(t); me.rot = -dir * 0.08 * easeOut(t); });
      pulse(me, 'sideSquash');
      p.armR = 1; me.rot = dir * 0.08;
      for (let k = 0; k < 4; k++) send(k, 1, (k - 1.5) * 5);
      for (const n of air.list.slice(-4)) { n.ms = 340; n.last = true; }
      await wait(340, g);
      playing = false;
      await flight;
      if (broken) throw broken;
      mite.hit = 1;
      fx.star(mite.x, mite.y - 5 * mite.s, 300);
      killMite(mite);
      await animate(240, g, t => { me.rot = dir * 0.08 * (1 - t); });
      await wait(260, g);
    } finally {
      playing = false;
      props.delete(air);
      handsDown(me);
    }
  },
};
