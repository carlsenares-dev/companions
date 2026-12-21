// Flying on golden wings (Medusa). The Gorgons of the oldest tales have wings of gold: she turns
// to where she's going, golden wings unfurl from her back in a glint, and with a few strong beats
// she's up, flying upright in a high arc with her tail trailing behind her (her side view's "fly"
// look), to glide in and land; the wings fold away in a shower of golden feathers.
//
// Any way: up, down or across. The wings are drawn from her palette's W, w and v (light, middle,
// dark), so a skin of her own can give her other wings (bronze, stone, tiles).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape, pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';

const SPEED = 42;            // how fast she flies, her pixels per second
// A wing pointing up from its root (the middle of its last row), its feathers along its back edge.
const WING = [
  '......W',
  '.....WW',
  '....WWw',
  '...WWwv',
  '..WWwWv',
  '.WWwWv.',
  'WWwWwv.',
  'WWWwv..',
  'WWwv...',
  '.Wwv...',
  '.WWv...',
  '..Wv...',
];
const ROOT = [2, 11];
const wingPx = far => WING.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - ROOT[0], r - ROOT[1], far ? `@~${ch}` : `@${ch}`]])));
const NEAR = wingPx(false), FAR = wingPx(true);
const FOLDED = -2.9, RAISED = -0.5, DOWN = -1.8;     // the wings' turn: folded down her back, raised high, swept down

// Golden feathers and glints off her wings, in her wings' colors.
export const feathersOf = me => ['@W', '@w', '@v'].map(t => me.look.color(t, 0, 0, 0));

// Where her wings join her back: the top of her back in her side view.
function shoulder(me) {
  const back = me.design.body.side?.back;
  return pointOf(me, back ? [back.col, back.rows[0]] : [Math.floor(me.shape.bw / 2), Math.floor(me.shape.bh * 0.65)]);
}

// Her wings as a prop: `open` 0 (folded) .. 1 (spread), beating with `beat` 0..1 (raised .. swept
// down). Drawn only side-on: the far wing behind her, the near one over her back (it reaches back,
// away from her face).
export function wingsOn(me) {
  const w = { kind: 'wings', owner: me, alpha: 1, open: 0, beat: 0 };
  const wing = (px, dx, extra, now) => {
    if (me.alpha <= 0 || me.view !== 'side') return;
    const at = shoulder(me), dir = me.face < 0 ? -1 : 1;
    const turn = lerp(FOLDED, lerp(RAISED, DOWN, w.beat), w.open) + extra;
    drawTurned(dir < 0 ? px.map(([c, r, t]) => [-c, r, t]) : px, at.x - dir * dx * me.s, at.y, me.s, dir * turn, me.look, now);
  };
  w.draw = now => wing(FAR, 1, 0.3, now);
  w.drawFront = now => wing(NEAR, 0, 0, now);
  props.add(w);
  return w;
}

// A glint and a few golden feathers at her back.
function shimmer(me, n) {
  const at = shoulder(me), s = me.s, colors = feathersOf(me);
  fx.burst(at.x, at.y - 3 * s, s, colors, n, 8, 25, 520);
  fx.star(at.x - (me.face || 1) * 3 * s, at.y - 6 * s, 420);
}

export default {
  label: 'Flies on golden wings',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s = me.s, dir = Math.sign(end.x - me.x) || 1;
    let wings = null;
    try {
      // Turned the way she's going, her wings unfurl.
      setShape(me, 'side', 'side', dir);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(200, g);
      wings = wingsOn(me);
      shimmer(me, 8);
      await animate(320, g, t => { wings.open = easeOut(t); });
      // A crouch, and up she goes on a few strong beats.
      pulse(me, 'sideSquash');
      p.variant = 'fly';
      const x0 = me.x, y0 = me.y;
      end = spotPoint(me, spot) || end;
      const peak = Math.min(y0, end.y) - clamp(Math.abs(end.x - x0) * 0.25, 10 * s, 30 * s);
      const ms = clamp(Math.hypot(end.x - x0, end.y - y0) / (SPEED * s), 1.1, 5) * 1000;
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), x = lerp(x0, end.x, k);
        // (a curve through the peak: up first, down onto the spot at the end)
        const y = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * (2 * peak - (y0 + end.y) / 2) + k * k * end.y;
        me.x = x; me.y = y;
        // Strong beats going up, slower ones across, and spread wide gliding in at the end.
        const gliding = t > 0.78;
        const pace = t < 0.3 ? 110 : 160;
        wings.beat = gliding ? lerp(wings.beat, 0.45, 0.2) : 0.5 + 0.5 * Math.sin((t * ms) / pace);
        me.bob = gliding ? 0 : Math.round(Math.sin((t * ms) / pace) * 0.8 * s);
        me.rot = dir * 0.06;
        if (Math.random() < 0.06) { const at = shoulder(me); fx.emit({ kind: 'square', x: at.x - dir * rand(2, 6) * s, y: at.y + rand(-2, 3) * s, vx: -dir * rand(2, 6) * s, vy: rand(2, 6) * s, life: rand(400, 700), size: 0.5, color: pick(feathersOf(me)), fade: 0.9 }); }
      });
      me.x = end.x; me.y = end.y; me.bob = 0; me.rot = 0;
      // She lands, and the wings fold away in a shower of feathers.
      p.variant = null;
      pulse(me, 'sideSquash');
      fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 300);
      await wait(180, g);
      await animate(260, g, t => { wings.open = 1 - easeInOut(t); });
      shimmer(me, 10);
      props.delete(wings); wings = null;
      await wait(200, g);
    } finally {
      if (wings) props.delete(wings);
      if (p.variant === 'fly') p.variant = null;
      me.rot = 0; me.bob = 0;
    }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
    await wait(160, g);
  },
};
