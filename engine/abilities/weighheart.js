// The weighing of the heart (Anubis), as in the Book of the Dead: a golden balance stands beside him,
// a heart settles on one pan and Ma'at's feather of truth drifts down onto the other. The beam dips
// toward the heart, swings, and comes to rest dead level; he nods, and the heart, found true, rises
// away glowing, while the balance fades in a glimmer.
//
// With a friend on screen beside him (now and then), it's the friend's heart, gently: a little heart
// floats out of its chest onto the pan, weighs true, floats back into it, and the friend glows gold
// a moment. The friend only stands and watches (hooks.playWith, runtime/index.js).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { roomBeside } from './roombeside.js';
import { glints, ting, SPARKS } from './gilded.js';
import { sunOf } from './sunlight.js';

const AGAIN = 4 * 60000;          // with a friend, at most once in this long (ms), at normal activity
const WIDE = 13;                  // the balance, its pixels across
const GAP = 6;                    // how far from his side it stands: his staff is between them
const POST = 12, ARM = 5, HANG = 5;   // its post's height, half its beam, its pans' strings
const TIP = 0.28;                 // how far the beam dips under the heart (radians)

const HEART = ['Rh.RR', 'RRRRR', '.RRR.', '..r..'];
const HEART_COLORS = { R: '#E8475A', h: '#FFB3BC', r: '#B82E40' };
const FEATHER = ['..Ww', '.WW.', 'WWw.', 'WWw.', 'WWw.', '.Ww.', '.g..'];
const px = (art, colors) => art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r - art.length, colors[ch]]])));

// The balance as a prop: its foot's middle at (x, y), its beam at angle o.tilt (positive: the right
// pan down), the heart and the feather on its pans while o.heart / o.feather say so ('pan'), else
// wherever they're being carried ({ x, y }). Its gold is his outfit's.
export function balanceProp(me, x, y) {
  const sun = sunOf(me), [W, Y, G, g] = sun;
  const o = { kind: 'balance', owner: me, x, y, tilt: 0, alpha: 0, heart: null, feather: null, glow: 0 };
  const heartPx = px(HEART, HEART_COLORS), featherPx = px(FEATHER, { W: '#FFFFFF', w: '#D9E2EA', g: G });
  // The beam's ends, and the pans hanging under them, on screen.
  o.end = side => {
    const s = me.s, cos = Math.cos(o.tilt), sin = Math.sin(o.tilt);
    return { x: o.x + side * ARM * cos * s, y: o.y - POST * s + side * ARM * sin * s };
  };
  o.pan = side => { const e = o.end(side); return { x: e.x, y: e.y + HANG * me.s }; };
  o.drawFront = now => {
    const s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
    if (o.alpha <= 0) return;
    ctx.globalAlpha = a * o.alpha;
    const dot = (X, Y0, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(X - s / 2), Math.round(Y0 - s / 2), s, s); };
    // Its foot and post, with a little gold finial on top.
    for (let c = -2; c <= 2; c++) dot(o.x + c * s, o.y - s / 2, g);
    for (let c = -1; c <= 1; c++) dot(o.x + c * s, o.y - 1.5 * s, G);
    for (let r = 2; r <= POST; r++) dot(o.x, o.y - (r + 0.5) * s, r % 3 ? G : g);
    dot(o.x, o.y - (POST + 1.5) * s, Y);
    dot(o.x, o.y - (POST + 2.5) * s, W);
    // The beam.
    for (let i = -ARM; i <= ARM; i++) {
      const q = { x: o.x + i * Math.cos(o.tilt) * s, y: o.y - POST * s + i * Math.sin(o.tilt) * s };
      dot(q.x, q.y - s / 2, Math.abs(i) === ARM ? Y : G);
    }
    // The strings, fine, and the pans.
    const thin = Math.max(1, Math.round(s / 3));
    for (const side of [-1, 1]) {
      const e = o.end(side), p = o.pan(side);
      ctx.fillStyle = g;
      for (const d of [-2, 2]) {
        for (let k = 0; k < HANG; k++) {
          const t = k / HANG;
          ctx.fillRect(Math.round(lerp(e.x, p.x + d * s, t)), Math.round(lerp(e.y, p.y, t)), thin, thin);
        }
      }
      for (let c = -2; c <= 2; c++) dot(p.x + c * s, p.y + s / 2, G);
      for (let c = -1; c <= 1; c++) dot(p.x + c * s, p.y + 1.5 * s, g);
    }
    // The heart (left) and the feather (right), on their pans or on their way.
    const at = (what, side) => (what === 'pan' ? o.pan(side) : what);
    if (o.heart) { const q = at(o.heart, -1); blit(heartPx, q.x - s / 2, q.y, s, now, null); }
    if (o.feather) { const q = at(o.feather, 1); blit(featherPx, q.x, q.y, s, now, null); }
    // Level and true: a glow of gold round the pivot.
    if (o.glow > 0) {
      ctx.globalAlpha = a * o.alpha * o.glow * (0.35 + 0.15 * Math.sin(now / 90));
      ctx.fillStyle = Y;
      ctx.fillRect(Math.round(o.x - 1.5 * s), Math.round(o.y - (POST + 3) * s), 3 * s, 3 * s);
    }
    ctx.globalAlpha = a;
  };
  props.add(o);
  return o;
}

// A friend's heart, floating free of the balance (from its chest to the pan and back): a prop.
function looseHeart(me) {
  const o = { kind: 'heart', owner: me, x: me.x, y: me.y, alpha: 1 };
  const heartPx = px(HEART, HEART_COLORS);
  o.drawFront = now => { const ctx = env.ctx, a = ctx.globalAlpha; ctx.globalAlpha = a * o.alpha; blit(heartPx, o.x - me.s / 2, o.y, me.s, now, null); ctx.globalAlpha = a; };
  props.add(o);
  return o;
}
const chestOf = o => ({ x: o.x, y: o.y - (o.shape.leg + o.shape.bh * 0.45) * o.s });

// Gold sparkles rising round someone, a moment.
function goldGlow(o) {
  const s = o.s, h = (o.shape.bh + o.shape.leg) * s, w = o.shape.bw * s;
  glints(o.x, o.y - h / 2, s, 6, 4);
  for (let k = 0; k < 10; k++) {
    fx.emit({ kind: 'square', x: o.x + rand(-0.6, 0.6) * w, y: o.y - rand(0, 1) * h, vx: rand(-1, 1) * s, vy: rand(-9, -4) * s,
      life: rand(500, 900), size: rand(0.4, 0.7), color: pick(SPARKS), shrink: true, fade: 0.9 });
  }
}

// The weighing. friend: the run token of the friend whose heart it is (or none: a soul's heart).
export async function weigh(g, gF = null) {
  const me = g.me, p = me.pose, s = me.s, friend = gF?.me;
  standHere(me);
  setShape(me, 'normal', 'front');
  const toward = friend ? Math.sign(friend.x - me.x) || 1 : 0;
  // The balance stands beside him (between him and the friend when there's room for it there).
  let room = roomBeside(me, WIDE, { gap: GAP, prefer: toward || (rand(0, 1) < 0.5 ? 1 : -1) });
  if (room && friend && room.side === toward && Math.abs(friend.x - room.x) < (WIDE / 2 + friend.shape.bw / 2 + 1) * s) room = roomBeside(me, WIDE, { gap: GAP, prefer: -toward });
  if (!room && !me.idle) room = { side: me.face || 1, x: me.x + (me.face || 1) * (me.shape.bw / 2 + GAP + WIDE / 2) * s };   // asked to: here anyway
  if (!room) return;
  const side = room.side, look = side > 0 ? 'right' : 'left', arm = side > 0 ? 'armR' : 'armL';
  const fp = friend?.pose, fEyes = fp?.eyes;
  const bal = balanceProp(me, room.x, me.y);
  let heart = null;
  try {
    // He holds out his hand, and the balance shimmers into being.
    p.eyes = look;
    p[arm] = 'hold';
    if (fp) fp.eyes = Math.sign(room.x - friend.x) > 0 ? 'right' : 'left';
    fx.burst(bal.x, me.y - (POST / 2) * s, s, SPARKS, 10, 8, 0, 420);
    await animate(450, g, t => { bal.alpha = t; });
    p[arm] = 'side';
    // The heart: out of the friend's chest and over onto the pan, or down from above.
    const pan = () => bal.pan(-1);
    if (friend) {
      heart = looseHeart(me);
      const from = chestOf(friend);
      fx.burst(from.x, from.y, s, ['#FFB3BC', '#E8475A', '#FFFFFF'], 6, 5, 0, 300);
      await animate(1000, g, t => {
        const k = easeInOut(t), q = pan();
        heart.x = lerp(from.x, q.x, k); heart.y = lerp(from.y, q.y, k) - Math.sin(Math.PI * k) * 10 * s;
      });
      props.delete(heart); heart = null;
    } else {
      const top = { x: pan().x, y: me.y - (POST + 18) * s };
      bal.heart = { ...top };
      await animate(800, g, t => { const q = pan(), k = easeOut(t); bal.heart = { x: lerp(top.x, q.x, k), y: lerp(top.y, q.y, k) }; });
    }
    bal.heart = 'pan';
    await animate(320, g, t => { bal.tilt = -TIP * easeOut(t); });
    // Ma'at's feather drifts down, swaying, onto the other pan.
    p.eyes = 'up';
    const sky = { x: bal.pan(1).x, y: me.y - (POST + 22) * s };
    await animate(1100, g, t => { const q = bal.pan(1); bal.feather = { x: lerp(sky.x, q.x, t) + Math.sin(t * 9) * 2.5 * s * (1 - t), y: lerp(sky.y, q.y, t) }; });
    bal.feather = 'pan';
    p.eyes = look;
    // The beam swings, and settles dead level.
    await animate(1500, g, t => { bal.tilt = -TIP * Math.cos(t * Math.PI * 2.5) * (1 - t) * (1 - t); });
    bal.tilt = 0;
    ting(bal.x, me.y - (POST + 1) * s, s);
    await animate(250, g, t => { bal.glow = t; });
    // True. He nods.
    p.eyes = 'closed';
    await wait(450, g);
    p.eyes = look;
    if (friend) {
      // The friend's heart floats home, and the friend glows gold a moment.
      bal.heart = null;
      heart = looseHeart(me);
      const from = pan();
      await animate(900, g, t => {
        const k = easeInOut(t), q = chestOf(friend);
        heart.x = lerp(from.x, q.x, k); heart.y = lerp(from.y, q.y, k) - Math.sin(Math.PI * k) * 10 * s;
        heart.alpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      });
      props.delete(heart); heart = null;
      goldGlow(friend);
      pulse(friend, 'stretch');
      fp.eyes = 'closed';
      fx.heart(friend.x, chestOf(friend).y - 6 * friend.s, friend.s);
      await wait(700, g);
      fp.eyes = fEyes || 'center';
    } else {
      // A soul's heart, found true, rises away glowing.
      const from = pan();
      bal.heart = { ...from };
      await animate(1000, g, t => { bal.heart = { x: from.x + Math.sin(t * 6) * s, y: from.y - easeOut(t) * 16 * s }; if (Math.random() < 0.3) glints(bal.heart.x, bal.heart.y - 2 * s, s, 1, 1); });
      bal.heart = null;
      fx.star(from.x, from.y - 18 * s, 500);
    }
    // The balance fades in a glimmer.
    fx.burst(bal.x, me.y - (POST / 2) * s, s, SPARKS, 8, 7, 0, 380);
    await animate(450, g, t => { bal.alpha = 1 - t; bal.glow = 1 - t; });
  } finally {
    props.delete(bal);
    if (heart) props.delete(heart);
    Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
    if (fp && fp.eyes !== 'center') fp.eyes = fEyes || 'center';
  }
}

export default {
  label: 'Weighs heart',
  size: 'medium',
  async idle(g) {
    const me = g.me, now = clockNow(), s = me.s;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    if (g.together) { await weigh(g); return; }          // already part of something bigger: alone
    // Now and then a friend's heart (never more often than the screen's pace for getting together);
    // asked to, whenever a friend is there.
    const due = !me.idle || now - (me.weighedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && cast
      .filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < 70 * s)
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gA, gF]) => weigh(gA, gF))) { me.weighedAt = now; return; }
    await weigh(g);
  },
};
