// Off on a leaf, carried on the breeze: a big green leaf comes fluttering down beside it, it glides
// aboard, and a breeze gets up (little white streaks blowing past) and lifts the leaf. Off it drifts
// through the air with the snail riding on top, side-on: up over whatever is between, across and
// down to where it's going (the road waterway.js works out), swaying from side to side and tilting
// with each sway like a falling leaf. It settles on the spot, the snail slides off, and the breeze
// carries the leaf away.

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut, easeInOut } from '../core.js';
import { spotPoint, setShape } from '../companion.js';
import { walkOn, baseOf, fallDown } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite, linePx } from '../pixels.js';
import * as fx from '../particles.js';
import { road } from './waterway.js';
import { drawTurned } from './weapons.js';

const SPEED = 13;                 // its pixels per second through the air (it glides at about 5.5)
const SWAY = 3;                   // how far the leaf sways to each side (its pixels),
const TILT = 0.12;                // how far it tilts with a sway (radians),
const LIFT = 1.5;                 // how much higher it is at the end of a sway (its pixels)
const SWAY_MS = 1800;             // and how long a sway there and back takes
const RIDE = 2;                   // how far above the ground the leaf holds the snail (its pixels)
const AWAY = 1100;                // how long the breeze takes to carry the leaf off at the end (ms)
// The leaf seen from the side, its ends curled up; the snail's feet are at (0, 0).
const LEAF = sprite([
  'G..................G',
  'GG...............GGg',
  '.gGGvGGGGvGGGGvGGGg.',
  '..ggGGGGGGGGGGGGgg..',
  '....gggggggggggg....',
].join('\n'), { G: '#6DBB4A', g: '#4E9A3A', v: '#A6DB7E' }, -10, -3);
const BREEZE = ['#FFFFFF', '#E6F2F8'];
const DUST = ['#E9E2D8', '#D8CFC2'];

// A puff of the breeze: a little white streak blowing past, the way it's going.
function breeze(me, dir) {
  const s = me.s, u = Math.max(1, Math.round(s / 2));
  fx.emit({ kind: 'sprite', art: linePx(0, 0, Math.round(rand(2, 5)), 0, pick(BREEZE)), x: me.x - dir * rand(10, 18) * s, y: me.y - rand(0, 14) * s,
    vx: dir * rand(14, 22) * s, vy: rand(-1, 1) * s, life: rand(420, 620), scale: u, fade: 0.6 });
}

// The leaf: on its surface where it lands (`fall` 1 to 0 while it flutters down to it), under the
// snail's feet (`under`, turning with it), or let go at `at` (the breeze carries it off from `off`).
function leafProp(me, ledge, x, dir) {
  const q = ledge.geom(), o = { kind: 'leafboat', owner: me, ledge, dx: x - q.x1, under: false, fall: 1, at: null, off: 0 };
  o.draw = now => {
    const s = me.s;
    let X, Y, turn = 0, alpha = 1;
    if (o.under) { X = me.x; Y = me.y - me.jump; turn = me.rot; }
    else if (o.at) {                                   // off on the breeze, tumbling and fading
      const k = clamp((now - o.off) / AWAY, 0, 1);
      X = o.at.x + dir * 30 * s * k + Math.sin(k * 7) * 2 * s; Y = o.at.y - 14 * s * k * (2 - k);
      turn = dir * (0.5 * k + 0.2 * Math.sin(k * 7)); alpha = 1 - k * k;
    } else {                                           // fluttering down to the ground, or lying on it
      const g = o.ledge.geom() || q, k = 1 - o.fall;
      X = g.x1 + o.dx + Math.sin(k * 9) * 4 * s * o.fall; Y = g.y - RIDE * s - o.fall * 26 * s;
      turn = 0.3 * Math.sin(k * 9 + 1) * o.fall;
    }
    if (alpha <= 0) return;
    const ctx = env.ctx, a = ctx.globalAlpha;
    ctx.globalAlpha = a * alpha;
    if (Math.abs(turn) < 0.002) blit(LEAF, X, Y, s, now, null);
    else drawTurned(LEAF, X + s / 2, Y + s / 2, s, turn, null, now);   // (around the middle of its (0, 0) pixel)
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

export default {
  label: 'Rides a leaf on the breeze',
  async travel(spot, g, from) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    const ledge = from || (me.anchor && baseOf(me.anchor));
    const q = ledge?.geom();
    if (!end || !q) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    // The leaf lands just ahead (or where it is, with no room ahead).
    const leaf = leafProp(me, ledge, clamp(me.x + dir * 9 * s, q.x1 + 6 * s, q.x2 - 6 * s), dir);
    const ground = () => ledge.geom() || q;
    let next = 0;
    const blow = () => { const now = clockNow(); if (now > next) { next = now + rand(280, 520); breeze(me, dir); } };
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = 'up';
      await animate(900, g, t => { leaf.fall = 1 - easeOut(t); });
      leaf.fall = 0;
      p.eyes = 'center';
      fx.burst(ground().x1 + leaf.dx, ground().y, s, DUST, 4, 4, 0, 240);
      // Aboard, with a little hop up onto it.
      await walkOn(ledge, ground().x1 + leaf.dx, g, { stayTurned: true });
      leaf.under = true;
      await animate(240, g, t => { me.jump = Math.sin(Math.PI * t) * 1.5 * s + RIDE * s * t; });
      me.y -= RIDE * s; me.jump = 0;
      // A breeze gets up, and the leaf rocks on it.
      me.rotAround = 'feet';
      await animate(700, g, t => { me.rot = -dir * 0.05 * Math.sin(t * 2 * Math.PI); blow(); });
      // Off it drifts, swaying, along a road that follows the spot if its window moves.
      end = spotPoint(me, spot) || end;
      const a = { x: me.x, y: me.y }, onLeaf = e => ({ x: e.x, y: e.y - RIDE * s });
      let path = road(a, onLeaf(end), s);
      const ms = clamp(Math.hypot(end.x - a.x, end.y - a.y) / (SPEED * s), 2.5, 7) * 1000;
      await animate(ms, g, t => {
        const e = spotPoint(me, spot);
        if (e && (e.x !== end.x || e.y !== end.y)) { end = e; path = road(a, onLeaf(end), s); }
        const at = path(easeInOut(t)), calm = Math.sin(Math.PI * t), w = (2 * Math.PI * t * ms) / SWAY_MS;
        me.x = at.x + Math.sin(w) * SWAY * s * calm;
        me.y = at.y - Math.sin(w) ** 2 * LIFT * s * calm;            // higher at the ends of a sway
        me.rot = -Math.sin(w) * TILT * calm;
        blow();
      });
      me.rot = 0;
      // Down on the spot it slides off, and the breeze carries the leaf away. (Where it was going
      // is gone: down it drops, from the leaf.)
      Object.assign(leaf, { under: false, at: { x: me.x, y: me.y }, off: clockNow() });
      const pt = spotPoint(me, spot);
      if (!pt) { await fallDown(g); return; }
      await animate(260, g, t => { const e = spotPoint(me, spot) || pt; me.x = e.x; me.y = lerp(e.y - RIDE * s, e.y, easeOut(t)); });
      await wait(AWAY - 260, g);
    } finally {
      props.delete(leaf);
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      p.eyes = 'center';
    }
  },
};
