// A portrait. A friend sits for her, she takes her own frame for it, and looks, and paints, and looks. It is a very good likeness. Only,
// she has seen just one painting in her life, and so it has her hair, and her hands, and her smile.
//
// With nobody about she paints whoever is there. It's her.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its drawing, its eyes, a hop).
// portrait() is the scene with both run tokens, her own first.

import { env, wait, animate, lerp, rand, pick, isCurrent, still } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { placeOn } from './footing.js';
import { roomBeside } from './roombeside.js';
import { pictureProp, drawSomebody, comeDown, hangUp, takeDown, withFriend, FRAME, UNDER } from './monaparts.js';

const PAINTS = ['#B05A50', '#BFCFA6', '#5F8C86', '#E0C789', '#43291B', '#F4D6A4'];
const UP = 3;                    // how high the canvas hangs, to paint at (her pixels)
const FACE = ['F', 'f', 'p', 'q', 'r', 's', 'u', 'v', 'P', 'Q', 'R', 'O', 'U', 'V', 't', 'G', 'g', 'd', ...'12345678'];
const NO_FACE = Object.fromEntries(FACE.map(ch => [ch, 'z']));

// The friend as she sees it: itself in the middle, as large as there's room for, and over it all that a portrait has.
function likeness(me, F) {
  return (now, s, box) => {
    const { bw, bh } = F.shapes.normal, size = Math.max(1, Math.min(s, Math.floor(s * 11 / Math.max(bw, bh - 3)))), top = Math.max(1, 6.5 - bh * size / s / 2);
    box(-2, 10, 7, 3, '#4B5A32');
    drawSomebody(F, now, { x: (bw % 2 ? 0 : s / 2) + (s - size) / 2, y: top * s + (bh + F.shapes.normal.leg) * size, s: size, legs: 'none' });
    drawSomebody(me, now, { x: 0, y: (FRAME + UNDER) * s, s, legs: 'none', letters: NO_FACE });
    box(-1, 12, 3, 1, '#F4D6A4');
  };
}

// Her brush: from her hands to where she paints, on the canvas `c`.
function brushProp(me, c, side) {
  const o = { kind: 'monabrush', owner: me, k: 0, on: true, color: PAINTS[0] };
  o.tip = () => { const q = c.at(); return q && { x: q.x + (0.5 + (2.5 - side * 5) * 0.4 + 2.5 * Math.sin(o.k * 9)) * q.s, y: q.y - (FRAME - 2 - 8 * (o.k % 1)) * q.s }; };
  o.drawFront = () => {
    const to = o.on && o.tip(), { s } = me, x0 = me.x + side * 5 * s, y0 = me.y - 3.5 * s;
    if (!to) return;
    const n = Math.ceil(Math.hypot(to.x - x0, to.y - y0) / s);
    for (let i = 0; i <= n; i++) { env.ctx.fillStyle = i > n - 2 ? o.color : i === n - 2 ? '#D8D8DE' : '#7A4A22'; env.ctx.fillRect(Math.round(lerp(x0, to.x, i / n) - s / 2), Math.round(lerp(y0, to.y, i / n) - s / 2), s, s); }
  };
  props.add(o);
  return o;
}

export async function portrait([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, { s } = me;
  standHere(me);
  if (!me.anchor) return;
  let canvas = null, brush = null, wall = null;
  try {
    p.eyes = 'center'; p.variant = null;
    if (F) {
      standHere(F);
      const spot = beside(me, Math.sign(F.x - me.x) || 1, F);
      if (spot) await travelTo(spot, gF, 'walk');
      if (!sameSurface(me, F)) return;
      still(g);
    }
    const at = F ? Math.sign(F.x - me.x) || 1 : -1, room = roomBeside(me, FRAME, { gap: 5, prefer: -at });
    if (!room || (F && room.side === at)) {                    // (no room for a picture: she shows hers instead)
      wall = await hangUp(g); await wait(1500, g); await comeDown(g, wall); wall = null;
      return;
    }
    const { side } = room, to = side > 0 ? 'right' : 'left', back = F ? (at > 0 ? 'right' : 'left') : 'center', place = placeOn(room.ledge, room.x, me.y);
    // Her own frame, off her shoulders and up on the wall beside her.
    let k = 0;
    canvas = pictureProp(me, () => { const q = place(); return { x: lerp(me.x, q.x, k), y: lerp(me.y - UNDER * s, q.y - (UP + UNDER) * s, k) - 6 * Math.sin(Math.PI * k) * s, s }; }, { layer: -1 });
    me.frameAt = canvas;
    pulse(me, 'stretch');
    await animate(480, g, t => { k = t; });
    k = 1; canvas.nail = 1; fx.star(canvas.at().x, canvas.at().y - (FRAME + 3) * s, 380);
    // (Off with the old paint.)
    await animate(360, g, t => { canvas.land = 1 - t; });
    if (F) { setShape(F, 'normal', 'front'); F.pose.eyes = at > 0 ? 'left' : 'right'; }
    brush = brushProp(me, canvas, side);
    // She looks, and paints, and looks.
    const strokes = F ? 4 : 3;
    for (let i = 0; i < strokes; i++) {
      brush.on = false; setShape(me, 'normal', 'front'); p.eyes = back;
      await wait(i ? 480 : 700, g);
      if (F && i === 2) F.pose.eyes = 'closed';
      setShape(me, 'side', 'side', side); p.eyes = to; brush.on = true; brush.color = pick(PAINTS);
      await animate(820, g, t => {
        brush.k = i + t; canvas.land = (i + t) / strokes;
        const tip = brush.tip();
        if (tip && Math.random() < 0.2) fx.emit({ kind: 'square', ...tip, vx: rand(-6, 6) * s, vy: rand(-8, 0) * s, g: 30 * s, life: 300, size: 0.5, color: brush.color, fade: 0.9 });
      });
    }
    props.delete(brush); brush = null;
    setShape(me, 'normal', 'front'); p.eyes = to;
    // And there it is.
    if (F) canvas.inside = likeness(me, F); else canvas.her = {};
    canvas.land = 1;
    for (const [dx, dy] of [[-6, -13], [7, -9], [-5, -3], [6, -14]]) { const q = canvas.at(); fx.star(q.x + dx * s, q.y + dy * s, 520, { color: '#FFD866' }); }
    await wait(900, g);
    p.eyes = 'center'; p.variant = 'grin';
    await say(g, F ? 'A good likeness.' : 'Every time.', 1400);
    if (F) {
      F.pose.eyes = 'wide'; await wait(700, gF);
      F.pose.eyes = at > 0 ? 'left' : 'right'; await wait(500, gF);
      await happyHop(gF, 2);
      if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    } else await wait(700, g);
    p.eyes = to; p.variant = null;
    await wait(900, g);
    // Whoever was in it fades, and she has her place back.
    await animate(420, g, t => { canvas.there = 1 - t; });
    canvas.inside = canvas.her = null;
    canvas.nail = 0;
    await animate(420, g, t => { k = 1 - t; });
    props.delete(canvas); canvas = null;
    pulse(me, 'squash');
    p.eyes = 'center';
    await wait(300, g);
  } finally {
    for (const o of [canvas, brush]) if (o) props.delete(o);
    takeDown(me, wall); me.frameAt = null;
    if (isCurrent(g)) { Object.assign(p, { eyes: 'center', variant: null }); setShape(me, 'normal', 'front'); }
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.jump = 0; }
  }
}

export default {
  label: 'Paints portraits',
  size: ['small', 'medium'],
  idle: g => withFriend(g, portrait),
};
