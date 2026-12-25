// Spell-check marks a pest with Word's red squiggle, then accepts a correction.
// The mark is aimed at one fixed position in a duel; a dodging foe can escape it.
import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { miteTo, killMite } from '../acts.js';
import { drawIcon, drawPill, unitOf } from './badge.js';
import * as fx from '../particles.js';

export default {
  label: 'Checks its spelling',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, side = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    me.pose.eyes = side > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + side * 20 * s, 500);
    const foe = mite.foe, half = foe ? foe.shapes.normal.bw / 2 + 2 : 5;
    const x = mite.x + (foe ? side * Math.max(0, foe.shape.bw / 2 - 2) * foe.s : 0);
    const y = mite.y + (foe ? Math.max(0, (foe.shape.bh + foe.shape.leg) / 2 - 2) * foe.s : 0);
    const mark = { kind: 'wordSpellcheck', owner: me, progress: 0, menu: 0, fixed: false, fade: 1, drawFront() {
      const ctx = env.ctx, u = unitOf(s);
      ctx.save(); ctx.globalAlpha *= mark.fade;
      ctx.fillStyle = mark.fixed ? '#3EAD6D' : '#EA3549';
      for (let i = 0; i < Math.round(half * 2 * mark.progress); i++) ctx.fillRect(Math.round(x + (i - half) * s), Math.round(y + (i % 2) * u), s, u);
      if (mark.menu > 0) drawPill(ctx, { x, y: y - (foe ? (foe.shape.bh + foe.shape.leg + 4) * foe.s : 10 * s), u, color: '#F9FCFF', edge: '#B2C9E9', icon: 'check', iconInk: '#3EAD6D', text: 'Aa', ink: '#31558B', k: mark.menu });
      if (mark.fixed) drawIcon(ctx, 'check', x - 2 * u, y - 8 * s, u, '#3EAD6D');
      ctx.restore();
    } };
    props.add(mark);
    try {
      me.pose[side > 0 ? 'armR' : 'armL'] = 'reach';
      await animate(500, g, t => { mark.progress = t; });
      await wait(350, g);
      await animate(220, g, t => { mark.menu = t; });
      await wait(500, g);
      // The correction lands now. killMite judges a duel blow at its aimed location.
      mark.fixed = true;
      fx.burst(x, y - 3 * s, s, mite.colors, 8, 5, 0, 350);
      killMite(mite);
      await wait(450, g);
      await animate(250, g, t => { mark.fade = 1 - t; });
    } finally { props.delete(mark); me.pose.armL = me.pose.armR = 'side'; me.pose.eyes = 'center'; }
  },
};
