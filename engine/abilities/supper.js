// Supper (Dracula). The perfect host, as in the book: one sweep of his cloak, and there stands a table. The cloth goes over it in
// one pull, two candles light because he looks at them, and the friend beside it gets a napkin and, under a silver cover, an
// excellent roast chicken. He himself? "I have dined already, and I do not sup." So he only watches, very kindly, and from a
// little nearer each time the friend looks at its plate. Until it pulls the napkin up, all the way round its neck. What a pity.
//
// With nobody about he lays the table all the same, for a guest who doesn't come. He looks out for it, sees to it that the dish is
// still warm, and waits, politely, until the candles are low. Perhaps tomorrow.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, its mouth, sitting).
// dine() is the scene with their run tokens, his own first; false when there's no room for the table.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, lerp, clamp, rand, isCurrent, still, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, baseOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { roomAt, sceneRoom, stillRoom } from './sceneroom.js';
import { asLongAs, placeOn } from './footing.js';
import { keptSquares } from './keptsquares.js';
import { mouthOf, liftOf } from './anybody.js';
import { glowProp } from './headglow.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity, whichever of his moves it was
const NEAR = 110;                // how far it may be from him (his pixels)
const WIDE = 15, TOP = 7, HIGH = 24;   // the table: so wide, its top so high, and so high all of it with him (his pixels)
const GAP = 1.5;                 // from him to the table
const CANDLES = [-6, 6];         // from the table's middle
const LONG = 5, LOW = 1.6;       // a new candle, and one that has burned for a whole evening

const WOOD = '#6B4630', WOODEN = '#4E3222', CLOTH = '#FFFFFF', FOLD = '#DDD6E8', HEM = '#B6334A', SILVER = '#C9C7D6', SHINE = '#F3F2F9', EDGE = '#8C8A99', WAX = '#F1DCA6', TABLETOP = '#EFEAF6', FLAME = '#FFC94F', CORE = '#FFF6D0';
const COVER = sprite('....E....\n..SSSSS..\n.SHHSSSS.\nSHHSSSSSS\nSHSSSSSSS\nEEEEEEEEE', { S: SILVER, H: SHINE, E: EDGE }, -4, -6);   // (all of the dish is under it)
const PLATE = sprite('EEEEEEEEE', { E: EDGE }, -4, -1);
const CHICKEN = sprite('..ccc..w\n.cCCcccw\ncCccccd.\ndcccddd.', { c: '#C97B3A', C: '#E8A45C', d: '#9A5524', w: '#FFF6E6' }, -4, -5);
const PIE = sprite('..c.c...\n.CCCCCC.\nCcCcCcCc\n.dddddd.', { c: '#C97B3A', C: '#E8B468', d: '#9A5524' }, -4, -5);   // (for a guest with feathers)

// What he needs: the table on one side of him, and his cloak on the other.
const needs = me => ({ ahead: me.shapes.normal.bw / 2 + GAP + WIDE + 1, behind: 8, high: HIGH });

// Where he stands with the table between him and the friend, which stays where it is: { ledge, dx, rest (his place), side (from
// him to the table) }, on the side he's on or else the other, or null.
function placeBy(me, F) {
  const base = F.anchor && baseOf(F.anchor), q = base?.geom(), near = Math.sign(me.x - F.x) || 1, all = needs(me);
  const far = Math.max(F.shapes.normal.bw, F.shapes.side.bw) / 2 * F.s + all.ahead * me.s, d = q && [near, -near].find(d => roomAt(me, base, F.x + d * far, -d, all, [F]));
  return d ? { ledge: base, dx: F.x + d * far - q.x1, rest: 'stand' } : null;
}

// The table and all that is on it, as far as it is laid: `cloth` 0..1, candles [{ long, lit }], `cover` (null, or how high it is
// lifted), `dish` how much of it there still is.
const FRAME = Array.from({ length: WIDE }, (_, i) => [i - (WIDE >> 1), -TOP, WOOD]);
for (const c of [1 - (WIDE >> 1), (WIDE >> 1) - 1]) for (let r = 1; r < TOP; r++) FRAME.push([c, -r, c < 0 ? WOOD : WOODEN]);
// The cloth, n wide from his side over to the other, with a wave running ahead of it until it lies there.
function clothOf(n, lies, dir) {
  const px = [];
  for (let k = 0; k < n; k++) {
    const c = dir * (k - (WIDE >> 1)), up = lies ? 0 : Math.round(3 * Math.max(0, 1 - (n - 1 - k) / 5));
    px.push([c, -TOP - up, TABLETOP]);
    for (let r = 1; r <= 3; r++) px.push([c, -TOP - up + r, r === 3 ? HEM : k % 4 === 2 ? FOLD : CLOTH]);
    if (k % 4 < 2) px.push([c, -TOP - up + 4, HEM]);
  }
  return px;
}
// A candle, its flame as high as it burns and leaning to one side or the other.
function candleOf(long, flame, lean) {
  const px = [[-1, -TOP - 1, EDGE], [0, -TOP - 1, SILVER], [1, -TOP - 1, EDGE]], top = -TOP - 2 - long;
  for (let r = 0; r < long; r++) px.push([0, -TOP - 2 - r, WAX]);
  if (flame > 0) px.push([0, top, CORE]);
  if (flame > 1) px.push([0, top - 1, FLAME]);
  if (flame > 2) px.push([lean, top - 2, FLAME]);
  return px;
}
function tableProp(me, at, dir, meal) {
  const [cloths, candles, dishes] = Array.from({ length: 3 }, keptSquares);
  const T = { kind: 'table', owner: me, layer: -1, there: false, cloth: 0, candles: CANDLES.map(() => ({ long: 0, lit: 0 })), cover: null, held: 1, served: false, dish: 1, draw(now) {
    if (!T.there) return;
    const q = at(), s = me.s, x = Math.round(q.x), y = Math.round(q.y), put = (px, c = 0, r = 0) => blit(px, x + c * s, y + r * s, s, now, null);
    const n = Math.round(WIDE * T.cloth), lies = T.cloth >= 1;
    put(FRAME);
    put(cloths(n * 2 + lies, () => clothOf(n, lies, dir)));
    for (const [k, { long, lit }] of T.candles.entries()) {
      if (long <= 0) continue;
      const high = Math.max(1, Math.round(long)), flame = lit > 0.8 ? 3 : lit > 0.4 ? 2 : lit > 0 ? 1 : 0, lean = Math.round(0.6 * Math.sin(now / 520 + k * 2));
      put(candles((high * 4 + flame) * 3 + lean, () => candleOf(high, flame, lean)), CANDLES[k]);
    }
    if (T.served) {
      const eighths = Math.round(T.dish * 8);
      put(PLATE, 0, -TOP);
      put(dishes(eighths, () => meal.filter(([c]) => (dir > 0 ? 3 - c : c + 4) < eighths)), 0, -TOP);
    }
    if (T.cover === null) return;
    const ctx = env.ctx, before = ctx.globalAlpha;
    ctx.globalAlpha = before * T.held;
    put(COVER, 0, -TOP - T.cover);
    ctx.globalAlpha = before;
  } };
  props.add(T);
  return T;
}

// His cloak, spread out in front of where the table is: `open` 0..1, w squares of it.
function cloakOf(w, dir) {
  const px = [], open = w / (WIDE + 3);
  for (let k = 0; k < w; k++) {
    const top = -11 - Math.round(3 * k / (WIDE + 3) * open), hem = -1 - Math.round(1.5 * Math.abs(Math.sin(k * 0.55)));
    for (let r = top; r <= hem; r++) px.push([dir > 0 ? 5 + k : -6 - k, r, k >= w - 2 ? '@L' : r === top ? '@c' : k % 5 === 3 ? '@k' : '@K']);
  }
  return px;
}
function cloakProp(me, dir) {
  const spreads = keptSquares(), C = { kind: 'cloak', owner: me, open: 0, drawFront(now) {
    const w = Math.round((WIDE + 3) * C.open);
    blit(spreads(w, () => cloakOf(w, dir)), me.x, me.y - me.jump, me.s, now, me.look);
  } };
  props.add(C);
  return C;
}

// A napkin on whoever eats: what of its body lies just under its mouth, `wide` to each side of it, `up` rows further up. Cut anew only
// when one of these is another.
function napkinProp(F) {
  let cut = {}, squares = [];
  const N = { kind: 'napkin', owner: F, wide: 0, up: 0, drawFront(now) {
    if (!F.rig || N.wide <= 0) return;
    const at = mouthOf(F), Y = F.y + liftOf(F), c0 = (at.x - F.x) / F.s - 0.5, r0 = Math.round((at.y - Y) / F.s + 0.5 - N.up), { wide, up } = N, { px: body } = F.rig;
    if (cut.body !== body || cut.c0 !== c0 || cut.r0 !== r0 || cut.wide !== wide || cut.up !== up) {
      const px = new Map();
      for (const [c, r] of body) {
        const down = r - r0, off = Math.abs(c - c0);
        if (down < 0 || down > 3 + up || off > wide - (up ? 0 : Math.max(0, down - 1))) continue;
        px.set(c * 1000 + r, [c, r, down === 0 || (c + r) % 4 === 0 ? FOLD : CLOTH]);
      }
      cut = { body, c0, r0, wide, up }; squares = [...px.values()];
    }
    blit(squares, F.x, Y, F.s, now, null);
  } };
  props.add(N);
  return N;
}

export async function dine([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return false;
  let dir;
  if (F) {
    standHere(F);
    const spot = placeBy(me, F);
    if (!spot) return false;
    setShape(F, 'normal', 'front'); F.pose.eyes = me.x > F.x ? 'right' : 'left';
    await travelTo(spot, g, 'walk');
    if (!sameSurface(me, F)) return false;
    still(g);
    dir = Math.sign(F.x - me.x) || 1;
  } else {
    dir = sceneRoom(me, needs(me))?.side;
    if (!dir) return false;
  }
  // (Over for both as soon as there is no more room for it, or the guest is put somewhere else.)
  const fits = stillRoom(me, dir, needs(me)), given = [g, gF];
  [g, gF] = asLongAs(given.filter(Boolean), () => fits() && (!F || sameSurface(me, F)));
  const x = me.x + dir * (me.shapes.normal.bw / 2 + GAP + WIDE / 2) * s, to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right', at = placeOn(baseOf(me.anchor), x, me.y);
  const T = tableProp(me, at, dir, /bird|hen|duck|penguin|owl|chick/i.test(F?.design.kind ?? '') ? PIE : CHICKEN), cloak = cloakProp(me, dir);
  const glows = T.candles.map((one, k) => glowProp(me, { power: 0, r: 5, pulse: 0.04, colors: [FLAME, '#FF9A3D'], at: () => { const q = at(); return { x: q.x + (CANDLES[k] + 0.5) * s, y: q.y - (TOP + 3 + one.long) * s }; } }));
  const napkin = F && napkinProp(F);
  const light = async (k, on = true) => { await animate(on ? 420 : 300, g, t => { T.candles[k].lit = on ? t : 1 - t; glows[k].power = 0.55 * T.candles[k].lit; }); };
  const sweep = async change => {
    pulse(me, 'stretch');
    await animate(340, g, t => { cloak.open = easeOut(t); });
    await wait(170, g);
    change();
    await wait(170, g);
    await animate(360, g, t => { cloak.open = 1 - easeInOut(t); });
    cloak.open = 0;
  };
  const steam = () => { const q = at(); fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y - (TOP + 5) * s, vx: rand(-1, 1) * s, vy: -5 * s, life: 1200, size: 0.9, color: '#D9D4E4', fade: 0.7, wobble: true }); };
  const lean = (angle, ms) => { const from = me.rot; return animate(ms, g, t => { me.rot = lerp(from, dir * angle, easeInOut(t)); }); };
  me.rotAround = 'feet';
  try {
    setShape(me, 'normal', 'front');
    p.eyes = to; await wait(450, g);
    // A table.
    await sweep(() => { T.there = true; });
    if (F) { F.pose.eyes = 'wide'; }
    await wait(300, g);
    // The cloth, in one pull.
    pulse(me, 'squash');
    await animate(380, g, t => { T.cloth = easeOut(t); });
    T.cloth = 1;
    await wait(260, g);
    // Two candles.
    await animate(260, g, t => { for (const one of T.candles) one.long = LONG * easeOut(t); });
    for (const k of dir > 0 ? [0, 1] : [1, 0]) { p.blink = true; await wait(110, g); p.blink = false; await light(k); }
    // And what there is, under silver.
    await animate(300, g, t => { T.cover = 5 * (1 - easeOut(t)); });
    T.cover = 0; T.served = true;
    await wait(300, g);
    await (F ? withGuest() : withNobody());
    // And it was never there.
    await sweep(() => { T.there = false; for (const one of glows) one.power = 0; if (napkin) napkin.wide = 0; });
    p.variant = 'bow'; p.eyes = 'closed'; await wait(650, g);
    p.variant = null; p.eyes = 'center';
    if (F) { setShape(F, 'normal', 'front'); F.pose.eyes = back; await wait(450, g); }
    return true;
  } finally {
    props.delete(T); props.delete(cloak); for (const one of glows) props.delete(one);
    if (napkin) props.delete(napkin);
    if (isCurrent(given[0])) { me.rot = 0; Object.assign(p, { variant: null, eyes: 'center', blink: false }); setShape(me, 'normal', 'front'); }
    if (F && isCurrent(given[1])) { F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }

  async function withGuest() {
    const f = F.pose;
    setShape(F, 'lie'); f.eyes = back;
    await animate(260, gF, t => { napkin.wide = 3 * easeOut(t); });
    await wait(200, g);
    for (let k = 0; k < 3; k++) steam();
    await animate(380, g, t => { T.cover = 6 * easeOut(t); });
    pulse(F, 'squash'); f.eyes = back;
    steam();
    await animate(260, g, t => { T.cover = 6 + 4 * t; T.held = 1 - t; });
    T.cover = null;
    p.eyes = to;
    await say(g, 'I have dined already.', 1700);
    // It eats. He watches.
    const bite = async left => {
      f.eyes = 'down';
      const from = at(), crumb = { kind: 'crumb', owner: F, t: 0, drawFront(now) { const a = at(), b = mouthOf(F); blit([[0, 0, '#C97B3A'], [1, 0, '#E8A45C']], lerp(a.x + dir * 2 * s, b.x, crumb.t), lerp(a.y - (TOP + 3) * s, b.y, crumb.t) - 12 * s * crumb.t * (1 - crumb.t), s, now, null); } };
      T.dish = left; props.add(crumb);
      try { await animate(300, gF, t => { crumb.t = t; }); } finally { props.delete(crumb); }
      for (let n = 0; n < 2; n++) { pulse(F, 'squash'); await wait(210, gF); }
    };
    const leans = [0.07, 0.15, 0.24];
    for (const [k, left] of [0.75, 0.5, 0.25].entries()) {
      const nearer = lean(leans[k], 900);
      nearer.catch(() => {});
      await bite(left);
      await nearer;
      await wait(250, g);
      if (k === 2) break;
      f.eyes = back; await wait(140, gF);
      // (Who, he?)
      p.eyes = k ? back : 'up';
      await lean(0, 150);
      await wait(520, g);
      p.eyes = to;
    }
    // He really is very near.
    p.eyes = 'wide'; await wait(350, g);
    fx.heart(me.x + dir * 3 * s, me.y - 15 * s, s);
    await wait(450, g);
    f.eyes = back; await wait(600, gF);
    await animate(480, gF, t => { napkin.up = Math.round(2 * easeOut(t)); napkin.wide = lerp(3, F.shape.bw / 2 + 1, easeOut(t)); });
    f.eyes = 'wide'; await wait(700, gF);
    f.eyes = back;
    p.eyes = 'closed'; await lean(0, 700);
    pulse(me, 'squash'); await wait(420, g);
    for (const k of [1, 0]) await light(k, false);
    p.eyes = to;
  }

  async function withNobody() {
    // For one. He puts it straight, and steps back.
    await lean(0.1, 260); await wait(200, g); await lean(0, 260);
    p.eyes = 'center'; await wait(350, g);
    let evening = 0;
    const burns = async ms => {
      const from = evening;
      evening += ms / 4900;
      await animate(ms, g, t => { for (const [k, one] of T.candles.entries()) one.long = lerp(LONG, LOW, clamp(lerp(from, evening, t) * (k ? 0.85 : 1), 0, 1)); });
    };
    // Is that somebody coming?
    setShape(me, 'side', 'side', dir); await burns(450);
    pulse(me, 'stretch'); await burns(900);
    setShape(me, 'normal', 'front'); p.eyes = back; await burns(650);
    p.eyes = 'center'; await burns(500);
    // (It is still warm.)
    p.eyes = to;
    await Promise.all([lean(0.1, 260), animate(260, g, t => { T.cover = 3 * easeOut(t); })]);
    steam(); await burns(550);
    await Promise.all([lean(0, 240), animate(240, g, t => { T.cover = 3 * (1 - easeInOut(t)); })]);
    p.eyes = back; await burns(700);
    p.eyes = to; await burns(650);
    p.eyes = 'down'; await burns(500);
    await say(g, 'Perhaps tomorrow.', 1500);
    p.variant = 'bow'; p.eyes = 'closed'; await wait(600, g);
    p.variant = null; p.eyes = to;
    for (const k of [1, 0]) await light(k, false);
    await wait(250, g);
  }
}

// Who would do: near him, on his surface, with room for the table between them.
const guestsOf = me => cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s && placeBy(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x));

export default {
  label: 'Supper',
  size: 'medium',
  room: me => !!sceneRoom(me, needs(me)),
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) && guestsOf(me)[0];
    if (friend && hooks.playWith?.(me, [friend], dine)) { me.metAt = clockNow(); return; }
    await dine([g]);
  },
};
