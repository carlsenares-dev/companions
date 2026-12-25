// Filed under B (Foldi). It opens up, and three dividers come up out of it: A, B, C. It has the bug by a feeler, holds
// it over A, thinks about that, and no: B. In it goes, down go the dividers, shut, and a pat. In a duel the other one is
// too big for B: it looks out of the folder, which won't shut, and is handed back out with a label on: B.

import { env, wait, animate, lerp, isCurrent, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { miteTo } from '../acts.js';
import { shove } from './weapons.js';
import { props } from '../stage.js';
import { letterPx } from './commandline.js';
import * as fx from '../particles.js';
import { eyeRows, grab, has, homeOf, inside, put, sizeOf, throwOut } from './caught.js';
import { edgeOf, insideProp, openUp, shut, bump } from './folderparts.js';
import { divider } from './filefriend.js';

const CARDS = [['C', '#4F9E63', 4, 8], ['B', '#3F7FD0', 0, 7], ['A', '#D9534A', -4, 6]].map(([letter, color, dx, up]) => ({ px: divider(letter, color, 5), dx, up }));      // (from the back to the front)
const LETTER = letterPx('B').map(([c, r]) => [c - 1, r - 2]);

// In a duel: up by a feeler and in behind the B, up to its chest. Twice the folder tries to shut. Then out with it, filed.
async function fileOther(g, mite, dir) {
  const me = g.me, p = me.pose, s = me.s, F = mite.foe, s0 = mite.s;
  setShape(me, 'normal', 'front');
  p.eyes = dir > 0 ? 'right' : 'left';
  const up = [0, 0, 0], cards = insideProp(me, at => { CARDS.forEach((q, i) => { if (up[i] > 0) at(q.px, q.dx, q.up * up[i] - 8); }); });
  let it = null, label = null;
  try {
    openUp(me);
    for (const i of [2, 1, 0]) { await animate(60, g, t => { up[i] = easeOut(t); }); pulse(me, 'squash'); }
    await shove(g, () => F.x - dir * (sizeOf(F).w * s0 / 2 + me.shape.bw * s / 2), 240, t => t, t => { me.jump = 4 * 2 * s * t * (1 - t); });
    me.jump = 0;
    p[dir > 0 ? 'armR' : 'armL'] = 'up';
    if (!grab(mite)) { p.eyes = 'wide'; await wait(280, g); return; }
    const home = homeOf(mite), from = { x: F.x, y: F.y }, { h } = sizeOf(F), small = Math.max(1, Math.round(s0 * 0.7));
    // How far its feet are under the edge: it looks out from its chest up, whatever its size.
    let deep = -8 * s;                                        // (first over the cards)
    const chest = () => Math.max(1, Math.min(h - 3, -eyeRows(F)[1] - 3)) * small;
    await animate(280, g, t => { const e = edgeOf(me); put(mite, { x: lerp(from.x, e.x, t), y: lerp(from.y, e.y + deep, t) - 4 * 6 * s * t * (1 - t), s: t > 0.5 ? small : s0, rot: -dir * 2 * Math.PI * t }); });
    it = inside(me, mite, now => { const e = edgeOf(me); return { x: e.x + Math.round(Math.sin(now / 42)) * 0.5 * s, y: e.y + deep - (h / 2) * small, s: small, rot: 0.1 * Math.sin(now / 70), clip: { l: -1e5, t: -1e5, r: 1e5, b: e.y } }; });
    await animate(90, g, t => { deep = lerp(-8 * s, chest(), t); up[0] = up[2] = 1 - t; });      // (A and C go down, the B is behind it)
    const e = edgeOf(me);
    fx.burst(e.x, e.y - 2 * s, s, ['#FFFFFF', '#FFF6E0'], 8, 8, 0, 260);
    p.armL = p.armR = 'side';
    for (let k = 0; k < 2; k++) {                            // (Shut! No.)
      p.eyes = 'closed';
      shut(me);
      await wait(90, g);
      p.eyes = 'up';
      openUp(me);
      await wait(140, g);
    }
    // Filed, and out.
    label = { kind: 'fileLabel', owner: me, drawFront() {
      const b = F.bbox;                                      // (as it was last drawn, tumbling or not)
      if (!b || F.alpha <= 0 || !has(mite)) return;
      const ctx = env.ctx, u = Math.max(1, Math.round(F.s * 0.8)), x = (b.l + b.r) / 2, y = (b.t + b.b) / 2;
      ctx.fillStyle = '#FFF6E0'; ctx.fillRect(Math.round(x - 2.5 * u), Math.round(y - 3.5 * u), 5 * u, 7 * u);
      ctx.fillStyle = '#2C62AB';                             // (its divider's blue)
      for (const [c, r] of LETTER) ctx.fillRect(Math.round(x + (c - 0.5) * u), Math.round(y + (r - 0.5) * u), u, u);
    } };
    props.add(label);
    props.delete(it);
    p.eyes = 'wide';
    p.armL = p.armR = 'up';
    const o = edgeOf(me);
    await Promise.all([
      throwOut(g, mite, home, { from: { x: o.x, y: o.y + deep - (h / 2) * small, s: small }, s: s0, ms: 430, high: 8 }),
      animate(160, g, t => { up[1] = 1 - t; }),
    ]);
    mite.down();
    shut(me);
    await wait(140, g);
  } finally {
    for (const q of [cards, it, label]) if (q) props.delete(q);
    if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, armL: 'side', armR: 'side' }); }
  }
  p.eyes = 'center';
}

export default {
  label: 'Filed away',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
    if (mite.foe) { await fileOther(g, mite, dir); return; }
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    const up = [0, 0, 0], cards = insideProp(me, at => { CARDS.forEach((q, i) => { if (up[i] > 0) at(q.px, q.dx, q.up * up[i] - 8); }); });
    // Over the opening, by so much to the side and so high (its pixels): where it holds it.
    const over = (dx, high) => { const e = edgeOf(me); return { x: e.x + dx * s, y: e.y - high * s }; };
    try {
      openUp(me);
      const coming = miteTo(g, mite, me.x + dir * 14 * s, 900);
      coming.catch(() => {});
      for (const i of [2, 1, 0]) { await animate(130, g, t => { up[i] = easeOut(t); }); pulse(me, 'squash'); await wait(90, g); }
      await coming;
      // Up to it, and it has it by a feeler.
      await shove(g, () => mite.x - dir * 10 * s, 240, t => t, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      p[dir > 0 ? 'armR' : 'armL'] = 'up';
      const from = { x: mite.x, y: mite.y }, s0 = mite.s, small = Math.max(1, Math.round(s0 * 0.8));
      mite.ledge = null;
      await animate(380, g, t => {
        const to = over(-4, 12);
        mite.x = lerp(from.x, to.x, t); mite.y = lerp(from.y, to.y, t) - 4 * 5 * s * t * (1 - t);
        mite.s = t > 0.5 ? small : s0;
      });
      // Under A? No.
      p.eyes = 'up';
      const dangle = (dx, ms) => animate(ms, g, t => { const q = over(dx + Math.round(Math.sin(t * 24)) * 0.5, 12); mite.x = q.x; mite.y = q.y; });
      await dangle(-4, 520);
      p.eyes = 'closed';
      await dangle(-4, 200);
      p.eyes = 'up';
      await animate(220, g, t => { const q = over(lerp(-4, 0, t), 12); mite.x = q.x; mite.y = q.y; });
      await dangle(0, 260);
      // B.
      await animate(170, g, t => { const q = over(0, lerp(12, 5, t * t)); mite.x = q.x; mite.y = q.y; mite.s = t > 0.5 ? Math.max(1, Math.round(small * 0.6)) : small; });
      mite.alive = false;
      props.delete(mite);
      pulse(me, 'squash');
      p.armL = p.armR = 'side';
      const e = edgeOf(me);
      fx.burst(e.x, e.y - 4 * s, s, ['#FFFFFF', '#FFF6E0'], 6, 7, 0, 260);
      await wait(260, g);
      await animate(160, g, t => { up.fill(1 - t); });
      up.fill(0);
      shut(me);
      p.eyes = 'closed';
      await wait(260, g);
      for (const arm of ['up', 'hold', 'up', 'hold']) { p.armR = arm; await wait(110, g); }       // (a pat)
      p.armR = 'side'; p.eyes = 'center';
      await wait(420, g);
      // It has a word to say about that.
      await bump(g, dir, 150);
      p.eyes = 'down';
      await wait(420, g);
    } finally {
      props.delete(cards);
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, armL: 'side', armR: 'side' }); }
    }
    p.eyes = 'center';
  },
};
