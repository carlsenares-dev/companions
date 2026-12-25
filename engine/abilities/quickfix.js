// Debugging, VS Code's way with a pest (a bug, mostly). It points at it and sets a
// breakpoint: a red dot pops up beside the bug, the line it's on lights up yellow and the bug is
// stuck there, paused. A red squiggly line draws itself under it. The quick-fix light bulb comes on
// over the companion's head; it reaches up and clicks it, and the bug is fixed: the squiggle turns
// green, the bug fades away in green sparkles and a green check pops up where it was.
//
// CHECK (the green check) is for its other code moves too.

import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';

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
    drawFront(now) {
      const s = me.s, k = Math.max(1, Math.round(s * 0.7)), ctx = env.ctx;
      if (d.dot > 0) blit(DOT, d.x0 + 2 * s, mite.y - 2.5 * s, Math.max(1, Math.round(k * d.dot)), now, null);
      if (d.squiggle > 0) {
        ctx.globalAlpha = d.fade; ctx.fillStyle = d.green ? GREEN : RED;
        for (let i = 0; i < Math.round(SQUIGGLE * d.squiggle); i++) ctx.fillRect(Math.round(mite.x + (i - SQUIGGLE / 2) * k), Math.round(mite.y + (i % 2) * k), k, k);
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

export default {
  label: 'Debugs it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 22 * s, 600);
    const d = debugView(me, mite);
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
      await animate(500, g, t => { mite.alpha = 1 - t; mite.hit = Math.floor(t * 10) % 2; });
      fx.burst(mite.x, mite.y - 2 * s, s, SPARKS, 12, 8, 0, 500);
      mite.alive = false;
      props.delete(mite);
      fx.emit({ kind: 'sprite', art: CHECK, x: mite.x - Math.round(s * 0.8), y: mite.y - 8 * s, vy: -3 * s, life: 900, scale: Math.max(1, Math.round(s * 0.8)) });
      await animate(400, g, t => { d.fade = 1 - t; d.bulb = 1 - t; });
    } finally {
      props.delete(d);
      p[key] = 'side'; p.armR = 'side';
    }
    if (mite.alive) { mite.alive = false; props.delete(mite); }
    p.eyes = 'center';
  },
};
