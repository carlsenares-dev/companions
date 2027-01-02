// Blocking trackers, Firefox's way: a tracking cookie comes rolling along its surface toward it.
// It spots it, holds up its purple shield (Firefox's tracking protection), and the cookie bonks
// into it, bounces off and crumbles. Shield away, a proud little bounce.

import { wait, animate, lerp, easeOut, may, env, easeInOut } from '../core.js';
import { standHere, lookAround } from '../acts.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';
import { roomierSide, tight } from './endsof.js';

// The shield, standing on its point at (0, 0) facing you, and a cookie around (0, 0).
const SHIELD = sprite(`
.BBBBBB.
BBBBBLLB
BBBBBLLB
BBBBBLLB
BBBBBLLB
.BBBBLB.
..BBBB..
...BB...
`, { B: '#7542E5', L: '#B48CFF' }, -4, -8);
const FLASH = SHIELD.map(([c, r]) => [c, r, '#E6D8FF']);
const COOKIE = sprite(`
.CCC.
CcCCC
CCCCc
CCcCC
.CCC.
`, { C: '#D9A05B', c: '#5A3418' }, -2, -2);
const CRUMBS = ['#D9A05B', '#B9813F', '#5A3418'];
const CHIPS = COOKIE.filter(([, , color]) => color === CRUMBS[2]).map(([c, r], i) => [c, r, CRUMBS[i % 2]]);

// Firefox raises its shield between itself and a cookie, which fades to crumbs.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  if (tight(me, 13)) return lookAround(g);
  const dir = roomierSide(me), key = dir > 0 ? 'armR' : 'armL', arm = p[key];
  let seen = 0, crumbs = 0, raised = 0, shown = 0;
  const cookie = { kind: 'cookie', owner: me, drawFront(now) {
    const ctx = env.ctx, s = me.s, x = me.x + dir * 13 * s, y = me.y - 3 * s;
    ctx.save(); ctx.globalAlpha *= seen;
    blit(COOKIE, x, y, s, now, null);
    ctx.restore();
    ctx.save(); ctx.globalAlpha *= crumbs;
    blit(CHIPS, x, y, s, now, null);
    ctx.restore();
  } };
  const shield = { kind: 'shield', owner: me, drawFront(now) {
    const ctx = env.ctx, s = me.s;
    ctx.save(); ctx.globalAlpha *= shown;
    blit(SHIELD, me.x + dir * 8 * s, me.y - Math.round(raised) * s, s, now, null);
    ctx.restore();
  } };
  props.add(cookie); props.add(shield);
  try {
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(1000, g, t => { seen = t; });
    await wait(750, g);
    p[key] = 'hold';
    await animate(1500, g, t => { raised = 3 * easeInOut(t); shown = t; });
    await wait(2000, g);
    await animate(1250, g, t => { seen = 1 - t; crumbs = t; });
    await animate(850, g, t => { crumbs = 1 - t; });
    p.eyes = 'closed';
    await animate(1200, g, t => { raised = 3 * (1 - easeInOut(t)); shown = 1 - t; });
  } finally {
    props.delete(cookie); props.delete(shield);
    p.eyes = eyes; p[key] = arm;
  }
}


export default {
  label: 'Blocks trackers',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, s = me.s, p = me.pose;
    const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
    if (!geo) return;
    // It comes from the side with room for it.
    const dir = me.x + 34 * s < geo.x2 ? 1 : me.x - 34 * s > geo.x1 ? -1 : 0;
    if (!dir) return;
    setShape(me, 'normal', 'front');
    const arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    const cookie = { kind: 'cookie', owner: me, x: me.x + dir * 30 * s, y: geo.y - 2.5 * s, spin: 0, draw(now) {
      const k = me.s, turns = ((Math.round(cookie.spin) % 4) + 4) % 4, art = turns ? COOKIE.map(([c, r, t]) => [turns === 1 ? -r : turns === 2 ? -c : r, turns === 1 ? c : turns === 2 ? -r : -c, t]) : COOKIE;
      blit(art, cookie.x - k / 2, cookie.y - k / 2, k, now, null);
    } };
    const shield = { kind: 'shield', owner: me, up: 0, flash: false, drawFront(now) {
      if (shield.up <= 0) return;
      const h = me.rig?.hand[arm] || [dir * 8, -6], k = me.s;
      blit(shield.flash ? FLASH : SHIELD, me.x + (h[0] + 0.5 + dir * 3) * k, me.y + (h[1] + 4 + (1 - shield.up) * 3) * k, k, now, null);
    } };
    try {
      // A tracking cookie turns up and rolls toward it.
      fx.puff(cookie.x, cookie.y, s, '#E9D2B0');
      props.add(cookie);
      await wait(300, g);
      const x0 = cookie.x, hit = me.x + dir * 12 * s;
      const roll = animate(1100, g, t => { cookie.x = lerp(x0, hit, t); cookie.spin = -dir * t * 8; });
      roll.catch(() => {});                                       // awaited below; cut short, it just stops
      // It spots it: up comes the shield.
      await wait(250, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      fx.emit({ kind: 'sprite', art: BANG, x: me.x, y: (me.bbox ? me.bbox.t : me.y - 14 * s) - 4 * s, vy: -3 * s, life: 600, scale: Math.max(1, Math.round(s * 0.8)) });
      await wait(250, g);
      p[key] = 'hold';
      props.add(shield);
      await animate(180, g, t => { shield.up = t; });
      fx.star(me.x + dir * 12 * s, me.y - 10 * s, 400);
      await roll;
      // Bonk: it bounces off and crumbles.
      shield.flash = true;
      const x1 = cookie.x, y1 = cookie.y;
      await animate(300, g, t => {
        cookie.x = lerp(x1, x1 + dir * 8 * s, easeOut(t)); cookie.y = y1 - Math.sin(t * Math.PI) * 5 * s; cookie.spin = dir * t * 4;
        me.rot = -dir * 0.06 * (1 - t);                          // the knock pushes it back a little
        if (t > 0.3) shield.flash = false;
      });
      me.rot = 0;
      props.delete(cookie);
      fx.burst(cookie.x, cookie.y, s, CRUMBS, 12, 9, 60, 500);
      await wait(400, g);
      // Shield away, and a proud little bounce.
      await animate(160, g, t => { shield.up = 1 - t; });
      props.delete(shield);
      p[key] = 'side'; p.eyes = 'closed';
      await animate(300, g, t => { me.jump = Math.sin(t * Math.PI) * 2 * s; });
      me.jump = 0;
      await wait(250, g);
    } finally {
      props.delete(cookie); props.delete(shield);
      p[key] = 'side'; p.eyes = 'center'; me.jump = 0; me.rot = 0;
    }
  },
};
