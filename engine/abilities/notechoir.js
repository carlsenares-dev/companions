// Conducting (Spoti): notes drop in over its head and find their places in three rows. A tap with the baton, and
// they stand up straight. The left side, the right side, everybody together, louder and louder, all the colors,
// and: cut. Silence. Then one little note comes in late. The two beside it move away from it. Spoti gives it a
// long look, and then the baton: go on, then, do your part. So it does, all by itself, in gold.

import { env, wait, animate, clamp, rand, easeOut, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { SCALE } from './onegroove.js';
import { itsTurn } from './nowandthen.js';

const ROWS = [5, 4, 3], WIDE = 5, TALL = 5.5;      // how many stand in each row, the lowest first, and how far apart (its pixels)
const LATE = 10;                                   // the one that comes in late: the middle one at the back is 10
const QUIET = '#8F96A3', GOLD = '#FFC82E';
const SINGERS = ROWS.flatMap((n, row) => Array.from({ length: n }, (_, i) => ({ row, at: i - (n - 1) / 2 })));

// The notes over its head. Each has where it stands (`x`, `y`: its pixels from the middle of the lowest row), how far
// it's hopped up, how lit it is (0 to 1), and how far it's still to come down.
function choirProp(me) {
  const notes = SINGERS.map(({ row, at }, i) => ({ row, at, x: at * WIDE, y: -row * TALL, art: NOTES[(i + row) % 2], color: SCALE[clamp(Math.round((at + 2) / 4 * 6), 0, 6)],
    up: 0, lit: 0, drop: 1, aside: 0, still: 0, phase: i * 1.7 }));
  const prop = { kind: 'choir', owner: me, notes, x: me.x, alpha: 1, drawFront(now) {
    const s = me.s, u = Math.max(1, Math.round(s * 0.7)), ctx = env.ctx, X = prop.x, Y = me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 5) * s;
    for (const n of notes) {
      if (n.drop >= 1) continue;
      const mill = 1 - n.still, wx = Math.sin(now / 260 + n.phase) * mill, wy = Math.sin(now / 190 + n.phase * 2) * 0.8 * mill;
      const x = Math.round(X + (n.x + n.aside + wx) * s - 2 * u), y = Math.round(Y + (n.y + wy - n.up - n.drop * n.drop * 16) * s - 5 * u);
      const color = blendHex(QUIET, n.color, clamp(n.lit, 0, 1));
      ctx.globalAlpha = prop.alpha * Math.min(1, (1 - n.drop) * 2);
      for (const [c, r] of n.art) { ctx.fillStyle = color; ctx.fillRect(x + c * u, y + r * u, u, u); }
    }
    ctx.globalAlpha = 1;
  } };
  props.add(prop);
  return prop;
}

// The baton in its hand: a thin white stick with a dark grip, turned by `angle` (0: straight up).
function batonProp(me, arm = 'R') {
  const prop = { kind: 'baton', owner: me, arm, angle: 0.5, drawFront() {
    const h = handPoint(me, prop.arm), ctx = env.ctx, s = me.s, w = Math.max(1, Math.round(s * 0.7));
    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y)); ctx.rotate(prop.angle);
    ctx.fillStyle = '#6B4A2B'; ctx.fillRect(-w / 2 - 1, -s, w + 2, 2 * s);
    ctx.fillStyle = '#C9CED8'; ctx.fillRect(-w / 2 - 1, -8 * s, w + 2, 7 * s);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-w / 2, -8 * s, w, 7 * s);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
const tipOf = (me, baton) => { const h = handPoint(me, baton.arm); return { x: h.x + Math.sin(baton.angle) * 8 * me.s, y: h.y - Math.cos(baton.angle) * 8 * me.s }; };

export default {
  label: 'Conducts the notes',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, look = me.design.body.variants?.pulse ? 'pulse' : null;
    standHere(me);
    if (!me.anchor || !itsTurn(me, 'notechoir', 5, 10)) return;
    setShape(me, 'normal', 'front');
    let choir = null, baton = null;
    // `ms` of music for the notes in `who`: on every beat they hop, one after the other along the row, and light up.
    const play = (ms, who, beats, high, each = () => {}) => animate(ms, g, t => {
      for (const n of choir.notes) {
        const sings = who(n), f = (t * beats + n.at * 0.12 + 1) % 1;
        n.up = sings ? high * 4 * f * (1 - f) : 0;
        n.lit = sings ? Math.max(0.75, 1 - f * 0.4) : Math.max(0, n.lit - 0.08);
      }
      const f = t * beats % 1;
      me.bob = f < 0.25 ? Math.max(1, Math.round(s * 0.5)) : 0;
      p.variant = f < 0.35 ? look : null;
      each(t, f);
    });
    try {
      choir = choirProp(me);
      const half = (WIDE * 2 + 3) * s;                                     // (all of them on the screen)
      choir.x = clamp(me.x, Math.min(half, env.W / 2), Math.max(env.W - half, env.W / 2));
      p.eyes = 'up';
      await animate(1150, g, t => { for (const [i, n] of choir.notes.entries()) n.drop = 1 - easeOut(clamp((t * 1.5 - i * 0.042), 0, 1)); });
      p.armR = 'up';
      await wait(160, g);
      baton = batonProp(me);
      await wait(320, g);
      // Tap, tap. Quiet, please.
      for (let i = 0; i < 2; i++) {
        p.armR = 'hold'; baton.angle = 0.9;
        await wait(110, g);
        const tip = tipOf(me, baton);
        fx.burst(tip.x, tip.y, s, ['#FFFFFF', '#FFF1A0'], 5, 7, 0, 240);
        for (const n of choir.notes) n.still = 1;
        p.armR = 'up'; baton.angle = 0.3;
        await wait(170, g);
      }
      p.eyes = 'center';
      await wait(420, g);
      // The left side, and the right side.
      p.eyes = 'left'; p.armL = 'reach';
      await play(1000, n => n.at < 0, 3, 2.2, (t, f) => { baton.angle = -0.2 + 0.5 * Math.sin(f * Math.PI); });
      p.eyes = 'right'; p.armL = 'side'; p.armR = 'reach';
      await play(1000, n => n.at > 0, 3, 2.2, (t, f) => { baton.angle = 0.9 - 0.6 * Math.sin(f * Math.PI); });
      // Everybody, and louder, and louder.
      p.eyes = 'closed'; p.armL = p.armR = 'up';
      await play(1900, () => true, 6, 3, (t, f) => {
        baton.angle = -0.7 * Math.cos(f * 2 * Math.PI) + 0.3;
        for (const n of choir.notes) { n.up *= 0.5 + t; n.color = SCALE[((Math.floor(clockNow() / 110) - Math.round(n.at) + n.row) % 7 + 7) % 7]; }
        if (Math.random() < 0.1 + 0.25 * t) fx.star(choir.x + rand(-13, 13) * s, me.y - rand(15, 36) * s, 420, { color: SCALE[Math.floor(rand(0, 7))] });
      });
      // And cut.
      p.variant = null; me.bob = 0;
      pulse(me, 'squash');
      p.armL = 'down'; p.armR = 'hold'; baton.angle = 1.5;
      for (const n of choir.notes) n.up = n.lit = 0;
      await wait(1100, g);
      // Plink.
      const late = choir.notes[LATE], beside = choir.notes.filter(n => n.row === late.row && n !== late);
      late.color = SCALE[4];
      await animate(320, g, t => { late.up = 4 * 3.4 * t * (1 - t); late.lit = 1; });
      late.up = 0;
      await wait(380, g);
      p.eyes = 'up';
      await animate(420, g, t => { late.lit = 1 - 0.6 * t; for (const n of beside) n.aside = Math.sign(n.x - late.x) * 3 * easeOut(t); });
      await wait(900, g);
      // All right. Your turn, then.
      p.armR = 'up'; baton.angle = -0.55;
      await wait(420, g);
      const own = late.color;
      await animate(1500, g, t => {
        const f = t * 4 % 1;
        late.color = blendHex(own, GOLD, Math.min(1, t * 5)); late.lit = 1;
        late.up = (2 + 3 * t) * 4 * f * (1 - f);
        for (const n of choir.notes) if (n !== late) { n.up = f > 0.5 ? 0.6 : 0; n.aside *= 0.97; }
        p.armL = f > 0.5 ? 'up' : 'side';
        if (Math.random() < 0.16) fx.star(choir.x + (late.x + rand(-4, 4)) * s, me.y - (me.shapes.normal.bh + 7 - late.y + rand(-2, 5)) * s, 460, { color: GOLD });
      });
      late.up = 0;
      // They all take off, in every color, and it takes a bow.
      p.eyes = 'closed'; p.armL = 'down'; p.armR = 'hold'; baton.angle = 1.5;
      setShape(me, 'squash');
      await animate(800, g, t => { for (const n of choir.notes) { n.lit = 1; n.up = 13 * t * t * (1 + 0.2 * Math.sin(n.phase)); n.aside = n.x * 0.5 * t; } choir.alpha = 1 - t * t; });
      setShape(me, 'normal');
      await wait(200, g);
    } finally {
      for (const q of [choir, baton]) if (q) props.delete(q);
      if (isCurrent(g)) { me.bob = 0; Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
    }
    await wait(250, g);
  },
};
