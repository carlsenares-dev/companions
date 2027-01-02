// He is a herald at court, too. Three blasts on the trumpet, a roll of parchment, and the question who stole the tarts. The friend beside him
// knows nothing about any tarts. Then one falls out from between his ears.
//
// With nobody about he announces the White Rabbit, and waits for him. He is late.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. trial() is the scene with both run tokens,
// his own first.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, clamp, lerp, chance, easeInOut, easeOut, isCurrent, still } from '../core.js';
import { cast, setShape, pointOf, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { seatFor, halfOf } from './audience.js';
import { footing, placeOn } from './footing.js';
import { askew } from './skywaves.js';
import { EMPTY, drawTurned } from './weapons.js';
import { composed } from './lateparts.js';
import { roomierSide, tight } from './endsof.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far away it may be (his pixels)
const LONG = 20;                 // from his middle to the end of the trumpet, and a little more (his pixels)

// Its mouthpiece at (0, 0). A cloth with a heart hangs from it.
const TRUMPET = sprite(`
............G
...........Gg
gGGGGGGGGGGGg
..WWWWW....gg
..WHWHW.....g
..WHHHW......
..WWHWW......
..W.W.W......`, { G: '@G', g: '@g', W: '#C9304A', H: '#FFF1DC' }, 0, -2);
const TART = sprite(`
.RHR.
CRRRC
cCCCc`, { R: '#C93348', H: '#F0798A', C: '#E9B568', c: '#C48A42' }, -3, -3);
const CRUMBS = ['#E9B568', '#C48A42', '#C93348'];
const PAPER = '#F6EED8', EDGE = '#DCCFAE', INK = '#8A8178';

// Ta, ta, taaa! The trumpet goes up toward `dir`, `rise` how steeply (radians), and each() is called as a note comes.
async function fanfare(g, dir, { rise = 0.16, each = () => {} } = {}) {
  const me = g.me, p = me.pose, { s } = me, o = { kind: 'trumpet', owner: me, k: 0, angle: 0, alpha: 1 };
  const mouth = () => { const q = pointOf(me, me.design.body.side.mouths[0]); return { x: q.x + me.face * s, y: q.y }; };
  o.drawFront = now => { const q = mouth(), px = me.face > 0 ? TRUMPET : TRUMPET.map(([c, r, t]) => [-c, r, t]); if (o.k > 0) drawTurned(px.filter(([c]) => Math.abs(c) < 13 * o.k), q.x, q.y, s, -me.face * (rise + o.angle), me.look, now); };
  try {
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    Object.assign(p, { grip: EMPTY, armR: 1.75 });
    props.add(o);
    await animate(200, g, t => { o.k = easeOut(t); });
    o.k = 1; p.eyes = 'closed';
    for (const [k, ms] of [[0, 230], [1, 230], [2, 720]]) {
      const q = mouth(), out = { x: q.x + dir * 14 * Math.cos(rise) * s, y: q.y - (2 + 14 * Math.sin(rise)) * s };
      pulse(me, 'sideSquash'); each(k);
      for (let i = 0; i < (k === 2 ? 3 : 1); i++) fx.emit({ kind: 'sprite', art: NOTES[(k + i) % NOTES.length].map(([c, r]) => [c, r, '#D9992A']), x: out.x, y: out.y - i * 3 * s, vx: dir * (6 + 3 * i) * s, vy: -(4 + 3 * i) * s, life: 900, scale: Math.max(1, Math.round(s * 0.65)), wobble: true, fade: 1 });
      await animate(ms, g, t => { o.angle = 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.6)) + (k === 2 ? 0.03 * Math.sin(t * 40) * (1 - t) : 0); me.jump = (k === 2 ? 2 : 1) * s * Math.sin(Math.PI * t); });
      me.jump = 0; o.angle = 0;
      await wait(110, g);
    }
    await animate(140, g, t => { o.k = 1 - t; });
  } finally {
    props.delete(o);
    if (isCurrent(g)) { me.jump = 0; Object.assign(p, { grip: null, armR: 'side', eyes: 'center' }); }
  }
}

// The parchment he reads from, in his hand on the side `dir`: `long` of it (his pixels) has rolled out, down to the ground and on along it, up to `room`.
function parchment(me, dir, room, small = false) {
  const edge = small ? '#99643B' : EDGE, ink = small ? '#553831' : INK;
  const o = { kind: 'parchment', owner: me, long: 0, alpha: 1 }, W = 6;
  o.top = () => ({ x: me.x + dir * (small ? 9 : 8) * me.s, y: me.y - me.jump - (8 + (o.lift || 0)) * me.s });
  o.drawFront = () => {
    const { s } = me, { ctx } = env, t = o.top(), down = Math.max(1, Math.round((me.y - t.y) / s) - 1), n = Math.round(o.long), x0 = Math.round(t.x - W / 2 * s);
    const sq = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), w * s, h * s); };
    for (let r = 1; r <= Math.min(n, down); r++) { sq(x0, t.y + r * s, W, 1, PAPER); sq(x0 + (W - 1) * s, t.y + r * s, 1, 1, edge); if (r % 2 === 0) sq(x0 + s, t.y + r * s, r % 4 ? 3 : 4, 1, ink); }
    const flat = clamp(n - down, 0, room);
    for (let k = 0; k < flat; k++) sq(t.x + dir * (W / 2 + k + 0.5) * s - s / 2, me.y - s, 1, 1, k % 3 === 1 ? EDGE : PAPER);
    const end = n > down ? { x: t.x + dir * (W / 2 + flat + 1) * s, y: me.y - 3 * s } : { x: t.x, y: t.y + Math.min(n, down) * s };
    if (n > down) { sq(end.x - 1.5 * s, end.y, 3, 3, EDGE); sq(end.x - 0.5 * s, end.y + s, 1, 1, INK); } else sq(x0 - s, end.y + s, W + 2, 1, edge);
    const tip = small ? 1 : 2;
    sq(x0 - s, t.y, W + 2, 1, '#B8404E'); sq(x0 - tip * s, t.y, 1, 1, '#D9992A'); sq(x0 + (W + tip - 1) * s, t.y, 1, 1, '#D9992A');
  };
  props.add(o);
  return o;
}

// A tart at at() ({ x, y }: under its middle), `left` of it (0 to 1).
function tartProp(me, at) {
  const o = { kind: 'tart', owner: me, at, left: 1, alpha: 1, drawFront(now) { const q = o.at(); blit(TART.filter(([c]) => c < -3 + Math.ceil(5 * o.left)), q.x, q.y, me.s, now, null); } };
  props.add(o);
  return o;
}

export async function trial([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, { s } = me, out = [], put = o => { out.push(o); return o; };
  standHere(me); if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const dir = F ? Math.sign(F.x - me.x) || 1 : me.x < env.W / 2 ? 1 : -1, toF = dir > 0 ? 'right' : 'left', toMe = dir > 0 ? 'left' : 'right', base = baseOf(me.anchor);
  let foot = null;
  try {
    if (!F) {
      await fanfare(g, dir);
      setShape(me, 'normal', 'front'); await wait(150, g);
      await say(g, 'Here comes the White Rabbit!', 1500);
      // Any moment now.
      setShape(me, 'side', 'side', dir); p.eyes = 'center'; await wait(900, g);
      setShape(me, 'side', 'side', -dir); await wait(800, g);
      setShape(me, 'normal', 'front'); await wait(500, g);
      Object.assign(p, { eyes: 'right', armR: 0.7 }); await wait(650, g);
      Object.assign(p, { armR: 'side', eyes: 'center' }); await wait(250, g);
      await say(g, 'He is late.', 1300);
      return;
    }
    const seat = seatFor(me, dir, F, LONG);
    if (seat) await travelTo(seat, gF, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    foot = footing(F);
    const side = Math.sign(F.x - me.x) || dir;
    setShape(F, 'normal', 'front'); F.pose.eyes = toMe;
    let blown = 0;
    const leaning = async () => { const n = ++blown, far = n === 3 ? 0.45 : 0.16; await animate(110, gF, t => askew(F, side * far * easeOut(t))); await animate(n === 3 ? 620 : 120, gF, t => askew(F, side * far * (1 - easeInOut(t)))); };
    await fanfare(g, side, { rise: Math.abs(F.x - me.x) - halfOf(F) < (LONG - 2) * s ? 0.6 : 0.16, each: () => { F.pose.eyes = 'closed'; leaning().catch(() => {}); } });
    await wait(260, g);
    if (isCurrent(gF)) { F.pose.eyes = 'wide'; askew(F, 0); }
    // The parchment.
    setShape(me, 'normal', 'front');
    Object.assign(p, { grip: EMPTY, [side > 0 ? 'armR' : 'armL']: 1.5, eyes: 'down' });
    const room = Math.max(0, Math.floor((Math.abs(F.x - me.x) - halfOf(F)) / s) - 13), list = put(parchment(me, side, room));
    await animate(620, g, t => { list.long = (7 + room) * easeInOut(t); });
    await say(g, 'Who stole the tarts?', 1300);
    p.eyes = toF;
    F.pose.eyes = 'left'; await wait(280, gF); F.pose.eyes = 'right'; await wait(280, gF); F.pose.eyes = 'wide';
    for (const k of [1, -1, 1, -1]) await animate(110, gF, t => foot.by(k * F.s * Math.sin(Math.PI * t)));
    foot.restore();
    await animate(260, g, t => { list.long = (7 + room) * (1 - t); });
    props.delete(list);
    Object.assign(p, { grip: null, armL: 'side', armR: 'side' });
    await wait(500, g);
    // Something moves between his ears.
    const ground = placeOn(base, me.x + side * 9 * s, me.y);
    let k = 0, drop = 0;
    const tart = put(tartProp(me, () => { const q = ground(), a = { x: me.x, y: me.y - 12 * s }; return { x: lerp(a.x, q.x, k), y: lerp(a.y, q.y, drop) }; }));
    tart.at = (at => () => { const q = at(); return { x: q.x, y: q.y - (k > 0 && k < 1 ? 14 * s * k * (1 - k) : 0) }; })(tart.at);
    p.eyes = 'up'; await wait(620, g);
    await animate(420, g, t => { k = t; drop = t * t; });
    k = drop = 1;
    fx.burst(ground().x, ground().y, s, CRUMBS, 5, 7, 30, 320);
    // They look at it. They look at each other.
    p.eyes = 'down'; F.pose.eyes = 'down'; await wait(850, g);
    p.eyes = toF; if (isCurrent(gF)) F.pose.eyes = toMe;
    await wait(900, g);
    p.eyes = 'left'; await wait(240, g); p.eyes = 'right'; await wait(240, g);
    // And it is gone.
    tart.at = () => { const q = ground(); return { x: lerp(q.x, me.x + side * 4 * s, k - 1), y: lerp(q.y, me.y - 5 * s, k - 1) }; };
    p[side > 0 ? 'armR' : 'armL'] = 1; p.grip = EMPTY;
    await animate(170, g, t => { k = 1 + t; });
    for (let n = 1; n <= 3; n++) {
      p.eyes = 'closed'; pulse(me, n % 2 ? 'squash' : 'stretch'); tart.left = 1 - n / 3;
      fx.burst(me.x + side * 2 * s, me.y - 6 * s, s, CRUMBS, 4, 6, 34, 340);
      await wait(190, g);
    }
    props.delete(tart);
    Object.assign(p, { grip: null, armL: 'side', armR: 'side', eyes: 'center' });
    await wait(420, g);
    await say(g, 'What tarts?', 1200);
    still(g);
    if (isCurrent(gF)) { F.pose.eyes = 'closed'; await happyHop(gF, 2); }
    p.eyes = 'left'; await wait(260, g); p.eyes = 'right'; await wait(260, g);
  } finally {
    foot?.restore();
    for (const o of out) props.delete(o);
    if (isCurrent(g)) composed(me);
    if (gF && isCurrent(gF)) { Object.assign(F, { rot: 0, jump: 0 }); F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

// He reads down the roll, looks up at us, then checks the last line before rolling it up.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  if (tight(me, 10.5)) return lookAround(g);
  const dir = roomierSide(me), arm = dir > 0 ? 'armR' : 'armL', way = dir > 0 ? 'right' : 'left';
  const list = parchment(me, dir, 0, true);
  list.alpha = 0;
  const roll = k => { list.long = 6 * k; list.alpha = Math.min(1, 2 * k); p[arm] = 1.65 * k; };
  try {
    setShape(me, 'normal', 'front');
    p.grip = EMPTY;
    p.eyes = way;
    await animate(2200, g, t => roll(easeInOut(t)));
    await animate(2700, g, t => {
      list.lift = Math.round(2 * t);
      p[arm] = 1.65 + 0.7 * t;
      p.eyes = t < 0.4 ? way : 'down';
    });
    p.eyes = 'center';
    await wait(1550, g);
    p.eyes = way;
    await wait(650, g);
    p.eyes = 'down';
    await wait(1350, g);
    await animate(950, g, t => {
      list.lift = Math.round(2 * (1 - t));
      p[arm] = 2.35 - 0.7 * t;
    });
    await animate(2200, g, t => roll(1 - easeInOut(t)));
  } finally {
    props.delete(list);
    composed(me);
  }
}

export default {
  label: 'Holds court',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && hooks.playWith?.(me, [friend], trial)) { me.metAt = clockNow(); return; }      // together from here
    }
    await trial([g]);
  },
};
