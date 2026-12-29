// Building something out of little voxels (Voxel): beside it, little cubes drop into place one after
// another with a click, row upon row from the bottom up, while it watches each one land: a heart, a
// little tree, a gold star or a tiny Bit with its two dark eyes. It looks it over, pleased (eyes shut,
// a heart), and then the cubes pop away one by one from the top in little twinkles.

import { clockNow } from '../clock.js';
import { env, wait, animate, pick, clamp } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { mixHex } from '../color.js';
import { standHere, lookAround } from '../acts.js';
import * as fx from '../particles.js';
import { squish, turn, wobble } from './bounce.js';
import { coloredCube } from './voxelcube.js';
import { roomBeside } from './roombeside.js';
import { fitted, painted } from './anybody.js';

const DROP = 160;                // ms a cube takes to drop into place
// The things it builds: rows of cubes from the top ('.' none), and each letter's color.
const BUILDS = [
  { rows: ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'], colors: { X: '#FF6F9C' } },
  { rows: ['.GGG.', 'GGGGG', '.GGG.', '..T..', '..T..'], colors: { G: '#5FD068', T: '#B07A45' } },
  { rows: ['..Y..', '.YYY.', 'YYYYY', '.YYY.', '.Y.Y.'], colors: { Y: '#FFD23F' } },
  { rows: ['BBBBB', 'BKBKB', 'BKBKB', 'BBBBB', 'BBBBB'], colors: { B: '#3DB4F5', K: '#1B2A40' } },
];

export default {
  label: 'Builds things',
  size: 'medium',
  async idle(g) {
    const me = g.me, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    // A little cube's size, its pixels (4: front 3, and 1 deep). Somebody painted has smaller ones, close beside
    // it, and doesn't build Bit.
    const { bw, bh, leg } = me.shapes.normal, own = !painted(me);
    const N = Math.max(3, Math.round(fitted(own ? 4 : 3, Math.min(bw, bh + leg), 11, 20)));
    const build = pick(own ? BUILDS : BUILDS.slice(0, 3)), cols = build.rows[0].length, R = build.rows.length, w = cols * (N - 1) + 1;
    const room = roomBeside(me, w, { gap: own ? 3 : 1 });
    if (!room) { await lookAround(g); return; }
    turn(me, 0);
    me.pose.eyes = room.side > 0 ? 'right' : 'left';
    // The cubes, bottom row first, each left to right: drawn in that order too, so each covers the
    // top of the one under it and the side of the one to its left.
    const cubes = [];
    for (let r = R - 1; r >= 0; r--) for (let c = 0; c < cols; c++) {
      const ch = build.rows[r][c];
      if (ch !== '.') cubes.push({ c, r, color: build.colors[ch], px: coloredCube(N, build.colors[ch], N < 4 ? mixHex(build.colors[ch], 1.2) : undefined), at: Infinity, gone: false });
    }
    const where = q => {
      const g0 = room.ledge.geom(), x = (g0 ? g0.x1 + room.dx : room.x) - (w / 2) * s, y = (g0 ? g0.y : me.y) - N * s;
      return { x: x + q.c * (N - 1) * s, y: y - (R - 1 - q.r) * (N - 1) * s };
    };
    const thing = { kind: 'voxelBuild', owner: me, draw(now) {
      const ctx = env.ctx, base = ctx.globalAlpha;
      for (const q of cubes) {
        if (q.gone || now < q.at) continue;
        const u = clamp((now - q.at) / DROP, 0, 1), p = where(q);
        ctx.globalAlpha = base * Math.min(1, u * 2);
        blit(q.px, p.x, p.y - (1 - u * u) * 6 * s, s, now, null);
      }
      ctx.globalAlpha = base;
    } };
    props.add(thing);
    try {
      // One after another they drop into place, and it watches each land.
      for (const q of cubes) {
        q.at = clockNow();
        await wait(DROP, g);
        const p = where(q);
        fx.burst(p.x + 1.5 * s, p.y + (N - 1) * s, s, ['#FFFFFF'], 2, 3, 0, 160);
        me.pose.eyes = q.r < R / 2 ? (room.side > 0 ? 'right' : 'left') : 'down';
        if (q.c === cols - 1) { squish(me, 1); await wait(70, g); squish(me, 0); }
        await wait(60, g);
      }
      // It looks it over, pleased.
      me.pose.eyes = room.side > 0 ? 'right' : 'left';
      await wait(500, g);
      me.pose.eyes = 'closed';
      fx.heart(me.x, me.y - (me.shapes.normal.bh + 3) * s, s);
      await animate(300, g, t => { me.jump = 4 * 2 * s * t * (1 - t); });
      me.jump = 0;
      await wait(500, g);
      me.pose.eyes = room.side > 0 ? 'right' : 'left';
      // And the cubes pop away one by one, from the top.
      for (const q of [...cubes].reverse()) {
        const p = where(q);
        q.gone = true;
        fx.burst(p.x + 1.5 * s, p.y + 1.5 * s, s, [q.color, '#FFFFFF'], 3, 5, 0, 220);
        await wait(45, g);
      }
      await wobble(g, 1);
    } finally {
      props.delete(thing);
      me.jump = 0;
      me.pose.eyes = 'center';
    }
    await wait(300, g);
  },
};
