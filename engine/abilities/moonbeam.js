// Coming down on a moonbeam: she steps off into the air, and a shaft of moonlight falls from the sky
// onto the spot below her. It catches her: she sinks down it slowly and softly, upright, arms a
// little out, motes of light drifting up past her, drifting across with it, and touches down on
// the pool of light at the bottom as lightly as a leaf. Then the moonbeam fades. A short drop is
// only a glint and a soft landing.
//
// It's only a way down ("down": true), so it also catches her when she's dropped or the window
// under her goes; asked to go up, she takes the general way up she uses most, or jumps. The light
// is her outfit's (moonlight.js).

import { wait, animate, lerp, rand, pick } from '../core.js';
import { spotPoint, setShape, pulse, resetPose } from '../companion.js';
import { upInstead } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sinkTo } from './descend.js';
import { moonOf, shaftProp, glint, motes } from './moonlight.js';
import { leaves } from './leapshot.js';

const SINK = 16;          // how fast the moonbeam lets her down, her pixels per second
const SHORT = 16;         // a drop shorter than this (her pixels) is only a glint and a soft landing

export default {
  label: 'Comes down on a moonbeam',
  down: true,
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    if (end.y < me.y + 4 * me.s) return upInstead(spot, g, from);
    resetPose(me);                                              // (dropped: she was kicking)
    const s = me.s, light = moonOf(me);
    setShape(me, 'normal', 'front');
    if (end.y - me.y < SHORT * s) {
      Object.assign(p, { legs: 'spread', armL: 'down', armR: 'down', eyes: 'down' });
      glint(me, end.x, end.y - s, { arm: 2, life: 420 });
      end = await sinkTo(g, spot, end, { sink: 36, caught: () => true });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
      pulse(me, 'squash');
      leaves(me, me.x, me.y, 3);
      await wait(200, g);
      return;
    }
    // The moonbeam falls onto the spot below, and catches her.
    const beam = shaftProp(me, { x: me.x, bottom: end.y, w: 9, alpha: 0 });
    let fell = 0, held = false;
    try {
      p.eyes = 'down';
      Object.assign(p, { legs: 'spread', armL: 'down', armR: 'down' });
      end = await sinkTo(g, spot, end, { vy: from ? -12 * s : 0, sink: SINK, caught: () => fell > 220, each: (dt, left) => {
        fell += dt * 1000;
        const ground = spotPoint(me, spot) || end;
        Object.assign(beam, { x: me.x, bottom: ground.y, alpha: Math.min(1, beam.alpha + dt * 3) });
        if (fell > 220 && !held) {                              // caught: a soft burst of light under her feet
          held = true;
          Object.assign(p, { legs: 'stand', eyes: 'center' });
          pulse(me, 'stretch');
          motes(me, me.x, me.y, light, { n: 10, spread: 5, rise: 8 });
        }
        if (held) {
          me.rot = Math.sin(fell / 520) * 0.04;                   // swaying a little in the light
          if (Math.random() < 0.45) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.y + rand(-2, 4) * s, vy: -rand(10, 22) * s, vx: rand(-1.5, 1.5) * s,
            life: rand(400, 700), size: rand(0.35, 0.6), color: pick(light.slice(0, 3)), shrink: true, fade: 0.9 });
          if (left < 6 * s) p.eyes = 'down';
        }
      } });
      // Down, as lightly as a leaf; the moonbeam fades.
      me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      pulse(me, 'squash');
      motes(me, me.x, me.y, light, { n: 8, spread: 6, rise: 4 });
      await animate(500, g, t => { beam.alpha = 1 - t; beam.w = lerp(9, 4, t); });
    } finally {
      props.delete(beam);
      me.rot = 0;
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
