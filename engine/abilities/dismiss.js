// Swiping a pest away like a notification, the Android robot's way: it points at the bug and the
// bug shrinks into a notification card that pops up where it was (a little bug icon and two grey
// lines of text). Then it swipes its arm across and the card slides away and fades, dismissed.
//
// In a duel the card is bigger, and what's in its icon is the other companion itself, kicking: swiped away with it, it falls
// out again further off.

import { env, wait, animate, lerp, clamp, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { asideOf, grab, homeOf, inside, sizeOf, throwOut } from './caught.js';

const CARD = '#FFFFFF', EDGE = '#C9D1D9', LINE = '#C5CCD4', ICON_BG = '#3DDC84';
const W = 22, H = 9;               // the card, in its pixels
const BIG = { w: 27, h: 14, icon: 12 };      // and in a duel
const AIR = ['#FFFFFF', '#E6F7EE'];

// The card standing on (x, y) (its bottom's middle), tilted by `rot`, with the bug's colors in its icon.
function drawCard(c, x, y, u, colors) {
  const ctx = env.ctx;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(c.rot);
  ctx.scale(c.k, c.k);
  const L = -Math.round(W / 2) * u, T = -H * u;
  const box = (cx, cy, w, h, fill) => { ctx.fillStyle = fill; ctx.fillRect(L + cx * u, T + cy * u, w * u, h * u); };
  box(1, 0, W - 2, H, EDGE); box(0, 1, W, H - 2, EDGE);
  box(1, 1, W - 2, H - 2, CARD);
  // Its icon: a round green badge with the bug in it (its colors), then two lines of text.
  box(2, 2, 5, 5, ICON_BG); box(3, 1, 3, 7, ICON_BG); box(1, 3, 7, 3, ICON_BG);
  box(3, 3, 3, 3, colors[0]); box(4, 2, 1, 1, colors[1] || colors[0]);
  box(9, 3, 10, 1, LINE); box(9, 5, 7, 1, LINE);
  ctx.restore();
}

// The bigger card, standing on (x, y), tilted by `rot` around that, `k` 0 to 1 of it, with an empty icon: iconOf(c) is where its middle is.
function drawBig(c, u) {
  const ctx = env.ctx, { w, h, icon } = BIG, L = -Math.round(w / 2) * u, T = -h * u;
  ctx.save();
  ctx.translate(Math.round(c.x), Math.round(c.y));
  ctx.rotate(c.rot);
  ctx.scale(c.k, c.k);
  const box = (cx, cy, bw, bh, fill) => { ctx.fillStyle = fill; ctx.fillRect(L + cx * u, T + cy * u, bw * u, bh * u); };
  box(1, 0, w - 2, h, EDGE); box(0, 1, w, h - 2, EDGE);
  box(1, 1, w - 2, h - 2, CARD);
  box(2, 1, icon - 2, icon, ICON_BG); box(1, 2, icon, icon - 2, ICON_BG);
  box(icon + 3, 4, 9, 1, LINE); box(icon + 3, 6, 10, 1, LINE); box(icon + 3, 8, 6, 1, LINE);
  ctx.restore();
}
function iconOf(c, u) {
  const X = (1 + BIG.icon / 2 - Math.round(BIG.w / 2)) * u * c.k, Y = (1 + BIG.icon / 2 - BIG.h) * u * c.k, cos = Math.cos(c.rot), sin = Math.sin(c.rot);
  return { x: c.x + X * cos - Y * sin, y: c.y + X * sin + Y * cos };
}

// In a duel: it points, and the other one is in the icon of a notification. Swiped away, it falls out of it.
async function dismissed(g, mite, dir, key) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, s0 = mite.s, { w, h } = sizeOf(F), small = clamp(Math.floor((BIG.icon + 2) * s / Math.max(w, h)), 2, s0);
  let card = null, it = null;
  try {
    p[key] = 'reach';
    p.variant = 'perk';
    await wait(260, g);
    const home = homeOf(mite), got = grab(mite), from = { x: F.x, y: F.y - (h / 2) * s0 };
    card = { kind: 'notification', owner: me, alpha: 1, k: 0, rot: 0, x: home().x, y: home().y, behind: false, draw() { if (card.behind) drawBig(card, s); }, drawFront() { if (!card.behind) drawBig(card, s); } };
    props.add(card);
    if (!got) {                                                // (nobody in it: it goes again)
      await animate(160, g, t => { card.k = easeOut(t); });
      await wait(120, g);
      await animate(160, g, t => { card.alpha = 1 - t; });
      return;
    }
    let into = 0, hop = 0;
    it = inside(me, mite, now => { const q = iconOf(card, s); return { x: lerp(from.x, q.x, into), y: lerp(from.y, q.y, into) - hop * s, s: lerp(s0, small, into), rot: card.rot + (into < 1 ? 0 : 0.12 * Math.sin(now / 70)), alpha: 1 }; });
    await animate(200, g, t => { card.k = easeOut(t); into = t; });
    // It rings, and whoever is in it jumps up and down.
    for (let k = 0; k < 2; k++) {
      fx.star(card.x + dir * (BIG.w / 2) * s, card.y - BIG.h * s, 300);
      await animate(170, g, t => { hop = 2 * Math.sin(Math.PI * t); card.rot = 0.05 * Math.sin(t * Math.PI * 4); });
    }
    card.rot = 0;
    // Swipe: the arm goes across, and the card is off, tilting and fading. Out it falls.
    p[key] = 'hold';
    const x0 = card.x, y0 = card.y, to = asideOf(mite, home, dir * 20 * s);
    for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: x0 - dir * 14 * s, y: y0 - (3 + i * 2.5) * s, vx: dir * 40 * s, life: 240, size: 0.6, color: AIR[i % 2], fade: 0.8 });
    const swipe = t => { card.x = x0 + dir * 34 * s * t * t; card.y = y0 - 7 * s * t * t; card.rot = dir * 0.5 * t * t; card.alpha = clamp(2 - 2 * t, 0, 1); };
    await animate(230, g, t => swipe(0.65 * t));
    const q = iconOf(card, s);
    props.delete(it);
    card.behind = true;
    const gone = animate(130, g, t => swipe(0.65 + 0.35 * t));
    gone.catch(() => {});
    await throwOut(g, mite, to, { from: { ...q, s: small }, s: s0, ms: 400, high: 6 });
    mite.down();
    await gone;
  } finally {
    for (const prop of [card, it]) if (prop) props.delete(prop);
    p[key] = 'side';
    p.variant = null;
  }
  p.eyes = 'center';
}

export default {
  label: 'Swipe away',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, key = dir > 0 ? 'armR' : 'armL';
    const u = Math.max(1, Math.round(s * 0.6));
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    if (mite.foe) { await dismissed(g, mite, dir, key); return; }
    await miteTo(g, mite, me.x + dir * 24 * s, 600);
    const colors = mite.colors || ['#C0392B', '#2C3E50'];
    const card = { kind: 'notification', owner: me, k: 0, rot: 0, at: null, alpha: 1, drawFront() {
      const q = card.at || { x: mite.x, y: mite.y };
      drawCard(card, q.x, q.y, u, colors);
    } };
    props.add(card);
    try {
      // It points, and the bug shrinks into a notification.
      p[key] = 'reach';
      p.variant = 'perk';
      const s0 = mite.s;
      await animate(260, g, t => { card.k = easeOut(t); mite.s = s0 * (1 - 0.6 * t); mite.alpha = 1 - t; });
      mite.hit = 1;
      card.at = { x: mite.x, y: mite.y };
      await wait(150, g);
      mite.hit = 0;
      await wait(350, g);
      // Swipe: the arm goes across and the card slides away and fades.
      p[key] = 'hold';
      const x0 = card.at.x, y0 = card.at.y;
      for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: x0 - dir * 6 * s, y: y0 - (2 + i * 1.5) * s, vx: dir * 30 * s, life: 220, size: 0.5, color: AIR[i % 2], fade: 0.8 });
      await animate(380, g, t => {
        card.at = { x: lerp(x0, x0 + dir * 40 * s, t * t), y: y0 - 2 * s * t };
        card.rot = dir * 0.25 * t;
        card.alpha = 1 - t;
      });
      p[key] = 'side';
    } finally {
      props.delete(card);
      p[key] = 'side';
      p.variant = null;
    }
    // Dismissed.
    mite.alive = false;
    props.delete(mite);
    p.eyes = 'center';
  },
};
