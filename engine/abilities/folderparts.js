// A folder with room for everything (Foldi), for its moves (bottomless, secondcopy, filefriend, zipparcel,
// filedunder): what comes up out of it is drawn between its back and its front, so it's cut off at the front's upper
// edge. Here is that edge (edgeOf), things that stand in it (insideProp), opening up and shutting, digging about in
// it, papers that fly, and the drawings more than one of them uses. Not an ability itself.

import { env, wait, animate, rand } from '../core.js';
import { pulse, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { FILE } from '../game-art.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { footing } from './footing.js';

// ---------- drawings, each from the middle of its lower edge: [column, row, color] ----------
export const art = (rows, colors, dx = Math.floor(rows[0].length / 2)) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (colors[ch] ? [[c - dx, r - rows.length, colors[ch]]] : [])));
export const SHADE = art(['...YYY...', '..YYYYY..', '..YYYYY..', '.YYYYYYY.', '.yyyyyyy.'], { Y: '#FFE48F', y: '#E9BE55' });
export const SHADE_OFF = art(['...YYY...', '..YYYYY..', '..YYYYY..', '.YYYYYYY.', '.yyyyyyy.'], { Y: '#D9C39A', y: '#BFA678' });
export const LAMP_POLE = '#8A6A4A';

// ---------- its front's upper edge ----------
// On screen: the middle of the opening and its height there ({ x, y }). Open, the edge is lower.
export function edgeOf(me) {
  const open = me.pose.variant === 'open', q = pointOf(me, [5, open ? 5 : 3]);
  return { x: me.x, y: q.y - me.s / 2 };
}

// Things standing in it: paint(blitAt, now) draws them with blitAt(px, dx, up): `dx` from its middle, their lower
// edge `up` over the front's upper edge (below 0: still inside), in its pixels, leaning over by `tilt`. Nothing of them
// shows under that edge.
export function insideProp(me, paint) {
  const prop = { kind: 'inFolder', owner: me, drawFront(now) {
    if (me.alpha <= 0) return;
    const ctx = env.ctx, e = edgeOf(me), s = me.s;
    ctx.save();
    ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, e.y + 1e5); ctx.clip();
    paint((px, dx, up, tilt = 0) => {
      const x = e.x + dx * s + Math.sin(tilt) * up * s, y = e.y - Math.cos(tilt) * up * s;
      if (tilt) drawTurned(px, x, y, s, tilt, me.look, now); else blit(px, x, y, s, now, me.look);
    }, now);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// ---------- opening and shutting ----------
export function openUp(me, spring = true) { me.pose.variant = 'open'; if (spring) pulse(me, 'stretch'); }
export function shut(me, spring = true) { me.pose.variant = null; if (spring) pulse(me, 'squash'); }

// Digging about in it for ms, both arms in: papers fly now and then.
export async function dig(g, ms) {
  const me = g.me, p = me.pose, n = Math.max(2, Math.round(ms / 170));
  p.eyes = 'down';
  for (let k = 0; k < n; k++) {
    p.armL = k % 2 ? 'up' : 'head'; p.armR = k % 2 ? 'head' : 'up';
    pulse(me, k % 2 ? 'squash' : 'normal');
    if (k % 2) paper(me);
    await wait(ms / n, g);
  }
  p.armL = p.armR = 'side';
}

// A sheet of paper flies out of it.
export function paper(me, power = 1) {
  const e = edgeOf(me), s = me.s;
  fx.emit({ kind: 'sprite', art: FILE, x: e.x + rand(-4, 4) * s, y: e.y - s, vx: rand(-12, 12) * power * s, vy: -rand(12, 22) * power * s, g: 42 * s, life: rand(550, 850), scale: Math.max(1, Math.round(s * 0.8)) });
}

// A shake from inside: it jolts `n` times to that side.
export async function bump(g, dir, ms = 170) {
  const me = g.me, own = footing(me);
  pulse(me, 'squash');
  try { await animate(ms, g, t => { own.by(dir * Math.round(1.4 * Math.sin(t * Math.PI)) * me.s); me.jump = Math.round(1.5 * Math.sin(t * Math.PI)) * me.s; }); }
  finally { own.by(0); me.jump = 0; }
}
