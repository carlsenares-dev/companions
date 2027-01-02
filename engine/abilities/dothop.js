// Over the three dots (Disco), its way to get somewhere far: "..." comes up in front of it, going up and down as when
// somebody is typing, and it hops from dot to dot. The one it has left flies on ahead and is the next but two, so
// three are enough for any way, up or down as well. Each takes on another color as it lands on it, and keeps it. At the other
// end the last hop takes it down onto its feet, and the dots pop.

import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { clockNow } from '../clock.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { keptAt, placeOn, settingOff } from './footing.js';

const REST = '#9A9DA8', SHADE = '#747784', LIT = ['#5865F2', '#57F287', '#FEE75C', '#EB459E', '#3FA9F5', '#ED4245'];
const DOT = ['.####.', '######', '######', '######', '######', '.####.'];
const STEP = 15, HIGH = 6;                   // from one dot to the next, and how high it hops (its pixels)
const LONGEST = 2500;                        // ms for all the hops

export { LIT };
export function drawDot(ctx, s, color, hop = 0) {
  DOT.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch !== '#') return;
    ctx.fillStyle = color ? (r === 1 && c === 2 ? '#FFFFFF' : color) : hop > 1 ? '#C9CCD6' : r === 5 || c === 5 ? SHADE : REST;
    ctx.fillRect((c - 3) * s, (r - 3) * s, s + 0.4, s + 0.4);
  }));
}

export default {
  label: 'Three dots',
  size: 'big',
  async travel(spot, g, start) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y, from = placeOn(start, x0, y0), dir = Math.sign(end.x - x0) || 1;
    const hops = clamp(Math.round(Math.hypot(end.x - x0, end.y - y0) / (STEP * s)), 4, 11), ms = clamp(LONGEST / hops, 210, 400);
    // Where its feet are after `i` hops: the dots make a low bow over a straight line from here to there, wherever that is now.
    const at = i => {
      end = spotPoint(me, spot) || end;
      const t = i / hops, a = from();
      return { x: lerp(a.x, end.x, t), y: lerp(a.y, end.y, t) - (i > 0 && i < hops ? 5 + 7 * Math.sin(Math.PI * t) : 0) * s };
    };
    // Each dot: the hop it's for (`i`), where it flies from, since when, and how lit it is.
    const dots = [1, 2, 3].map(i => ({ i, from: null, since: 0, size: 0, lit: 0, color: LIT[0], sink: 0 }));
    const line = { kind: 'dots', owner: me, alpha: 1, typing: 1, draw(now) {
      const ctx = env.ctx;
      dots.forEach((d, n) => {
        if (d.size <= 0.05) return;
        const to = at(d.i), f = d.from ? clamp((now - d.since) / 340, 0, 1) : 1, k = easeInOut(f);
        const beat = (now / 620 - n * 0.16) % 1, hop = beat > 0 && beat < 0.45 ? Math.sin(beat / 0.45 * Math.PI) * 2.5 * line.typing : 0;
        const x = d.from ? lerp(d.from.x, to.x, k) : to.x, y = (d.from ? lerp(d.from.y, to.y, k) - 9 * s * Math.sin(Math.PI * f) : to.y) + (d.sink - hop) * s;
        const X = Math.round(x), Y = Math.round(y + 3 * s);
        ctx.save();
        ctx.translate(X, Y); ctx.scale(d.size, d.size);
        drawDot(ctx, s, d.lit > 0 && d.color, hop);
        ctx.restore();
      });
    } };
    props.add(line);
    try {
      await settingOff(g, start, from, async g => {
        // "..."
        setShape(me, 'normal', 'front');
        p.eyes = dir > 0 ? 'right' : 'left';
        await animate(640, g, t => { dots.forEach((d, n) => { d.size = popIn(clamp(t * 4 - n * 0.7, 0, 1)); }); });
        pulse(me, 'squash');
        await wait(110, g);
      });
      line.typing = 0;
      for (let i = 0; i < hops; i++) {
        const last = i === hops - 1, under = dots.find(d => d.i === i), next = dots.find(d => d.i === i + 1), color = LIT[i % LIT.length];
        const a = at(i);
        // The one it leaves goes on ahead, or pops when there are enough.
        if (under) {
          under.sink = 0;
          if (i + 3 < hops) Object.assign(under, { from: a, since: clockNow(), i: i + 3 });
          else { under.size = 0; fx.burst(a.x, a.y + 2 * s, s, [under.color, '#FFFFFF'], 7, 8, 0, 320); }
        }
        p.armL = p.armR = 'up';
        await animate(ms, g, t => {
          const b = at(i + 1);
          me.x = lerp(a.x, b.x, t);
          me.y = lerp(a.y, b.y, t) - 4 * HIGH * s * t * (1 - t);
          if (t > 0.6) p.armL = p.armR = 'side';
        });
        pulse(me, 'squash');
        if (last || !next) continue;
        Object.assign(next, { from: null, lit: 1, color, sink: 1 });
        fx.burst(me.x, me.y + s, s, [color, '#FFFFFF'], 5, 7, 0, 260);
        me.y += s;
        await wait(50, g);
      }
    } finally {
      props.delete(line);
      p.armL = p.armR = 'side'; p.eyes = 'center';
    }
    fx.burst(me.x, me.y, s, LIT, 8, 7, 0, 340);
    await wait(180, keptAt(g, () => at(hops)));
  },
};
