// Closing the tab (Chromie), against a pest: a tab comes down over it and shuts it in, and it looks out through the
// glass. Chromie jumps up to the little cross and pushes it with its hand. Click! The tab folds up into a line, and
// the line into a dot, and that's that.

import { env, wait, animate, lerp, isCurrent, easeOut } from '../core.js';
import { setShape, handPoint, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { drawTab, half, TAB, EDGE, OPEN } from './chromeparts.js';
import { placeOn } from './footing.js';
import { shove } from './weapons.js';

const WIDE = 14, HIGH = 10;                    // the tab over a pest, in the pest's pixels
const TOP = 17, CROSS = 3.5;                   // how wide its top is, and how far from the near end the cross is (half pixels)

export default {
  label: 'Close tab',
  async attack(g, mite) {
    const me = g.me, p = me.pose, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1, quick = duel ? 0.55 : 1, arm = dir > 0 ? 'armR' : 'armL';
    setShape(me, 'normal', 'front');
    // How big it is: as big as whoever is in it. Once the cross is pushed it stays where it is.
    const size = () => {
      const b = duel && mite.foe.bbox;
      return b ? { x: (b.l + b.r) / 2, y: b.b, w: b.r - b.l + 4 * me.s, h: b.b - b.t + 3 * me.s } : { x: mite.x, y: mite.y, w: WIDE * mite.s, h: HIGH * mite.s };
    };
    const color = (mite.colors || [EDGE])[0], pic = { color, px: [[1, 0, color], [3, 0, color], ...[1, 2, 3].flatMap(r => [0, 1, 2, 3, 4].map(c => [c, r, color])), [0, 4, color], [2, 4, color], [4, 4, color]] };
    let shut = null;
    const tab = { kind: 'shutTab', owner: me, up: 1, kw: 1, kh: 1, tilt: 0, alpha: 1, inside: null, pushed: false, drawFront(now) {
      const ctx = env.ctx, u = half(), { x, y, w, h } = shut?.() || size(), a = ctx.globalAlpha;
      ctx.save();
      ctx.translate(Math.round(x), Math.round(y - h / 2 - tab.up * 26 * me.s)); ctx.rotate(tab.tilt); ctx.scale(tab.kw, tab.kh);
      const L = -Math.round(w / 2), T = -Math.round(h / 2), W = Math.round(w), H = Math.round(h), at = dir > 0 ? 0 : W - TOP * u;
      const box = (l, t, bw, bh, fill) => { ctx.fillStyle = fill; ctx.fillRect(L + l, T + t, bw, bh); };
      // (Folding up, the pest goes along.)
      if (tab.inside) { ctx.save(); ctx.translate(-Math.round(x), -Math.round(y - h / 2)); tab.inside.draw(now); ctx.restore(); }
      // Its top is at the end where Chromie is, and so is the cross.
      drawTab(ctx, { x: L + at, y: T + u, w: TOP * u, u, icon: pic, open: true, flip: dir > 0 });
      ctx.globalAlpha = a * 0.32; box(u, u, W - 2 * u, H - 2 * u, '#BFDDF7');
      ctx.globalAlpha = a * 0.5; for (const [l, t] of [[3, 5], [4, 4], [5, 3], [3, 7], [4, 6], [5, 5], [6, 4]]) box(l * u, t * u, u, u, '#FFFFFF');
      ctx.globalAlpha = a;
      box(0, 0, W, u, EDGE); box(0, H - u, W, u, EDGE); box(0, 0, u, H, EDGE); box(W - u, 0, u, H, EDGE);
      box(at + u, 0, (TOP - 2) * u, u, OPEN); box(u, u, W - 2 * u, u, OPEN);
      ctx.restore();
      // Its hand on the cross, in front of the tab.
      if (tab.pushed) { const s = me.s, q = handPoint(me, arm === 'armR' ? 'R' : 'L'); ctx.fillStyle = me.look.color('@arms', 0, 0, now); for (const k of [0, 1]) ctx.fillRect(Math.round(q.x - (k * dir + 0.5) * s), Math.round(q.y - s / 2), s, s); }
    } };
    // The middle of its little cross.
    const cross = () => { const u = half(), { x, y, w, h } = shut?.() || size(); return { x: x - dir * (w / 2 - CROSS * u), y: y - h - (TAB - 5.5) * u }; };
    try {
      p.eyes = dir > 0 ? 'right' : 'left'; p[arm] = 'up';
      await wait(200 * quick, g);
      props.add(tab);
      // Down over it, with a little bump. (Right beside the other in a duel, Chromie makes room for it: the tab stands next to it, not on it.)
      const beside = () => { const q = size(); return dir > 0 ? Math.min(me.x, q.x - q.w / 2 - (me.shape.bw / 2 + 1) * me.s) : Math.max(me.x, q.x + q.w / 2 + (me.shape.bw / 2 + 1) * me.s); };
      const aside = duel && shove(g, beside, 140);
      if (aside) aside.catch(() => {});
      await animate(300 * quick, g, t => { tab.up = 1 - t * t; });
      if (aside) await aside;
      tab.up = 0;
      if (!duel) mite.still = true;
      const at = size();
      for (const side of [-1, 1]) fx.burst(at.x + side * at.w / 2, at.y, me.s, ['#EDE7DF', '#D8CFC2'], 4, 6, 8, 280);
      await animate(130 * quick, g, t => { tab.up = 0.05 * Math.sin(t * Math.PI); });
      tab.up = 0;
      p[arm] = 'side';
      // In there it bumps against the glass, twice.
      if (!duel) for (const side of [1, -1]) { await wait(180, g); await animate(150, g, t => { tab.tilt = side * 0.05 * Math.sin(t * Math.PI); }); tab.tilt = 0; }
      // Up to the cross, its hand out in front.
      p[arm] = 'reach';
      await wait(duel ? 60 : 240, g);
      const hand = handPoint(me, dir > 0 ? 'R' : 'L'), out = hand.x - me.x, high = me.y - hand.y;
      pulse(me, 'squash');
      await wait(90 * quick, g);
      const lift = () => Math.max(0, me.y - cross().y - high);
      // (With the pest right beside it that is a hop back: never past the end of what it stands on.)
      await shove(g, () => cross().x - out, 360 * quick, t => t, t => { me.jump = lift() * easeOut(t); });
      // Click.
      const click = cross(), last = size(), on = placeOn(me.anchor && baseOf(me.anchor), last.x, last.y);
      shut = () => ({ ...last, ...on() });
      fx.star(click.x, click.y, 300, { color: '#5F6368' });
      const jump = me.jump;
      tab.pushed = true;
      await wait(120 * quick, g);
      mite.hit = 1;
      if (duel) killMite(mite);
      else { tab.inside = mite; mite.alive = false; props.delete(mite); }
      // It folds up, and Chromie comes down in front of it.
      tab.pushed = false;
      p[arm] = 'side';
      const down = animate(210, g, t => { me.jump = jump * (1 - t * t); });
      down.catch(() => {});
      await animate(170 * quick, g, t => { tab.kh = lerp(1, 0.05, t * t); });
      tab.inside = null;
      await animate(170 * quick, g, t => { tab.kh = 0.05; tab.kw = lerp(1, 0.04, t); });
      props.delete(tab);
      fx.star(shut().x, shut().y - last.h / 2, 420);
      await down;
      me.jump = 0;
      pulse(me, 'squash');
      if (duel) return;
      p.eyes = 'closed';
      await wait(420, g);
    } finally {
      props.delete(tab);
      if (isCurrent(g)) { p.armL = p.armR = 'side'; p.eyes = 'center'; me.jump = 0; }
    }
  },
};
