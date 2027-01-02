// Return to sender, Mail's way with a pest: an open envelope in its own colors drops over
// the pest, which wriggles inside; the flap folds shut, the companion reaches over and slaps
// a stamp on it (thunk), and the envelope folds itself into a paper plane and flies off, up and
// away out of sight. In a duel it's an envelope as big as the other one, who looks out of it, is
// stamped and flown off a little way, and falls out again (mailOther).

import { env, wait, animate, clamp, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { eyeRows, grab, put, sizeOf, throwOut } from './caught.js';
import { groundOf, onSurfaceOf } from './weapons.js';
import { upTo } from './heavyblow.js';

// The envelope around (0, 0) at the middle of its bottom: open (flap up), half shut, shut, and
// a paper plane facing right. It's drawn in the design's own letters (B body, L flap, V seams,
// D inside, like Mail's), so it comes in the companion's skin.
const art = (rows, left, top) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c + left, r + top, '@' + ch]])));
const ENVELOPE = {
  open: art(['....LL....', '..LLLLLL..', 'LLLLLLLLLL', 'DDDDDDDDDD', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB'], -5, -8),
  half: art(['LLLLLLLLLL', 'DDDDDDDDDD', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB', 'BBBBBBBBBB'], -5, -6),
  shut: art(['LLLLLLLLLL', 'VLLLLLLLLV', 'BVLLLLLLVB', 'BBVLLLLVBB', 'BBBVLLVBBB', 'BBBBVVBBBB'], -5, -6),
  plane: art(['LLLLLLLLLLLL.', '.VBBBBBBBBBLL', '...VBBBBBB...', '.....VBB.....'], -6, -4),
};
// A postage stamp: a white frame with a red middle.
const STAMP = sprite(`
WWW
WRW
WWW
`, { W: '#FFFFFF', R: '#E5484D' });

// The envelope for somebody `w` wide, its front `h` high, from the middle of its lower edge: the front, drawn over whoever is in it,
// and the flap that stands up behind.
function envelopeFor(w, h) {
  const front = [], back = [], L = -Math.floor(w / 2), mid = (w - 1) / 2, deep = Math.ceil(h * 0.6), high = Math.max(3, Math.round(h * 0.55));
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    const edge = deep * (1 - Math.abs(c - mid) / mid), at = r - edge;
    front.push([L + c, r - h, at < -0.5 ? '@L' : at < 0.5 ? '@V' : '@B']);
  }
  for (let r = 0; r <= high; r++) for (let c = 0; c < w; c++) if (Math.abs(c - mid) <= mid * (r + 1) / (high + 1)) back.push([L + c, r - h - high, r === high ? '@D' : '@L']);
  return { front, back };
}
const WINGS = 1.6;               // the plane it folds itself into there, so much larger than a pest's

// In a duel: down it drops over the other, who looks out over its edge; a stamp, thunk, and off it goes with it, up and
// away. A little way off it folds itself into the paper plane, and nobody is in there any more.
async function mailOther(g, mite) {
  const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, key = dir > 0 ? 'armR' : 'armL';
  setShape(me, 'normal', 'front');
  p.eyes = dir > 0 ? 'right' : 'left';
  const F = mite.foe, k = F.s, { w, h } = sizeOf(F), high = Math.max(5, Math.round(h * 0.55)), { front, back } = envelopeFor(w + 4, high);
  const e = { x: F.x, y: groundOf(mite) - 34 * k, plane: false, stamp: false, alpha: 1 };
  const behind = { kind: 'envelope', owner: me, draw(now) { if (!e.plane) { env.ctx.globalAlpha = e.alpha; blit(back, e.x, e.y, k, now, me.look); } } };
  const before = { kind: 'envelope', owner: me, get alpha() { return e.alpha; }, drawFront(now) {
    if (e.plane) { blit(dir < 0 ? mirror(ENVELOPE.plane) : ENVELOPE.plane, e.x, e.y, Math.round(k * WINGS), now, me.look); return; }
    blit(front, e.x, e.y, k, now, me.look);
    if (e.stamp) blit(STAMP, e.x + (w / 2 - 2) * k, e.y - (high - 1) * k, k, now, null);
  } };
  try {
    p[key] = 'up';
    props.add(behind); props.add(before);
    fx.puff(e.x, e.y - 4 * k, k);
    const y0 = e.y;
    await wait(280, g);                                   // (up there for a moment, so that one sees what's coming)
    await animate(400, g, t => { e.x = mite.foe.x; e.y = lerp(y0, groundOf(mite), t * t); });
    pulse(me, 'squash');
    fx.burst(e.x, e.y, k, ['#E9E2D8', '#D8CFC2'], 8, 8, 0, 300);
    p[key] = 'side';
    if (!grab(mite)) {                                   // (nobody in it: it sinks into itself)
      await animate(260, g, t => { e.alpha = 1 - t; });
      return;
    }
    // Up comes its head, and looks out, left and right.
    const ground = e.y, up = clamp(high + eyeRows(F)[1], 0, high), ride = { up: 0, jig: 0 };
    const sits = () => put(mite, { x: e.x + ride.jig * k, y: e.y - ride.up * k });
    await animate(260, g, t => { ride.up = up * easeOut(Math.min(1, 1.6 * t)); ride.jig = [0, -1, 0, 1][Math.floor(t * 7.9) % 4]; sits(); });
    // A stamp, thunk...
    p[key] = 'reach';
    e.stamp = true;
    fx.star(e.x + (w / 2 - 1) * k, e.y - (high - 1) * k, 450);
    await animate(170, g, t => { ride.up = up - 1.5 * Math.sin(Math.PI * t); ride.jig = 0; sits(); });
    p[key] = 'side'; p.eyes = 'up';
    // ...and off they go.
    const x0 = e.x, x1 = onSurfaceOf(mite, x0 + dir * 15 * k, 8 * k), rise = upTo(mite, 17) * k;
    await animate(520, g, t => { e.x = lerp(x0, x1, t); e.y = ground - rise * easeOut(t); ride.jig = [0, -1, 0, 1][Math.floor(t * 11.9) % 4]; sits(); });
    // It folds itself up, and out it falls.
    e.plane = true;
    fx.burst(e.x, e.y - high / 2 * k, k, ['#FFFFFF', me.look.main], 10, 9, 0, 300);
    const from = { x: e.x, y: e.y - high * k };
    const off = animate(400, g, t => { e.x = from.x + dir * 34 * k * t; e.y = from.y - 16 * k * t * t; e.alpha = Math.min(1, 2.5 * (1 - t)); });
    off.catch(() => {});
    await throwOut(g, mite, () => ({ x: x1, y: groundOf(mite) }), { ms: 330, high: 2 });
    mite.down();
    await off;
  } finally {
    props.delete(behind); props.delete(before);
    p[key] = 'side';
    p.eyes = 'center';
  }
}

export default {
  label: 'Mail away',
  range: 'far',
  async attack(g, mite) {
    if (mite.foe) return mailOther(g, mite);
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 20 * s, 600);
    const envelope = { kind: 'envelope', owner: me, x: mite.x, y: mite.y - 30 * s, look: 'open', stamp: false, alpha: 1, drawFront(now) {
      const k = me.s, px = envelope.look === 'plane' && dir < 0 ? mirror(ENVELOPE.plane) : ENVELOPE[envelope.look];
      blit(px, envelope.x, envelope.y, k, now, me.look);
      if (envelope.stamp && envelope.look !== 'plane') blit(STAMP, envelope.x + 1 * k, envelope.y - 5 * k, k, now, null);
    } };
    try {
      // An open envelope drops over it.
      p[key] = 'up';
      props.add(envelope);
      fx.puff(envelope.x, envelope.y - 4 * s, s);
      await animate(380, g, t => { envelope.y = lerp(mite.y - 30 * s, mite.y, t * t); });
      pulse(me, 'squash');
      fx.burst(envelope.x, envelope.y, s, ['#E9E2D8', '#D8CFC2'], 6, 6, 0, 300);
      p[key] = 'side';
      // It wriggles in there...
      const y1 = envelope.y;
      await animate(700, g, t => { envelope.y = y1 - (Math.floor(t * 10) % 3 === 0 ? s : 0); envelope.x = mite.x + (Math.floor(t * 14) % 2 ? 0.5 : -0.5) * s; });
      envelope.y = y1; envelope.x = mite.x;
      // ...the flap shuts on it...
      envelope.look = 'half'; await wait(120, g);
      envelope.look = 'shut';
      mite.alive = false; props.delete(mite);
      fx.puff(envelope.x, envelope.y - 6 * s, s);
      await wait(300, g);
      // ...a stamp, thunk...
      p[key] = 'reach';
      await wait(160, g);
      envelope.stamp = true;
      fx.star(envelope.x + 2.5 * s, envelope.y - 4 * s, 450);
      await animate(150, g, t => { envelope.y = y1 + Math.sin(t * Math.PI) * 0.5 * s; });
      p[key] = 'side';
      await wait(400, g);
      // ...and off it flies, folded into a paper plane, out of sight.
      envelope.look = 'plane';
      fx.burst(envelope.x, envelope.y - 2 * s, s, ['#FFFFFF', me.look.main], 6, 6, 0, 280);
      p.eyes = 'up';
      await wait(200, g);
      const x0 = envelope.x, y0 = envelope.y;
      await animate(1300, g, t => {
        envelope.x = x0 + dir * easeOut(t) * 50 * s;
        envelope.y = y0 - (t * t * 40 + Math.sin(t * Math.PI) * 6) * s;
        envelope.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      });
      p[key] = 'up'; await wait(200, g);                 // bye
      p[key] = 'side';
    } finally {
      props.delete(envelope);
      p[key] = 'side';
    }
    if (mite.alive) { mite.alive = false; props.delete(mite); }
    p.eyes = 'center';
  },
};
