// Borrows a color (Painty): it goes over to a friend, holds a dropper to it and draws up its color. The friend goes
// gray from the top down while the dropper fills. A squeeze over its own head: how does that look on Painty? Splendid.
// The friend looks down at itself, and then at Painty, for quite a while. All right. The color goes back into the
// dropper, one drop flies over onto the friend's head, and it runs down it again.
//
// With nobody about it tries the dropper on the best color it knows, and holds it up to the light, very pleased. Then
// it notices where that came from.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a
// hop). borrowed() is the scene with both run tokens, Painty's first.

import { env, wait, animate, lerp, chance, easeInOut, rand, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { travelTo } from '../travel.js';
import { lightness, mixHex } from '../color.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { topAt } from './ontop.js';
import { dyed, grayOf } from './dyed.js';

const AGAIN = 3 * 60000;               // a friend at most once in this long (ms), at normal activity
const NEAR = 150;                      // how far it goes for one (its pixels)
const GLASS = '#B4D0E2', SHINE = '#E6F3FA', RUBBER = '#C93A3A', RUBBER_DARK = '#8F2424';
const TUBE = 5;                        // how long the glass is (its pixels)
const UP = 2.6, OVER = 3.75, AT = 1.35; // how it's held: up to the light, over its own head, to a friend's side (radians, away from it)

const top = o => topAt(o, 0)?.y ?? o.y - 14 * o.s;
// Its color as it's drawn just now: a skin's own where it changes from place to place (a rainbow).
const colorOf = o => { const { look } = o; return (r, now) => look.color('@main', 0, r, now).slice(0, 7); };

// The dropper in its hand: turned by `angle` (0: its tip straight down; up to begin with), `full` of the color `ink(row, now)`, its
// bulb `squeezed` (0 to 1).
function dropperProp(me, arm, ink) {
  const prop = { kind: 'dropper', owner: me, arm, angle: arm === 'R' ? -UP : UP, full: 0, squeezed: 0, ink, drawFront(now) {
    const h = handPoint(me, prop.arm), s = me.s, ctx = env.ctx;
    const rect = (c, r, w, n, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s, n * s); };
    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y)); ctx.rotate(prop.angle);
    const wide = 4 - 1.5 * prop.squeezed;
    rect(-1, -4, 2, 1, RUBBER); rect(-wide / 2, -3, wide, 3, RUBBER); rect(wide / 2 - 1, -3, 1, 3, RUBBER_DARK); rect(-2, 0, 4, 1, '#FFC82E');
    rect(-1.5, 1, 3, TUBE, GLASS); rect(-1, TUBE + 1, 2, 1, GLASS);
    const n = Math.round(TUBE * prop.full);
    for (let r = 0; r < n; r++) rect(-1.5, TUBE - r, 3, 1, prop.ink(-2 - 2 * r, now));
    if (n) rect(-1, TUBE + 1, 2, 1, prop.ink(-1, now));
    rect(-1.5, 1, 0.6, TUBE, SHINE);
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
const tipOf = (me, d) => { const h = handPoint(me, d.arm), n = (TUBE + 2) * me.s; return { x: h.x - Math.sin(d.angle) * n, y: h.y + Math.cos(d.angle) * n }; };
const turn = (d, to, ms, g) => { const a = d.angle; return animate(ms, g, t => { d.angle = lerp(a, to, easeInOut(t)); }); };

// A fat drop of the color on its way in a bow from a to b(), over `ms`.
async function dropTo(me, ink, a, b, ms, g, high = 9) {
  const drop = { kind: 'drop', owner: me, x: a.x, y: a.y, drawFront(now) {
    const s = me.s, X = Math.round(drop.x - 1.5 * s), Y = Math.round(drop.y - 2 * s), ctx = env.ctx;
    for (const [c, r, w] of [[1, -1, 1], [0, 0, 3], [0, 1, 3], [0, 2, 3]]) { ctx.fillStyle = ink(-2 - r * 3, now); ctx.fillRect(X + c * s, Y + r * s, w * s, s); }
    ctx.fillStyle = mixHex(ink(-2, now), 1.55); ctx.fillRect(X, Y + s, s, s);
  } };
  props.add(drop);
  try { await animate(ms, g, t => { const q = b(); drop.x = lerp(a.x, q.x, t); drop.y = lerp(a.y, q.y, t) - 4 * high * me.s * t * (1 - t); }); } finally { props.delete(drop); }
}
const splash = (o, ink, now = clockNow()) => fx.burst(o.x, top(o), o.s, [ink(-3, now), ink(-9, now), '#FFFFFF'], 10, 9, 20, 380);

// Painty in another color: its own paint takes it on, light where it's light and dark where it's dark; the blobs on
// it and its brush stay as they are.
const wearing = (me, ink) => {
  const { palette, main, paint } = me.design.body, limbs = ['arms', 'legs'];
  const shade = Object.fromEntries((paint || [main]).map(k => [k, k === main ? 1 : limbs.includes(k) ? 0.6 : lightness(palette[k]) > lightness(palette[main]) ? 1.35 : 0.78]));
  return dyed(me, (hex, tag, c, r, now) => { const f = shade[tag.slice(1)]; return f ? mixHex(ink(r, now), f) : hex.slice(0, 7); });
};
const paler = (me) => {
  const { main, paint } = me.design.body, own = new Set((paint || [main]).map(k => '@' + k));
  return dyed(me, (hex, tag) => (own.has(tag) ? grayOf(hex) : hex.slice(0, 7)));
};

export async function borrowed([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = beside(F, Math.sign(me.x - F.x) || 1, me);
  if (!at) return;
  let dropper = null, gray = null, worn = null;
  try {
    f.eyes = me.x < F.x ? 'left' : 'right';
    await travelTo(at, g);
    if (!sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', far = dir > 0 ? 'L' : 'R', key = 'arm' + arm, other = 'arm' + far, toward = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    const ink = colorOf(F);
    // What a lovely color.
    p.eyes = toward;
    await wait(360, g);
    p.variant = 'nobrush'; p[key] = 'up';
    dropper = dropperProp(me, arm, ink);
    const h = handPoint(me, arm);
    fx.star(h.x, h.y, 420);
    f.eyes = 'wide';
    await wait(420, g);
    p[key] = 'reach'; f.eyes = back;
    await turn(dropper, -dir * AT, 260, g);
    dropper.squeezed = 1; pulse(F, 'squash');
    await wait(200, g);
    // Slurp.
    gray = dyed(F, grayOf);
    f.eyes = 'closed';
    await animate(1000, g, t => {
      gray.to = 1.05 * t; dropper.full = t; dropper.squeezed = 1 - t;
      F.bob = Math.sin(t * 60) > 0.4 ? Math.max(1, Math.round(F.s * 0.3)) : 0;
    });
    F.bob = 0; gray.to = 2;
    await wait(180, g);
    f.eyes = 'center';
    // And how does it look on Painty? Into the other hand with it, clear of the friend, and a squeeze over its own head.
    p[key] = 'up';
    await turn(dropper, -dir * UP, 240, g);
    p[key] = 'side'; p[other] = 'up';
    Object.assign(dropper, { arm: far, angle: dir * UP });
    await wait(120, g);
    await turn(dropper, dir * OVER, 280, g);
    p.eyes = 'up';
    await wait(180, g);
    dropper.squeezed = 1;
    await dropTo(me, ink, tipOf(me, dropper), () => ({ x: me.x, y: top(me) }), 260, g, 4);
    splash(me, ink);
    worn = wearing(me, ink);
    p.eyes = 'closed';
    await animate(620, g, t => { worn.to = 1.05 * t; dropper.full = 1 - t; dropper.squeezed = 1 - t; });
    worn.to = 2;
    f.eyes = 'down';
    props.delete(dropper); dropper = null;
    p[key] = p[other] = 'up';
    for (let i = 0; i < 2; i++) { fx.star(me.x + rand(-8, 8) * s, top(me) + rand(-2, 8) * s, 460); await animate(260, g, t => { me.jump = 4 * 3 * s * t * (1 - t); }); }
    me.jump = 0;
    await wait(300, g);
    // The friend looks at it. For quite a while.
    f.eyes = back;
    await wait(850, g);
    p.eyes = toward;
    await wait(700, g);
    p[key] = p[other] = 'side';
    p.eyes = 'down'; await wait(420, g);
    // All right. Out with the dropper again.
    p[other] = 'up';
    dropper = dropperProp(me, far, ink);
    await wait(160, g);
    await turn(dropper, dir * OVER, 240, g);
    dropper.squeezed = 1;
    await animate(620, g, t => { worn.from = 1.05 * t; dropper.full = t; dropper.squeezed = 1 - t; });
    worn.off(); worn = null;
    p.eyes = toward;
    await turn(dropper, dir * UP, 200, g);
    p[other] = 'side'; p[key] = 'up';
    Object.assign(dropper, { arm, angle: -dir * UP });
    await turn(dropper, -dir * (UP - 0.5), 200, g);
    dropper.squeezed = 1; dropper.full = 0;
    f.eyes = 'up';
    await dropTo(me, ink, tipOf(me, dropper), () => ({ x: F.x, y: top(F) }), 460, g);
    splash(F, ink); pulse(F, 'squash');
    f.eyes = 'closed';
    await animate(760, g, t => { gray.from = 1.05 * t; dropper.squeezed = 1 - t; });
    gray.off(); gray = null;
    for (let i = 0; i < 3; i++) fx.star(F.x + rand(-7, 7) * F.s, top(F) + rand(0, 8) * F.s, 480);
    f.eyes = 'center';
    for (let i = 0; i < 2; i++) await animate(260, gF, t => { F.jump = 4 * 3 * F.s * t * (1 - t); });
    F.jump = 0;
    fx.heart((me.x + F.x) / 2, Math.min(top(me), top(F)) - 2 * s, s);
    props.delete(dropper); dropper = null;
    p.variant = null; p[key] = 'side'; p.eyes = 'closed';
    await wait(650, g);
  } finally {
    gray?.off(); worn?.off();
    if (dropper) props.delete(dropper);
    for (const q of [g, gF]) if (isCurrent(q)) { Object.assign(q.me, { bob: 0, jump: 0 }); Object.assign(q.me.pose, { eyes: 'center', armL: 'side', armR: 'side' }); }
    if (isCurrent(g)) p.variant = null;
  }
}

// By itself: the best color it knows.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, ink = colorOf(me);
  setShape(me, 'normal', 'front');
  let dropper = null, gray = null;
  try {
    p.variant = 'nobrush'; p.armR = 'up'; p.eyes = 'right';
    dropper = dropperProp(me, 'R', ink);
    const h = handPoint(me, 'R');
    fx.star(h.x, h.y, 420);
    await wait(420, g);
    for (const e of ['left', 'right', 'up']) { p.eyes = e; await wait(300, g); }
    // It holds it to its own head, without giving it a thought.
    await turn(dropper, -OVER, 300, g);
    dropper.squeezed = 1;
    await wait(200, g);
    p.eyes = 'closed';
    gray = paler(me);
    await animate(1100, g, t => { gray.to = 1.05 * t; dropper.full = t; dropper.squeezed = 1 - t; });
    gray.to = 2;
    // Up to the light with it. What a color!
    await turn(dropper, -UP, 300, g);
    p.eyes = 'right';
    const q = tipOf(me, dropper);
    fx.star(q.x, q.y - 2 * s, 520);
    p.armL = 'up';
    for (let i = 0; i < 2; i++) await animate(280, g, t => { me.jump = 4 * 3 * s * t * (1 - t); });
    me.jump = 0;
    await wait(420, g);
    p.eyes = 'closed'; await wait(300, g);
    // Hm?
    p.armL = 'side'; p.eyes = 'down';
    await wait(520, g);
    p.eyes = 'right'; await wait(330, g);
    p.eyes = 'down'; await wait(330, g);
    p.eyes = 'wide'; pulse(me, 'stretch');
    await wait(420, g);
    // Quick, back with it, all of it at once.
    await turn(dropper, -OVER, 160, g);
    dropper.squeezed = 1; dropper.full = 0;
    await dropTo(me, ink, tipOf(me, dropper), () => ({ x: me.x, y: top(me) }), 220, g, 5);
    splash(me, ink); pulse(me, 'squash');
    p.eyes = 'closed';
    await animate(520, g, t => { gray.from = 1.05 * t; });
    gray.off(); gray = null;
    props.delete(dropper); dropper = null;
    p.variant = null; p.armR = 'side'; p.eyes = 'left';
    // Nobody saw that.
    await wait(360, g); p.eyes = 'right'; await wait(360, g);
  } finally {
    gray?.off();
    if (dropper) props.delete(dropper);
    if (isCurrent(g)) { me.jump = 0; Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side' }); }
  }
  await wait(250, g);
}

export default {
  label: 'Borrows color',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.borrowedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && !o.look.coat && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && beside(o, Math.sign(me.x - o.x) || 1, me))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], borrowed)) { me.borrowedAt = clockNow(); return; }      // together from here
    await alone(g);
  },
};
