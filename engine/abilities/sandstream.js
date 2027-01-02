// An hourglass on its way (Trickle): it runs off as sand, only that this sand runs up. Its lid comes apart first, then the glass, then
// the rest of it, and all of it goes up in one thin stream and over to where it wants to be. There it runs in again from above, and the
// glass fills itself with an hourglass, from the bottom up. What was above is above again, to the grain.

import { env, animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { letterColor } from './fire.js';
import { onSpot, placeOn, settingOff } from './footing.js';
import { hurried } from './souls.js';
import { grains, keepsHat, sandOf, showing } from './runningsand.js';

const H = 15, SPEED = 78;                  // its rows; its pixels per second along the way
const RUNS = 620;                          // ms it takes to run off, and to run in
const PLAIN = { N: '#9A5730', o: '#C67C45', G: '#CFEAF2', g: '#8FC3D6', t: '#FFDD78', S: '#F3B736', s: '#D88F22' };
// What each row of it turns into, as it follows the others in the stream.
const ROWS = ['oN', 'Nn', 'GS', 'gS', 'St', 'St', 'sS', 'tS', 'sS', 'St', 'tS', 'GS', 'gS', 'oN', 'Nn'];

// The stream: everything on the way from `tail` to `head`, both 0 (where it left) to 1 (where it's going). way() is that way: three points.
function streamProp(me, way) {
  const o = { kind: 'sandstream', owner: me, tail: 0, head: 0, drawFront(now) {
    const { ctx } = env, { s } = me, [a, b, c] = way(), long = lengthOf([a, b, c]) / s, n = Math.ceil(long), from = Math.ceil(o.tail * n), to = Math.floor(o.head * n);
    let last = null;
    for (let i = from; i <= to; i++) {
      const q = bend(a, b, c, i / n), x = Math.round((q.x - a.x) / s) * s + a.x, y = Math.round((q.y - a.y) / s) * s + a.y;
      if (last && last.x === x && last.y === y) continue;
      last = { x, y };
      // (Its colors go along with it: what is at the front now was its lid.)
      const row = clamp(Math.floor((to - i) / Math.max(1, o.long) * H), 0, H - 1), pair = ROWS[row], ch = pair[(to - i) % 3 ? 0 : 1];
      ctx.fillStyle = (to - i) % 7 === 2 ? color('t') : color(ch);
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
      // (Here and there a grain beside it.)
      const k = (to - i) % 11;
      if (k === 4 || k === 9) ctx.fillRect(Math.round(x - s / 2 + (k === 4 ? s : -s)), Math.round(y - s / 2), s, s);
    }
  }, long: 1 };
  const color = ch => letterColor(me, ch) || PLAIN[ch] || PLAIN.S;
  props.add(o);
  return o;
}
const bend = (a, b, c, t) => ({ x: lerp(lerp(a.x, b.x, t), lerp(b.x, c.x, t), t), y: lerp(lerp(a.y, b.y, t), lerp(b.y, c.y, t), t) });
function lengthOf([a, b, c]) {
  let long = 0, last = a;
  for (let k = 1; k <= 24; k++) { const q = bend(a, b, c, k / 24); long += Math.hypot(q.x - last.x, q.y - last.y); last = q; }
  return long;
}

export default {
  label: 'Runs upward',
  size: 'medium',
  async travel(spot, g0, start) {
    const g = hurried(g0), me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    me.moving = true;
    const s = me.s, ledge = start && baseOf({ ledge: start, rest: 'stand' }), from = placeOn(ledge, me.x, me.y);
    await keepsHat(g, async hat => {
      // (From when on it is a stream, and how much is above in that: no time goes by for it until it stands there again.)
      let stream = null, since = null, up = 0;
      // Its rows from k on are there.
      const rows = k => { const n = Math.round(k); p.variant = n > 0 ? 'bare' : null; showing(g, n > 0 ? { up, runs: 0, face: 0, from: n } : { up, runs: false }); return n; };
      try {
        p.eyes = 'up';
        await settingOff(g, ledge, from, async g => {
          await wait(260, g);
          p.eyes = 'closed';
          await wait(160, g);
        });
        since = clockNow();
        up = grains(me);
        // From the middle of its top, up, and down onto the middle of where it will be.
        const high = spotScale(me, spot);
        let gone = 0, there = H;
        const way = () => {
          end = spotPoint(me, spot) || end;
          const a = { x: from().x, y: from().y - (H - gone) * s }, c = { x: end.x, y: end.y - (H - there) * high }, peak = Math.min(from().y - H * s, end.y - H * high) - clamp(Math.abs(c.x - a.x) * 0.15, 6 * s, 20 * s);
          return [a, { x: lerp(a.x, c.x, 0.5), y: Math.min(peak, 2 * peak - (a.y + c.y) / 2) }, c];
        };
        stream = streamProp(me, way);
        const runs = RUNS, far = Math.max(lengthOf(way()) / (SPEED * s) * 1000, runs + 120), all = far + runs;
        stream.long = RUNS / far * lengthOf(way()) / s;
        let over = false;
        await animate(all, g, t => {
          const ms = t * all;
          if (!over && ms >= runs) {                                  // all of it is on its way
            over = true;
            Object.assign(me, { s: high });
          }
          if (over) { me.x = end.x; me.y = end.y; } else { me.x = from().x; me.y = from().y; }
          gone = Math.min(H, ms / runs * H);
          there = ms < far ? H : H * (1 - (ms - far) / runs);
          rows(over ? there : gone);
          stream.head = Math.min(1, ms / far);
          stream.tail = Math.max(0, (ms - runs) / far);
          // (Its hat floats along on the front of it, and comes down on top when there is a top.)
          const q = bend(...way(), stream.head);
          hat.at = { x: q.x, y: q.y };
        });
        props.delete(stream); stream = null;
        hat.at = null;
        rows(0);
        p.eyes = 'closed';
        await wait(140, onSpot(g, spot));
        p.eyes = 'center';
        await wait(160, onSpot(g, spot));
      } finally {
        if (stream) props.delete(stream);
        hat.at = null;
        p.variant = null; p.eyes = 'center';
        showing(g, null);
        if (since !== null) sandOf(me).at += clockNow() - since;
      }
    });
  },
};
