// Out of sight, out of mind (Unread): it unrolls a little rug, has a good look round, lifts the
// corner and lets its worries hop off its belly and under it, one by one. Down with the corner, a
// pat on the lump, and it looks the other way, all smiles. What lump? The lump wriggles. And one of
// them comes out again, trots back over and hops back on. Well. It was worth a try.

import { env, wait, animate, lerp, clamp, easeOut, easeInOut, may } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { standHere, lookAround } from '../acts.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { worriesOf, count, setCount, showSign } from './worries.js';

const LONG = 20;                 // the rug, its pixels
const TAKEN = 3;                 // at least this many go under it
// Its colors along it, over and over, and its underside.
const PATTERN = ['#3E6FB5', '#3E6FB5', '#F2B632', '#3E6FB5', '#3E6FB5', '#7FB0EA'], FRINGE = '#D98E2B', UNDER = '#2C4F85';

// The rug from x (its near corner) toward `dir`: `out` how far it's unrolled, `lift` the near corner
// (its pixels), `lump` how high the lump is and `at` where, from the near corner.
function rugProp(me, x, y, dir, { long = LONG, follow = null } = {}) {
  const rug = { kind: 'rug', owner: me, x, y, out: 0, lift: 0, lump: 0, at: 11, alpha: 1, drawFront() {
    const ctx = env.ctx, s = me.s, n = Math.round(rug.out);
    if (n <= 0 || (follow && rug.alpha <= 0)) return;
    if (follow) Object.assign(rug, follow());
    ctx.globalAlpha *= rug.alpha;
    const cell = (c, up, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(rug.x + (dir > 0 ? c : -1 - c) * s), Math.round(rug.y - (up + h) * s), s, h * s); };
    const bent = c => Math.round(rug.lift * Math.max(0, 1 - c / 9) ** 1.6), bump = c => Math.round(rug.lump * Math.max(0, 1 - ((c - rug.at) / 5.5) ** 2));
    for (let c = long - n; c < long; c++) {
      const color = c === 0 || c === long - 1 ? FRINGE : PATTERN[c % PATTERN.length], up = bent(c);
      if (bump(c) >= up) cell(c, 0, bump(c) + 1, color);     // lying there, over what's under it
      else {                                                // lifted: one piece all the way up, its underside showing
        const next = Math.max(bent(c + 1), bump(c + 1));
        cell(c, next, Math.max(1, up - next), UNDER);
        cell(c, up, 1, color);
      }
    }
    if (n < long) { const c = long - n - 1; for (const [dc, up] of [[0, 0], [0, 1], [1, 0], [1, 1], [0, 2], [1, 2], [-1, 1], [2, 1]]) cell(c + dc - 1, up, 1, (dc + up) % 2 ? PATTERN[0] : UNDER); }   // the rest of the roll
    ctx.globalAlpha /= rug.alpha;
  } };
  props.add(rug);
  return rug;
}

// One of its worries on its own: a little round one, its feet at (x, y), two dots for eyes.
const ROUND = [[-1, -3], [0, -3], [1, -3], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-1, 0], [0, 0], [1, 0]];
function worryProp(me, x, y, { pixel = 0.7, shade = '@R', follow = null } = {}) {
  const one = { kind: 'worry', owner: me, x, y, look: 0, seen: true, alpha: 1, drawFront(now) {
    if (!one.seen) return;
    if (follow) Object.assign(one, follow());
    const s = me.s, u = pixel === 1 ? s : Math.max(1, Math.round(s * pixel)), ctx = env.ctx, alpha = ctx.globalAlpha, box = (c, r, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(one.x + c * u), Math.round(one.y + (r - 1) * u), u, u); };
    ctx.globalAlpha *= one.alpha;
    for (const [c, r] of ROUND) box(c, r, me.look.color(shade, c, r, now));
    for (const c of [-1, 1]) box(c + one.look, -2, '#FFFFFF');
    ctx.globalAlpha = alpha;
  } };
  props.add(one);
  return one;
}
const hop = (g, one, x1, y1, high, ms) => { const x0 = one.x, y0 = one.y; return animate(ms, g, t => { one.x = lerp(x0, x1, t); one.y = lerp(y0, y1, t) - high * g.me.s * 4 * t * (1 - t); }); };

// One worry slips under the rug, and its lump moves just when Unread looks away.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, armL, swap } = p, before = me.worries && { ...me.worries };
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const long = me.shapes.normal.bw + 2, left = -Math.ceil(long / 2);
  const rug = rugProp(me, me.x, me.y, 1, { long, follow: () => ({ x: me.x + left * me.s, y: me.y }) });
  let dx = 0, up = 5, one;
  try {
    p.eyes = 'down';
    await animate(1500, g, t => { rug.out = long * easeInOut(t); });
    p.armL = 'reach';
    await animate(950, g, t => { rug.lift = 5 * easeInOut(t); });
    const n = count(me);
    one = worryProp(me, me.x, me.y, { pixel: 1, shade: '@b', follow: () => ({ x: me.x + Math.round(dx) * me.s, y: me.y - Math.round(up) * me.s }) });
    one.alpha = 0;
    await animate(650, g, t => { one.alpha = t; });
    setCount(me, n - 1, { quiet: true });
    await animate(1600, g, t => { dx = -5 * easeInOut(t); up = 5 * (1 - easeInOut(t)); });
    await animate(900, g, t => { dx = -5 + 2 * t; one.alpha = 1 - t; rug.lift = 5 * (1 - t); rug.lump = 3 * t; rug.at = 5; });
    p.armL = armL;
    showSign(me, 'smile');
    p.eyes = 'right';
    await wait(1200, g);
    await animate(1350, g, t => { rug.at = lerp(5, 8, easeInOut(t)); });
    p.eyes = 'down';
    await wait(750, g);
    await animate(850, g, t => { rug.alpha = 1 - t; });
  } finally {
    props.delete(rug);
    if (one) props.delete(one);
    if (before) Object.assign(me.worries, before);
    else delete me.worries;
    Object.assign(p, { eyes, armL, swap });
  }
}

export default {
  label: 'Hides worries',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    worriesOf(me);
    const room = roomBeside(me, LONG, { gap: 3 });
    if (!room) { p.eyes = 'down'; await wait(500, g); await lookAround(g); return; }
    const dir = room.side, near = room.x - dir * LONG / 2 * s, key = dir > 0 ? 'armR' : 'armL', to = dir > 0 ? 'right' : 'left', away = dir > 0 ? 'left' : 'right';
    const rug = rugProp(me, near, me.y, dir), ones = [];
    try {
      // Out it rolls (its far end first), and is anybody looking?
      p.eyes = to; p[key] = 'reach';
      await animate(520, g, t => { rug.out = LONG * easeOut(t); });
      p[key] = 'side';
      if (count(me) < TAKEN) { p.eyes = 'down'; while (count(me) < TAKEN) { setCount(me, count(me) + 1); await wait(260, g); } }
      for (const e of [away, to]) { p.eyes = e; await wait(330, g); }
      // Up with the corner, and under they go.
      p[key] = 'reach';
      await animate(240, g, t => { rug.lift = 7 * easeOut(t); });
      const belly = { x: me.x, y: me.y - 4 * s };
      while (count(me) > 0) {
        const one = worryProp(me, belly.x, belly.y);
        ones.push(one);
        setCount(me, count(me) - 1);
        await hop(g, one, near + dir * 1 * s, me.y, 5, 260);
        await hop(g, one, near + dir * 7 * s, me.y, 1.5, 170);
        one.seen = false;
        const l0 = rug.lump, l1 = clamp(l0 + 1.4, 0, 5);
        await animate(90, g, t => { rug.lump = lerp(l0, l1, t); });
      }
      await animate(150, g, t => { rug.lift = 7 * (1 - t * t); });
      rug.lift = 0;
      // There. A pat, and it looks the other way.
      for (let k = 0; k < 2; k++) {
        p[key] = 'reach'; await wait(130, g);
        p[key] = 1.1;
        const l0 = rug.lump;
        await animate(170, g, t => { rug.lump = l0 - 1.6 * Math.sin(t * Math.PI); });
      }
      p[key] = 'side';
      showSign(me, 'smile');
      p.eyes = away;
      await wait(420, g);
      p.eyes = 'up';
      await wait(650, g);
      // The lump has other plans.
      const at0 = rug.at;
      await animate(700, g, t => { rug.at = at0 + 1.6 * Math.sin(t * Math.PI * 5); });
      p.eyes = to;
      await animate(520, g, t => { rug.at = lerp(at0, 2, easeInOut(t)) + 0.8 * Math.sin(t * Math.PI * 5); });
      const back = ones[0], l1 = rug.lump;
      Object.assign(back, { x: near + dir * 2 * s, y: me.y, seen: true, look: -dir * 0.5 });
      rug.at = at0; rug.lump = l1 - 1.2;
      p.eyes = 'wide';
      await hop(g, back, near - dir * 1.5 * s, me.y, 4, 260);
      await wait(450, g);
      p.eyes = 'down';
      // Up it hops, back where it was.
      await hop(g, back, belly.x, belly.y, 5, 300);
      props.delete(back);
      showSign(me, null);
      setCount(me, 1);
      pulse(me, 'squash');
      await wait(350, g);
      p.eyes = 'center';
      p.blink = true; await wait(130, g); p.blink = false;
      await wait(500, g);
      // The others stay where they are, and the rug goes with them.
      await animate(320, g, t => { rug.alpha = 1 - t; });
      fx.puff(rug.x + dir * LONG / 2 * s, me.y - 2 * s, s);
    } finally {
      props.delete(rug);
      for (const one of ones) props.delete(one);
      showSign(me, null);
      if (count(me) > TAKEN) setCount(me, 1, { quiet: true });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', blink: false });
    }
  },
};
