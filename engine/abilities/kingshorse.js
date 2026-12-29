// The King has sent all his horses, and for a long way Humpty Dumpty takes one. It is one from a game of chess, so it goes as those do: two that
// way and one this way, and never straight there. Wherever it comes down there is a square for it.

import { env, wait, animate, lerp, clamp, easeInOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { goalOrShow } from '../travel.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { hurried } from './souls.js';
import { composed, DUST } from './humptyparts.js';

const HIGH = 7;                  // how high he sits on it (his pixels)
const LEAP = 70;                 // how far it gets with one move (his pixels), at the most
// The horse, its foot at (0, 0), looking to the right. (He is before the back of it and behind its neck.)
const HORSE = sprite(`
...........m..W....
..........mWWWWW...
.........mWWWKWWW..
........mmWWWWWWWW.
........mWWWWWWWWWw
.......mmWWWWw.www.
.......mWWWWWw.....
RRRRRRRmWWWWWWw....
wWWWWWWWWWWWWWw....
.wWWWWWWWWWWWWw....
..wWWWWWWWWWWw.....
..gGGGGGGGGGGg.....
.wWWWWWWWWWWWWw....
wWWWWWWWWWWWWWWw...`, { W: '#B9773F', w: '#8A5230', m: '#F4C95A', K: '#2E1A14', R: '#C8324A', G: '#F4C95A', g: '#D99A32' }, -3, -14);
const NECK = HORSE.filter(([c, r]) => c >= 4 && r < -HIGH), REST = HORSE.filter(q => !NECK.includes(q));
const LOOKS = { 1: [REST, NECK], [-1]: [mirror(REST), mirror(NECK)] };

export default {
  label: "King's horse",
  size: 'big',
  async travel(spot, g0, start) {
    const g = hurried(g0), me = g.me, p = me.pose;
    const goal = spotPoint(me, spot);
    if (!goal) return;
    const from = placeOn(start, me.x, me.y), dir = Math.sign(goal.x - me.x) || 1, squares = [];
    const part = (px, now) => {
      if (horse.up <= 0) return;
      const { s } = me, { ctx } = env, y = horse.up < 1 ? me.y + Math.round(14 * (1 - horse.up)) * s : me.y - me.jump + HIGH * s;
      ctx.save();
      if (horse.up < 1) { ctx.beginPath(); ctx.rect(me.x - 30 * s, me.y - 60 * s, 60 * s, 60 * s); ctx.clip(); }
      blit(px, me.x, y, s, now, null);
      ctx.restore();
    };
    // Under him: `up` how much of it has come out of the ground (0 to 1).
    const horse = { kind: 'kingshorse', owner: me, up: 0, alpha: 1, draw(now) {
      const { ctx } = env;
      for (const q of squares) { ctx.globalAlpha = q.a; for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) { ctx.fillStyle = (c + r) % 2 ? '#3E66C8' : '#C3D0F0'; ctx.fillRect(Math.round(q.x) + ((c - 2) * 4 + dir * 4) * q.s, Math.round(q.y) + r * 2 * q.s, 4 * q.s, 2 * q.s); } }
      ctx.globalAlpha = 1;
      part(LOOKS[dir][0], now);
    }, drawFront: now => part(LOOKS[dir][1], now) };
    try {
      setShape(me, 'normal', 'front');
      await settingOff(g, start, from, async g => {
        p.eyes = 'down'; await wait(200, g);
        props.add(horse);
        fx.burst(from().x, from().y, me.s, DUST, 6, 9, 0, 300);
        await animate(420, g, t => { const k = easeInOut(t); horse.up = k; me.jump = Math.round(HIGH * k) * me.s; p.sit = k > 0.3; });
        horse.up = 1;
        Object.assign(p, { variant: 'proud', eyes: 'center' });
        await wait(420, g);
      });
      let end = null;
      const see = () => { const q = goalOrShow(me, spot); if (q) end = q; return end; };
      if (!see()) return;
      const a = { x: me.x, y: me.y, s: me.s }, n = clamp(Math.ceil(Math.hypot(end.x - a.x, end.y - a.y) / (LEAP * me.s)), 2, 5);
      for (let k = 0; k < n; k++) {
        // Where this move begins and ends, on the way there. First the long part of it, then the short one round the corner.
        const point = f => { see(); return { x: lerp(a.x, end.x, f), y: lerp(a.y, end.y, f) }; }, far = point(1), steep = Math.abs(far.y - a.y) > Math.abs(far.x - a.x), s1 = spotScale(me, spot);
        p.variant = null; p.eyes = dir > 0 ? 'right' : 'left';
        await animate(430, g, t => {
          const q0 = point(k / n), q1 = point((k + 1) / n), long = Math.min(1, t / 0.62), short = Math.max(0, (t - 0.62) / 0.38), u = easeInOut(long), v = easeInOut(short);
          me.x = lerp(q0.x, q1.x, steep ? v : u); me.y = lerp(q0.y, q1.y, steep ? u : v);
          me.s = Math.max(1, Math.round(lerp(a.s, s1, (k + t) / n)));
          me.jump = HIGH * me.s + 14 * me.s * t * (1 - t);
          for (const q of squares) q.a = Math.max(0, q.a - 0.03);
        });
        me.jump = HIGH * me.s;
        fx.burst(me.x, me.y, me.s, DUST, 5, 8, 0, 260);
        pulse(me, 'squash');
        if (k < n - 1) { squares.push({ x: me.x, y: me.y, s: me.s, a: 1 }); await animate(190, g, () => { see(); for (const q of squares.slice(0, -1)) q.a = Math.max(0, q.a - 0.03); }); }
      }
      see(); Object.assign(me, { x: end.x, y: end.y, s: spotScale(me, spot) });
      squares.length = 0;
      const there = onSpot(g, spot);
      await wait(260, there);
      // He gets off, and has a nod for it.
      p.sit = false;
      await animate(300, there, t => { horse.up = 1 - easeInOut(t); me.jump = (HIGH * (1 - t * t) + 12 * t * (1 - t)) * me.s; });
      me.jump = 0; pulse(me, 'squash');
      props.delete(horse);
      Object.assign(p, { variant: 'proud', eyes: 'center' }); await wait(420, there);
    } finally {
      props.delete(horse);
      if (isCurrent(g)) composed(me); else Object.assign(me, { jump: 0 });
    }
  },
};
