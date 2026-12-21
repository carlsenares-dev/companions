// Fighting the way a USB stick can (Giga), a different move each time: it formats the pest, its
// light blinking busy and a progress pill over the pest counting up, while the pest flickers and goes
// blank, white from the top down, and pops; or, up close, it topples over onto it like a felled tree,
// plug first, bonk, and springs back up.
//
// In a duel it fights up close ("range": "near") and picks between the two: formatting still lands
// from afar (reach), and paints the other blank for a moment (coat() in paintover.js).

import { env, wait, animate, weighted } from '../core.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { coat } from './paintover.js';
import { blinkBusy, lightOn } from './usbparts.js';

const FAR = 24;                  // a pest further off than this (its pixels) is far
const AFAR = 64;                 // how far apart formatting still lands in a duel (screen-size pixels)
const PILL = '#5B3FC4';
const BLANK = '#FFFFFF';

// Formatting: a pill over the pest counts up while it flickers and goes blank, then it pops.
const format = {
  label: 'Formats it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe;
    p.eyes = dir > 0 ? 'right' : 'left';
    // Over the pest (or the other companion): its blank, a white mask from the top down, and the pill.
    const over = () => (foe?.bbox ? { x: (foe.bbox.l + foe.bbox.r) / 2, t: foe.bbox.t } : { x: mite.x, t: mite.y - 5 * mite.s });
    const fmt = { kind: 'format', owner: me, k: 0, pct: 0, blank: 0, drawFront() {
      const ctx = env.ctx, a = ctx.globalAlpha, at = over();
      if (!foe && fmt.blank > 0 && mite.alive) {                      // the bug goes white from the top down
        const w = 7 * mite.s, h = 6 * mite.s, x = Math.round(mite.x - w / 2), y = Math.round(mite.y - h);
        ctx.globalAlpha = a * Math.min(1, 0.4 + fmt.blank);
        ctx.fillStyle = BLANK;
        ctx.fillRect(x + mite.s, y, w - 2 * mite.s, Math.round(h * fmt.blank));
        ctx.globalAlpha = a;
      }
      if (fmt.k > 0) drawPill(ctx, { x: at.x, y: at.t - 2 * s, u: unitOf(s), color: PILL, k: fmt.k, icons: [['dot', '#FFFFFF']], text: `${Math.round(fmt.pct)}%` });
    } };
    props.add(fmt);
    try {
      blinkBusy(me);
      await animate(200, g, t => { fmt.k = popIn(t); });
      const paint = foe ? coat(foe, 'white', 900) : null;
      await animate(1300, g, t => {
        fmt.pct = 100 * t;
        fmt.blank = t;
        if (paint) paint.progress = t;
        if (!foe) mite.alpha = Math.floor(t * 14) % 2 && t > 0.3 ? 0.55 : 1;   // it flickers
      });
      // Blank: it pops.
      const at = over();
      fx.burst(foe ? at.x : mite.x, foe ? at.t + 6 * s : mite.y - 2 * mite.s, s, [BLANK, '#E9F1FF', ...mite.colors.slice(0, 1)], 12, 11, 0, 320);
      if (foe) { mite.hit = 1; await wait(200, g); mite.hit = 0; }
      else { mite.alive = false; props.delete(mite); }
      fmt.pct = 100;
      lightOn(me);
      await wait(250, g);
      await animate(160, g, t => { fmt.k = 1 - t; });
    } finally {
      props.delete(fmt);
      lightOn(me);
      p.eyes = 'center';
    }
  },
};

// Up close: it tips over onto the pest like a felled tree, plug first, and springs back up.
const topple = {
  label: 'Topples onto it',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, H = me.shapes.normal.bh;
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * (H - 2) * s, 500);
    me.rotAround = 'feet';
    try {
      // It wobbles... and over it goes.
      await animate(260, g, t => { me.rot = -dir * 0.12 * Math.sin(Math.PI * t); });
      p.eyes = 'closed';
      await animate(320, g, t => { me.rot = dir * (Math.PI / 2) * t * t; });
      // Bonk.
      const hitAt = { x: me.x + dir * (H - 2) * s, y: me.y - 2 * s };
      fx.burst(hitAt.x, hitAt.y, s, ['#FFFFFF', '#E4E9F0', ...mite.colors.slice(0, 2)], 10, 10, 0, 300);
      fx.star(hitAt.x, hitAt.y - 6 * s, 380);
      mite.hit = 1;
      if (!mite.foe) killMite(mite);
      await animate(160, g, t => { me.rot = dir * (Math.PI / 2) * (1 - 0.06 * Math.sin(Math.PI * t)); });
      await wait(220, g);
      mite.hit = 0;
      // Back up with a spring, and a wobble.
      p.eyes = 'center';
      await animate(300, g, t => { me.rot = dir * (Math.PI / 2) * (1 - t) * (1 - t); me.jump = 3 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      await animate(300, g, t => { me.rot = dir * 0.1 * Math.sin(t * Math.PI * 3) * (1 - t); });
    } finally {
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      p.eyes = 'center';
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'topple', move: topple, near: 3, far: 0.5, duel: 2, reach: 18 },
  { id: 'format', move: format, near: 1.5, far: 4, duel: 2, reach: AFAR },
];

export default {
  label: 'Formats it, topples onto it',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
