// What each armor of the player skins does while it's worn (playerarmor.js), by the id of its set:
//
//   as(me, now, hung) → { show, colors }   the words for the parts drawn just now ("when" in its data), and
//                    other colors for some of its letters (me: null in a picture of it)
//   ways             ways of its own to put a piece on (playerdressing.js has the shared ones)
//   pose(g)          how it shows it off: at the end of putting it on, and now and then after that
//   off(way)         how it starts to come off (shakeOff in playerdressing.js does the rest)
//   landed(me, how fast), goes(me, now, hung), won(me)   what it does as its wearer lands, all along, and
//                    when it has won a duel
//
// Not an ability itself.

import { laterIn } from './recipient.js';
import { clockNow, later } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { startle } from './warcry.js';
import { shaken, colorOf } from './playerworn.js';
import { clack, dust } from './playerdressing.js';

const GOLD = ['#FFE07A', '#F6C945', '#FFF6CF', '#FFFFFF'];

// ---------- the moon ----------
// Which of the eight steps from new moon to new moon it is on a day, counted from a known new moon.
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14), MONTH = 29.530588853 * 86400000;
export const moonStep = (day = Date.now()) => Math.round((((day - NEW_MOON) / MONTH) % 1 + 1) % 1 * 8) % 8;   // (Date.now(): the gallery's clock can set it)

// A big pale moon comes up behind it: how far (0 to 1), and how bright.
function bigMoon(me) {
  const q = { kind: 'bigmoon', owner: me, up: 0, light: 0, draw() {
    if (q.light <= 0) return;
    const ctx = env.ctx, s = me.s, R = 14, x = Math.round(me.x), y = Math.round(me.y - (lerp(-2, 13, q.up)) * s), floor = me.y, a = ctx.globalAlpha;
    const disc = (r0, color, much) => {
      ctx.globalAlpha = a * q.light * much; ctx.fillStyle = color;
      for (let r = -r0; r < r0; r++) { const w = Math.round(Math.sqrt(r0 * r0 - (r + 0.5) ** 2)), top = y + r * s; if (top < floor) ctx.fillRect(x - w * s, top, 2 * w * s, Math.min(s, floor - top)); }
    };
    disc(R + 3, '#FFE9A8', 0.22); disc(R, '#FFF3C9', 0.9);
    ctx.globalAlpha = a * q.light * 0.8; ctx.fillStyle = '#F2DFA2';
    for (const [c, r, w, h] of [[-10, -5, 3, 2], [-9, -6, 2, 1], [8, -8, 3, 3], [9, 3, 3, 2], [-11, 4, 2, 2], [5, -12, 2, 1]]) if (y + (r + h) * s < floor) ctx.fillRect(x + c * s, y + r * s, w * s, h * s);
    ctx.globalAlpha = a;
  } };
  props.add(q);
  return q;
}

async function moonrise(g) {
  const me = g.me, p = me.pose, s = me.s, q = bigMoon(me);
  try {
    setShape(me, 'squash'); p.armL = p.armR = 0.25; p.eyes = 'closed';
    await animate(260, g, t => { q.light = t * 0.5; q.up = 0.15 * t; });
    // Up it comes, and with it the arms and the boards.
    setShape(me, 'tall'); p.legs = 'spread'; p.eyes = 'center'; shaken(me, { flare: 30 });
    clack(me.x, me.y - 6 * s, s, 6); dust(me.x, me.y, s, 6);
    fx.burst(me.x, me.y - 14 * s, s, GOLD, 16, 17, 12, 900);
    await animate(420, g, t => { q.light = 0.5 + 0.5 * t; q.up = lerp(0.15, 1, easeOut(t)); p.armR = lerp(0.25, 2.25, easeOut(Math.min(1, t * 1.8))); p.armL = lerp(0.25, 1.05, easeOut(t)); });
    setShape(me, 'normal');
    for (let k = 0; k < 4; k++) { fx.star(me.x + [-6, 6, 0, -9][k] * s, me.y - [24, 24, 20, 11][k] * s, 420); await wait(190, g); }
    await animate(380, g, t => { q.light = 1 - t; q.up = 1 + 0.25 * t; p.armR = lerp(2.25, 0, easeInOut(t)); p.armL = lerp(1.05, 0, easeInOut(t)); });
  } finally {
    props.delete(q);
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    setShape(me, 'normal');
  }
}

// The moon goes first: it floats back up to where it came from, and it waves after it.
async function moonLeaves({ g, me, p, s, loose, home }) {
  const at = home('moon')(), q = loose('moon');
  let next = 0;
  Object.assign(q, at, { alpha: 1 });
  p.eyes = 'up';
  await animate(1050, g, t => {
    q.y = at.y - 30 * s * t * t; q.x = at.x + Math.sin(t * Math.PI * 2) * 3 * s * t; q.alpha = clamp((1 - t) * 3, 0, 1);
    p.armR = 2.4 + 0.4 * Math.sin(t * Math.PI * 7);
    if (clockNow() > next) { next = clockNow() + 110; fx.star(q.x + rand(-6, 6) * s, q.y + rand(0, 6) * s, 420); }
  });
  props.delete(q);
}

// ---------- the lion ----------
// What its head does just now: { roar, shut } until when, for a wearer.
const lions = new WeakMap();
const lionOf = me => { if (!lions.has(me)) lions.set(me, { roar: 0, shut: false }); return lions.get(me); };
function lionLooks(me, now, hung) {
  if (!me) return { show: ['calm', 'awake'] };
  const q = lionOf(me), eyes = me.pose.eyes;
  if (now < q.roar) return { show: ['roar', ...(Math.floor(now / 70) % 2 ? ['ruffled'] : [])] };
  // It blinks when its wearer does and by itself; while its wearer sleeps, it keeps an eye open.
  const show = ['calm', eyes === 'sleep' ? 'watch' : eyes === 'closed' || now % 3700 < 130 ? 'asleep' : 'awake'];
  if (q.shut) show.push('shut');
  if ((hung?.flare > 0.4 || now % 9000 < 640) && Math.floor(now / 90) % 2) show.push('ruffled');
  return { show };
}

// A ring of radius r (its pixels), drawn in whole pixels.
const rings = new Map();
export function ring(r, color) {
  const key = r + color;
  if (!rings.has(key)) {
    const px = [], n = Math.ceil(r) + 1;
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) if (Math.abs(Math.hypot(x, y) - r) <= 0.55) px.push([x, y, color]);
    rings.set(key, px);
  }
  return rings.get(key);
}
// The roar itself, for ms: rings from its mouth, behind it, and dust; everyone near jumps. It needs no run, so
// the lion can also do it while its wearer is busy.
function roars(me, ms = 900) {
  const t0 = clockNow(), q = { kind: 'lionroar', owner: null, draw(now) {
    const age = now - t0, s = me.s, ctx = env.ctx, a = ctx.globalAlpha;
    if (age > ms + 420 || me.alpha < 0.5) { props.delete(q); return; }
    for (let k = 0; k < 5; k++) {
      const t = (age - k * ms / 5) / 460;
      if (t < 0 || t >= 1) continue;
      ctx.globalAlpha = a * (t < 0.4 ? 1 : (1 - t) / 0.6);
      blit(ring(Math.round(lerp(5, 19, easeOut(t))), k % 2 ? '#FFD54A' : '#E8892F'), me.x - s / 2, me.y - me.jump - 11 * s, s, now, null);
    }
    ctx.globalAlpha = a;
  } };
  props.add(q, me);
  lionOf(me).roar = clockNow() + ms;
  startle(me, 110);
  return q;
}
async function roarOut(g) {
  const me = g.me, p = me.pose, s = me.s;
  let q = null, next = 0;
  try {
    // It takes a breath, and out it comes, from the both of them. Its hands are paws now.
    setShape(me, 'squash'); p.eyes = 'closed'; p.armL = p.armR = 0.15;
    await wait(420, g);
    setShape(me, 'tall'); p.legs = 'spread'; p.eyes = 'wide';
    q = roars(me, 1050);
    await animate(1050, g, t => {
      const now = clockNow();
      me.rot = Math.sin(now / 21) * 0.028;
      p.armL = 1.95 + 0.22 * Math.sin(now / 60); p.armR = 1.95 - 0.22 * Math.sin(now / 60);
      if (now > next) { next = now + 70; for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * lerp(6, 24, t) * s, y: me.y, vx: d * rand(8, 16) * s, vy: -rand(3, 8) * s, g: 30 * s, life: rand(260, 420), size: rand(0.6, 1), color: pick(['#E9E2D8', '#D8CFC2']), shrink: true, fade: 0.8 }); }
    });
    me.rot = 0; setShape(me, 'normal'); p.legs = 'stand'; p.eyes = 'center'; p.armL = p.armR = 0.35;
    await wait(240, g);
    // Pleased with itself.
    p.eyes = 'closed'; fx.heart(me.x + 9 * s, me.y - 20 * s, s);
    await wait(420, g);
  } finally {
    if (q) props.delete(q);
    lionOf(me).roar = 0;
    me.rot = 0; me.bob = 0;
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    setShape(me, 'normal');
  }
}

const LION_WAYS = {
  // The tail drops down behind it and sticks. Yelp! It looks round for who that was; the tail wags.
  async tail(way) {
    const { g, me, p, s, loose, homeOf, put } = way, q = loose(way), home = homeOf(way);
    await animate(300, g, t => { const at = home(); q.x = at.x + 2 * s; q.y = at.y - 26 * s * (1 - t * t); q.rot = 2.6 * (1 - t); q.alpha = Math.min(1, t * 4); });
    props.delete(q); put(way);
    clack(me.x + 5 * s, me.y - 4 * s, s, 6);
    p.eyes = 'wide'; p.armL = p.armR = 2; setShape(me, 'stretch'); shaken(me, { sway: 22 });
    await animate(380, g, t => { me.jump = 4 * 9 * t * (1 - t) * s; p.legs = t < 0.85 ? 'kick' : 'stand'; });
    me.jump = 0; p.legs = 'stand'; pulse(me, 'squash'); setShape(me, 'normal'); p.armL = p.armR = 'side'; dust(me.x, me.y, s, 4);
    await wait(170, g);
    p.eyes = 'left'; await wait(260, g);
    p.eyes = 'right'; await wait(280, g);
  },
  // Something puts a paw on its shoulder. It looks there. And another one on the other. It looks at you.
  async paws(way) {
    const { g, me, p, s, piece, loose, homeOf, put } = way;
    for (const side of [-1, 1]) {
      const q = loose(way, side), home = homeOf(way, side);
      await animate(230, g, t => { const at = home(), k = easeOut(t); q.x = at.x - side * 3 * (1 - k) * s; q.y = at.y - 7 * Math.sin(t * Math.PI * 0.85 + 0.47) * s + 3.2 * s; q.size = lerp(0.4, 1, k); q.alpha = Math.min(1, t * 5); q.rot = side * 0.8 * (1 - k); });
      props.delete(q); put(way, side < 0 ? 'L' : true);
      pulse(me, 'squash'); me.rot = side * 0.05;
      await wait(120, g);
      me.rot = 0; p.eyes = side < 0 ? 'left' : 'right';
      await wait(side < 0 ? 520 : 380, g);
    }
    p.eyes = 'wide';
    await wait(430, g);
  },
  // It looks up, slowly. CHOMP. Its arms wave from under the lion. Then the lion opens its mouth, and there it is,
  // with its head in it. They get used to each other: a pat, and a heart.
  async chomp(way) {
    const { g, me, p, s, loose, homeOf, put } = way, lion = lionOf(me), q = loose(way), home = homeOf(way);
    try {
      p.eyes = 'up'; q.size = 1;
      await animate(520, g, t => { const at = home(); q.x = at.x; q.y = at.y - (24 - 9 * easeOut(t)) * s; q.alpha = Math.min(1, t * 2.4); q.rot = 0.09 * Math.sin(t * Math.PI * 3); });
      await wait(240, g);
      await animate(110, g, t => { const at = home(); q.y = at.y - 15 * (1 - t * t) * s; });
      props.delete(q); lion.shut = true; put(way);
      clack(me.x, me.y - 9 * s, s, 9); dust(me.x, me.y, s, 6); pulse(me, 'squash');
      p.armL = p.armR = 0.5; p.armsFront = true;
      await wait(300, g);
      await animate(900, g, t => {
        const a = t * Math.PI * 2 * 3.5;
        p.armL = 1.5 + 0.85 * Math.sin(a); p.armR = 1.5 - 0.85 * Math.sin(a); p.legs = Math.floor(t * 9) % 2 ? 'walkA' : 'walkB';
        me.rot = 0.08 * Math.sin(a * 0.5);
      });
      me.rot = 0; Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, legs: 'stand', eyes: 'closed' });
      await wait(260, g);
      lion.shut = false; pulse(me, 'stretch');
      await wait(260, g);
      p.eyes = 'wide'; await wait(420, g);
      p.eyes = 'up'; await wait(260, g);
      await animate(520, g, t => { p.armR = 2.75 + 0.28 * Math.sin(t * Math.PI * 5); });
      fx.heart(me.x + 8 * s, me.y - 22 * s, s);
      p.armR = 'side'; p.eyes = 'center';
      await wait(160, g);
    } finally { lion.shut = false; }
  },
};

// Its head hops off it, looks at it once more, and hops away.
async function lionLeaves({ g, me, p, s, loose, home }) {
  const at = home('helmet')(), room = roomBeside(me, 19, { gap: 3 });
  if (!room) return;
  const d = room.side, q = loose('helmet'), low = me.y - 8.5 * s;
  Object.assign(q, at, { alpha: 1 });
  p.eyes = d > 0 ? 'right' : 'left';
  const hop = (ms, x, high) => { const x0 = q.x, y0 = q.y; return animate(ms, g, t => { q.x = lerp(x0, x, t); q.y = lerp(y0, low, t) - 4 * high * t * (1 - t) * s; q.rot = d * 0.18 * Math.sin(t * Math.PI); }); };
  await hop(380, room.x, 6);
  dust(room.x, me.y, s, 4);
  await wait(520, g);
  p.armR = 2.4; lionOf(me).roar = clockNow() + 260;
  await wait(320, g);
  const x = room.x + d * 7 * s;
  await Promise.all([hop(330, x, 7), animate(330, g, t => { p.armR = 2.4 + 0.4 * Math.sin(t * Math.PI * 3); if (t > 0.5) q.alpha = 2 - 2 * t; })]);
  fx.puff(x, low, s); props.delete(q);
  p.armR = 'side';
}

// ---------- the thorns ----------
// How far it is: how many of its three flowers are open (while it goes on or off), how far into autumn it is (0 to 1), since when its wearer
// has been standing where it is, and when it may next leave a flower there.
const thorns = new WeakMap();
const thornsOf = me => { if (!thorns.has(me)) thorns.set(me, { open: 3, autumn: 0, x: null, since: 0, next: 0 }); return thorns.get(me); };
const FLOWERS = 3, GREEN = ['#86CB5E', '#4F9A45', '#2C6532'], FALL = ['#F2A93B', '#D9652B', '#A83A22'];
const AUTUMN = { L: FALL[0], l: FALL[1], d: FALL[2], B: '#B98A5A', b: '#8E6238', O: '#7A5230' };
const winter = (day = Date.now()) => [11, 0, 1].includes(new Date(day).getMonth());     // (snow on it; Date.now(): the gallery's clock can set it)
function thornLooks(me) {
  const q = me ? thornsOf(me) : { autumn: 0 }, open = me?.pose.eyes === 'sleep' ? 0 : me?.over?.on ? q.open : FLOWERS, show = winter(me?.frozenPose?.time) ? ['snow'] : [];
  for (let n = 1; n <= FLOWERS; n++) show.push((n <= open ? 'open' : 'shut') + n);
  if (open) show.push('open');
  return { show, colors: q.autumn ? Object.fromEntries(Object.entries(AUTUMN).slice(0, Math.ceil(q.autumn * 6))) : null };
}

const leaf = (x, y, s, colors, { vx = rand(-9, 9), vy = -rand(2, 9), life = rand(700, 1100) } = {}) => fx.emit({ kind: 'square', x, y, vx: vx * s, vy: vy * s, g: 16 * s, life, size: rand(0.8, 1.2), color: pick(colors), fade: 0.95 });
const leaves = (me, n, colors = GREEN) => { for (let k = 0; k < n; k++) leaf(me.x + rand(-7, 7) * me.s, me.y - me.jump - rand(2, 18) * me.s, me.s, colors); };
function petals(me, x, y, n = 6) {
  const color = me.look.color ? colorOf(me.design, 'bright') || colorOf(me.design, 'main') : '#FFFFFF';
  fx.burst(x, y, me.s, [color, '#FFE27A', '#FFFFFF'], n, 9, 8, 420);
}

// A flower that comes up out of the ground there, stands a while and folds up again. It belongs to the place, not to
// a run of its wearer's.
const SPOT = [[0, 0], [0, -1], [0, -2]];
function flowerAt(me, dx, stays) {
  const a = me.anchor, geo = a?.ledge.geom(), s = me.s;
  if (!geo || a.ledge.kind === 'text') return;
  const x = me.x + dx * s;
  if (x < geo.x1 + 2 * s || x > geo.x2 - 2 * s) return;
  const color = colorOf(me.design, 'bright') || colorOf(me.design, 'main') || '#FFFFFF', from = clockNow(), high = 2 + (Math.abs(Math.round(dx)) % 2);
  const q = { kind: 'thornflower', owner: null, ledge: a.ledge, dx: x - geo.x1, x, y: geo.y, draw(now) {
    const age = now - from, up = clamp(Math.min(age / 420, (stays - age) / 420), 0, 1);
    if (age > stays || !q.ledge.geom()) { props.delete(q); return; }
    const n = Math.round(high * up), open = up === 1, px = SPOT.concat([[0, -3]]).slice(0, n).map(([c, r]) => [c, r - 1, '#4F9A45']);
    if (up > 0.4) px.push([1, -1, '#86CB5E']);
    if (open) px.push([0, -n - 3, color], [-1, -n - 2, color], [1, -n - 2, color], [0, -n - 1, color], [0, -n - 2, '#FFE27A']); else if (up > 0.6) px.push([0, -n - 1, color]);
    blit(px, Math.round(q.x - s / 2), Math.round(q.y), s, now, null);
  } };
  props.add(q, me);
}

// All along: a flower where it has stood for a good while.
const STOOD = 16000, NEXT = 45000;
function thornsGo(me, now) {
  const q = thornsOf(me);
  if (!me.anchor || me.anchor.rest !== 'stand' || me.moving || me.sleeping || q.x === null || Math.abs(me.x - q.x) > me.s) {
    q.x = me.anchor ? me.x : null; q.since = now;
    return;
  }
  if (now - q.since < STOOD || now < q.next) return;
  q.next = now + NEXT;
  flowerAt(me, pick([-14, 14]), 14000);
}

const hiccup = async ({ g, me, p, s }, side = 0) => {
  p.eyes = 'wide'; setShape(me, 'stretch');
  await animate(110, g, t => { me.jump = Math.sin(t * Math.PI) * 3 * s; me.rot = side * 0.1 * t; p.armL = p.armR = 0.8 * t; });
  me.jump = 0; me.rot = 0; pulse(me, 'squash'); setShape(me, 'normal');
};
// It shows up small and is grown at once, a little too big for a moment. from: does it grow up from its lower edge?
const grows = (way, side = 0, ms = 230) => {
  const { g, me, loose, homeOf } = way, q = loose(way, side), home = homeOf(way, side);
  return animate(ms, g, t => { const at = home(); q.x = at.x; q.y = at.y; q.alpha = 1; q.size = t < 0.7 ? lerp(0.15, 1.18, easeOut(t / 0.7)) : lerp(1.18, 1, (t - 0.7) / 0.3); }).then(() => props.delete(q));
};
const THORN_WAYS = {
  // A seed comes down, it catches it with its mouth. Gulp. It rubs its belly; nothing. Hic! and it has roots.
  async seed(way) {
    const { g, me, p, s, put } = way, q = { kind: 'armorpiece', owner: me, x: me.x, y: me.y - 40 * s, a: 0, drawFront(now) {
      const ctx = env.ctx, a = ctx.globalAlpha;
      ctx.globalAlpha = a * q.a; blit([[0, 0, '#573619'], [1, 0, '#573619'], [0, 1, '#CDA06A'], [1, 1, '#B08250'], [0, 2, '#B08250'], [1, 2, '#84552F'], [0, -1, '#86CB5E']], Math.round(q.x - s), Math.round(q.y), s, now, null); ctx.globalAlpha = a;
    } };
    thornsOf(me).open = 0;
    try {
      props.add(q); p.eyes = 'up';
      const y0 = me.y - 42 * s, y1 = me.y - 12 * s;
      await animate(520, g, t => { q.a = Math.min(1, t * 4); q.y = lerp(y0, y1, t * t); q.x = me.x + Math.sin(t * 9) * 1.5 * (1 - t) * s; if (t > 0.6) setShape(me, 'tall'); });
    } finally { props.delete(q); }
    setShape(me, 'normal'); pulse(me, 'squash'); p.eyes = 'closed';
    await wait(330, g);
    p.eyes = 'center'; p.armsFront = true;
    await animate(620, g, t => { p.armL = p.armR = -0.75 + 0.22 * Math.sin(t * Math.PI * 5); });
    p.armsFront = false; p.armL = p.armR = 'side';
    await wait(200, g);
    await animate(280, g, t => { me.rot = 0.035 * Math.sin(t * Math.PI * 10); });
    me.rot = 0;
    await hiccup(way);
    await grows(way);
    put(way); leaves(me, 5); dust(me.x, me.y, s, 4);
    p.eyes = 'down'; p.armL = p.armR = 'side';
    await wait(330, g);
    p.eyes = 'center';
  },
  // Another hiccup, and there's the next piece.
  async sprout(way) {
    const { g, me, p, s, put } = way;
    await wait(170, g);
    await hiccup(way);
    await grows(way);
    put(way); leaves(me, 7); clack(me.x, me.y - 9 * s, s, 3);
    p.armL = p.armR = 'side';
    await wait(240, g);
    p.eyes = 'center';
  },
  // Hic, hic: one on each shoulder, and each throws it to the side.
  async sprouts(way) {
    const { g, me, p, s, put } = way;
    await wait(120, g);
    for (const side of [-1, 1]) {
      await hiccup(way, -side);
      await grows(way, side, 190);
      put(way, side < 0 ? 'L' : true); leaves(me, 4);
      p.eyes = side < 0 ? 'left' : 'right'; p.armL = p.armR = 'side';
      await wait(200, g);
    }
    p.eyes = 'center';
  },
  // Its cheeks puff up, it holds it back as long as it can, and then the antlers come, all at once, so heavy that it
  // has to balance them. And last, pop, pop, pop, their flowers.
  async antlers(way) {
    const { g, me, p, s, loose, homeOf, put } = way, own = thornsOf(me);
    p.eyes = 'closed'; p.armL = p.armR = 0.35; setShape(me, 'squash');
    await animate(620, g, t => { me.rot = 0.04 * t * Math.sin(t * Math.PI * 16); p.armL = p.armR = 0.35 + 0.6 * t; });
    const q = loose(way), home = homeOf(way);
    setShape(me, 'tall'); p.eyes = 'wide'; leaves(me, 12);
    await animate(260, g, t => { const at = home(), k = t < 0.75 ? lerp(0.1, 1.15, easeOut(t / 0.75)) : lerp(1.15, 1, (t - 0.75) / 0.25); q.x = at.x; q.y = at.y + 5 * (1 - k) * s; q.size = k; q.alpha = 1; me.jump = Math.sin(t * Math.PI) * 3 * s; me.rot = 0; });
    me.jump = 0; props.delete(q); put(way); setShape(me, 'normal'); dust(me.x, me.y, s, 5);
    p.legs = 'spread';
    await animate(900, g, t => { const a = Math.sin(t * Math.PI * 3.5) * (1 - t); me.rot = 0.24 * a; p.armL = 1.5 + 0.8 * a; p.armR = 1.5 - 0.8 * a; });
    me.rot = 0; Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'up' });
    await wait(200, g);
    for (const [c, r] of [[-8.5, -25.5], [8.5, -25.5], [-4.5, -23.5]]) {
      own.open++; petals(me, me.x + c * s, me.y + r * s, 7);
      p.eyes = c < 0 ? 'left' : 'right'; me.bob = -Math.round(0.6 * s);
      await wait(70, g); me.bob = 0; await wait(130, g);
    }
    p.eyes = 'center';
  },
};
async function bloom(g) {
  const me = g.me, p = me.pose, s = me.s;
  try {
    setShape(me, 'squash'); p.eyes = 'closed'; p.armL = p.armR = 0.2;
    await wait(260, g);
    // Arms wide, and it's spring all round it.
    setShape(me, 'tall'); p.legs = 'spread'; p.eyes = 'center'; shaken(me, { flare: 16 }); leaves(me, 14);
    [[-10, 0], [10, 90], [-14, 200], [14, 290], [-18, 400], [18, 490]].forEach(([dx, late]) => laterIn(g, () => { if (me.alpha > 0.5) flowerAt(me, dx, 2600 - late); }, late));
    await animate(300, g, t => { p.armL = p.armR = lerp(0.2, 2, easeOut(t)); });
    setShape(me, 'normal');
    for (let k = 0; k < 5; k++) { petals(me, me.x + [-9, 9, -4, 5, 0][k] * s, me.y - [25, 25, 24, 20, 27][k] * s, 5); await wait(190, g); }
    p.eyes = 'closed';
    await animate(420, g, t => { p.armL = p.armR = lerp(2, 0, easeInOut(t)); });
  } finally {
    Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    setShape(me, 'normal');
  }
}
// It gets autumn: everything on it turns, from the leaves to the flowers. A look, a cold wind, and off it all blows.
async function autumn({ g, me, p, s }) {
  const q = thornsOf(me);
  try {
    p.eyes = 'up';
    let next = 0;
    await animate(1100, g, t => { q.autumn = t; if (clockNow() > next) { next = clockNow() + 150; leaves(me, 1, FALL); } });
    p.eyes = 'left'; await wait(200, g);
    p.eyes = 'right'; await wait(200, g);
    for (let k = 0; k < 26; k++) leaf(me.x + rand(-9, 9) * s, me.y - rand(1, 24) * s, s, FALL, { vx: rand(8, 34), vy: -rand(0, 14), life: rand(700, 1300) });
    later(() => { q.autumn = 0; }, 2600);                        // (what comes off is still in its autumn colors)
  } catch (e) { q.autumn = 0; throw e; }
}

export const LIVES = {
  moonarmor: { as: me => ({ show: ['moon' + moonStep(me?.frozenPose?.time)] }), pose: moonrise, off: moonLeaves, won(me) { shaken(me, { flare: 30 }); for (const c of [-7, 0, 7]) fx.star(me.x + c * me.s, me.y - 25 * me.s, 500 + 40 * c); } },
  lionarmor: { as: lionLooks, ways: LION_WAYS, pose: roarOut, off: lionLeaves, won: me => roars(me) },
  thornarmor: { as: thornLooks, ways: THORN_WAYS, pose: bloom, off: autumn, goes: thornsGo,
    landed(me, fast) { if (fast > 25) leaves(me, 4); },
    won(me) { leaves(me, 10); for (const c of [-8, 8, -4]) petals(me, me.x + c * me.s, me.y - 24 * me.s, 8); } },
};
