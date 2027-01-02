// Getting about by trash can, as a raccoon would (the raccoon's far trips): a dented metal trash can
// turns up beside it with a clatter, its lid pops off, and in it hops, head first, the lid clanging
// shut after it; the can rattles and is gone in a puff. Over there another one turns up, rattles, and
// up pops its lid with the raccoon under it, wearing it like a hat; a look this way and that, and out
// it hops onto the spot, the lid clangs back and that can goes too.
//
// canProp() is the can itself, for other moves with one (raiding a bin when Binny isn't about:
// binraid.js). me.sink (0..1) is how far into it the raccoon is: it's drawn lower and cut off at the
// rim.

import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse } from '../companion.js';
import { baseOf, hopTo } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const METAL = { M: '#A9B0B8', m: '#7D858F', W: '#D7DCE2', d: '#5E656E', L: '#9AA2AB', l: '#737B85', H: '#4F565F', k: '#2B2F35' };
// The can's body, 13 wide and 8 tall, its bottom middle at (0, 0): a rim, ridges, a band and its base.
const BODY = sprite([
  'dMMMMMMMMMMMd',
  'MWmMMmMMmMMmM',
  'MWmMMmMMmMMmM',
  'MWmMMmMMmMMmM',
  'dMMMMMMMMMMMd',
  'MWmMMmMMmMMmM',
  'MWmMMmMMmMMmM',
  '.ddddddddddd.',
].join('\n'), METAL, -6, -8);
// The dark inside, seen over the rim when the lid is off.
const INSIDE = sprite('.kkkkkkkkkkk.', METAL, -6, -9);
// The lid, its middle bottom at (0, 0): the handle, a low dome and its rim.
export const LID = sprite(['......H......', '..LLLLLLLLL..', '.lLLLLLLLLLl.', 'lllllllllllll'].join('\n'), METAL, -6, -4);
export const CAN_H = 8;                          // its body's height, in its maker's pixels
export const CLANG = ['#FFFFFF', '#E3E8EE', '#B5BDC6'];

// The little can leaves out three columns on either side of the handle and three rows of ridges.
const narrow = px => px.filter(([c]) => !c || Math.abs(c) > 3).map(([c, r, color]) => [c - 3 * Math.sign(c), r, color]);
const SMALL = narrow(BODY).filter(([, r]) => r === -8 || r >= -4).map(([c, r, color]) => [c, r === -8 ? -5 : r, color]);
const RIM = narrow(INSIDE).map(([c, r, color]) => [c, r + 3, color]), CAP = narrow(LID);

// The can on `ledge` with its middle at screen x, its maker's size. lid: where its lid is, in can
// pixels from where it sits shut ({ dx, dy, angle }), or null when it's on someone's head; tip: how
// far the can is tipped (radians, about its bottom); alpha.
export function canProp(me, ledge, x, { s = me.s, small = false } = {}) {
  const q = ledge?.geom();
  const can = { kind: 'trashcan', owner: me, ledge: q ? ledge : null, dx: q ? x - q.x1 : 0, x, y: q ? q.y : me.y, s,
    lid: { dx: 0, dy: 0, angle: 0 }, tip: 0, alpha: 1 };
  const turned = (draw) => {
    const ctx = env.ctx, keep = ctx.globalAlpha;
    if (can.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = keep * can.alpha;
    ctx.translate(Math.round(can.x), Math.round(can.y));
    if (can.tip) { ctx.rotate(can.tip); ctx.imageSmoothingEnabled = true; }
    draw(ctx);
    ctx.restore();
  };
  // Behind whoever is in it: the dark inside, while the lid is off.
  can.draw = now => turned(ctx => {
    const shut = can.lid && Math.abs(can.lid.dx) < 1 && Math.abs(can.lid.dy) < 1;
    if (!shut) blit(small ? RIM : INSIDE, 0, 0, can.s, now, null, null, ctx);
  });
  // In front: the body, and its lid wherever it is.
  can.drawFront = now => turned(ctx => {
    blit(small ? SMALL : BODY, 0, 0, can.s, now, null, null, ctx);
    if (!can.lid) return;
    ctx.save();
    ctx.translate(can.lid.dx * can.s, (can.lid.dy - (small ? 5 : CAN_H)) * can.s);
    if (can.lid.angle) ctx.rotate(can.lid.angle);
    blit(small ? CAP : LID, 0, 0, can.s, now, null, null, ctx);
    ctx.restore();
  });
  props.add(can);
  return can;
}

// The middle of its rim on screen: where one stands to go in, or pops up out of it.
export const rimOf = can => ({ x: can.x, y: can.y - (CAN_H - 1) * can.s });

// It turns up (or goes) with a clatter: a puff, and it fades in (or out).
export async function clatter(g, can, show = true) {
  fx.puff(can.x, can.y - 4 * can.s, can.s, '#C9CED5');
  await animate(220, g, t => { can.alpha = show ? t : 1 - t; });
}

// A rattle: it rocks on its bottom, quicker and quicker.
export async function rattle(g, can, ms = 500, k = 0.12) {
  await animate(ms, g, t => { can.tip = k * Math.sin(t * t * Math.PI * 10) * (1 - t * 0.3); });
  can.tip = 0;
}

// The lid pops off to the side (dir) and lands leaning against the can, or back on (shut).
export async function lidOff(g, can, dir) {
  const s = can.s;
  await animate(260, g, t => { Object.assign(can.lid, { dx: dir * 9 * easeOut(t), dy: -6 * Math.sin(Math.PI * t) + 2 * t, angle: dir * 1.2 * t }); });
  fx.burst(can.x + dir * 9 * s, can.y - 6 * s, s, CLANG, 4, 6, 0, 220);
}
export async function lidOn(g, can) {
  const from = { ...can.lid }, s = can.s;
  await animate(180, g, t => { Object.assign(can.lid, { dx: lerp(from.dx, 0, t), dy: lerp(from.dy, 0, t) - 3 * Math.sin(Math.PI * t), angle: lerp(from.angle, 0, t) }); });
  can.lid = { dx: 0, dy: 0, angle: 0 };
  fx.burst(can.x, can.y - CAN_H * s, s, CLANG, 5, 8, 0, 240);
  fx.star(can.x + 4 * s, can.y - (CAN_H + 3) * s, 300);
}

// Where on `ledge` a can goes near x (inside its ends), or x itself on a surface that's gone.
function canX(ledge, x, s) {
  const q = ledge?.geom();
  if (!q) return x;
  const lo = q.x1 + 8 * s, hi = q.x2 - 8 * s;
  return hi >= lo ? clamp(x, lo, hi) : (q.x1 + q.x2) / 2;
}

export default {
  label: 'Trash can',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || me.face || 1;
    let here = null, there = null;
    try {
      // A can turns up beside it with a clatter, and its lid pops off.
      here = canProp(me, from, canX(from, me.x + dir * 13 * s0, s0));
      here.alpha = 0;
      await clatter(g, here);
      p.eyes = dir > 0 ? 'right' : 'left';
      await rattle(g, here, 300, 0.08);
      await lidOff(g, here, -dir);
      await wait(200, g);
      // In it hops, head first, and down out of sight; the lid clangs shut after it.
      setShape(me, 'normal', 'front');
      await hopTo(() => rimOf(here), g);
      me.anchor = null;
      p.eyes = 'down';
      await animate(380, g, t => { const r = rimOf(here); me.x = r.x; me.y = r.y; me.sink = easeInOut(t); });
      me.alpha = 0;
      await lidOn(g, here);
      await rattle(g, here, 520);
      await clatter(g, here, false);
      props.delete(here); here = null;
      // Through the bins of the world, longer the further it goes.
      end = spotPoint(me, spot) || end;
      const to = baseOf(spot), s1 = spotScale(me, spot);
      await wait(clamp(Math.hypot(end.x - me.x, end.y - me.y) / (120 * s0), 0.3, 1) * 1000, g);
      end = spotPoint(me, spot) || end;
      there = canProp(me, to, canX(to, end.x - dir * 12 * s1, s1), { s: s1 });
      there.alpha = 0;
      await clatter(g, there);
      await rattle(g, there, 420);
      // Up pops the lid with it underneath, wearing the lid like a hat.
      const r = rimOf(there);
      Object.assign(me, { x: r.x, y: r.y, s: s1, sink: 1, alpha: 1 });
      p.eyes = 'center';
      const lid = there.lid;
      there.lid = null;
      const hat = { kind: 'lidhat', owner: me };
      hat.drawFront = now => { if (me.bbox) blit(LID, me.x, Math.min(me.bbox.t + s1, r.y - s1), s1, now, null); };
      props.add(hat);
      await animate(320, g, t => { me.sink = 1 - 0.55 * easeOut(t); });
      fx.burst(r.x, r.y - 2 * s1, s1, CLANG, 4, 6, 0, 220);
      for (const e of Math.random() < 0.5 ? ['left', 'right'] : ['right', 'left']) { p.eyes = e; await wait(rand(320, 460), g); }
      p.eyes = 'center';
      // Out it hops; the lid drops back onto the can, and the can goes.
      props.delete(hat);
      there.lid = { ...lid, dy: -8 };
      await animate(200, g, t => { me.sink = 0.45 * (1 - easeOut(t)); me.jump = 5 * s1 * Math.sin(t * Math.PI / 2); });
      me.sink = 0; me.jump = 0;
      const shut = lidOn(g, there);
      shut.catch(() => {});
      await hopTo(() => spotPoint(me, spot), g, s1);
      await shut;
      await clatter(g, there, false);
    } finally {
      if (here) props.delete(here);
      if (there) props.delete(there);
      Object.assign(me, { sink: 0, jump: 0, alpha: 1 });
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
  },
};
