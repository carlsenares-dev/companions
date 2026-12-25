// Gloop (a slime): it gathers itself, leaps on the pest with its mouth wide open and lands right over it.
// Round and round the pest goes in its tummy, smaller and smaller, and up comes a burp in its colors.
// In a duel it's somebody that goes round in there, seen through the goo, until the burp brings them up.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drops, findOf, setSize, show, tummy, mouth } from './goo.js';
import { grab, inside as within, sizeOf, throwOut } from './caught.js';
import { pinned } from './weapons.js';

// Bits of the pest going round in its tummy, fewer and fewer.
function swirl(me, colors) {
  const it = { kind: 'gloop', owner: me, left: 1, t0: clockNow(), drawFront(now) {
    const q = tummy(me), s = me.s, n = Math.ceil(9 * it.left);
    const px = Array.from({ length: n }, (_, i) => {
      const a = (now - it.t0) / 130 + i * 2.4, r = (i % 3 + 0.6) * (0.4 + 0.6 * it.left);
      return [Math.round(Math.cos(a) * r * 1.3), Math.round(Math.sin(a) * r * 0.8), colors[i % colors.length]];
    });
    blit(px, q.x - s / 2, q.y - s / 2, s, now, null);
  } };
  props.add(it);
  return it;
}

// In a duel: it has the other one in it, big as it is, and swells. Twice round, and up it comes, down onto its feet beside it.
async function tummyful(g, mite, dir, geo) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, s0 = mite.s, { bw, bh } = me.shapes.normal;
  drops(me, me.x, me.y - s, 9, { spread: 12 });
  if (!grab(mite)) { p.variant = null; p.eyes = 'wide'; pulse(me, 'sideSquash'); await wait(280, g); return; }
  const { w, h } = sizeOf(F), small = Math.max(1, Math.min(Math.round(s0 * 0.7), Math.floor(1.25 * bw * s / Math.max(w, h)))), t0 = clockNow();
  // Beside it, on the side it came from the other one, or where there's room.
  const on = dir * ((w * s0 + bw * s) / 2 + 2 * s), room = x => !geo || (x > geo.x1 + 6 * s && x < geo.x2 - 6 * s);
  const to = pinned(mite, room(me.x + on) || !room(me.x - on) ? me.x + on : me.x - on);
  let it = null;
  try {
    show(me, 'none');
    p.variant = null; p.eyes = 'closed';
    setShape(me, 'normal', 'front');
    setSize(me, bw + 4, bh + 2);
    const middle = now => { const a = (now - t0) / 95; return { x: me.x + Math.cos(a) * 1.2 * s, y: me.y - (me.shape.bh * 0.42 - Math.sin(a) * 0.8) * s }; };
    it = within(me, mite, now => ({ ...middle(now), s: small, rot: dir * (now - t0) / 130, alpha: 0.9, clip: { l: me.bbox.l + s, t: me.bbox.t + s, r: me.bbox.r - s, b: me.y - s } }));
    for (let k = 0; k < 4; k++) { setSize(me, bw + (k % 2 ? 2 : 6), bh + (k % 2 ? 5 : 1)); await wait(140, g); }
    // Up it comes.
    p.variant = 'gulp'; p.eyes = 'wide';
    const top = middle(clockNow());
    props.delete(it);
    setSize(me, bw, bh);
    pulse(me, 'squash');
    drops(me, me.x, me.y - bh * s, 8, { spread: 9 });
    await throwOut(g, mite, to, { from: { ...top, s: small }, s: s0, ms: 420, high: 9 });
    mite.down();
    await wait(80, g);
  } finally { if (it) props.delete(it); }
}

export default {
  label: 'Swallow',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, find = findOf(me);
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom();
    let inside = null;
    try {
      setShape(me, 'side', 'side', dir);
      await miteTo(g, mite, me.x + dir * 18 * s, 600);
      // It gathers itself...
      pulse(me, 'sideSquash');
      await wait(120, g);
      p.variant = 'gulp';
      // ...and gloop.
      const x0 = me.x, x1 = geo ? clamp(mite.x, geo.x1 + 6 * s, geo.x2 - 6 * s) : x0;
      me.moving = true;
      try {
        await animate(360, g, t => { me.x = lerp(x0, x1, t); me.jump = 4 * 7 * s * t * (1 - t); });
      } finally { if (isCurrent(g)) { me.moving = false; me.jump = 0; } }
      if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
      if (mite.foe) { await tummyful(g, mite, dir, geo); return; }
      mite.hit = 1;
      mite.alive = false;
      props.delete(mite);
      drops(me, me.x, me.y - s, 9, { spread: 12 });
      show(me, 'none');
      inside = swirl(me, mite.colors);
      p.variant = null; p.eyes = 'closed';
      pulse(me, 'sideSquash');
      await wait(240, g);
      for (let k = 0; k < 3; k++) { pulse(me, k % 2 ? 'sideSquash' : 'stretch'); await animate(230, g, t => { inside.left = 1 - (k + t) / 3.4; }); }
      props.delete(inside); inside = null;
      // Up it comes.
      p.variant = 'gulp'; p.eyes = 'wide';
      const top = mouth(me);
      fx.burst(top.x + dir * 2 * s, top.y - s, s, mite.colors.slice(0, 3), 8, 5, -12, 520);
      await wait(300, g);
      show(me, find);
      p.variant = 'happy';
      await wait(350, g);
    } finally {
      if (inside) props.delete(inside);
      show(me, find);
      if (isCurrent(g)) { p.variant = null; p.eyes = 'center'; }
    }
  },
};
