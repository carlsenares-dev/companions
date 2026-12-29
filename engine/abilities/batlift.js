// Carried off by bats (the Jack-o'-lantern): it looks up and holds up its vine arms, and three little
// bats come fluttering in from the dark, one for each vine and one for its stem. Up they lift it,
// flapping hard, and carry it over in a gentle arc, swaying a little as it goes; above the spot they
// let it down, let go and flutter off up and away, and it lands with a soft bounce.
//
// Its own bats, drawn here (the Halloween kind: purple wings, a dark body, yellow eyes), also for a
// bat that comes to sit on it (batvisit.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, rand, easeInOut, easeOut } from '../core.js';
import { setShape, spotPoint, spotScale, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';
import { rock } from './pumpkinhop.js';

const COLORS = { w: '#4B3460', W: '#5E4378', b: '#2E2138', e: '#FFD15C' };
const pixelsOf = (rows, ox, oy) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - ox, r - oy, COLORS[ch]]])));
// Flying, its wings up, level and down; (0, 0) is where its feet hold on (the bottom middle).
const FRAMES = [
  ['w.......w', 'Ww.b.b.wW', '.wWbbbWw.', '...ebe...', '....b....'],
  ['.........', '...b.b...', 'wwWbbbWww', '...ebe...', '....b....'],
  ['.........', '...b.b...', '..wbbbw..', '.wWebeWw.', 'Ww..b..wW'],
].map(rows => pixelsOf(rows, 4, 4));
const FLAP = [0, 1, 2, 1];
// Sitting, its wings folded, awake or dozing; (0, 0) between its feet.
export const SITTING = {
  sit: pixelsOf(['.b...b.', '.bbbbb.', 'wbebebw', 'wWbbbWw', 'W.wbw.W', '..b.b..'], 3, 5),
  doze: pixelsOf(['.b...b.', '.bbbbb.', 'wbbbbbw', 'wWbbbWw', 'W.wbw.W', '..b.b..'], 3, 5),
};
const SPEED = 60;                // across, its pixels per second
const CRUISE = 14;               // how far above the higher end it flies, its pixels

// Bats, each where its at(now) says ({ x, y, alpha, sitting }: its feet; sitting: 'sit' or
// 'doze', else it's flying, flapping every `flap` ms), drawn in front of `me`, at its size.
export function batsProp(me) {
  const t0 = clockNow();
  const bats = { kind: 'bats', owner: me, list: [], flap: 120, drawFront(now) {
    const s = me.s;
    bats.list.forEach((b, i) => {
      const q = b.at(now);
      if (!q || q.alpha <= 0) return;
      env.ctx.globalAlpha = q.alpha;
      const frame = q.sitting ? SITTING[q.sitting] : FRAMES[FLAP[Math.floor((now - t0) / bats.flap + i * 1.3) % FLAP.length]];
      blit(frame, q.x - s / 2, q.y - s / 2, s, now, null);
      env.ctx.globalAlpha = 1;
    });
  } };
  props.add(bats);
  return bats;
}

// Where each bat holds on: its left vine, its right vine, the top of its stem.
const grips = me => [() => handPoint(me, 'L'), () => handPoint(me, 'R'), () => bodyPoint(me, me.design.body.stem || [7, 0])];

export default {
  label: 'Flies with bats',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const bats = batsProp(me), holds = grips(me);
    setShape(me, 'normal', 'front');
    Object.assign(p, { armL: 'up', armR: 'up', eyes: 'up' });
    try {
      // In they come, each from somewhere up in the dark, swooping down to its hold.
      const t0 = clockNow();
      bats.list = holds.map((hold, i) => {
        const from = { x: me.x + [-1, 1, 0.3][i] * rand(45, 70) * s0, y: me.y - rand(45, 65) * s0 }, delay = i * 160, ms = 760;
        return { at: now => {
          const k = clamp((now - t0 - delay) / ms, 0, 1), h = hold(), e = easeInOut(k);
          return { x: lerp(from.x, h.x, e), y: lerp(from.y, h.y, e) + Math.sin(k * Math.PI) * 8 * s0, alpha: Math.min(1, (now - t0 - delay) / 150) };
        } };
      });
      await wait(760 + 2 * 160 + 120, g);
      bats.list = holds.map((hold, i) => ({ at: now => { const h = hold(); return { x: h.x, y: h.y + Math.sin(now / 90 + i * 2) * 0.6 * me.s, alpha: 1 }; } }));
      // Up, flapping hard, and over in an arc, swaying.
      bats.flap = 60;
      p.eyes = 'center';
      const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0), toScale = spotScale(me, spot);
      const ms = clamp(dist / (SPEED * s0), 1.3, 4.5) * 1000;
      const lift = Math.min(y0, end.y) - CRUISE * s0;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const peak = Math.min(lift, Math.min(y0, end.y) - CRUISE * s0);
        me.x = lerp(x0, end.x, easeInOut(t));
        me.y = t < 0.45 ? lerp(y0, peak, easeOut(t / 0.45)) : lerp(peak, end.y, easeInOut((t - 0.45) / 0.55));
        me.s = Math.round(lerp(s0, toScale, clamp((t - 0.6) / 0.3, 0, 1)));
        me.rot = Math.sin(t * Math.PI * 5) * 0.06 * Math.sin(t * Math.PI);
        p.eyes = Math.abs(end.x - me.x) < 4 * me.s ? 'down' : end.x < me.x ? 'left' : 'right';
      });
      me.rot = 0;
      // Down, and they let go and flutter off up and away.
      const off = clockNow();
      bats.list = holds.map((hold, i) => {
        const h = hold(), dir = [-1, 1, 0.4][i];
        return { at: now => {
          const t = (now - off) / 900;
          return { x: h.x + dir * t * 50 * me.s + Math.sin(t * 9 + i) * 3 * me.s, y: h.y - t * t * 70 * me.s - t * 6 * me.s, alpha: 1 - t * t };
        } };
      });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      fx.burst(me.x, me.y, me.s, ['#E9E2D8', '#D8CFC2'], 5, 4, 0, 280);
      await rock(g, 1, 0.08, 260);
      await wait(640, g);
    } finally {
      props.delete(bats);
      me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
