// A copy of itself (Foldi): there are two of it now, and the new one has a label on its front, (2). They look at
// each other, wave and hop, both at once. Foldi points at the label and is very amused. So the other one takes it off
// and sticks it on Foldi. It goes to and fro, faster and faster, until nobody knows any more who is who. Poof: one is
// gone. The one that's left is very relieved. Then it looks down at itself: (2).
//
// The copy is only a drawing (drawCopy). Where there's no room beside Foldi, it stands on its head.

import { env, wait, animate, lerp, clamp, clockNow, isCurrent, easeInOut, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { drawCopy } from './superposition.js';
import { roomBeside } from './roombeside.js';
import { restingX } from './anybody.js';

const APART = 15;                                      // from the middle of the one to that of the other (its pixels)
const NAME = '(2)', PAPER = '#FFFDF6', EDGE = '#CDBFA3', INK = '#3A3A44';

// The label with its middle at (x, y).
function drawLabel(x, y, s, turn = 0) {
  const ctx = env.ctx, u = Math.max(1, Math.round(s * 0.45)), w = (textWidth(NAME) + 4) * u, h = 9 * u;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(turn);
  ctx.fillStyle = EDGE; ctx.fillRect(-w / 2, -h / 2 + u, w, h);
  ctx.fillStyle = PAPER; ctx.fillRect(-w / 2, -h / 2, w, h);
  drawText(ctx, NAME, -w / 2 + 2 * u, -h / 2 + 2 * u, u, INK);
  ctx.restore();
}

export default {
  label: 'Makes a copy of itself',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), s = me.s, x = me.x, room = roomBeside(me, 13, { gap: APART - 12.5 }), side = room?.side ?? 1;
    const tall = me.shapes.normal.bh + me.shapes.normal.leg - (room ? 0 : 1);
    // The other one: how far out of Foldi it has come (k), its eyes and arms, a hop; swapped once they've changed
    // places (Foldi itself stands where the copy was). The label: on Foldi (0) or on the other (1), or on its way.
    const two = { k: 0, alpha: 0, pose: {}, jump: 0, label: null, turn: 0, swapped: false };
    const away = () => (room ? { x: side * APART * s, y: 0 } : { x: 0, y: -tall * s });
    const other = () => { const a = away(), d = two.swapped ? -1 : 1; return { x: me.x + d * a.x * two.k, y: me.y + a.y * two.k - two.jump * s }; };
    const front = (q, k = 0) => ({ x: q.x + s * 0.5, y: q.y - 2.5 * s - k });
    const copy = { kind: 'secondFolder', owner: me, draw(now) {
      if (two.alpha > 0) { const q = other(); drawCopy(me, now, { x: q.x, y: q.y, alpha: two.alpha, pose: { variant: null, ...two.pose }, shape: two.shape || me.shapes.normal }); }
    } };
    const label = { kind: 'copyLabel', owner: me, drawFront() {
      if (two.label === null) return;
      const a = front({ x: me.x, y: me.y - me.jump }), b = front(other()), t = two.label, up = room ? 7 * s * 4 * t * (1 - t) : 0;
      drawLabel(lerp(a.x, b.x, t) + (room ? 0 : 9 * s * 4 * t * (1 - t)), lerp(a.y, b.y, t) - up, s, two.turn);
    } };
    // Over it goes to the one or the other, a turn in the air.
    const pass = async (to, ms) => {
      const from = two.label, giver = to ? p : two.pose, taker = to ? two.pose : p;
      giver.armL = giver.armR = 'hold';
      await animate(ms, g, t => { two.label = lerp(from, to, easeInOut(t)); two.turn = 2 * Math.PI * (to ? 1 : -1) * side * easeInOut(t); });
      two.turn = 0;
      giver.armL = giver.armR = 'side';
      taker.eyes = 'down';
      if (to) two.jump = 0; else pulse(me, 'squash');
    };
    const both = async (ms, high, n = 1) => {
      for (let k = 0; k < n; k++) { await animate(ms, g, t => { me.jump = Math.round(4 * high * t * (1 - t)) * s; two.jump = room ? me.jump / s : 0; }); me.jump = two.jump = 0; await wait(70, g); }
    };
    const at = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
    try {
      p.eyes = 'closed';
      await wait(250, g);
      pulse(me, 'squash');
      props.add(copy); props.add(label);
      // It slides out of it, see-through, and is there.
      p.eyes = room ? at : 'up';
      two.pose = { eyes: 'closed', armL: 'side', armR: 'side' };
      await animate(520, g, t => { two.k = easeInOut(t); two.alpha = 0.5; });
      two.k = 1; two.alpha = 1;
      const q0 = other();
      fx.star(q0.x + 5 * s, q0.y - 11 * s, 420);
      two.pose.eyes = room ? back : 'down';
      await wait(280, g);
      two.label = 1;
      await wait(500, g);
      // Hello! Hello! Both at once.
      for (let k = 0; k < 3; k++) { p[side > 0 ? 'armL' : 'armR'] = 'up'; two.pose[side > 0 ? 'armR' : 'armL'] = 'up'; await wait(150, g); p.armL = p.armR = two.pose.armL = two.pose.armR = 'side'; await wait(120, g); }
      await both(260, 3, 2);
      // Look what it says there.
      p[side > 0 ? 'armR' : 'armL'] = room ? 'hold' : 'up';
      two.pose.eyes = 'down';
      await wait(500, g);
      p.eyes = 'closed';
      await animate(560, g, t => { me.jump = Math.round(1.6 * Math.abs(Math.sin(t * Math.PI * 3))) * s; });
      me.jump = 0;
      p.armL = p.armR = 'side';
      two.pose.eyes = room ? back : 'down';
      await wait(350, g);
      // Then you have it. No, you.
      let to = 0;
      for (const [ms, rest] of [[420, 520], [360, 420], [300, 220], [240, 110], [190, 50], [150, 20], [130, 0], [120, 0], [110, 0], [110, 0]]) {
        const has = to ? two.pose : p, gives = to ? p : two.pose;
        await pass(to, ms);
        gives.eyes = rest > 200 ? 'closed' : to ? (room ? at : 'up') : room ? back : 'down';
        has.eyes = rest > 100 ? 'down' : 'wide';
        await wait(rest, g);
        to = 1 - to;
      }
      // Who was who? It hangs in the air between them, and one of them is Foldi.
      two.label = 0.5; two.turn = 0;
      if (room) {
        const q = base.geom();
        two.swapped = true;
        me.moving = true;
        me.x = q ? clamp(x + side * APART * s, q.x1, q.x2) : me.x;
        if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
        me.moving = false;
        p.eyes = back; two.pose.eyes = at;
      } else { p.eyes = 'up'; two.pose.eyes = 'down'; }
      const t0 = clockNow();
      await animate(620, g, () => { two.turn = 0.12 * Math.sin((clockNow() - t0) / 40); });
      const gone = other();
      two.alpha = 0;
      for (let i = 0; i < 3; i++) fx.puff(gone.x + rand(-3, 3) * s, gone.y - (3 + 3 * i) * s, s, '#FFFFFF');
      two.turn = 0;
      p.eyes = 'wide';
      const a = two.label;
      await animate(330, g, t => { two.label = lerp(a, 0, t * t); });
      two.label = 0;
      pulse(me, 'squash');
      p.eyes = room ? back : 'up';
      await wait(500, g);
      // Phew.
      p.eyes = 'closed';
      p.armR = 'head';
      setShape(me, 'squash');
      await wait(650, g);
      setShape(me, 'normal', 'front');
      p.armR = 'side';
      p.eyes = 'center';
      await wait(450, g);
      p.eyes = 'down';
      await wait(900, g);
      p.eyes = 'wide';
      await wait(900, g);
      // It takes it off, and nobody has seen anything.
      p.armL = p.armR = 'hold'; p.eyes = 'up';
      const y0 = front({ x: me.x, y: me.y });
      two.label = null;
      fx.emit({ kind: 'square', x: y0.x, y: y0.y, vx: side * 7 * s, vy: -13 * s, g: 40 * s, life: 700, size: 2, color: PAPER, fade: 1 });
      await wait(160, g);
      p.armL = p.armR = 'side';
      await wait(650, g);
    } finally {
      props.delete(copy); props.delete(label);
      if (isCurrent(g)) {
        me.jump = 0; me.moving = false;
        const q = base.geom();
        if (q && me.anchor) { me.x = restingX(me, base, me.x); me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', variant: null });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
