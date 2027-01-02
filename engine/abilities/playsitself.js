// Plays itself (Disco): it takes its face off and holds it up in both hands, and it's a gamepad, with the eyes for
// buttons. The left one: it hops to the left. The right one: it hops to the right. Oh, this is good. Both at once: it
// jumps. Then it presses everything there is, and goes round and round until it's dizzy. The face goes back on. Upside
// down. Wait. Now it's right.
//
// The face is what its drawing has in white (W) with the eyes in it, and `blank` is its look without one.

import { env, wait, animate, lerp, clamp, easeInOut, easeOut, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';

const HOP = 7;                               // how far a press takes it (its pixels)
const HELD = 2;                              // how far over the top of its head the middle of the face is held: it covers its top two rows
const LIT = ['#FEE75C', '#57F287'];          // what a pressed button sparks in: left, right

// Its face as squares round its own middle, and where that middle is on its body (from its feet up).
function faceOf(me) {
  const { art, eyes } = me.design.body, skin = [], cols = art[0].length;
  art.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === 'W' || ch === 'O') skin.push([c, r]); }));
  const c0 = Math.min(...skin.map(q => q[0])), c1 = Math.max(...skin.map(q => q[0])), r0 = Math.min(...skin.map(q => q[1])), r1 = Math.max(...skin.map(q => q[1]));
  const cm = (c0 + c1 + 1) / 2, rm = (r0 + r1 + 1) / 2;
  return {
    px: skin.map(([c, r]) => [c - cm, r - rm, '@W']),
    eyes: eyes.at.map(([c, r]) => [c - cm, r - rm]),
    x: cm - cols / 2, y: art.length - rm + me.shapes.normal.leg,
  };
}

// The face, off its body: its middle at (x, y) from its feet, its pixels, up being less than 0, turned by `rot`.
// `down`: how far each button is pressed (0 to 1), `arms`: held up in both hands..
function faceProp(me, face) {
  const prop = { kind: 'face', owner: me, x: face.x, y: -face.y, rot: 0, down: [0, 0], look: 0, arms: false, drawFront(now) {
    const s = me.s, ctx = env.ctx, { bw, bh, leg } = me.shapes.normal;
    // A square of it in the look it wears, a hair bigger, so there's no gap between two when it's turned.
    const cell = (c, r, tag, more = 0.4) => { ctx.fillStyle = me.look.color(tag, Math.round(c), Math.round(r), now); ctx.fillRect(c * s, r * s, s + more, s + more); };
    ctx.save();
    // (It turns with its body, round the body's middle or its feet, like the hands that hold it.)
    const mid = me.rotAround === 'center' ? -(me.shapes.normal.leg + me.shapes.normal.bh / 2) * s : 0;
    ctx.translate(Math.round(me.x), Math.round(me.y - me.jump + me.bob + mid)); ctx.rotate(me.rot);
    ctx.translate(0, -mid);
    // The arms that hold it up, from its shoulders to the corners of the face.
    if (prop.arms) for (const side of [-1, 1]) {
      const x0 = side * (bw / 2 + 0.5), y0 = -(leg + bh * 0.55), dx = prop.x + side * 5.5 - x0, dy = prop.y + 2.5 - y0;
      ctx.save();
      ctx.translate(x0 * s, y0 * s); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = me.look.color('@arms', side, 0, now); ctx.fillRect(0, -s / 2, Math.hypot(dx, dy) * s, s);
      ctx.restore();
    }
    ctx.translate(Math.round(prop.x * s), Math.round(prop.y * s)); ctx.rotate(prop.rot);
    for (const [c, r, tag] of face.px) cell(c, r, tag);
    face.eyes.forEach(([c, r], i) => {
      const low = prop.down[i] > 0.5 ? 1 : 0;
      for (let y = low; y < 2; y++) for (let x = 0; x < 2; x++) cell(c + x, r + y, prop.look && x === (prop.look > 0 ? 1 : 0) ? '@~O' : '@O', 0);
    });
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Gamepad',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.blank) return;
    setShape(me, 'normal', 'front');
    const face = faceOf(me), base = baseOf(me.anchor), top = me.shapes.normal.bh + me.shapes.normal.leg;
    const home = me.anchor.dx;
    let pad = null;
    // A hop to `off` (its pixels) from where it began, or as far that way as there's room, `high` up.
    const hop = async (ms, off, high) => {
      const from = me.anchor.dx, q = base.geom();
      if (!q) return;
      const half = me.shapes.normal.bw / 2 + 2, hi = (base === FLOOR ? castleLeft() : q.x2) - q.x1 - half * s;
      const to = clamp(home + off * s, Math.min(home, half * s), Math.max(home, hi));
      await animate(ms, g, t => {
        if (me.anchor) me.anchor = { ...me.anchor, dx: lerp(from, to, easeInOut(t)) };
        me.jump = 4 * high * s * t * (1 - t);
        me.rot = clamp((to - from) / (HOP * s), -1, 1) * 0.12 * Math.sin(Math.PI * t);
      });
      me.jump = me.rot = 0;
    };
    // Presses a button (0 the left one, 1 the right one): it goes down with a spark.
    const spark = i => {
      const [c, r] = face.eyes[i];
      fx.burst(me.x + (pad.x + c + 1) * s, me.y - me.jump + (pad.y + r) * s, s, [LIT[i], '#FFFFFF'], 6, 9, 0, 280);
    };
    const press = (...which) => { for (const i of which) { pad.down[i] = 1; spark(i); } };
    const release = () => { pad.down = [0, 0]; };
    try {
      // Both hands to its face, a tug, and off it comes.
      p.armL = p.armR = 'hold'; p.eyes = 'closed';
      await wait(300, g);
      pad = faceProp(me, face);
      p.variant = 'blank'; p.eyes = 'center';
      await animate(260, g, t => { pad.x = face.x + 0.6 * Math.sin(t * 25) * (1 - t); });
      pulse(me, 'stretch');
      p.armL = p.armR = 'none'; pad.arms = true;
      const up = -(top + HELD);
      await animate(340, g, t => { pad.y = lerp(-face.y, up, easeOut(t)); });
      fx.star(me.x + 6 * s, me.y + (up - 4) * s, 420, { color: '#FEE75C' });
      await wait(480, g);
      // What does this one do? And that one?
      press(0); await wait(110, g); await hop(330, -HOP, 4); release();
      await wait(430, g);
      press(1); await wait(110, g); await hop(330, 0, 4); release();
      await wait(380, g);
      // Aha.
      for (const [i, off] of [[1, HOP], [0, 0], [0, -HOP], [1, 0]]) { press(i); await hop(230, off, 4); release(); await wait(50, g); }
      await wait(200, g);
      press(0, 1);
      pulse(me, 'squash');
      await wait(110, g);
      await hop(560, 0, 13); release();
      pulse(me, 'squash');
      fx.burst(me.x, me.y - s, s, ['#E9E2D8', '#CFC6B8', '#FFFFFF'], 8, 9, 10, 340);
      await wait(260, g);
      // Everything at once!
      me.rotAround = 'center';
      let n = -1;
      await animate(1700, g, t => {
        const k = Math.floor(clockNow() / 85);
        if (k !== n) { n = k; pad.down = [n % 2, 1 - n % 2]; if (n % 2) spark(n % 4 === 1 ? 0 : 1); }
        me.rot = Math.PI * 6 * easeInOut(t);
        me.jump = 9 * s * Math.min(1, Math.sin(Math.PI * t) * 2);
      });
      me.rot = me.jump = 0; me.rotAround = 'feet';
      release();
      pulse(me, 'squash');
      // Dizzy.
      await animate(900, g, t => { me.rot = 0.16 * Math.sin(t * Math.PI * 4) * (1 - t); pad.look = Math.floor(t * 8) % 2 ? 1 : -1; });
      me.rot = 0; pad.look = 0;
      // Back on with it.
      await animate(330, g, t => { pad.rot = Math.PI * easeInOut(t); });
      await animate(260, g, t => { pad.y = lerp(up, -face.y, t * t); });
      pad.arms = false; p.armL = p.armR = 'side';
      pulse(me, 'squash');
      await wait(850, g);
      pad.down = [1, 1]; await wait(130, g); pad.down = [0, 0];
      await wait(520, g);
      // That's not it.
      p.armL = p.armR = 'hold';
      await wait(200, g);
      await animate(380, g, t => { pad.rot = Math.PI * (1 + easeInOut(t)); });
      props.delete(pad); pad = null;
      p.variant = null; p.eyes = 'closed'; p.armL = p.armR = 'side';
      pulse(me, 'stretch');
      fx.star(me.x + 8 * s, me.y - 12 * s, 460, { color: '#FEE75C' });
      await wait(420, g);
    } finally {
      if (pad) props.delete(pad);
      if (isCurrent(g)) { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); }
    }
    await wait(250, g);
  },
};
