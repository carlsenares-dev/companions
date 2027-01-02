// A big jump, Dino's way up (or anywhere far): it crouches low (its ducking look), then
// springs up in one big jump with its legs together, as in its game, and lands with a puff of
// dust. Too high or too far for one jump, it goes in stages: a little stretch of the game's ground
// appears in the air where it comes down, it lands on it and springs on, and that ground is gone
// behind it.

import { may, wait, animate, lerp, clamp } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { showLook, spriteJump } from './runner.js';
import { groundProp } from './runnergame.js';

const UP = 64, ACROSS = 110;     // one jump goes at most this high and this far (its pixels)
const PAD = 20;                  // a stretch of ground to land on in between (its pixels)

// Gone in a moment.
const fadeOut = (g, o) => animate(300, g, t => { o.alpha = 1 - t; }).finally(() => props.delete(o));

export default {
  label: 'Big jump',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s;
    const end = spotPoint(me, spot);
    if (!end) return;
    const x0 = me.x, y0 = me.y;
    const n = !may(g, 'big') ? 1 : Math.max(1, Math.ceil(Math.max(Math.abs(end.x - x0) / (ACROSS * s), (y0 - end.y) / (UP * s))));
    let pad = null;
    const left = [];
    try {
      for (let i = 1; i <= n; i++) {
        const last = i === n;
        const stop = last ? null : { x: lerp(x0, end.x, i / n), y: lerp(y0, end.y, i / n) };
        // Down low to spring...
        if (me.design.body.variants?.duck) { showLook(me, 'duck'); await wait(180, g); showLook(me, null); }
        // ...and up, toward ground that appears where it comes down (or the spot itself).
        const from = pad;
        pad = stop && groundProp(me, { x: stop.x - (PAD / 2) * s, y: stop.y, w: PAD * s, s });
        if (pad) { pad.alpha = 0; left.push(pad); }
        const to = stop ? () => stop : () => spotPoint(me, spot), there = to() || end;
        const ms = clamp(420 + Math.hypot(there.x - me.x, there.y - me.y) / s * 5, 560, 1000);
        const fading = from ? fadeOut(g, from) : null;
        fading?.catch(() => {});
        const shown = pad ? animate(300, g, t => { pad.alpha = t; }) : null;
        shown?.catch(() => {});
        await spriteJump(g, to, { toScale: last ? spotScale(me, spot) : me.s, over: last ? 10 : 14, ms, dust: true, stayTurned: !last });
        await shown; await fading;
      }
    } finally {
      for (const o of left) props.delete(o);
      me.pose.variant = null;
    }
  },
};
