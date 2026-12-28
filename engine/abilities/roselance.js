// Ares takes the blow on his shield. Aphrodite gives his spear a pair of wings.
import { animate, clamp, easeInOut, easeOut, env, isCurrent, lerp } from '../core.js';
import { pointOf, setShape, pulse } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { fireOf, letterColor } from './fire.js';
import { heartPx, loveOf, petalsOf } from './hearts.js';
import { footing } from './footing.js';
import { along, drawTurned, EMPTY, fist, gripAngle, holdAt, itemPx, reachOf } from './weapons.js';

const BLOCK = 620, KISS = 1630, LIGHT = 2180, THROW = 2890, HIT = 4600, END = 5250;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const slide = (t, a, b) => easeInOut(part(t, a, b));
const wave = (t, a, b) => t > a && t < b ? Math.sin(Math.PI * part(t, a, b)) : 0;
const box = (color, x, y, w, h) => {
  env.ctx.fillStyle = color;
  env.ctx.fillRect(x, y, w, h);
};

function star(c, x, y, r) {
  box(c, x - r, y - r / 5, 2 * r, .4 * r);
  box(c, x - r / 5, y - r, .4 * r, 2 * r);
}

function colors(a, p) {
  const [lemon, gold, amber, flame, coal] = fireOf(a);
  const [white, pink, rose, deep] = loveOf(p);
  const [, petal, shade] = petalsOf(p);
  const night = blendHex(letterColor(a, 'K'), shade, .24);
  const sky = Array.from({ length: 24 }, (_, i) => blendHex(night, deep, (i / 24) ** 2 * .7));
  return { lemon, gold, amber, flame, coal, white, pink, rose, deep, petal, shade,
    sky, heart: heartPx(3, [white, rose, deep]) };
}

// Local x runs along the shaft towards its point. Each pinion turns at the
// leading edge, the long outer primaries trailing the shorter ones on the beat.
function wing(c, side, t, open) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(-23, 0);
  ctx.scale(1, side);
  const beat = t * .009;
  ctx.rotate(.16 + .28 * Math.cos(beat) + (1 - open) * .97);
  ctx.scale(open, open);
  for (let i = 0; i < 10; i++) {
    const n = 12 + i * 1.42;
    ctx.save();
    ctx.translate(-2 + i * .55, 1 + i * 1.6);
    ctx.rotate(-.08 - .091 * i + .09 * Math.sin(beat - i * .21));
    box(c.deep, -n + 2, -2, n, 5);
    box(c.rose, -n, -1.5, n, 3.8);
    box(c.pink, -n, -2, n, 3.4);
    box(c.white, -n + 1, -1.9, n, 2.3);
    box(c.white, -n - 1, -1, 3, 1.8);
    box(c.lemon, -n + 4, -.6, n - 5, .65);
    box(c.gold, -n + 2, -.8, 1.2, 2.3);
    ctx.restore();
  }
  for (let i = 0; i < 10; i++) {
    const x = 1 + 4 * Math.sin(i * .33), y = 2 * i;
    box(c.deep, x - 10, y, 11, 2);
    box(c.gold, x - 9, y, 11, 2);
    box(c.lemon, x - 7, y, 8, 2);
    box(c.white, x - 5, y, 6, 1.5);
    box(c.petal, x - 2, y, 3, 2);
    box(c.gold, x, y, 2, 2);
  }
  ctx.restore();
}

function lance(c, q, t) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.scale(q.dir * q.u, q.u);
  ctx.rotate(q.angle);
  const open = slide(t, THROW + 80, THROW + 520) * (1 - .87 * slide(t, HIT - 510, HIT));
  // Two twisting streams of fire, one from each of them.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 53; i++) {
      const x = -20 - i * 1.75, k = 1 - i / 53;
      const y = side * (4 + 8 * Math.sin(i / 6 - t / 90)) * (1 - k * .65);
      box(side > 0 ? c.flame : c.deep, x, y - k * 3, 2, k * 7);
      box(side > 0 ? c.gold : c.pink, x, y - k * 3, 2, k * 4);
      if (i % 7 === 0) star(c.lemon, x, y + side * 4, k * 2);
    }
    if (open > 0) wing(c, side, t, open);
  }
  box(c.coal, -62, -1.7, 48, 3.4);
  box(c.gold, -62, -1.5, 48, 2.2);
  box(c.lemon, -62, -1.5, 48, 1);
  for (let i = 0; i < 6; i++) box(c.amber, -60 + i * 6, -2, 2, 4);
  // Facets of the blade and the little heart set in its socket.
  for (let i = 0; i < 21; i++) {
    const h = Math.min(1 + Math.floor(i * .45), 1 + (21 - i) * 1.4);
    box(c.coal, -i - 1, -h, 1.1, 2 * h);
    box(c.gold, -i - 1, -h, 1.1, h * 1.7);
    box(c.rose, -i - 1, 1 - h, 1.1, h - 1);
    box(c.deep, -i - 1, 0, 1.1, h * .53);
    box(c.white, -i - 1, -.85, 1.1, 1.35);
  }
  ctx.translate(-23, 0);
  ctx.rotate(-q.angle);
  box(c.amber, -4, -4, 8, 8);
  box(c.lemon, -4, -5, 8, 8);
  blit(c.heart, 0, 0, 1, t, null);
  ctx.restore();
}

// A shower with the center clear so even a one-pixel opponent stays visible.
function spray(c, x, y, r, k, petals) {
  if (k <= 0 || k >= 1) return;
  const { ctx } = env;
  ctx.save();
  ctx.globalAlpha *= 1 - k ** 3;
  const n = petals ? 36 : 14;
  for (let i = 0; i < n; i++) {
    const a = .1 + 2.94 * i / n, d = r * easeOut(k) * (.76 + .23 * Math.cos(11 * i));
    const s = r * (petals ? .016 : .034);
    ctx.save();
    ctx.translate(x + Math.cos(a) * d, y - Math.sin(a) * d + r * k * k * .52);
    ctx.rotate(a + k * 6);
    if (petals && i % 3) {
      box(c.shade, -s, -s, 2 * s, 2.5 * s);
      box(c.petal, -s, -s, 2.6 * s, 1.8 * s);
      box(c.pink, 0, -s, s, s);
    } else star(i % 2 ? c.white : c.gold, 0, 0, s * 2);
    ctx.restore();
  }
  ctx.restore();
}

const chest = o => ({ x: o.x, y: o.y - o.jump - (o.shape.bh / 2 + o.shape.leg) * o.s });

async function play(g, gF, targets, strike) {
  const p = g.me, a = gF.me, foe = targets[0], dir = Math.sign(foe.x - p.x) || 1;
  const s = a.s, c = colors(a, p), shield = itemPx(a, 'aspis'), reach = reachOf(itemPx(a, 'spear'));
  const him = footing(a), her = footing(p), gap = (p.x - a.x) * dir;
  const front = Math.max(0, gap), back = Math.min(0, gap);
  const space = Math.min(26 * s, Math.abs(gap));
  const hits = [];
  const foeRun = foe.gen;
  let start, landed = false, shook = false;
  function motion(t) {
    const leap = slide(t, 60, BLOCK - 50), push = wave(t, BLOCK, 1050);
    him.by(dir * (front * leap - push * 2 * s));
    her.by(dir * ((back - space) * slide(t, 120, 790) + (space - 17 * s) * slide(t, 3610, 4760)));
    a.jump = Math.min(24 * s, Math.max(0, a.y - 20 * s)) * wave(t, 60, BLOCK - 50)
      + s * (5 * wave(t, THROW - 130, THROW + 390) + 3 * wave(t, 4760, 5130));
    p.jump = p.s * (2 * wave(t, 120, 790) + 4 * wave(t, 1120, 2360) + 2 * wave(t, 3680, 4820));
    const turn = t >= 940 && t < LIGHT + 120 || t > 4320;
    setShape(a, 'side', 'side', turn ? -dir : dir);
    setShape(p, 'side', 'side', dir);
    a.pose.variant = t < 910 ? 'noshield' : null;
    a.pose.grip = t >= THROW ? EMPTY : 'spear';
    p.pose.grip = EMPTY;
    a.rot = dir * (.19 * wave(t, 40, BLOCK) - .23 * push - .28 * wave(t, 2290, 2840)
      + .33 * wave(t, 2830, 3350) - .2 * wave(t, 4760, 5100));
    p.rot = dir * (-.22 * wave(t, 270, 940) + .18 * wave(t, 1420, 2100) + .16 * wave(t, 4220, 4900));
    const wind = slide(t, 2220, 2790), cast = slide(t, 2790, 2970);
    holdAt(a, .4 + 1.1 * slide(t, 940, 1370) + 2 * wind - 2.3 * cast - 1.2 * slide(t, 3220, 4020),
      .18 + .44 * slide(t, 970, 1490) - .43 * wind + .28 * cast);
    p.pose.armR = 2.45 * slide(t, 960, 1460) - .94 * slide(t, KISS, 1920)
      + 1.13 * wave(t, 2290, 3890) - 1.5 * slide(t, 4620, 5100);
    p.pose.eyes = t > 1330 && t < 1810 || t > 4700 ? 'closed' : t > 2300 && t < 4140 ? 'up' : 'center';
    a.pose.eyes = t > 3000 && t < 4320 ? 'up' : t > 4770 ? 'wide' : 'center';
    if (!start && t >= THROW) start = along(a, fist(a), gripAngle(a), reach);
    if (!landed && t >= HIT) {
      landed = true;
      for (const o of targets) if (strike(o)) {
        hits.push({ o, gen: o.gen, ...chest(o) });
        if (o === foe && o.gen === foeRun) {
          strike.claim?.(foe);
          shook = true;
          pulse(foe, 'squash');
          foe.pose.eyes = 'closed';
        }
      }
    }
    if (shook && foe.gen === foeRun && !foe.held) {
      foe.rot = dir * .51 * wave(t, HIT, END);
      foe.jump = Math.min(7 * foe.s, .14 * foe.y) * wave(t, HIT, END);
    }
  }

  function flight(t) {
    const k = part(t, THROW, HIT), end = chest(foe);
    // Bank around the heart. Even on a very short throw the
    // feathers have room to open before the nose swings down past them.
    const big = Math.min(env.W / 144, a.y / 99);
    const u = lerp(s * .23, big, slide(k, 0, .39)) * (1 - .28 * slide(k, .8, 1));
    const bank = Math.sin(Math.PI * k) ** 2;
    const mid = clamp((start.x + end.x) / 2, 54 * big, env.W - 54 * big);
    const dive = Math.atan2(.5 * a.y, (end.x - mid) * dir);
    const angle = lerp(-1.32, dive, slide(k, .15, .95));
    const x = lerp(lerp(start.x, end.x, k), mid + dir * (k - .5) * 28 * big, bank);
    const y = lerp(start.y, end.y, k) - (start.y + end.y - .86 * a.y) * 2 * k * (1 - k);
    return { x: x + dir * bank * 23 * u * Math.cos(angle), y: y + bank * 23 * u * Math.sin(angle), angle, dir, u };
  }

  const scene = { owner: p, kind: 'roselance', aboveFloor: true, t: 0,
    draw() {
      if (!isCurrent(g) || !isCurrent(gF)) return;
      const { t } = scene, dusk = slide(t, KISS, THROW) - slide(t, HIT, END);
      if (!dusk) return;
      const { ctx, W } = env;
      ctx.save();
      const step = a.y / c.sky.length;
      c.sky.forEach((color, i) => {
        ctx.globalAlpha = dusk * (.64 - .44 * i / c.sky.length);
        const top = Math.round(step * i);
        box(color, 0, top, W, Math.round(step * (i + 1)) - top);
      });
      for (let i = 1; i < 60; i++) {
        ctx.globalAlpha = dusk * (.5 + .45 * Math.sin(i * 3 + t / 150));
        star(i % 3 ? c.pink : c.gold, W * ((i * .618) % 1), a.y * ((i * .423 - t / 8600 + 1) % 1), s * (i % 5 ? .47 : 1.4));
      }
      ctx.restore();
      if (start && t < HIT) {
        for (let i = 1; i < 25; i++) {
          const then = t - i * 28;
          if (then < THROW) break;
          const q = flight(then);
          star(i % 2 ? c.gold : c.white, q.x + s * 4 * Math.sin(i * 5), q.y, s * (1 - i / 25));
        }
      }
    },
    drawFront(now) {
      if (!isCurrent(g) || !isCurrent(gF)) return;
      const { t } = scene;
      if (t < 910) {
        const at = pointOf(a, a.design.body.side.shield), lift = wave(t, 200, 910);
        const x = at.x + dir * 10 * s * lift, y = at.y - 3 * s * lift;
        drawTurned(shield, x, y, s * (1 + lift), -.19 * dir * lift, a.look, now);
        if (t > 330 && t < BLOCK) {
          const q = chest(foe), k = part(t, 330, BLOCK);
          for (let i = 0; i < 8; i++) {
            const u = Math.max(0, k - i * .035);
            const r = (2.1 - i * .2) * s;
            box(i < 2 ? c.lemon : c.amber, lerp(q.x, x, u) - r, lerp(q.y, y, u) - r, r * 2, r * 2);
          }
        }
        spray(c, x, y, s * 19, part(t, BLOCK, 910), false);
      }
      if (t >= 1420 && t < THROW) {
        const tip = along(a, fist(a), gripAngle(a), reach);
        const k = slide(t, KISS, LIGHT), from = fist(p);
        const x = lerp(from.x, tip.x, k), y = lerp(from.y, tip.y, k) - Math.sin(k * Math.PI) * 7 * s;
        const u = s * (.55 + .3 * k + .25 * wave(t, LIGHT, 2470) - .42 * slide(t, 2510, THROW));
        blit(c.heart, x, y, u, now, null);
        spray(c, x, y, 14 * s, part(t, LIGHT, THROW), false);
      }
      if (start && t < HIT) lance(c, flight(t), t);
      for (const h of hits) if (h.gen === h.o.gen && !h.o.held) {
        spray(c, h.x, h.y, h.o === foe ? Math.min(env.W * .32, a.y * .66) : 14 * s, part(t, HIT, END), true);
      }
      // Her second kiss is for the man under the helmet.
      if (t > 4500) {
        const k = slide(t, 4500, 4820), from = fist(p);
        const x = lerp(from.x, a.x, k), y = lerp(from.y, a.y - a.jump - 20 * s, k) - 7 * s * Math.sin(k * Math.PI);
        blit(c.heart, x, y, s * (.65 + .48 * wave(t, 4680, 5150)), now, null);
      }
    },
  };
  props.add(scene);
  try {
    await animate(END, g, k => motion(scene.t = k * END));
  } finally {
    props.delete(scene);
  }
}

export default { together: { stand: 'beside', play } };
