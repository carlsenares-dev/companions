// The endless run, Dino's way to get somewhere far: off it runs toward it, and the
// game's ground rolls out under its feet as it goes (the line with its bumps, dashes and pebbles),
// on through the air past the end of what it stood on, and is gone again a little way behind it,
// dust kicking up at its heels. On a long run a cactus may pop up in its path, and it jumps it
// without breaking its stride. Near the spot it jumps down (or up) onto it.

import { clockNow } from '../clock.js';
import { may, tick, wait, animate, chance } from '../core.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { runLook, spriteJump } from './runner.js';
import { groundProp, cactusPx, kick } from './runnergame.js';

const SPEED = 30;                // its pixels per second
const STEP = 2.4;                // its pixels per frame of its legs
const AHEAD = 20, BEHIND = 26;   // the ground, ahead of its middle and behind it (its pixels)
const LAND = 18;                 // it jumps for the spot from this far before it (its pixels across)
const JUMP = 800, HIGH = 22;     // its jump over a cactus: ms in the air, and how high
const LEAP_AT = 11;              // it jumps as the cactus gets this close

export default {
  label: 'Endless run',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1, y = me.y, start = me.x;
    let ground = null, cactus = null;
    try {
      if (dir * (end.x - me.x) > (LAND + 8) * s && may(g, 'big')) {
        setShape(me, 'side', 'side', dir);
        await wait(160, g);
        ground = groundProp(me, { x: me.x, y, w: 0, s });
        let last = clockNow(), stride = 0, jumpAt = null, nextKick = 0;
        for (;;) {
          await tick(g);
          const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000);
          last = now;
          end = spotPoint(me, spot) || end;
          const left = dir * (end.x - dir * LAND * s - me.x);
          if (left <= 0 && jumpAt === null) break;
          me.x += dir * (jumpAt !== null ? SPEED * s * dt : Math.min(left, SPEED * s * dt));   // (it doesn't stop in the air)
          me.y = y;
          stride += SPEED * dt / STEP;
          // The ground under it: from where it started (or a little way behind it) to just ahead,
          // on the pixel grid where it lies, so it stays put as it rolls out.
          const back = me.x - dir * BEHIND * s, front = me.x + dir * AHEAD * s;
          const lo = Math.floor((dir > 0 ? Math.max(back, start - 8 * s) : front) / s) * s;
          const hi = dir > 0 ? front : Math.min(back, start + 8 * s);
          Object.assign(ground, { x: lo, w: Math.max(0, hi - lo), scroll: lo / s });
          // A cactus pops up ahead on a long run, and it jumps it.
          if (!cactus && left > 56 * s && chance(dt * 0.5)) {
            cactus = { kind: 'cactus', owner: me, x: front - dir * 3 * s, y, rise: 0 };
            cactus.draw = now2 => blit(cactusPx('small', cactus.rise), cactus.x, cactus.y, s, now2, me.look);
            props.add(cactus);
          }
          if (cactus) {
            cactus.rise = Math.min(1, cactus.rise + dt * 4);
            const gap = dir * (cactus.x - me.x) / s;
            if (gap <= LEAP_AT && !cactus.jumped) { cactus.jumped = true; jumpAt = now; }
            if (gap < -BEHIND) { props.delete(cactus); cactus = null; }
          }
          if (jumpAt !== null) {
            const t = (now - jumpAt) / JUMP;
            if (t >= 1) { jumpAt = null; me.jump = 0; } else { me.jump = 4 * HIGH * s * t * (1 - t); p.variant = null; }
          }
          if (jumpAt === null) {
            p.variant = runLook(stride);
            if (now > nextKick) { kick(me, dir); nextKick = now + 120; }
          }
        }
        p.variant = null;
      }
      // Down (or up) onto the spot.
      const drop = end.y - me.y;
      await spriteJump(g, () => spotPoint(me, spot), { toScale: spotScale(me, spot), over: drop < 0 ? 10 : 6, dust: true,
        ms: Math.min(1000, 420 + Math.hypot(end.x - me.x, drop) / s * 4) });
      if (ground) { const gr = ground; await animate(250, g, t => { gr.alpha = 1 - t; }); }
    } finally {
      for (const o of [ground, cactus]) if (o) props.delete(o);
      p.variant = null; me.jump = 0;
    }
  },
};
