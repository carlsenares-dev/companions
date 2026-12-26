// The wrath of Ares, his last resort when he's losing a fight (fights.js calls ultra). He gathers
// his power, spear raised, eyes and armor glowing, the ground trembling under him. He rises
// slowly into the air while a storm of ash and fire gathers around him and darkens the sky, red
// lightning flickering in it. His war god form towers up out of the clouds behind him, a giant of
// fire in his own image, and hurls its burning spear straight up into the storm. It is gone. For a
// breath nothing happens but that the clouds tear open over each of his foes, a light falls on
// them, and a point of bronze comes out. Then down it comes, as tall as the sky: a spear from the
// top of the screen into the ground, through whatever is between, one for each of them. Fire bursts
// up around it and races along the ground both ways, and slabs of rock break out of the ground. It
// stands there trembling, burns away to embers from its end down, the storm clears, the giant
// fades, and he floats back down and lands in a crouch.
//
// ultra(g, targets, strike): targets are the companions it's aimed at (its opponent, or everyone
// else on screen); strike(target) is called as the blow lands on each (fights.js does the rest).
// It needs block arms and a spear among its own items (weapons.js); the fire is its outfit's
// (fire.js), and the giant and the great spears wear its outfit too.

import { clockNow } from '../clock.js';
import { env, density, wait, animate, lerp, clamp, rand, pick, hash, easeOut, easeInOut } from '../core.js';
import { makeCompanion, drawCompanion, setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { blit, bounds, linePx } from '../pixels.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, drawTurned } from './weapons.js';
import { fireOf, flame, letterColor } from './fire.js';
import { slam } from './warleap.js';

const RISE = 36;                       // how high it rises, its pixels (less under the top of the screen)
const GIANT = 3;                       // how much bigger its war god form is, and the squares of the great spears, their fire and the rocks
const RAISED = 2.25, UP = 0.3;         // its arm raised high and the spear pointing up (radians), as when it summons
const LEAN = 0.16;                     // how far the great spears lean toward where it hovers (radians)
const HUSH = 1150, FALL = 170, APART = 230, STAND = 1150, CLEAR = 1500;   // ms: the breath before they fall, one's fall, from one to the next (less with many), how long they stand, how long it all takes to go
const ASH = ['#2A2226', '#3D3337', '#54484C', '#76686C'];   // the storm's clouds, dark to light
const STONE = ['#54484C', '#6E5F51', '#8C7B6B', '#A89584'];
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

// A glow over everything it's drawn in: its colors turned toward the fire, k of the way.
const glow = (color, k) => c => (c[0] === '#' ? blendHex(c.slice(0, 7), color, k) : color);
const speckle = (c, r) => { const h = hash(c, r, 11); return h < 0.12 ? 2 : h < 0.55 ? 1 : 0; };   // the texture of the ash
const bell = v => Math.exp(-v * v), height = c => (c.shape.bh + c.shape.leg) * c.s;
// Something small that flies: from (x, y), vx and vy of its pixels a second, for about `life` ms, about `size` big, in one of the colors.
const bit = (s, x, y, vx, vy, life, size, colors, more) => fx.emit({ kind: 'square', x, y, vx: vx * s, vy: vy * s, life: rand(0.7, 1.25) * life, size: rand(0.7, 1.3) * size, color: pick(colors), shrink: true, fade: 1, ...more });

// ---------- the storm ----------
const CLOUD = 2;                       // the clouds' pixels are this many of its own across
// A bank of cloud as one mass, of puffs [column, row, radius]: dark ash, lighter along its top, glowing with fire along its
// underside, hot(column) squares deep. It churns slowly, so its picture is kept and made anew only every so often.
function bank(puffs, fire, hot = () => 2) {
  const least = i => Math.floor(Math.min(...puffs.map(p => p[i] - p[2]))) - 2, most = i => Math.ceil(Math.max(...puffs.map(p => p[i] + p[2]))) + 2;
  const c0 = least(0), r0 = least(1), w = most(0) - c0 + 1, h = most(1) - r0 + 1, canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  const grow = puffs.map(() => rand(0, 0.4)), ph = puffs.map(() => rand(0, 6)), t0 = clockNow(), deep = new Uint8Array(w * (h + 1));   // (how far each square is above the underside)
  canvas.width = w; canvas.height = h;
  let next = 0;
  const churn = (now, k) => {
    const age = (now - t0) / 1000, px = [];
    deep.fill(0);
    puffs.forEach(([dx, dy, whole], i) => {
      const r = whole * clamp((k - grow[i]) / (1 - grow[i]), 0, 1), cx = Math.round(dx + Math.sin(age * 0.6 + ph[i]) * 1.2) - c0, cy = Math.round(dy + Math.cos(age * 0.4 + ph[i]) * 0.6) - r0;
      for (let j = -Math.ceil(r); j <= r; j++) for (let c = -Math.ceil(r); c <= r; c++) if (r > 0 && c * c + j * j * 1.6 <= r * r) deep[(cy + j) * w + cx + c] = 1;
    });
    for (let i = w * h - 1; i >= 0; i--) if (deep[i]) deep[i] = Math.min(200, deep[i + w] + 1);
    for (let i = 0; i < w * h; i++) if (deep[i]) {
      const c = i % w, r = (i - c) / w, glows = hot(c + c0);
      px.push([c, r, deep[i] <= glows ? flame(fire, c + c0, r + r0, now, 2.8 * deep[i] / glows) : r && !deep[i - w] ? ASH[3] : ASH[speckle(c + c0, r + r0)]]);
    }
    ctx.clearRect(0, 0, w, h);
    blit(px, 0, 0, 1, now, null, null, ctx);
  };
  return (x, y, u, now, k) => {                                    // drawn around (x, y), k of the way grown
    if (now >= next) { next = now + 90; churn(now, k); }
    const to = env.ctx;
    to.save(); to.imageSmoothingEnabled = false;
    to.drawImage(canvas, Math.round(x - u / 2) + c0 * u, Math.round(y - u / 2) + r0 * u, w * u, h * u);
    to.restore();
  };
}

// The storm around (x, y) (where it hangs in the air), `k` of the way built (0..1, set as it
// goes): the sky darkened, big billowing banks of ash cloud lit from below by its fire, a storm
// ceiling over it and banks on both sides, red lightning flickering through them, ash drifting
// down and embers rising. Its war god form (giant) stands among them, rising out of the low banks
// in front of it. Drawn behind the companions; a strike makes the sky flash (flash = now).
function storm(me, x, y, fire) {
  const s = me.s, u = CLOUD * s, puffs = [], low = [];
  for (let i = 0; i < 17; i++) puffs.push([lerp(-48, 48, i / 16) + rand(-2, 2), -18 + 3 * Math.abs(lerp(-1, 1, i / 16)) + rand(-1.5, 1.5), rand(4, 6.5)]);   // the ceiling
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) puffs.push([side * lerp(34, 44, i / 3) + rand(-1.5, 1.5), lerp(-13, -2, i / 3), rand(4, 5.5)]);   // hanging down either side
  for (let i = 0; i < 9; i++) low.push([lerp(-22, 22, i / 8) + rand(-1, 1), rand(10.5, 12), rand(3, 4.2)]);                                               // a low bank in front of the giant
  const back = bank(puffs, fire), front = bank(low, fire);
  const sky = { kind: 'storm', owner: me, alpha: 1, k: 0, giant: null, bolt: null, nextBolt: 0, flash: -Infinity, draw(now) {
    const ctx = env.ctx, a = ctx.globalAlpha, k = sky.k, lit = Math.max(0, 1 - (now - sky.flash) / 160);
    if (k <= 0) return;
    ctx.globalAlpha = a * 0.32 * k;                                // the sky darkens...
    ctx.fillStyle = '#1A0608';
    ctx.fillRect(0, 0, env.W, env.H);
    if (lit > 0) { ctx.globalAlpha = a * 0.16 * lit; ctx.fillStyle = fire[0]; ctx.fillRect(0, 0, env.W, env.H); }   // ...and flashes at a strike
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    back(x, y, u, now, k);
    ctx.globalAlpha = a;
    if (k > 0.5 && now > sky.nextBolt) {                           // red lightning through them
      sky.nextBolt = now + rand(260, 520);
      let c = Math.round(rand(-90, 90)), r = Math.round(rand(-44, -30));
      const line = [];
      for (let n = 0; n < 6; n++) { const c1 = c + Math.round(rand(-7, 7)), r1 = r + Math.round(rand(3, 6)); line.push(...linePx(c, r, c1, r1, '')); c = c1; r = r1; }
      sky.bolt = { line, until: now + 110 };
    }
    if (sky.bolt && now < sky.bolt.until) blit(sky.bolt.line.map(([c, r], n) => [c, r, n % 3 ? '#FF3B1F' : '#FFE0C8']), x - s / 2, y - s / 2, s, now, null);
    if (sky.giant) drawCompanion(sky.giant, now);                  // its war god form, among the clouds
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    front(x, y, u, now, k);
    ctx.globalAlpha = a;
    if (Math.random() < 0.5 * k) bit(s, x + rand(-90, 90) * s, y + rand(-30, 10) * s, rand(-3, 3), rand(4, 10), 800, 0.55, ASH.slice(1), { shrink: false, fade: 0.8 });
    if (Math.random() < 0.6 * k) bit(s, x + rand(-80, 80) * s, y + rand(-10, 30) * s, rand(-4, 4), -rand(8, 18), 600, 0.5, fire.slice(0, 3));
  } };
  props.add(sky);
  return sky;
}

// ---------- the great spears ----------
// How big it all is on this screen, in the giant's pixels (u): `rows` of them from the ground to the top of the screen. The blade is
// `blade` long and `half` wide to either side, and `sunk` of it goes into the ground. With `many` foes they are slimmer, and break less.
function measure(me, many) {
  const u = Math.max(2, Math.round(GIANT * me.s)), rows = floorY() / u, blade = Math.round(clamp(rows * 0.36, 12, 44) * (many ? 0.85 : 1));
  return { u, rows, many, blade, half: Math.max(3, Math.round(blade * (many ? 0.2 : 0.24))), sunk: Math.round(blade * 0.3) };
}

// A drawing kept on a canvas of its own, its squares u screen pixels big: made once and then only placed, its (0, 0) at (x, y),
// turned `angle` around it (`flip`: mirrored). wipe(c, r) takes a square out of it.
const MOST = 3e6;                      // pixels a canvas has at most, however large and sharp the screen
function kept(px, u) {
  const b = bounds(px), w = b.c1 - b.c0 + 1, h = b.r1 - b.r0 + 1, n = Math.max(1, Math.floor(Math.min(u * density(), Math.sqrt(MOST / (w * h)))));   // (n: a square on it, in whole pixels, so none shows a seam)
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.width = w * n; canvas.height = h * n;
  blit(px, -b.c0 * n, -b.r0 * n, n, 0, null, null, ctx);
  return { px, tall: h * u, wipe: (c, r) => ctx.clearRect((c - b.c0) * n, (r - b.r0) * n, n, n), draw(x, y, angle, flip) {
    const to = env.ctx;
    to.save(); to.translate(x, y); to.rotate(angle);
    if (flip) to.scale(-1, 1);
    to.imageSmoothingEnabled = true;
    to.drawImage(canvas, (b.c0 - 0.5) * u, (b.r0 - 0.5) * u, w * u, h * u);
    to.restore();
  } };
}

// A great spear pointing down, its point at (0, 0): a blade of bronze with a burning edge and ridge, a gold socket, red horsehair
// like its crest's streaming up from it, and a shaft with gold rings that goes on out of the top of the screen.
const PLAIN = { H: '#FFF1C1', h: '#F3C66B', B: '#D99A3F', b: '#A8692A', R: '#D12A2A', r: '#931A22', P: '#FF6B57', G: '#FFD54A', g: '#C98A12', W: '#9A6A36', w: '#6B4522' };
function greatSpear(me, fire, { rows, blade, half, sunk }) {
  const of = Object.fromEntries(Object.entries(PLAIN).map(([k, plain]) => [k, letterColor(me, k) || plain])), px = [];
  const thick = Math.max(1, Math.round(half * 0.36)), long = Math.ceil(rows / Math.cos(LEAN)) + sunk + 4, wide = 0.62 * blade, hair = Math.round(blade * 0.42);
  const row = (q, side, color) => { for (let c = -side; c <= side; c++) { const it = color(c, Math.abs(c)); if (it) px.push([c, -q, of[it] ?? it]); } };
  for (let q = 0; q < long; q++) {
    const up = q - blade - 4, ring = up > hair && (up - hair) % 13 < 2;
    if (q < blade) {                                               // the blade: a leaf, widest above its middle, the light from the left
      const side = Math.round(q < wide ? half * (q / wide) ** 0.8 : lerp(half, thick + 0.4, ((q - wide) / (blade - wide)) ** 1.6));
      row(q, side, (c, d) => (d === side ? fire[q % 5 ? 2 : 1] : !d ? fire[q % 7 < 5 ? 0 : 1] : d === 1 ? 'H' : d < side / 2 ? (c < 0 ? 'h' : 'B') : c < 0 ? 'B' : 'b'));
    } else if (up < 0) row(q, thick + 1, c => (up === -1 || up === -4 ? 'g' : c < 0 ? 'H' : 'G'));
    else if (ring) row(q, thick + 1, () => ((up - hair) % 13 ? 'g' : 'G'));
    else {
      row(q, up < hair ? Math.round(lerp(thick + 1, half * 0.85, Math.sqrt(up / hair))) : thick, (c, d) => {
        if (up < hair * (0.55 + 0.45 * hash(c, 3, 7)) && (d > thick || up < hair * 0.45)) return hash(c, 0, 5) < 0.3 ? 'P' : hash(c, 1, 5) < 0.4 ? 'r' : 'R';   // strand by strand
        return d > thick ? null : c === -thick ? 'h' : c === thick || (c + q) % 7 === 0 ? 'w' : 'W';
      });
    }
  }
  return px;
}

// A slab of rock broken out of the ground, its foot at (0, 0), `h` high: jagged on top, still glowing at its foot and along a crack.
function slab(h, fire) {
  const px = [], w = Math.max(3, Math.round(h * 0.55));
  for (let q = h - 1; q >= 0; q--) for (let c = 0; c < w; c++) {
    const top = h - Math.abs(c / w - 0.35) * h * 0.75 - 1.5 * hash(c, w, 4), k = q / h, crack = c === Math.round(w * 0.5 + Math.sin(q * 1.3) * 0.8);
    if (q < top) px.push([c - (w >> 1), -q, k < 0.24 ? fire[k < 0.14 ? 2 : 3] : crack && k < 0.7 ? fire[k < 0.45 ? 3 : 4] : !c || q >= top - 1 ? STONE[3] : c === w - 1 ? STONE[0] : STONE[speckle(c, q) ? 2 : 1]]);
  }
  return px;
}
// Where they stand to either side of a spear: [how far off (on a screen of 90 rows), which of the three, how far it leans away].
const SLABS = [[10, 0, 0.2], [20, 1, 0.42], [15, 2, 0.05], [28, 2, 0.66]];

// Tongues of fire standing on the ground at (x, y), in `n` columns to either side, high(c) squares of u high: white-hot at the root,
// deep red at the tip.
const BANDS = [0.14, 0.36, 0.62, 0.85, 1];
function tongues(x, y, u, n, high, fire, now) {
  const ctx = env.ctx, beat = Math.floor(now / 65), to = (c, a, b, k) => { ctx.fillStyle = fire[k]; ctx.fillRect(Math.round(x + (c - 0.5) * u), y - b * u, u, (b - a) * u); };
  for (let c = Math.max(-n, Math.floor(-x / u)); c <= Math.min(n, Math.ceil((env.W - x) / u)); c++) {
    const h = high(c, Math.abs(c)) * (0.86 + 0.14 * Math.sin(c * 0.9 + now / 60) + 0.34 * (hash(c, beat, 3) - 0.5));
    let from = 0;
    BANDS.forEach((part, k) => { const end = Math.round(h * part); if (end > from) { to(c, from, end, k); from = end; } });
    if (from > 3 && hash(c, beat, 5) < 0.3) to(c, from + 1, from + 2, 2);     // a lick that has come off
  }
}

// The great spear for one foe: `k` (0..1) how far the clouds have torn open over it, `peek` how far its point is out of them, `fall`
// how far it has fallen, `sink` how far the rocks are back in the ground. It goes through where the foe stands and on down to the
// bottom of the screen. `made`: the drawings all of them share. `reach`: how far the fire races along the ground.
function greatBlow(me, foe, fire, size, made, reach) {
  const { u, rows, blade, half, sunk, many } = size, s = me.s;
  const blow = { kind: 'greatSpear', owner: me, alpha: 1, k: 0, peek: 0, fall: 0, sink: 0, struck: false, landed: null, x: foe.x, angle: 0, floor: floorY() };
  const age = now => (blow.landed === null ? -1 : now - blow.landed), whole = () => blow.floor / Math.cos(blow.angle);   // (from the ground to the top of the screen, along it)
  // Where it will be: leaning toward where Ares hovers, unless its end or its point would be off the screen then.
  const aim = () => {
    const floor = blow.floor = floorY(), slant = Math.tan((Math.sign(me.x - foe.x) || -me.face) * LEAN), x = foe.x - Math.max(0, floor - foe.y) * slant, end = x + floor * slant;
    const leans = Math.min(x, end) > half * u && Math.max(x, end) < env.W - half * u;
    blow.x = leans ? x : foe.x; blow.angle = leans ? Math.atan(slant) : 0;
  };
  // How far its point is from the ground, along itself, and a place on it so far up.
  const left = () => { const out = whole() - 0.62 * blade * u; return blow.fall ? lerp(out, -sunk * u, blow.fall ** 2) : lerp(whole() + u, out, blow.peek); };
  blow.at = q => ({ x: blow.x + Math.sin(blow.angle) * q, y: blow.floor - Math.cos(blow.angle) * q });
  blow.passed = () => blow.at(left()).y >= foe.y || blow.fall >= 1;
  // The fire that bursts up as it lands: a pillar, and a crown thrown outward, that fall back again.
  const burst = now => {
    const t = age(now), up = Math.min(1, t / 90), falls = (from, ms) => up * rows * Math.min(1, Math.exp((from - t) / ms));
    const pillar = falls(240, 240) * 0.8, crown = falls(180, 300) * (many ? 0.7 : 1), out = rows * (0.07 + 0.19 * easeOut(Math.min(1, t / 420))), rest = 5 * up * clamp((1700 - t) / 900, 0, 1);
    tongues(blow.x, blow.floor, u, Math.ceil(rows * 0.44), (c, d) => pillar * bell(d / half / 0.85) + crown * (0.42 * bell((d - out) / rows / 0.07) + 0.3 * bell(d / rows / 0.14)) + rest * bell(d / rows / 0.2), fire, now);
  };
  blow.draw = now => {
    const t = age(now), ctx = env.ctx, a = ctx.globalAlpha;
    if (!blow.fall) {                                              // the light on the foe, narrower and narrower
      aim();
      ctx.save(); ctx.translate(blow.x, blow.floor); ctx.rotate(blow.angle); ctx.fillStyle = fire[1];
      for (const [wide, k] of [[3.4, 0.1], [2, 0.14]]) { const w = (2 * half + 1) * u * wide * (1 - blow.k / 2); ctx.globalAlpha = a * k * blow.k; ctx.fillRect(-w / 2, -whole() - 9 * u, w, whole() + 9 * u); }
      ctx.restore();
    }
    ctx.save(); ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, blow.floor + 1e5); ctx.clip();   // (what is in the ground doesn't show)
    if (t >= 0) SLABS.slice(0, many ? 2 : 4).forEach(([off, which, tilt], i) => {
      const it = made.slabs[which], out = easeOut(clamp((t - 30 - i * 40) / 140, 0, 1)) * (1 - blow.sink ** 2);
      if (out > 0) for (const side of [-1, 1]) it.draw(blow.x + side * (half / 2 + off * rows / 90) * u, blow.floor + 2 * u + (1 - out) * it.tall * 1.1, side * tilt, side < 0);
    });
    if (blow.peek > 0) { const { x, y } = blow.at(left()); made.spear.draw(x, y, blow.angle + (t < 0 ? 0 : 0.018 * Math.sin(t / 21) * Math.exp(-t / 300))); }
    ctx.restore();
    if (t >= 300 && t < 1700) burst(now);                          // (behind the foe by now: it's to be seen going down)
    if (blow.k > 0) {
      ctx.globalAlpha = a * Math.min(1, blow.k * 1.5);
      made.gate(blow.at(whole()).x, 2 * CLOUD * s, CLOUD * s, now, blow.k);
      ctx.globalAlpha = a;
    }
  };
  blow.drawFront = now => {
    const t = age(now), far = reach * t / 620;
    if (t < 0) return;
    if (t < 300) burst(now);
    if (far < reach) tongues(blow.x, blow.floor, u, Math.ceil(far) + 3, (c, d) => rows * 0.17 * (1 - 0.6 * far / reach) * Math.exp(d > far ? (far - d) / 1.2 : (d - far) / 6), fire, now);   // the wave along the ground
  };
  // It has landed: the ground shakes and breaks, rocks and sparks fly.
  blow.land = () => {
    const { x, floor } = blow, n = many ? 8 : 20;
    blow.landed = clockNow();
    slam(me, x, floor, many ? 1.1 : 1.45, true);
    if (floor - foe.y > 3 * u) slam(me, foe.x, foe.y, 1, true);    // (and what the foe stands on, further up)
    for (let i = 0; i < n; i++) {
      bit(s, x + rand(-half, half) * u, floor - s, rand(-55, 55), -rand(50, 150), 1000, 1.8, STONE, { g: 150 * s, shrink: false });
      bit(s, x + rand(-half, half) * u, floor - rand(0, 10) * u, rand(-60, 60), -rand(20, 90), 750, 1.1, fire.slice(0, 3), { g: 60 * s });
      if (i % 4 === 0) fx.star(x + rand(-0.3, 0.3) * rows * u, floor - rand(0.08, 0.6) * rows * u, rand(500, 900), { color: fire[1] });
    }
  };
  // While it stands there: smoke off the ground and sparks off the shaft.
  blow.smolder = k => {
    const { x, y } = blow.at(rand(0, 1) * whole());
    if (Math.random() < 0.5 * k) bit(s, blow.x + rand(-0.2, 0.2) * rows * u, blow.floor - rand(0, 4) * u, rand(-3, 3), -rand(10, 24), 950, 1.9, ASH, { shrink: false, fade: 0.55 });
    if (Math.random() < 0.8 * k) bit(s, x + rand(-2, 2) * u, y, rand(-4, 4), -rand(8, 26), 550, 0.8, fire.slice(0, 4));
  };
  props.add(blow);
  return blow;
}

// The giant's own burning spear on its way up, its middle at (0, 0).
function burningSpear(px, fire, now) {
  const reach = reachOf(px);
  return px.map(([c, r]) => { const k = r + reach; return [c, r, k < 3 ? fire[0] : flame(fire, c, k, now, k < 6 ? 1 : 1.8)]; });
}

export default {
  label: 'Wrath of Ares',
  async ultra(g, targets, strike) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), weapon = weaponOf(me), a0 = carryAngle(me);
    const dirTo = t => Math.sign(t.x - me.x) || me.face || 1, foes = targets.filter(Boolean), first = foes.length ? dirTo(foes[0]) : me.face || 1, many = foes.length > 2;
    foes.sort((a, b) => first * (dirTo(b) - dirTo(a)) || Math.abs(a.x - me.x) - Math.abs(b.x - me.x));   // (one side after the other, outward)
    let dir = first;
    setShape(me, 'side', 'side', dir);
    await wait(160, g);
    const high = clamp((me.bbox ? me.bbox.t : me.y - 24 * s) - 6 * s, 10 * s, RISE * s);
    const sky = storm(me, me.x, me.y - high - 10 * s, fire), own = itemPx(me, weapon);
    const blows = [], thrown = { kind: 'burningSpear', owner: me, alpha: 1, x: 0, y: 0 };
    try {
      // It gathers its power: spear raised, eyes and armor glowing, the ground trembling.
      Object.assign(p, { grip: weapon, eyes: 'wide' });
      await animate(1000, g, t => {
        const k = easeInOut(Math.min(1, t * 2));
        holdAt(me, lerp(0, RAISED, k), lerp(a0, UP, k));
        me.tint = glow(fire[1], t * (0.25 + 0.15 * Math.sin(t * 30)));
        me.rot = Math.sin(t * 70) * 0.025 * t;
        sky.k = t * 0.2;
        if (Math.random() < 0.5) bit(s, me.x + rand(-40, 40) * s, me.y - rand(0, 1) * s, rand(-3, 3), -rand(4, 12), 400, 0.7, DUST, { g: 50 * s, fade: 0.8 });
        if (Math.random() < 0.6) { const q = along(me, fist(me), gripAngle(me), rand(0, reachOf(own))); bit(s, q.x, q.y, 0, -rand(4, 10), 280, 0.5, fire.slice(0, 3)); }
      });
      me.rot = 0;
      slam(me, me.x, me.y, 1, true);
      // It rises, slowly, as the storm gathers around it.
      me.moving = true;
      await animate(1800, g, t => {
        me.jump = high * easeInOut(t);
        sky.k = lerp(0.2, 1, t);
        p.tail = 0.6 + 0.6 * t + Math.sin(t * 9) * 0.15;
        me.tint = glow(fire[1], 0.25 + 0.12 * Math.sin(t * 14));
        if (Math.random() < 0.5) bit(s, me.x + rand(-6, 6) * s, me.y - me.jump + rand(-2, 2) * s, rand(-2, 2), rand(6, 14), 400, 0.55, fire.slice(0, 3), { fade: 0.9 });
      });
      // Its war god form rises out of the clouds behind it: a giant of fire in its image.
      const big = Math.max(2, s * GIANT), giant = makeCompanion(me.design, big), feet = me.y - me.jump + 14 * s;
      Object.assign(giant, { look: me.look, view: 'side', face: dir, alpha: 0, x: me.x - dir * 12 * s, y: feet + 30 * s });
      giant.shape = { ...giant.shapes.side };
      giant.pose.grip = weapon;
      holdAt(giant, RAISED, UP);
      giant.tint = glow(fire[1], 0.45);
      sky.giant = giant;
      const hover = () => {
        const now = clockNow(), b = giant.bbox;
        me.jump = high + Math.sin(now / 300) * 0.8 * s;
        if (giant.alpha <= 0.5) return;
        giant.alpha = 0.74 + Math.sin(now / 70) * 0.06;              // it flickers like fire, flames licking off it
        if (b) for (let k = 0; k < 2; k++) bit(s, rand(b.l, b.r), rand(b.t, b.b), rand(-4, 4), -rand(10, 22), 410, 1, fire.slice(0, 4), { fade: 0.8 });
      };
      await animate(700, g, t => { hover(); giant.alpha = 0.5 * easeOut(t); giant.y = feet + 30 * s * (1 - easeOut(t)); });
      giant.alpha = 0.74;
      // It draws its spear down and hurls it straight up into the storm, Ares' arm going up with it.
      const both = (out, angle) => { hover(); holdAt(giant, out, angle); holdAt(me, out, angle); };
      await animate(320, g, t => { const k = easeOut(t); both(lerp(RAISED, 1.1, k), lerp(UP, 0, k)); });
      await animate(110, g, t => both(lerp(1.1, 2.9, t * t), 0));
      const { x, y } = fist(giant), size = measure(me, many), { u, rows, half, sunk } = size, wide = many ? 17 : 30;
      Object.assign(thrown, { x, y, drawFront: now => drawTurned(burningSpear(own, fire, now), thrown.x, thrown.y, big, 0, null, now) });
      props.add(thrown);
      giant.pose.grip = EMPTY;
      const made = { spear: kept(greatSpear(me, fire, size), u), slabs: [0.17, 0.12, 0.075].map(k => kept(slab(Math.max(4, Math.round(rows * k * (many ? 0.75 : 1))), fire), u)),
        gate: bank(Array.from({ length: 13 }, (_, i) => [lerp(-wide, wide, i / 12) + rand(-1, 1), -4 * Math.abs(i / 6 - 1) + rand(-1, 1), rand(5, 7.5)]), fire, c => 2 + Math.round(5 * bell(c / 6))) };
      for (const foe of foes) blows.push(greatBlow(me, foe, fire, size, made, env.W / u / (many ? 4 : 1.6)));
      // It is gone. For a breath nothing happens but that the clouds tear open over each foe, a light falls on it, and a point comes out.
      const ceiling = me.y - high - 46 * s;
      await animate(HUSH, g, t => {
        const ms = t * HUSH, was = thrown.y;
        hover();
        thrown.y = y - (y + 20 * big) * (ms / 260) ** 1.4;
        if (ms < 260) for (let k = 0; k < 4; k++) bit(s, x + rand(-1, 1) * big, thrown.y + rand(0, 14) * big, rand(-5, 5), rand(0, 12), 370, 1.2, fire, { fade: 0.9 });
        else props.delete(thrown);
        if (was > ceiling && thrown.y <= ceiling) fx.burst(x, Math.max(8 * s, ceiling), s, [...ASH, ...fire.slice(0, 3)], 26, 34, 10, 620);   // through the clouds
        for (const blow of blows) {
          blow.k = easeInOut(clamp((ms - 220) / 500, 0, 1)); blow.peek = easeOut(clamp((ms - 740) / 330, 0, 1));
          if (Math.random() < blow.k * (many ? 0.25 : 0.7)) bit(s, blow.x + rand(-1, 1) * half * u, blow.floor - rand(0, 30) * s, 0, -rand(18, 46), 600, 0.65, fire.slice(0, 3), { fade: 0.9 });
        }
      });
      // Down they come, one right after the other, as he brings his arm down on them, and the giant its fist.
      const apart = Math.min(APART, 1100 / foes.length), all = FALL + apart * (foes.length - 1) + 20;
      if (foes.length) await animate(all, g, t => {
        const ms = t * all, foe = foes[Math.min(foes.length - 1, Math.floor(ms / apart))], swing = Math.min(1, ms / FALL) ** 2, hand = fist(me);
        hover();
        dir = dirTo(foe);
        if (dir !== me.face) setShape(me, 'side', 'side', dir);
        giant.face = dir;
        const at = clamp(Math.atan2((foe.x - hand.x) * dir, hand.y - foe.y + height(foe) / 2), 0.2, Math.PI - 0.2);
        holdAt(giant, lerp(2.9, 0.7, swing), 0);
        holdAt(me, lerp(2.9, clamp(Math.PI - at, 0.4, 2), swing), lerp(0, at, swing));
        blows.forEach((blow, i) => {
          blow.fall = clamp((ms - i * apart) / FALL, 0, 1);
          if (blow.fall && !blow.struck && blow.passed()) { blow.struck = true; strike(foes[i]); }
          if (blow.fall < 1 || blow.landed !== null) return;
          blow.land();
          if (clockNow() - sky.flash > 450) sky.flash = clockNow();
        });
      });
      // There they stand, trembling, in their fire.
      await animate(STAND, g, () => { hover(); for (const blow of blows) blow.smolder(many ? 0.4 : 1); });
      // They burn away to embers from the end down, the storm clears and the giant fades; it floats back down, and the ground closes.
      const shown = giant.alpha, up = me.jump, n = made.spear.px.length, goes = made.spear.px.map(([c, r], i) => [c, r, 0.8 * (1 - i / n) + 0.2 * hash(c, r, 2)]).sort((a, b) => a[2] - b[2]);
      let gone = 0;
      await animate(CLEAR, g, t => {
        const ms = t * CLEAR, clear = Math.max(0, 1 - ms / 750), down = easeInOut(clamp((ms - 350) / (CLEAR - 350), 0, 1));
        for (; gone < n && goes[gone][2] <= ms / 850; gone++) {
          const [c, r] = goes[gone];
          made.spear.wipe(c, r);
          if (-r > sunk && gone % (many ? 40 : 9) === 0) for (const blow of blows) { const q = blow.at((-r - sunk) * u); bit(s, q.x + c * u, q.y, rand(-6, 6), -rand(4, 22), 600, 1.2, fire.slice(0, 4)); }
        }
        for (const blow of blows) { blow.k = clear; blow.sink = clamp((ms - 850) / 600, 0, 1); }
        sky.k = clear; giant.alpha = shown * clear;
        me.tint = clear ? glow(fire[1], 0.25 * clear) : null;
        me.jump = up * (1 - down);
        holdAt(me, lerp(p.armR, 0.7, 0.08), lerp(gripAngle(me) * me.face, Math.PI / 2, 0.08));
        p.tail = lerp(1.2, 0.4, down);
      });
      me.tint = null; me.jump = 0;
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      Object.assign(p, { legs: 'spread', tail: 0.3 });
      slam(me, me.x, me.y, 0.8);
      await wait(450, g);
      // Up, the spear back as it carries it.
      Object.assign(p, { legs: 'stand', tail: 0 });
      setShape(me, 'side', 'side', dir);
      await animate(260, g, t => holdAt(me, lerp(0.7, 0, t), lerp(Math.PI / 2, a0, t)));
    } finally {
      for (const thing of [sky, thrown, ...blows]) props.delete(thing);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', tail: 0, eyes: 'center' });
      Object.assign(me, { tint: null, rot: 0, jump: 0, moving: false });
    }
    setShape(me, 'normal', 'front');
    pulse(me, 'stretch');
    await wait(200, g);
  },
};
