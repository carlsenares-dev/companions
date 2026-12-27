// Ares takes the blow on his shield. Aphrodite gives his spear a pair of wings.
import { animate, clamp, easeInOut, easeOut, env, lerp } from '../core.js';
import { pointOf, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { fireOf, letterColor } from './fire.js';
import { heartPx, loveOf, petalsOf } from './hearts.js';
import { footing } from './footing.js';
import { along, drawTurned, EMPTY, fist, gripAngle, holdAt, itemPx, reachOf } from './weapons.js';

const BLOCK = 620, KISS = 1630, LIGHT = 2180, THROW = 2890, HIT = 4600, END = 5250;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const slide = (t, a, b) => easeInOut(part(t, a, b));
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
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
  return { lemon, gold, amber, flame, coal, white, pink, rose, deep, petal, shade,
    dark: letterColor(a, 'K'), heart: heartPx(3, [white, rose, deep]) };
}

// Local x runs along the shaft towards its point. Each pinion turns at the
// leading edge, the long outer primaries trailing the shorter ones on the beat.
function wing(c, side, t, open) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(-23, 0);
  ctx.scale(1, side);
  ctx.rotate(.42 + .37 * Math.cos(t * .011) + (1 - open) * .96);
  ctx.scale(open, open);
  for (let i = 9; i >= 0; i--) {
    const n = 11 + i * 1.65;
    ctx.save();
    ctx.translate(-i * .8, i * 2.45);
    ctx.rotate(.12 + i * .081 + .14 * Math.sin(t * .011 - i * .21));
    box(c.deep, -n + 2, 0, n, 4);
    box(c.pink, -n, 0, n, 3.4);
    box(c.white, -n + 1, -.4, n, 2.5);
    box(c.lemon, -n - 1, .6, 3, 1.5);
    box(c.gold, -n + 3, .2, 1.5, 2.7);
    ctx.restore();
  }
  for (let i = 0; i < 10; i++) {
    const x = -i * .8, y = 2.45 * i;
    box(c.rose, x - 7, y, 9, 3);
    box(c.gold, x - 5, y, 8, 2.7);
    box(c.lemon, x - 2, y, 6, 2.3);
    box(c.white, x + 1, y, 2, 2);
  }
  ctx.restore();
}

function lance(c, q, t) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.scale(q.dir * q.u, q.u);
  ctx.rotate(q.angle);
  const open = slide(t, THROW + 80, THROW + 570) * (1 - .84 * slide(t, HIT - 470, HIT));
  // Two twisting streams of fire, one from each of them.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 53; i++) {
      const x = -20 - i * 1.75, k = 1 - i / 53;
      const y = Math.round(side * (4 + 8 * Math.sin(i / 6 - t / 90)) * (1 - k * .65));
      box(side > 0 ? c.flame : c.deep, x, y - k * 2, 2, k * 5);
      box(side > 0 ? c.gold : c.pink, x, y - k * 2, 2, k * 3);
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
  ctx.rotate(-Math.PI / 2);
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
  let start, landed = false;
  function motion(t) {
    const leap = slide(t, 60, BLOCK - 50), push = wave(t, BLOCK, 1050);
    him.by(dir * (front * leap - push * 2 * s));
    her.by(dir * ((back - space) * slide(t, 120, 790) + (space - 17 * s) * slide(t, 3610, 4760)));
    a.jump = Math.min(24 * s, Math.max(0, a.y - 20 * s)) * wave(t, 60, BLOCK - 50)
      + s * (5 * wave(t, THROW - 130, THROW + 390) + 3 * wave(t, 4760, 5130));
    p.jump = p.s * (2 * wave(t, 120, 790) + 4 * wave(t, 1120, 2360) + 2 * wave(t, 3680, 4820));
    const turn = t >= 940 && t < LIGHT + 120 || t > 4040;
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
    a.pose.eyes = t > 3000 && t < 4040 ? 'up' : t > 4770 ? 'wide' : 'center';
    if (!start && t >= THROW) start = along(a, fist(a), gripAngle(a), reach);
    if (!landed && t >= HIT) {
      landed = true;
      for (const o of targets) if (strike(o)) hits.push({ o, gen: o.gen, ...chest(o) });
    }
  }

  function flight(t) {
    const k = part(t, THROW, HIT), end = chest(foe);
    const high = Math.max(0, Math.min(start.y, end.y) * .84);
    const y = lerp(start.y, end.y, k) - 4 * k * (1 - k) * high;
    const x = lerp(start.x, end.x, k);
    const angle = Math.atan2(end.y - start.y + (8 * k - 4) * high, Math.max(5 * s, dir * (end.x - start.x)));
    const big = Math.min(env.W / 144, a.y / 96);
    return { x, y, angle, dir, u: lerp(s * .26, big, slide(k, 0, .48)) * (1 - .24 * slide(k, .82, 1)) };
  }

  const scene = { owner: p, kind: 'roselance', aboveFloor: true, t: 0,
    draw() {
      const { t } = scene, dusk = slide(t, KISS, THROW) - slide(t, HIT, END);
      if (!dusk) return;
      const { ctx, W } = env;
      ctx.save();
      ctx.globalAlpha *= .36 * dusk;
      box(c.dark, 0, 0, W, a.y);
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
      const { t } = scene;
      if (t < 910) {
        const at = pointOf(a, a.design.body.side.shield), lift = wave(t, 200, 910);
        const x = at.x + dir * 6 * s * lift, y = at.y - 4 * s * lift;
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
        const u = s * (.6 + .6 * k + .25 * wave(t, LIGHT, 2580));
        blit(c.heart, x, y, u, now, null);
        spray(c, x, y, 14 * s, part(t, LIGHT, THROW), false);
      }
      if (start && t < HIT) lance(c, flight(t), t);
      for (const h of hits) if (h.gen === h.o.gen && !h.o.held) {
        spray(c, h.x, h.y, h.o === foe ? Math.min(env.W * .32, a.y * .66) : 14 * s, part(t, HIT, END), true);
      }
      // Her second kiss is for the man under the helmet.
      if (t > 4190) {
        const k = slide(t, 4190, 4770), from = fist(p);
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

export default { together: { stand: 'beside', knockout: true, play } };
