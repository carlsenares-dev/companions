// Debugging, VS Code's way with a pest (a bug, mostly). It points at it and sets a
// breakpoint: a red dot pops up beside the bug, the line it's on lights up yellow and the bug is
// stuck there, paused. A red squiggly line draws itself under it. The quick-fix light bulb comes on
// over the companion's head; it reaches up and clicks it, and the bug is fixed: the squiggle turns
// green, the bug fades away in green sparkles and a green check pops up where it was. In a duel the line and the
// squiggle are as wide as the other one, and fixed, the squiggle springs up and throws it.
//
// CHECK (the green check) is for its other code moves too.

import { env, wait, animate, paced } from '../core.js';
import { setShape, spanOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { grab, homeOf, sizeOf, throwOut } from './caught.js';
import { groundOf } from './weapons.js';

const RED = '#E51400', YELLOW = '#FFCC00', GREEN = '#3FB950';
const DOT = sprite(`
.RR.
RRRR
RRRR
.RR.
`, { R: RED }, -2, -2);
const BULB = sprite(`
.YYY.
YYWYY
YYYYY
YYYYY
.YYY.
.GGG.
..G..
`, { Y: '#FFD23F', W: '#FFF6C2', G: '#8A8F98' }, -2, -7);
const BULB_ON = BULB.map(([c, r, t]) => [c, r, t === '#FFD23F' ? '#FFF08A' : t]);
export const CHECK = sprite(`
....G
...GG
G.GG.
GGG..
.G...
`, { G: GREEN }, -2, -2);
const SPARKS = [GREEN, '#A5F0B6', '#FFFFFF'];
const SQUIGGLE = 9;                          // how long the squiggly line is, in its pixels

// The debugger's marks, drawn every frame: the paused line's highlight behind everyone, the
// breakpoint, the squiggle and the bulb in front. Each part shows as far as its number (0..1) says.
function debugView(me, mite) {
  const d = { kind: 'debugger', owner: me, x0: mite.x - 9 * me.s, x1: mite.x + 6 * me.s, dot: 0, line: 0, squiggle: 0, green: false, bulb: 0, lit: false, fade: 1,
    draw() {
      if (d.line <= 0) return;
      const s = me.s, ctx = env.ctx;
      ctx.globalAlpha = 0.28 * d.line * d.fade;
      ctx.fillStyle = YELLOW;
      ctx.fillRect(Math.round(d.x0), Math.round(mite.y - 5 * s), Math.round(d.x1 - d.x0), 5 * s);
      ctx.globalAlpha = 1;
    },
    drawFront(now, { dot = d.dot, squiggle = d.squiggle } = {}) {
      const s = me.s, k = Math.max(1, Math.round(s * 0.7)), ctx = env.ctx;
      if (dot > 0) blit(DOT, d.x0 + 2 * s, mite.y - 2.5 * s, Math.max(1, Math.round(k * dot)), now, null);
      if (squiggle > 0) {
        ctx.globalAlpha = d.fade; ctx.fillStyle = d.green ? GREEN : RED;
        for (let i = 0; i < Math.round(SQUIGGLE * squiggle); i++) ctx.fillRect(Math.round(mite.x + (i - SQUIGGLE / 2) * k), Math.round(mite.y + (i % 2) * k), k, k);
        ctx.globalAlpha = 1;
      }
      if (d.bulb > 0) {
        const top = me.bbox ? me.bbox.t : me.y - 14 * s;
        blit(d.lit ? BULB_ON : BULB, me.x + 4 * s, top - 2 * s - (1 - d.bulb) * 2 * s, k, now, null);
      }
    } };
  props.add(d);
  return d;
}

// In a duel the marks go by the other one, wherever it stands: the line lit up as high and as wide as it is, the breakpoint in front of it,
// and the squiggle under its feet. `spring` (0 to 1): how far that has sprung up.
function marksOn(d, me, mite) {
  const { drawFront } = d, bulb = { dot: 0, squiggle: 0 };
  let ground = null;
  const at = () => {
    const F = mite.foe, { h } = sizeOf(F), s = me.s;
    ground = groundOf(mite) ?? ground;
    const half = Math.max(...spanOf(F).map(Math.abs)) * mite.s + s, front = Math.sign(F.x - me.x) || 1;
    return { x: F.x, y: ground, half, h: (h + 1) * mite.s, dot: F.x - front * (half + 2 * s), front };
  };
  let q = at();
  return Object.assign(d, { spring: 0, stay: false,
    draw() {
      if (!d.stay) q = at();
      if (d.line <= 0) return;
      const s = me.s, ctx = env.ctx, l = Math.min(q.dot - 3 * s, q.x - q.half), r = Math.max(q.dot + 3 * s, q.x + q.half);
      ctx.globalAlpha = 0.32 * d.line * d.fade;
      ctx.fillStyle = d.green ? GREEN : YELLOW;
      ctx.fillRect(Math.round(l), Math.round(q.y - q.h), Math.round(r - l), Math.round(q.h));
      ctx.globalAlpha = 1;
    },
    drawFront(now) {
      const s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
      ctx.globalAlpha = a * d.fade;
      if (d.dot > 0 && !d.green) blit(DOT, q.dot, q.y - 3 * s, Math.max(1, Math.round(s * d.dot)), now, null);
      const n = Math.round(2 * q.half / s), up = Math.round(1 + 8 * d.spring), rise = i => (up < 3 ? +(i % 4 < 2) : Math.round((Math.abs((i % 8) - 4) / 4) * up));
      ctx.fillStyle = d.green ? GREEN : RED;
      // Two up and two down; and sprung, a zigzag (each step as long as it takes to reach the one before it).
      for (let i = 0; i < Math.round(n * d.squiggle); i++) {
        const y = rise(i), before = i ? rise(i - 1) : y, low = Math.min(y, before + Math.sign(y - before)), high = Math.max(y, before + Math.sign(y - before));
        ctx.fillRect(Math.round(q.x - q.front * (q.half - i * s) - s / 2), Math.round(q.y + (1 - high) * s), s, (high - low + 1) * s);
      }
      ctx.globalAlpha = a;
      drawFront.call(d, now, bulb);
    } });
}

// Fixed, in a duel: the green squiggle springs up under the other one and throws it, and the check pops up just beyond it.
async function sprung(g, mite, d) {
  const me = g.me, s = me.s, s0 = mite.s, { w, h } = sizeOf(mite.foe), dir = Math.sign(mite.foe.x - me.x) || 1, got = grab(mite), home = homeOf(mite);
  d.stay = true;                                               // (the marks stay where they are)
  const spring = animate(90, g, t => { d.spring = t; }).then(() => animate(300, g, t => { d.spring = (1 - t) * Math.cos(t * 9); }));
  spring.catch(() => {});
  if (!got) { await spring; return; }
  fx.burst(home().x, home().y - 2 * s, s, SPARKS, 16, 13, 10, 460);
  fx.emit({ kind: 'sprite', art: CHECK, x: home().x + dir * (w / 2 * s0 + 6 * s), y: home().y - (h * s0) / 2 - 2 * s, vy: -3 * s, life: 900, scale: Math.round(s * 1.2) });
  await throwOut(g, mite, home, { s: s0, ms: 540, high: 15 });
  mite.down();
  await spring;
}

export default {
  label: 'Bug fix',
  range: 'far',
  async attack(g0, mite) {
    const g = mite.foe ? paced(g0, 0.5) : g0;
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 22 * s, 600);
    const d = mite.foe ? marksOn(debugView(me, mite), me, mite) : debugView(me, mite);
    try {
      // A breakpoint: it points, the red dot pops up and the line lights up. Paused.
      p[key] = 'reach';
      await animate(220, g, t => { d.dot = t < 0.7 ? t / 0.7 * 1.3 : 1.3 - (t - 0.7) / 0.3 * 0.3; });
      d.dot = 1;
      await animate(250, g, t => { d.line = t; });
      p[key] = 'side';
      await wait(350, g);
      // The red squiggle, drawn under it.
      await animate(450, g, t => { d.squiggle = t; });
      await wait(350, g);
      // The quick-fix light bulb comes on; it reaches up and clicks it.
      p.eyes = 'up';
      await animate(200, g, t => { d.bulb = t; });
      await wait(400, g);
      p.armR = 'up';
      await wait(180, g);
      d.lit = true;
      fx.star(me.x + 4 * s, (me.bbox ? me.bbox.t : me.y - 14 * s) - 6 * s, 450);
      await wait(150, g);
      p.armR = 'side';
      p.eyes = dir > 0 ? 'right' : 'left';
      // Fixed: the squiggle turns green, the bug fades away in sparkles, a check pops up.
      d.green = true;
      if (mite.foe) {
        await sprung(g0, mite, d);
        await animate(200, g0, t => { d.fade = 1 - t; d.bulb = 1 - t; });
        return;
      }
      await animate(500, g, t => { mite.alpha = 1 - t; mite.hit = Math.floor(t * 10) % 2; });
      fx.burst(mite.x, mite.y - 2 * s, s, SPARKS, 12, 8, 0, 500);
      mite.alive = false;
      props.delete(mite);
      fx.emit({ kind: 'sprite', art: CHECK, x: mite.x - Math.round(s * 0.8), y: mite.y - 8 * s, vy: -3 * s, life: 900, scale: Math.max(1, Math.round(s * 0.8)) });
      await animate(400, g, t => { d.fade = 1 - t; d.bulb = 1 - t; });
    } finally {
      props.delete(d);
      p[key] = 'side'; p.armR = 'side';
      p.eyes = 'center';
    }
    if (mite.alive) { mite.alive = false; props.delete(mite); }
    p.eyes = 'center';
  },
};
