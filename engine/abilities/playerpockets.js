// Tidying its pockets (the player skins): it lays out what it has, by color, and it has far too much for such
// pockets. Last comes a feather duster in every color. Where does that go? It scratches its nose with it, and
// ah ... ah ... all of it flies. It looks at you. And starts again, very fast; only the duck is missing, which
// sits on its head, or its nose tickles again and it holds it shut just in time. Then everything goes back in.
//
// On its own it mostly has only a look: it finds one thing and puts it back, or sorts a few.

import { clockNow } from '../clock.js';
import { may, env, animate, wait, isCurrent, clamp, lerp, rand, chance, pick, easeOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import * as fx from '../particles.js';
import { dip } from './playerbows.js';
import { DUCK } from './playerplunge.js';

const NEAR = 11, APART = 8, SIDE = 4;   // the first pile from its middle, from pile to pile, and the most on one side
const IN = -0.3;                        // an arm with its hand in the pocket
const HOP = 230;                        // ms a thing is in the air

const shuffle = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(q => q[1]);

// ---------- what's in there ----------
const INK = { r: '#E2483D', R: '#A92C2C', o: '#F58A2C', O: '#C8621A', y: '#FFD23F', Y: '#DE9E1E', g: '#58B54E', G: '#2F7D3A', b: '#3F8FE0', B: '#245FA6',
  p: '#A065E2', P: '#6E3CAB', w: '#FFFFFF', c: '#BFE6F7', m: '#9AA4B0', k: '#33343D', n: '#8A5A33', i: '#F9B4CB' };
const thing = (...rows) => ({ w: Math.max(...rows.map(q => q.length)), h: rows.length, px: rows.flatMap((row, r) => [...row].flatMap((k, c) => (k === '.' ? [] : [[c, r, INK[k]]]))) });
const tall = (n, row) => Array(n).fill(row);
const COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];
export const THINGS = {
  red: [thing('.rrr..', '.rrr.r', '.rrrrr', '.rrrr.', '.www..'),           // a mitten
    thing('...GG', '..G..', '.G.G.', 'rr.rr', 'rR.rR'),                     // cherries
    thing('..rrr..', '.rccrr.', 'rrrrrrr', '.k...k.'),                      // a toy car
    thing('..w..', '.rrr.', 'rrrrr', 'wwwww')],                             // a bobble hat
  orange: [thing('..o..', '.www.', '.ooo.', '.www.', 'ooooo'),              // a traffic cone
    thing('.ooo.', 'owooo', 'ooooo', '.oOo.', '..O..', '..w..', '..w..'),     // a balloon
    thing('.oko.', 'ookoo', 'kkkkk', 'ookoo', '.oko.')],                    // a basketball
  yellow: [thing('....n', '....y', '...yy', '.yyyY', 'yyyY.'),              // a banana
    thing('.yyy.', 'ywyyy', 'yyyyy', '.yYy.', '..m..', '..m..'),            // a light bulb
    thing('yyy..', 'www..', 'yyy..', 'yyyyy', 'YYYYY')],                    // a rain boot
  green: [thing('..n..', '..g..', '.ggg.', 'ggggG', 'ggggG', '.gGG.'),      // a pear
    thing('ggggggg', 'ggggggg', 'g.g.g.g', 'g.g.g.g'),                      // a comb
    thing('...ggg', '...gkg', 'G.ggg.', 'gggg..', '.g.g..'),                // a toy dinosaur
    thing('..GG...', '.G..G.g', '.gggg.g', '.ggggg.', '.gggg..')],          // a watering can
  blue: [thing('wwww..', 'bbbbb.', 'bbbb.b', 'bbbbb.', 'BBBB..'),           // a mug
    thing('...w.', '..w..', '.bbb.', 'bbwbb', '.bbB.'),                     // a yo-yo
    thing('..c.c..', '...c..b', '.bbb.bb', 'bkbbbb.', '.wwbb..'),           // a toy whale
    thing('.bb.bb.', 'bccbccb', '.bb.bb.')],                                // swimming goggles
  purple: [thing('.ppp.', 'ppwwp', 'pwppp', '.ppp.', '..w..', '..w..'),     // a lollipop
    thing('.ppp..', '.www..', '.ppp..', '.wwww.', '.ppppp'),                // a striped sock
    thing('...G.', 'ppGpp', 'pPppp', '.ppP.', '..p..'),                     // grapes
    thing('pp.pp', 'pwPpp', 'pp.pp')],                                      // a bow tie
};
export const duck = { w: 7, h: 5, px: DUCK };
// Far too big for a pocket.
export const BIG = {
  orange: thing('..o..', '.ooo.', '.owo.', ...tall(8, 'oowoo'), '.owo.', '.owo.', '.ooo.', '..o..'),     // a surfboard
  yellow: thing('..yyy..', '.yyyyy.', 'yyyyyyy', 'YYYYYYY', ...tall(9, '...m...'), '.mmmmm.'),           // a floor lamp
  blue: thing('....b....', '..bwwwb..', '.bbwwwbb.', 'bbwwwwwbb', 'b..w.w..b', ...tall(10, '....m....'), '...mmm...'),   // a beach umbrella
};
export const DUSTER = thing('..r.o..', '.rroyy.', 'rroyygg', '.ooygb.', 'ppygbbp', '..pbp..', '...n...', '...n...', '...n...');
const FLUFF = thing('.w.', 'www', '.wm');

function drawThing(what, x, y, u, rot = 0, flat = 1) {
  const ctx = env.ctx, high = Math.abs(Math.cos(rot)) * what.h + Math.abs(Math.sin(rot)) * what.w, over = rot || flat !== 1 ? 0.5 : 0;
  ctx.save();
  if (over) { ctx.translate(x, y); ctx.scale(2 - flat, flat); ctx.translate(0, -high / 2 * u); ctx.rotate(rot); } else ctx.translate(Math.round(x - what.w / 2 * u) + what.w / 2 * u, Math.round(y) - what.h / 2 * u);
  for (const [c, r, color] of what.px) { ctx.fillStyle = color; ctx.fillRect((c - what.w / 2) * u, (r - what.h / 2) * u, u + over, u + over); }
  ctx.restore();
}

// ---------- what lies around it ----------
// Its things, each in its place: { x, y } in its pixels from its feet (y up, the thing's lower edge), 'pocket',
// 'head' or 'hand'. send() makes one hop to another place; it's drawn wherever it is on its way there.
function laidOut(me) {
  const s = me.s, pile = { kind: 'pockets', owner: me, list: [], tremble: 0, arm: 'armR' };
  const where = (it, q) => {
    if (q === 'pocket') return { x: it.side * 3, y: 4, size: 0.3 };
    if (q === 'head') { const up = me.shape.bh + me.shape.leg - 0.3; return { x: Math.sin(me.rot) * up, y: Math.cos(me.rot) * up + me.jump / s, size: 1 }; }
    if (q === 'hand') {
      const h = handPoint(me, pile.arm === 'armR' ? 'R' : 'L'), x = (h.x - me.x) / s, y = (me.y - h.y) / s;
      if (it.what !== DUSTER) return { x, y: y - 1.5, size: 1 };
      const far = it.what.h / 2 - 1, high = Math.abs(Math.cos(it.rot)) * it.what.h + Math.abs(Math.sin(it.rot)) * it.what.w;   // (held at the end of its stick)
      return { x: x + Math.sin(it.rot) * far, y: y + Math.cos(it.rot) * far - high / 2, size: 1 };
    }
    return { size: 1, ...q };
  };
  pile.add = (what, side = 1) => { const it = { what, side, from: 'pocket', to: 'pocket', born: -Infinity, ms: 1, rot: 0, rot0: 0, high: 0 }; pile.list.push(it); return it; };
  pile.send = (it, to, { ms = HOP, high = 5, rot = 0, late = 0 } = {}) => { Object.assign(it, { from: it.to, to, rot0: it.rot % (Math.PI * 2), rot, born: clockNow() + late, ms, high }); };
  const draw = (it, now) => {
    const t = clamp((now - it.born) / it.ms, 0, 1), a = where(it, it.from), b = where(it, it.to), rest = now - it.born - it.ms;
    if (t === 1 && it.to === 'pocket') return;
    const size = lerp(a.size, b.size, Math.min(1, t * 1.6)), x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t) + 4 * it.high * t * (1 - t);
    const flat = t === 1 && rest < 130 && typeof it.to === 'object' ? 1 - 0.3 * Math.sin((rest / 130) * Math.PI) : 1;
    drawThing(it.what, me.x + (x + pile.tremble * Math.sin(now / 17 + it.what.px.length)) * s, me.y - y * s, s * size, t < 1 ? lerp(it.rot0, it.rot, t) : it.rot % (Math.PI * 2), flat);
  };
  const flies = (it, now) => now < it.born + it.ms || typeof it.to === 'string';
  pile.draw = now => { for (const it of pile.list) if (!flies(it, now)) draw(it, now); };
  pile.drawFront = now => { for (const it of pile.list) if (flies(it, now)) draw(it, now); };
  props.add(pile);
  return pile;
}

// Where its piles can lie, from left to right, their middles in its pixels from its own: up to six, on ground it
// can see, never on a line of text.
export function places(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || base.kind === 'text' || q.at) return [];
  const hi = base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2;
  const [l, r] = [-1, 1].map(side => {
    let n = 0;
    for (; n < SIDE; n++) { const x = me.x + side * (NEAR + n * APART) * me.s; if (x - 5 * me.s < q.x1 || x + 5 * me.s > hi || !visibleOn(base, x, q.y, me.s)) break; }
    return n;
  });
  let left = Math.min(l, 3), right = Math.min(r, 3);
  if (left + right < 6) { if (l > left) left++; if (r > right) right++; }
  return [...Array.from({ length: left }, (_, k) => -NEAR - (left - 1 - k) * APART), ...Array.from({ length: right }, (_, k) => NEAR + k * APART)];
}
// So many of the colors, in their order, with yellow (the duck's).
function colorsFor(n) {
  const out = shuffle(COLORS.filter(c => c !== 'yellow')).slice(0, n - 1);
  return COLORS.filter(c => c === 'yellow' || out.includes(c));
}

// ---------- what it does ----------
const armTo = x => (x > 0 ? 'armR' : 'armL'), eyesTo = x => (x > 0 ? 'right' : 'left');
// Out of the pocket and into its place.
async function putDown(g, pile, it, ms) {
  const p = g.me.pose, arm = armTo(it.place.x);
  p.eyes = eyesTo(it.place.x);
  pile.send(it, it.place, { high: 3 + it.place.y / 2, ms: Math.max(130, Math.min(HOP, ms)) });
  await animate(ms, g, t => { p[arm] = t < 0.5 ? lerp(IN, 1.5, easeOut(t * 2)) : lerp(1.5, IN, t * 2 - 1); });
}
// All back in, the nearest first.
async function putAway(g, pile, each = 45) {
  const p = g.me.pose, out = pile.list.filter(it => it.to !== 'pocket').sort((a, b) => Math.abs(a.place?.x ?? 0) - Math.abs(b.place?.x ?? 0) || (b.place?.y ?? 0) - (a.place?.y ?? 0));
  p.eyes = 'center';
  out.forEach((it, k) => pile.send(it, 'pocket', { late: k * each, high: 5, rot: it.side * Math.PI }));
  await animate(out.length * each + HOP, g, t => { p.armL = IN + 0.35 * Math.abs(Math.sin(t * out.length * 1.6)); p.armR = IN + 0.35 * Math.abs(Math.cos(t * out.length * 1.6)); });
  p.armL = p.armR = 'side';
  pulse(g.me, 'squash');
  fx.star(g.me.x + pick([-3, 3]) * g.me.s, g.me.y - 5 * g.me.s, 300);
}
// "Ah ... ah ...": up a little more each time, and everything around it trembles.
async function tickles(g, pile, times) {
  const me = g.me, p = me.pose;
  p.eyes = 'closed';
  for (let k = 1; k <= times; k++) {
    setShape(me, 'stretch', 'front');
    await animate(210, g, t => { p.armL = lerp(IN, 0.5 * k, t); if (!pile.list.some(it => it.to === 'hand')) p.armR = p.armL; pile.tremble = 0.22 * k * t; });
    setShape(me, k === times ? 'stretch' : 'normal', 'front');
    await wait(k === times ? 330 : 120, g);
  }
}

// how: 'duck' or 'nose', what comes after the sneeze.
export async function tidy(g, spots, { how = pick(['duck', 'nose']) } = {}) {
  const me = g.me, p = me.pose, s = me.s, pile = laidOut(me);
  const colors = colorsFor(spots.length), big = pick(colors.filter(c => BIG[c]));
  const all = colors.flatMap((c, k) => {
    const x = spots[k], two = c === 'yellow' ? [c === big ? BIG[c] : pick(THINGS[c]), duck] : c === big ? [BIG[c]] : shuffle(THINGS[c]).slice(0, 2).sort((a, b) => b.w - a.w);
    let y = 0;
    return two.map((what, i) => { const it = pile.add(what, Math.sign(x)); it.place = { x, y }; y += what.h; it.nth = i; return it; });
  });
  const quack = all.find(it => it.what === duck), at = it => it.nth * 10 + rand(0, 9);
  try {
    p.armsFront = true; p.armL = p.armR = IN;
    pulse(me, 'squash');
    await wait(260, g);
    // One, and one, and one ... and it doesn't end.
    const order = all.map(it => [at(it), it]).sort((a, b) => a[0] - b[0]).map(q => q[1]);
    for (let k = 0; k < order.length; k++) { await putDown(g, pile, order[k], k < 3 ? 290 - k * 30 : lerp(130, 60, (k - 3) / 9)); if (k < 2) await wait(60, g); }
    // And this. Where does it go?
    const last = pile.add(DUSTER, 1);
    p.armL = 'side';
    pile.arm = 'armR'; pile.send(last, 'hand', { high: 2, ms: 180 });
    await animate(200, g, t => { p.armR = lerp(IN, 1.9, t); });
    p.eyes = 'left'; await wait(270, g); p.eyes = 'right'; await wait(230, g);
    p.eyes = 'center';
    // It scratches its nose with it.
    await animate(170, g, t => { p.armR = lerp(1.9, 1.75, t); last.rot = -1.5 * t; });
    for (let k = 0; k < 3; k++) await animate(130, g, t => { p.armR = 1.75 + 0.1 * Math.sin(t * Math.PI * 2); last.rot = -1.5 + 0.16 * Math.sin(t * Math.PI * 2); });
    await tickles(g, pile, 2);
    // ACHOO
    pile.tremble = 0;
    setShape(me, 'normal', 'front'); pulse(me, 'squash');
    p.armL = p.armR = 0.9;
    for (let k = 0; k < 16; k++) { const a = rand(-0.5, 0.5) + (k % 2 ? 0 : Math.PI); fx.emit({ kind: 'square', x: me.x, y: me.y - 9 * s, vx: Math.cos(a) * rand(18, 46) * s, vy: Math.sin(a) * 22 * s, g: 14 * s, life: rand(260, 420), size: pick([0.8, 1.2]), color: pick(['#FFFFFF', '#EEF6FA']), shrink: true, fade: 0.8 }); }
    const heaps = Object.fromEntries(spots.map(x => [x, 0])), nearest = spots.filter(x => Math.abs(x) === NEAR);
    for (const it of shuffle([...all, last])) {
      if (it === quack) { pile.send(it, 'head', { ms: 760, high: 13, rot: Math.PI * 4 }); continue; }
      const long = it.what.h > 8, x = pick(long ? nearest : spots), turn = long ? Math.PI / 2 : pick([Math.PI / 2, Math.PI, -Math.PI / 2, rand(-0.5, 0.5)]);
      it.side = Math.sign(x);
      pile.send(it, { x: x + (long ? 0 : rand(-1.5, 1.5)), y: heaps[x] }, { ms: rand(430, 640), high: rand(9, 17), rot: turn + it.side * Math.PI * 2 });
      heaps[x] += long ? it.what.w - 1 : Math.min(it.what.w, it.what.h) - 1;
    }
    await wait(170, g);
    p.eyes = 'center';
    await animate(200, g, t => { p.armL = p.armR = 0.9 * (1 - t); });
    p.armL = p.armR = 'side';
    await wait(480, g);
    // It looks at you. Well.
    await wait(420, g);
    p.eyes = 'closed'; await wait(110, g); p.eyes = 'center'; await wait(240, g);
    await animate(330, g, t => { dip(me, 0.55 * Math.sin(t * Math.PI)); });
    dip(me, 0);
    // Again, very fast.
    if (how === 'nose') quack.side = Math.sign(quack.place.x);
    const again = [last, ...order].filter(it => how === 'nose' || it !== quack);
    again.forEach((it, k) => { if (it.place) it.side = Math.sign(it.place.x); pile.send(it, it.place || 'pocket', { late: k * 48, ms: 200, high: 7 }); });
    await animate(again.length * 48 + 200, g, t => { const k = t * again.length; p.armL = 1.3 + 0.9 * Math.sin(k * 1.9); p.armR = 1.3 + 0.9 * Math.cos(k * 1.9); p.eyes = Math.floor(k / 2) % 2 ? 'left' : 'right'; });
    p.armL = p.armR = 'side'; p.eyes = 'center';
    await wait(200, g);
    if (how === 'nose') {
      // Ah ... oh no. It holds its nose, and holds it. Gone.
      await tickles(g, pile, 2);
      await animate(90, g, t => { p.armR = lerp(1, -2.45, t); });
      setShape(me, 'normal', 'front'); p.armL = 'side'; p.eyes = 'center';
      await animate(620, g, t => { me.rot = 0.02 * Math.sin(t * 60) * (1 - t); pile.tremble = 0.45 * (1 - t); });
      me.rot = 0; pile.tremble = 0;
      await wait(260, g);
      p.armR = 'side';
      fx.puff(me.x, me.y - 9 * s, s, '#FFFFFF');
      await wait(240, g);
    } else {
      // Something is missing there. Not left, not right ... oh.
      p.eyes = eyesTo(quack.place.x);
      await wait(380, g);
      await animate(420, g, t => { p.armR = 2.6 + 0.2 * Math.sin(t * 24); p.eyes = t < 0.5 ? 'left' : 'right'; });
      p.eyes = 'center';
      pile.send(quack, 'head', { ms: 190, high: 4 });          // (it hops: here!)
      await wait(330, g);
      pulse(me, 'stretch'); p.armR = 'side';
      await wait(200, g);
      quack.side = Math.sign(quack.place.x);
      pile.send(quack, quack.place, { ms: 330, high: 5, rot: quack.side * Math.PI * 2 });
      p.eyes = eyesTo(quack.place.x);
      await wait(430, g);
      await nod(g);
    }
    await putAway(g, pile);
    await wait(320, g);
  } finally { done(g, pile); }
}

async function nod(g) { const me = g.me; me.pose.eyes = 'center'; for (let k = 0; k < 2; k++) await animate(150, g, t => { me.bob = Math.round(Math.sin(t * Math.PI) * me.s); }); me.bob = 0; }

// A few of them, two in each other's place. Hm. So.
export async function sortFew(g, spots) {
  const me = g.me, p = me.pose, pile = laidOut(me);
  const near = spots.slice().sort((a, b) => Math.abs(a) - Math.abs(b)).slice(0, 4).sort((a, b) => a - b), colors = colorsFor(near.length);
  const all = colors.map((c, k) => { const it = pile.add(c === 'yellow' && chance(0.4) ? duck : pick(THINGS[c])); it.place = { x: near[k], y: 0 }; it.side = Math.sign(near[k]); return it; });
  const k = Math.floor(rand(0, all.length - 1)), [a, b] = [all[k], all[k + 1]];
  [a.place, b.place] = [b.place, a.place]; [a.side, b.side] = [b.side, a.side];
  try {
    p.armsFront = true; p.armL = p.armR = IN;
    await wait(240, g);
    for (const it of shuffle(all)) await putDown(g, pile, it, 260);
    p.armL = p.armR = 'side'; p.eyes = 'center';
    await wait(300, g);
    p.eyes = eyesTo(a.place.x + b.place.x);
    await wait(460, g);
    [a.place, b.place] = [b.place, a.place]; [a.side, b.side] = [b.side, a.side];
    pile.send(a, a.place, { ms: 330, high: 9, rot: Math.PI * 2 }); pile.send(b, b.place, { ms: 330, high: 4, rot: -Math.PI * 2 });
    const arm = armTo(a.place.x + b.place.x);
    await animate(330, g, t => { p[arm] = 1.5 * Math.sin(t * Math.PI); });
    p[arm] = 'side';
    await wait(260, g);
    await nod(g);
    await wait(160, g);
    p.armL = p.armR = IN;
    await putAway(g, pile, 80);
    await wait(260, g);
  } finally { done(g, pile); }
}

// It feels around in there and finds something. Oh, that. And back in. (big: it may be far too big.)
export async function findOne(g, big) {
  const me = g.me, p = me.pose, pile = laidOut(me), side = pick([-1, 1]), arm = armTo(side);
  const kind = pick(COLORS), what = big && chance(0.45) ? pick(Object.values(BIG)) : chance(0.2) ? FLUFF : chance(0.25) ? duck : pick(THINGS[kind]), it = pile.add(what, side), long = what.h > 8;
  pile.arm = arm;
  try {
    p.armsFront = true; p.eyes = eyesTo(side);
    await animate(520, g, t => { p[arm] = IN + 0.16 * Math.sin(t * 26); });
    if (long) { pulse(me, 'stretch'); await animate(200, g, t => { p[arm] = IN - 0.15 * Math.sin(t * Math.PI); }); }
    pile.send(it, 'hand', { ms: long ? 260 : 190, high: 1 });
    await animate(long ? 260 : 210, g, t => { p[arm] = lerp(IN, 1.9, easeOut(t)); });
    await wait(480, g);
    if (what === FLUFF) {
      // Only fluff. It floats off.
      const q = handPoint(me, side > 0 ? 'R' : 'L'), x = (q.x - me.x) / me.s;
      pile.send(it, { x: x + side * 4, y: (me.y - q.y) / me.s + 13, size: 0.4 }, { ms: 1300, high: 0, rot: side * 2 });
      await animate(1250, g, t => { p[arm] = lerp(1.9, 0.2, Math.min(1, t * 3)); });
      pile.list.length = 0;
      p[arm] = 'side'; p.eyes = 'center';
      await animate(420, g, t => { p.armL = p.armR = 0.7 * Math.sin(t * Math.PI); });
      return;
    }
    p.eyes = 'center';
    await wait(long ? 620 : 420, g);
    p.eyes = eyesTo(side);
    if (!long && chance(0.45)) {
      // On its head, then? How does it look? Well.
      pile.send(it, 'head', { ms: 220, high: 4 });
      await animate(220, g, t => { p[arm] = lerp(1.9, 2.7, t); });
      p[arm] = 'side'; p.eyes = 'center';
      for (const to of [0.09, -0.09, 0]) { const from = me.rot; await animate(170, g, t => { me.rot = lerp(from, to, t); it.rot = me.rot; }); await wait(to ? 200 : 90, g); }
      p[arm] = 1.9;
    } else if (!long) { await animate(260, g, t => { it.rot = 0.35 * Math.sin(t * Math.PI * 2); }); it.rot = 0; }
    else { p.eyes = 'closed'; await wait(110, g); p.eyes = 'center'; await wait(260, g); }
    pile.send(it, 'pocket', { ms: long ? 300 : 210, high: long ? 3 : 1 });
    await animate(long ? 300 : 210, g, t => { p[arm] = lerp(1.9, IN, t); });
    pulse(me, long ? 'stretch' : 'squash');
    p.eyes = 'center';
    await animate(260, g, t => { p[arm] = IN + 0.3 * Math.abs(Math.sin(t * Math.PI * 2)); });   // (pat, pat)
    p[arm] = 'side';
    await wait(260, g);
  } finally { done(g, pile); }
}
function done(g, pile) {
  props.delete(pile);
  if (!isCurrent(g)) return;
  const me = g.me;
  Object.assign(me, { rot: 0, bob: 0 });
  Object.assign(me.pose, { armL: 'side', armR: 'side', eyes: 'center', armsFront: false });
  if (!me.pose.sit) setShape(me, 'normal', 'front');
}

export default {
  label: 'Tidies up',
  size: 'small',
  smallReach: { local: true, up: 28, left: 18, right: 18 },
  async idle(g) {
    const me = g.me, spots = places(me), all = !me.idle || chance(0.35);
    const nearby = spots.filter(x => Math.abs(x) === NEAR);
    if (!may(g, 'big')) {
      if (all && nearby.length === 2) { standHere(me); await sortFew(g, nearby); }
      else await findOne(g, false);
      return;
    }
    if (spots.length >= 3 && (all || chance(0.45))) {
      standHere(me);
      if (all && spots.length >= 4) await tidy(g, spots); else await sortFew(g, spots);
    } else await findOne(g, spots.length > 0 && me.anchor?.rest === 'stand');
  },
};
