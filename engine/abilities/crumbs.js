// Bread (Coo). A friend has a roll. She goes over, stands right in front of them and stares: with her head on one
// side, with her head on the other, from closer. The friend gives in and drops a crumb, and that's the mistake. A
// second pigeon comes down, and a third, and two more, and they all stare. The friend lets go of the roll, and it's
// gone in seconds. Then nothing at all happens, and up they all go in one clatter of wings. A feather comes down.
//
// With nobody about she stares at you, until a crumb falls from somewhere up there.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a
// hand or a side to hold the roll at). breadLine is the meeting with both run tokens (hers first). The other pigeons
// are only drawn, in her own look a little lighter or darker; each stays on its place on the surface.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, chance, hash, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, setShape, handPoint, pulse, pointOf } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { blit, sprite } from '../pixels.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { arc } from './pebble.js';
import { startle, hover, settleDown, foldUp, peckAt } from './nothingthere.js';
import { feather } from './pigeonwings.js';

const AGAIN = 2.5 * 60000;       // a friend at most once in this long (ms), at normal activity
const NEAR = 130;                // how far she comes for bread, her pixels
const BITS = ['#F6DFB2', '#D79A55', '#B87438'];
const INK = { c: '#B87438', t: '#E0A763', h: '#F2C688', i: '#F9E8C6' };
// The roll: whole, bitten, and what's left of it.
const ROLL = [['.thht.', 'tthhtt', 'tcttct', '.cccc.'], ['.thi..', 'tthi..', 'tcti..', '.cc...'], ['......', '.ti...', '.ti...', '.cc...']]
  .map(rows => sprite(rows.join('\n'), INK, -3, -4));
const CRUMB = [[0, 0, '#E0A763'], [1, 0, '#F9E8C6']];
// The other pigeons: her drawing with its grays moved about, one like her, one dark, one pale, one brownish.
const COATS = [null, { B: 'W', b: 'B', W: 'N', w: 'T', N: 'T', H: 'N' }, { N: 'B', H: 'b', W: 'w', w: 'b', T: 'W', K: 'N' }, { W: 'T', w: 'W' }];

function bread(me, at) {
  const o = { kind: 'bread', owner: me, bites: 0, held: at, x: 0, y: 0 };
  o.drawFront = now => {
    const q = o.held ? o.held() : o;
    o.x = q.x; o.y = q.y;
    if (ROLL[o.bites]) blit(ROLL[o.bites], o.x, o.y, me.s, now, null);
  };
  props.add(o);
  return o;
}
function crumb(me, x, y) {
  const o = { kind: 'crumb', owner: me, x, y, draw(now) { blit(CRUMB, o.x, o.y - me.s, me.s, now, null); } };
  props.add(o);
  return o;
}
const scraps = (x, y, s, n = 4) => fx.burst(x, y, s, BITS, n, 6, 40, 340);

// ---------- the others ----------
// Up to `most` of them round x on `ledge`, each where it finds room: { dx, face, born, coat, gone }.
function places(me, F, most) {
  const ledge = baseOf(F.anchor), q = ledge.geom(), s = me.s, out = [];
  if (!q || q.at) return out;
  const lo = q.x1 + 10 * s, hi = (ledge === FLOOR ? castleLeft() : q.x2) - 10 * s, half = F.shape.bw / 2 * F.s, taken = [me.x];
  for (const off of [14, 26, 38, 50]) for (const side of [Math.sign(F.x - me.x) || 1, Math.sign(me.x - F.x) || -1]) {
    const x = F.x + side * (half + off * s);
    if (out.length >= most || x < lo || x > hi || taken.some(t => Math.abs(t - x) < 15 * s) || !visibleOn(ledge, x, q.y, s)) continue;
    if (cast.some(o => o !== me && o !== F && o.alpha > 0 && Math.abs(o.y - q.y) < 6 * s && Math.abs(o.x - x) < 14 * s)) continue;
    taken.push(x);
    out.push({ dx: x - q.x1, face: -side, coat: COATS[(out.length + 1) % COATS.length], in: null, step: 0, out: null, pecks: false, seed: out.length });
  }
  return out;
}
const FLY_IN = 760, FLY_OUT = 900;
function flockProp(me, ledge, birds) {
  const flock = { kind: 'pigeons', owner: me };
  flock.draw = now => {
    const q = ledge.geom(), look = me.look, design = look.design || me.design, s = me.s;
    if (!q) return;
    for (const b of birds) {
      if (b.in == null || now < b.in || (b.out != null && now > b.out + FLY_OUT)) continue;
      let x = q.x1 + b.dx + b.face * b.step * s, y = q.y, variant = null, nod = 0, alpha = 1, face = b.face, rot = false;
      const wings = (now + b.seed * 70) % 180 < 90 ? 'up' : 'down', t = clamp((now - b.in) / FLY_IN, 0, 1);
      if (b.out != null && now > b.out) {
        const k = (now - b.out) / FLY_OUT;
        x -= b.face * (30 + 9 * b.seed) * s * k; y -= (52 + 8 * b.seed) * s * easeOut(k); variant = wings; alpha = 1 - k * k; face = -b.face; rot = true;
      } else if (t < 1) { const k = 1 - easeOut(t); x -= b.face * 34 * s * k; y -= 46 * s * k; variant = wings; alpha = Math.min(1, t * 4); rot = true; }
      else if (b.pecks) nod = Math.max(0, Math.sin(now / 62 + b.seed * 2));
      else variant = ['lead', null, 'trail', null][Math.floor(hash(Math.floor(now / 340), b.seed, 5) * 4)];
      const rig = buildCompanion(design, { ...me.pose, ...me.shapes.side, view: 'side', face, variant, nod, legs: rot ? 'none' : 'stand', stride: 0, eyes: 'center', blink: false, swap: b.coat,
        outfit: { body: 'none', head: 'none' }, eyeColors: look.eyes }, now);
      const ctxAlpha = flock.alpha ?? 1;
      withAlpha(ctxAlpha * alpha, () => blit(rig.px, x, y, s, now, look));
    }
  };
  props.add(flock);
  return flock;
}
function withAlpha(a, fn) { const { ctx } = env, was = ctx.globalAlpha; ctx.globalAlpha = was * a; fn(); ctx.globalAlpha = was; }

const toward = (o, x) => { o.pose.eyes = x < o.x ? 'left' : 'right'; };

// ---------- the meeting ----------
export async function breadLine([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let roll = null, flock = null;
  const bits = new Set();
  const side = Math.sign(me.x - F.x) || 1, arm = side > 0 ? 'R' : 'L', armKey = 'arm' + arm;
  try {
    // The friend unpacks a roll.
    roll = bread(me, () => { const h = handPoint(F, arm); return { x: h.x + side * F.s, y: h.y + 2 * F.s }; });
    F.pose[armKey] = 'hold';
    toward(F, me.x);
    await wait(420, gF);
    // Her head goes up. Over she comes.
    toward(me, F.x);
    p.eyes = 'wide';
    await wait(260, g);
    const spot = beside(F, side, me);
    if (spot) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
    if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    F.pose[armKey] = 'hold';
    // A bite, under observation.
    F.pose.eyes = 'closed';
    roll.bites = 1;
    scraps(roll.x, roll.y - 2 * s, s);
    await wait(460, gF);
    toward(F, me.x);
    for (const look of ['lead', 'trail', 'lead']) { p.variant = look; await wait(330, g); }
    F.pose.eyes = side > 0 ? 'left' : 'right';                  // (not looking)
    await wait(420, gF);
    p.variant = null;
    await say(g, 'Coo?', 800);
    toward(F, me.x);
    await wait(300, gF);
    // One crumb. What harm can it do?
    const at = { x: me.x + dir * 8 * s, y: me.y }, c = crumb(me, roll.x, roll.y);
    bits.add(c);
    await arc(gF, c, { x: roll.x, y: roll.y }, at, 340, 5);
    await peckAt(g, { onHit: () => { props.delete(c); bits.delete(c); scraps(at.x, at.y - s, s, 3); } });
    await wait(300, g);
    // That was the mistake.
    const birds = F.anchor ? places(me, F, 5) : [], t0 = clockNow();
    birds.forEach((b, i) => { b.in = t0 + 200 + (i ? 700 + i * 330 : 0); });
    if (birds.length) {
      flock = flockProp(me, baseOf(F.anchor), birds);
      await wait(200 + FLY_IN, gF);
      toward(F, F.x + (birds[0].face > 0 ? -1 : 1));
      await wait(birds.length > 1 ? 700 + birds.length * 330 : 200, gF);
      F.pose.eyes = 'wide';
      await wait(350, gF);
      toward(F, F.x - 1); await wait(260, gF);
      toward(F, F.x + 1); await wait(260, gF);
      // One step closer, all of them.
      for (const b of birds) b.step = 2;
      p.variant = 'lead';
      await wait(420, gF);
    }
    // There. Have it.
    F.pose.eyes = 'wide';
    pulse(F, 'squash');
    F.pose[armKey] = 'side';
    const from = { x: roll.x, y: roll.y };
    roll.held = null;
    await arc(gF, roll, from, at, 360, 6);
    for (const b of birds) b.pecks = true;
    for (let i = 0; i < 5; i++) {
      p.variant = null;
      await peckAt(g, { ms: 200, onHit: () => { roll.bites = 1 + Math.floor(i / 2); scraps(at.x, at.y - s, s, 5); } });
    }
    props.delete(roll); roll = null;
    for (const b of birds) { b.pecks = false; b.step = 0; }
    toward(F, me.x);
    // Nothing happens.
    await wait(900, g);
    // !
    const now = clockNow();
    for (const b of birds) b.out = now + 60 + b.seed * 35;
    const q = F.anchor && baseOf(F.anchor).geom();
    if (q) for (const b of birds) for (let i = 0; i < 2; i++) feather(me, q.x1 + b.dx + rand(-5, 5) * s, q.y - rand(5, 12) * s);
    F.pose.eyes = 'closed';
    pulse(F, 'squash');
    await startle(g, 22);
    F.pose.eyes = 'wide';
    await hover(g, 420, F.x < me.x ? 'left' : 'right');
    if (F.bbox) feather(me, F.x, F.bbox.t - 6 * F.s, s);
    await settleDown(g);
    F.pose.eyes = 'up';
    await wait(360, gF);
    toward(F, me.x);
    await say(gF, 'My bread...', 1100);
    // She has forgiven them already.
    toward(me, F.x);
    await wait(300, g);
    await say(g, 'Coo?', 800);
  } finally {
    if (roll) props.delete(roll);
    if (flock) props.delete(flock);
    for (const c of bits) props.delete(c);
    foldUp(g);
    if (isCurrent(gF)) Object.assign(F.pose, { [armKey]: 'side', eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// ---------- alone ----------
async function stareAtYou(g) {
  const me = g.me, p = me.pose, s = me.s;
  let c = null;
  try {
    setShape(me, 'normal', 'front');
    await wait(200, g);
    // Her head on one side. On the other. On the first again.
    let from = 0;
    for (const to of [1, -1, 1]) {
      await animate(150, g, t => { p.nod = lerp(from, to, easeInOut(t)); });
      from = to;
      await wait(620, g);
    }
    await animate(140, g, t => { p.nod = 1 - t; });
    p.nod = 0;
    await say(g, 'Coo?', 800);
    await wait(500, g);
    // A crumb falls. It always does.
    const dir = chance(0.5) ? 1 : -1, x = me.x + dir * 13 * s, top = me.y - Math.min(44 * s, me.y - 4 * s);
    p.eyes = 'up';
    c = crumb(me, x, top);
    await animate(520, g, t => { c.y = lerp(top, me.y, t * t); if (t > 0.6) p.eyes = 'wide'; });
    await animate(180, g, t => { c.y = me.y - 4 * 3 * s * t * (1 - t); });
    c.y = me.y;
    p.eyes = 'center';
    setShape(me, 'side', 'side', dir);
    await wait(300, g);
    p.variant = 'lead';
    await wait(260, g);
    p.variant = null;
    await peckAt(g, { onHit: () => { const q = pointOf(me, [19, 14]); props.delete(c); c = null; scraps(q.x, me.y - s, s); } });
    await wait(260, g);
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    await wait(420, g);
    p.eyes = 'up';
    await wait(620, g);
  } finally {
    if (c) props.delete(c);
    if (isCurrent(g)) Object.assign(p, { nod: 0, variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Stares until a crumb falls',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.breadAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && o.design.id !== me.design.id && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], breadLine)) { me.breadAt = clockNow(); return; }   // together from here
    await stareAtYou(g);
  },
};
