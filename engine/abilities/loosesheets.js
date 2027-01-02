// Holding a few sheets together (Clippy): the one thing it's really made for. Sheets of paper come sailing down, it
// springs up and catches one, and one more, and a third, and stands there with them, proud. A wind comes. It holds on.
// The wind goes, and it would like to let go now, and can't: it shakes, it hops, it turns once round in the air. Well,
// then it takes them for a walk. And there, when it isn't thinking of them any more, they slip off.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeInOut, easeOut, isCurrent, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { travelTo } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { raiseBrows } from './brows.js';
import { endsOf } from './endsof.js';
import { PAPER_COLORS } from './paperplane.js';
import { tip } from './straighten.js';
import { footing } from './footing.js';

const W = 13, H = 14;            // a sheet (its pixels)
const { Y, l: RULE, m: MARGIN } = PAPER_COLORS;
// Its papers: what they're written on with, and where each one sticks out from behind the others.
const PAPERS = [{ paper: Y, line: RULE, edge: '#DDD69A', rim: '#FFFFE8', dx: 0, dy: 0 }, { paper: '#FFFFFF', line: '#C9D6E3', edge: '#C3CDD9', rim: '#E4EAF1', dx: 2, dy: -2 }, { paper: '#D9ECF9', line: '#A9CBE3', edge: '#9FC0D8', rim: '#EAF5FD', dx: 4, dy: -4 }];

// A sheet with its left top at (-6, -15) of its pixels, its lower rows blown to the side by blow(row) pixels.
export function sheetPx({ paper, line, edge, rim } = PAPERS[0], blow = null) {
  const px = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const last = c === W - 1 || r === H - 1;
    px.push([c - 6 + (blow ? blow(r) : 0), r - H - 1, last ? edge : c === 0 || r === 0 ? rim : r > 2 && r % 3 === 0 && c > 0 && c < W - 2 ? line : c === 2 && r > 1 ? (paper === Y ? MARGIN : paper) : paper]);
  }
  return px;
}

// Its sheets: those it holds turn and hop with it, behind it; one on its way down sways through the air.
function sheetsProp(me) {
  const draw = (sheet, x, y, rot, now, blow) => {
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rot) ctx.rotate(rot);
    blit(sheetPx(PAPERS[sheet.k], blow), 0, 0, me.s, now, null);
    ctx.restore();
  };
  const sheets = { kind: 'sheets', owner: me, held: [], loose: [], wind: 0, dir: 1, draw(now) {
    const s = me.s, blow = sheets.wind > 0 ? r => Math.round(sheets.dir * sheets.wind * (r / H) * (2 + Math.sin(now / 60 + r * 0.45))) : null;
    for (const sheet of sheets.loose) { env.ctx.globalAlpha = sheet.alpha ?? 1; draw(sheet, sheet.x, sheet.y, sheet.rot, now); env.ctx.globalAlpha = 1; }
    // (Turned with it, about its feet or its middle.)
    const up = me.rotAround === 'center' ? (me.shape.bh + me.shape.leg) * s / 2 : 0, y = me.y - me.jump + me.bob - up;
    for (const sheet of [...sheets.held].reverse()) {
      const { dx, dy } = PAPERS[sheet.k], sin = Math.sin(me.rot), cos = Math.cos(me.rot), ox = dx * s, oy = dy * s + up;
      draw(sheet, me.x + ox * cos - oy * sin, y + ox * sin + oy * cos, me.rot, now, blow);
    }
  } };
  props.add(sheets);
  return sheets;
}

export default {
  label: 'Holds papers',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!endsOf(me)) return;
    const half = 12 * s, sheets = sheetsProp(me);
    try {
      setShape(me, 'normal', 'front');
      // Down they come, one after another, and it's there every time.
      for (let k = 0; k < PAPERS.length; k++) {
        const sheet = { k, x: me.x, y: 0, rot: 0 }, side = k % 2 ? 1 : -1, sky = Math.min(me.y - 4 * s, 44 * s), { dx, dy } = PAPERS[k];
        sheets.loose.push(sheet);
        const at = t => { sheet.x = me.x + dx * s + side * Math.sin(t * 4.4) * (1 - t) * 11 * s; sheet.y = me.y - 7 * s + dy * s - sky * (1 - t); sheet.rot = side * Math.cos(t * 4.4) * (1 - t) * 0.5; sheet.alpha = Math.min(1, t * 6); };
        at(0);
        await animate(780 - 150 * k, g, t => { at(t * 0.86); p.eyes = sheet.x < me.x - 3 * s ? 'left' : sheet.x > me.x + 3 * s ? 'right' : 'up'; });
        p.eyes = 'wide';
        await animate(130, g, t => { at(0.86 + 0.14 * t); me.jump = 7 * s * easeOut(t); });
        sheets.loose.pop(); sheets.held.push(sheet);
        fx.burst(me.x, me.y - 15 * s, s, ['#FFFFFF', PAPERS[k].paper], 6, 8, 0, 240);
        await animate(150, g, t => { me.jump = 7 * s * (1 - t * t); });
        me.jump = 0;
        pulse(me, 'squash');
        await wait(170, g);
      }
      // That's what it's for.
      p.eyes = 'closed';
      fx.star(me.x + 3 * s, me.y - 14 * s, 620);
      await wait(480, g);
      p.eyes = 'center';
      await raiseBrows(g, 360);
      // Wind.
      const dir = sheets.dir = Math.random() < 0.5 ? 1 : -1;
      p.eyes = 'wide';
      await animate(1350, g, t => {
        const k = Math.sin(Math.min(1, t * 1.15) * Math.PI);
        sheets.wind = k * 1.3;
        tip(me, dir * (0.2 * k + Math.sin(t * 60) * 0.02 * k));
        if (t > 0.25) p.eyes = t < 0.85 ? 'closed' : 'center';
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(4, 22) * s, y: me.y - rand(1, 24) * s, vx: dir * rand(40, 60) * s, vy: 0, life: 420, size: 0.5, color: '#C9D3DE', shrink: true, fade: 0.8 });
      });
      sheets.wind = 0; tip(me, 0);
      await wait(200, g);
      await raiseBrows(g, 340);
      // Thank you, that's all. That's all! It can't let go.
      p.eyes = 'down';
      await wait(340, g);
      const own = footing(me);
      await animate(420, g, t => { own.by((Math.floor(t * 10) % 2 ? 0.7 : -0.7) * s); });
      own.by(0);
      p.eyes = 'down'; await wait(240, g);
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) await animate(230, g, t => { me.jump = 4 * 4 * s * t * (1 - t); });
      me.jump = 0;
      p.eyes = 'down'; await wait(240, g);
      p.eyes = 'closed';
      pulse(me, 'squash');
      await wait(120, g);
      me.rotAround = 'center';
      await animate(480, g, t => { me.jump = 4 * 9 * s * t * (1 - t); me.rot = dir * 2 * Math.PI * easeInOut(t); });
      Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
      pulse(me, 'squash');
      p.eyes = 'down'; await wait(400, g);
      p.eyes = 'center'; await wait(420, g);
      // Then they come along.
      const x0 = me.x, ends = endsOf(me);
      if (!ends) return;
      const lo = Math.min(x0, ends.x1 + half), hi = Math.max(x0, ends.x2 - half - 4 * s), way = hi - x0 > x0 - lo ? 1 : -1;
      const x1 = clamp(x0 + way * 22 * s, lo, hi), q = ends.base.geom();
      if (q && Math.abs(x1 - x0) > 6 * s) await travelTo({ ledge: ends.base, dx: x1 - ends.x1 + (ends.x1 - q.x1), rest: 'stand' }, g, 'walk');
      p.eyes = 'up';
      await wait(420, g);
      // And there they go.
      const t0 = clockNow(), now = endsOf(me), far = 33 * s;
      // (To the sides where there's room for them to lie down; else straight down.)
      const sides = [1, -1].filter(dir => now && (dir > 0 ? now.x2 - me.x : me.x - now.x1) > far);
      sheets.held.forEach((sheet, k) => { const { dx, dy } = PAPERS[k]; Object.assign(sheet, { x: me.x + dx * s, y: me.y + dy * s, rot: 0, x0: dx * s, y0: dy * s, dir: sides.length ? sides[k % sides.length] : 0, at: k * 130 }); });
      sheets.loose = sheets.held.splice(0).reverse();
      p.eyes = 'wide';
      await animate(1150, g, () => {
        for (const sheet of sheets.loose) {
          const t = clamp((clockNow() - t0 - sheet.at) / 850, 0, 1);
          sheet.x = me.x + sheet.x0 + sheet.dir * easeOut(t) * 13 * s; sheet.rot = sheet.dir * 1.35 * easeInOut(t);
          sheet.y = me.y + sheet.y0 * (1 - t * t) - Math.abs(Math.sin(sheet.rot)) * 7 * s; sheet.alpha = 1 - Math.max(0, t * 2.5 - 1.5);
        }
      });
      sheets.loose = [];
      p.eyes = 'down'; await wait(420, g);
      p.eyes = 'center'; await wait(380, g);
      await raiseBrows(g, 600);
    } finally {
      props.delete(sheets);
      if (isCurrent(g)) {
        Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' });
        p.eyes = 'center';
        setShape(me, 'normal', 'front');
      }
    }
  },
};
