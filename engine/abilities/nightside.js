// Giving the world a spin (Foxi). The fox gives it a push, and round it goes, its face, its land and its sea. It gets
// slower, and stops half way: that's the other side, and there it's night. There are stars, and two eyes that are
// asleep. One of them opens. "Shh!" So the fox turns it on, very quietly, until its face is at the front again.
//
// Only the drawing between the fox's fire is painted over (globeProp), square by square, as the ball it is.

import { may, env, wait, animate, tick, easeInOut, clamp } from '../core.js';
import { pointOf, pulse, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { blendHex } from '../color.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';

const R = 4.7, MID = 6.5;                                     // the world's size and its middle, in the drawing's squares
const NIGHT = { P: '#2B2566', B: '#221C55', D: '#1A1543' }, DAWN = '#FF9A5C', SHUT = '#BDB6F2', STAR = ['#FFE9A8', '#FFFFFF', '#8F86D8'];
const LAND = [[-1.1, 6], [-0.9, 6], [0.05, 9], [0.3, 9], [0, 10], [0.2, 10], [1.5, 7], [1.7, 7], [1.6, 8], [-1.9, 9], [-1.7, 9]];   // its land by day: where round it, and in which row
const STARS = [[-0.95, 6], [0.1, 6], [0.95, 9], [-0.05, 9], [-0.6, 10], [0.55, 10]];                                                  // and by night, from the middle of the night
const around = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
// Which column of an eye a place round the world is in, from the middle of a face: 0 or 1, or -1 beside it.
const eyeAt = (a, x) => { const from = Math.asin((x - 0.5) / R), mid = Math.asin((x + 0.5) / R), to = Math.asin((x + 1.5) / R); return a < from || a >= to ? -1 : a < mid ? 0 : 1; };

// The world as it is turned `turn` (radians), in front of the one in its drawing. open: how the sleeping one's left eye
// is (true: it looks).
function globeProp(me, steady = false) {
  const { art, eyes, arms } = me.design.body, row = eyes.at[0][1], xs = eyes.at.map(([c]) => c - MID);
  const cells = art.flatMap((line, r) => [...line].flatMap((k, c) => (NIGHT[k] ? [[c, r, k]] : [])));
  const globe = { kind: 'globe', owner: me, turn: 0, open: false, drawFront(now) {
    const { body: worn } = me.look.design || me.design;
    const ctx = env.ctx, s = me.s, o = pointOf(me, [0, 0]), X = Math.round(o.x - s / 2), Y = Math.round(o.y - s / 2), low = (me.outfit?.body ?? 'none') !== 'none' ? arms.row : Infinity;
    const starlight = steady ? easeInOut(clamp(1 - Math.abs(around(globe.turn - Math.PI)) / 1.15, 0, 1)) : 0;
    for (const [c, r, k] of cells) {
      if (r >= low) continue;                                                     // (what it wears is in front of that)
      const a = around(Math.asin((c - MID) / R) - globe.turn), day = Math.abs(a) < Math.PI / 2, b = day ? a : around(a - Math.PI);
      if (steady) {
        const night = around(a - Math.PI), dusk = clamp((Math.abs(a) - Math.PI / 2 + 0.5), 0, 1);
        const ink = inkAt(worn, 'front', c, r);
        let light = me.look.color('@' + k, c, r, now, ink), dark = NIGHT[k];
        const alpha = light.slice(7);
        const land = Math.max(0, ...LAND.map(([at, y]) => y === r ? 1 - Math.abs(around(a - at)) / 0.7 : 0));
        if (land > 0) light = blendHex(light, me.look.color('@V', c, r, now), 0.65 * land);
        if (starlight && STARS.some(([at, y]) => y === r && Math.abs(Math.asin((c - MID) / R) - at) < 0.16)) {
          dark = blendHex(dark, STAR[0], 0.8 * starlight);
        }
        const face = (angle, color, shut) => {
          if (r !== row && r !== row + 1) return color;
          const eye = xs.findIndex(x => eyeAt(angle, x) >= 0);
          if (eye < 0 || (shut && r === row)) return color;
          return shut ? SHUT : r === row + 1 && eyeAt(angle, xs[eye]) === (eye ? 0 : 1) ? '#1A1A1A' : '#FFFFFF';
        };
        ctx.fillStyle = blendHex(face(a, light, false), face(night, dark, true), dusk) + alpha;
        ctx.fillRect(X + c * s, Y + r * s, s, s);
        continue;
      }
      let color = day ? me.look.color('@' + k, c, r, now, inkAt(worn, 'front', c, r)) : NIGHT[k];
      if (Math.abs(Math.abs(a) - Math.PI / 2) < 0.13) color = DAWN;
      const side = xs.findIndex(x => eyeAt(b, x) >= 0), col = side < 0 ? -1 : eyeAt(b, xs[side]);
      if (day && LAND.some(([at, y]) => y === r && Math.abs(around(a - at)) < 0.12)) color = me.look.color('@V', c, r, now);
      if (!day) { const i = STARS.findIndex(([at, y]) => y === r && Math.abs(b - at) < 0.13); if (i >= 0) color = STAR[Math.floor(now / 420 + i * 1.7) % 3]; }
      if (col >= 0 && (r === row || r === row + 1)) {
        if (day || (globe.open && side === 0)) color = r === row + 1 && col === (side ? 0 : 1) ? '#1A1A1A' : '#FFFFFF';
        else if (r === row + 1) color = SHUT;
      }
      ctx.fillStyle = color;
      ctx.fillRect(X + c * s, Y + r * s, s, s);
    }
  } };
  props.add(globe);
  return globe;
}

// The night side rolls into view, dozes, and rolls on into daylight.
async function quiet(g) {
  const me = g.me, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  let globe = null;
  try {
    await wait(650, g);
    globe = globeProp(me, true);
    globe.alpha = 0;
    await animate(950, g, t => { globe.alpha = easeInOut(t); });
    await animate(3650, g, t => { globe.turn = Math.PI * easeInOut(t); });
    await wait(2000, g);
    await animate(3650, g, t => { globe.turn = Math.PI * (1 + easeInOut(t)); });
    await animate(950, g, t => { globe.alpha = 1 - easeInOut(t); });
  } finally {
    if (globe) props.delete(globe);
    me.target = target;
  }
}

export default {
  label: 'Spins globe',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    let globe = null;
    try {
      // A push...
      p.armR = 'up';
      await animate(380, g, t => { me.rot = -0.12 * easeInOut(t); });
      globe = globeProp(me);
      p.armR = 'side';
      p.pace = 1.8;
      pulse(me, 'stretch');
      // ...and round and round, until it stops, half way.
      const far = 5 * Math.PI;
      await animate(2400, g, t => { globe.turn = far * (1 - (1 - t) ** 2.4); me.rot = -0.12 * Math.max(0, 1 - t * 5) + 0.05 * Math.sin(t * 20) * (1 - t); });
      me.rot = 0;
      p.pace = 0.5;
      const head = () => me.y - (me.shape.bh + me.shape.leg) * s;
      await wait(450, g);
      fx.zed(me.x + 3 * s, head() + 4 * s, s);
      await wait(850, g);
      fx.zed(me.x + 3 * s, head() + 4 * s, s);
      await wait(700, g);
      // One of them wakes up.
      globe.open = true;
      await wait(750, g);
      await say(g, 'Shh!', 850);
      globe.open = false;
      await wait(350, g);
      // Quietly, now.
      p.armL = p.armR = 'up';
      await animate(1800, g, t => { const steps = 5, k = t * steps, i = Math.floor(k); globe.turn = far + Math.PI * Math.min(1, (i + easeInOut(Math.min(1, (k - i) * 1.6))) / steps); });
      globe.turn = 0;
      await tick(g);
      p.eyes = 'center';
      props.delete(globe);
      p.armL = p.armR = 'side';
      p.pace = 1;
      await wait(350, g);
      p.eyes = 'closed';
      await wait(420, g);
    } finally {
      if (globe) props.delete(globe);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', pace: 1 });
      me.rot = 0;
    }
  },
};
