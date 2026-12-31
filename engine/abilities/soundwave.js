// Riding a sound wave, Spotify's way to get somewhere far: the music swells up under its feet into
// a wave of bouncing equalizer bars, which lifts it and carries it over in a long glide, turned a
// little to the side like a surfer with an arm out, little notes spilling off behind. Over the
// spot the wave sinks away under it and sets it down on its feet.

import { clockNow } from '../clock.js';
import { clamp, lerp, easeInOut, easeOut, tick, wait, animate, rand, pick } from '../core.js';
import { spotPoint, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';

const BARS = 9;                                        // bars across the wave, every other column
const MID = '#B9F6CF', BAR = '#1ED760', END = '#16A34A';
const HALF = 3;                                        // the tallest bar reaches this far up and down from the middle
const LINE = 1;                                        // the middle line, this many rows under its feet
const LIFT = HALF + LINE + 1;                          // how high the wave holds it up, in its pixels
const SPEED = 34;                                      // its pixels per second on the way

// The wave it stands in, around (0, 0) under its feet: a sound wave's bars reaching up and down
// from a line just below its feet (the upper halves go behind it), tallest in the middle, each
// bouncing to the music. level (0..1): how far it has swelled up; pace: how fast they bounce.
export function wavePixels(now, level, pace, bars = BARS) {
  const px = [];
  for (let i = 0; i < bars; i++) {
    const c = (i - (bars - 1) / 2) * 2, middle = 1 - Math.abs(c) / (bars + 1);
    const h = Math.round(level * HALF * (0.25 + 0.45 * middle + 0.3 * Math.abs(Math.sin(now * pace / 140 + i * 1.3))));
    for (let r = LINE - h; r <= LINE + h; r++) px.push([c, r, r === LINE ? MID : Math.abs(r - LINE) === h && h > 1 ? END : BAR]);
  }
  return px;
}

export default {
  label: 'Sound wave',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1;
    // The wave is drawn under it, wherever it is.
    const wave = { kind: 'wave', owner: me, level: 0, pace: 1, draw: now => blit(wavePixels(now, wave.level, wave.pace), me.x, me.y - me.jump + me.bob, me.s, now, null) };
    props.add(wave);
    try {
      // The music swells up under its feet and lifts it.
      p.eyes = dir > 0 ? 'right' : 'left';
      pulse(me, 'squash');
      const x0 = me.x, y0 = me.y;
      await animate(450, g, t => { wave.level = easeOut(t); me.y = y0 - LIFT * s * easeOut(t); });
      // Turned a little to the side, its front arm out, it rides the wave over: up above both
      // ends, then down to just over the spot.
      setShape(me, 'side', 'side', dir);
      p.armR = 'hold';
      wave.pace = 1.7;
      end = spotPoint(me, spot) || end;
      const ya = me.y, dur = clamp(Math.hypot(end.x - x0, end.y - ya) / (SPEED * s), 1.6, 4) * 1000;
      const peak = Math.min(ya, end.y - LIFT * s) - 12 * s, t0 = clockNow();
      let nextNote = t0 + 200;
      for (;;) {
        await tick(g);
        const now = clockNow(), t = Math.min(1, (now - t0) / dur);
        end = spotPoint(me, spot) || end;
        me.x = lerp(x0, end.x, easeInOut(t));
        me.y = t < 0.5 ? lerp(ya, peak, easeOut(t / 0.5)) : lerp(peak, end.y - LIFT * s, easeInOut((t - 0.5) / 0.5));
        me.bob = Math.round(Math.sin(now / 130) * 0.6 * s);   // riding the swell
        if (now > nextNote && t < 0.85) {                         // notes spilling off behind it
          nextNote = now + rand(260, 420);
          const art = pick(NOTES).map(([c, r]) => [c, r, pick([BAR, MID])]);
          fx.emit({ kind: 'sprite', art, x: me.x - dir * 9 * s, y: me.y + rand(0, 3) * s, vx: -dir * rand(4, 8) * s, vy: rand(-6, -2) * s,
            life: 900, scale: Math.max(1, Math.round(s * 0.5)), wobble: true });
        }
        if (t >= 1) break;
      }
      me.bob = 0;
      // The wave sinks away under it and sets it down.
      wave.pace = 1;
      const yb = me.y;
      await animate(420, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = end.x; me.y = lerp(yb, end.y, easeInOut(t));
        wave.level = 1 - t;
      });
    } finally {
      props.delete(wave);
      me.bob = 0;
    }
    Object.assign(p, { armR: 'side', eyes: 'center' });
    pulse(me, 'squash');
    setShape(me, 'normal', 'front');
    fx.burst(me.x, me.y, s, [BAR, MID], 6, 5, 0, 320);
    await wait(200, g);
  },
};
