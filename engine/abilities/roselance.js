// Ares leaps over the opponent and takes the blow meant for Aphrodite on his
// shield. She gives his spear a pair of wings.
import { animate, clamp, easeInOut, easeOut, env, isCurrent, lerp } from '../core.js';
import { baseOf, cast, pointOf, setShape, pulse, spanOf } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { fireOf, letterColor } from './fire.js';
import { heartPx, loveOf, petalsOf } from './hearts.js';
import { footing } from './footing.js';
import { along, carryAngle, drawTurned, EMPTY, fist, gripAngle, holdAt, itemPx, reachOf } from './weapons.js';

const FIRE = 330, BLOCK = 620, KISS = 1630, LIGHT = 2180, THROW = 2890, HIT = 4600, LAND = 5180, CATCH = 5270, END = 5600;
// How far she stands behind him, in his pixels: under his guard, for the kiss, and at the end.
const GUARD = 26, CLOSE = 20, APART = 38;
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

// The opponent's shot at her, in its own colors: from q, where that left it, to
// `end`, where his shield comes down. Two halves fly back off the bronze at x, y.
function deflect(c, foe, q, end, x, y, dir, s, t, now) {
  if (!q) return;
  const at = part(t, FIRE, BLOCK);
  const [dark, main, light] = ['@~main', '@main', '@+main'].map(tag => foe.look.color(tag, 0, 0, now));
  if (t < BLOCK) {
    const flash = 1 - part(t, FIRE, FIRE + 130);
    if (flash) star(light, q.x, q.y, 7 * s * flash);
    for (let i = 10; i >= 0; i--) {
      const u = Math.max(0, at - i * .032), r = (2.4 - i * .21) * s;
      const px = lerp(q.x, end.x, u), py = lerp(q.y, end.y, u) - s * 3 * Math.sin(u * Math.PI);
      box(dark, px - r, py - r, 2 * r, 2 * r);
      box(i ? main : light, px - r, py - r, 2 * r, 1.4 * r);
      if (!i) star(c.white, px, py, 3.4 * s);
    }
    return;
  }
  const k = part(t, BLOCK, 910);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const u = Math.max(0, k - i * .026), r = s * (1 - k) * (1.9 - .26 * i);
      const px = x + dir * s * 15 * u, py = y + s * (side * 27 * u + 8 * u * u);
      box(i ? main : light, px - r, py - r, 2 * r, 2 * r);
    }
  }
  spray(c, x, y, s * 19, k, false);
}

function colors(a, p) {
  const [lemon, gold, amber, flame, coal] = fireOf(a);
  const [white, pink, rose, deep] = loveOf(p);
  const [, petal, shade] = petalsOf(p);
  const night = blendHex(letterColor(a, 'K'), shade, .24);
  const sky = Array.from({ length: 24 }, (_, i) => blendHex(night, deep, (i / 24) ** 2 * .7));
  return { lemon, gold, amber, flame, coal, white, pink, rose, deep, petal, shade,
    sky, heart: heartPx(3, [white, rose, deep]), setting: heartPx(3, [lemon, gold, coal]) };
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

// The ribbons stay wound around the shaft up to its butt. The free ends
// follow the turn a little late, behind the two who sent them up.
function ribbons(c, q, t) {
  const { ctx } = env;
  ctx.save();
  ctx.translate(q.x, q.y);
  ctx.scale(q.dir * q.u, q.u);
  ctx.rotate(q.angle);
  const curl = .89 * slide(t, THROW + 490, THROW + 1090);
  const length = .45 + .55 * slide(t, THROW, THROW + 600);
  for (const side of [-1, 1]) {
    let x = -20, h = 0;
    for (let i = 0; i < 60; i++) {
      const k = 1 - i / 60, turn = curl * slide(i, 20, 58);
      x -= 1.48 * length * Math.cos(turn);
      h += 1.48 * length * Math.sin(turn);
      const y = h + side * (3 + 7 * Math.sin(i / 6 - t / 90)) * (1 - k * .65);
      box(side > 0 ? c.flame : c.deep, x, y - k * 3, 1.8, k * 7);
      box(side > 0 ? c.gold : c.pink, x, y - k * 3, 1.8, k * 4);
      if (i % 7 === 0) star(c.lemon, x, y + side * 4, k * 2);
    }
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
  if (open > 0) for (const side of [-1, 1]) wing(c, side, t, open);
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
  ctx.scale(1.2, 1.2);
  blit(c.setting, 0, .8, 1.27, t, null);
  blit(c.heart, 0, 0, 1, t, null);
  star(c.white, -2, -2, 1 + .65 * Math.cos(t / 65));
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

const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;
const chest = o => ({ x: o.x, y: o.y - o.jump - (o.shape.bh / 2 + o.shape.leg) * o.s });

// Keep the anchor moving along the ledge, but put the feet themselves up in
// the air. A click or a new run can then take over at their visible height.
function lift(me, height) {
  me.jump = me.bob = 0;
  me.moving = height > 0;
  const q = me.anchor && baseOf(me.anchor).geom();
  if (q) me.y = q.y - height;
}

function tumble(foe, dir) {
  const spot = footing(foe), ledge = baseOf(foe.anchor);
  return t => {
    const q = ledge.geom();
    if (!q) return;
    const roll = part(t, HIT, LAND), bounce = part(t, LAND, END);
    const edge = dir > 0 ? Math.min(env.W, q.x2) : Math.max(0, q.x1);
    const room = Math.max(0, dir * (edge - spot.at().x) - wide(foe));
    spot.by(dir * Math.min(room, foe.s * (17 * roll + 4 * easeOut(bounce))));
    const up = Math.min(16 * foe.s, Math.max(0, q.y - (foe.shape.bh + foe.shape.leg + 2) * foe.s));
    lift(foe, up * (4 * roll * (1 - roll) + .65 * bounce * (1 - bounce)));
    foe.rotAround = 'center';
    foe.rot = roll < 1 ? dir * Math.PI * 2 * roll : 0;
  };
}

// How far somebody can go that way: to the edge, or to whoever stands there.
function roomFor(me, way, among) {
  const { x1, x2 } = baseOf(me.anchor).geom();
  const others = cast.filter(o => !among.includes(o) && o.alpha >= .5 && Math.abs(o.y - me.y) < 16 * me.s && (o.x - me.x) * way > 0);
  return Math.max(0, Math.min(way > 0 ? Math.min(env.W, x2) - me.x : me.x - Math.max(0, x1),
    ...others.map(o => Math.abs(o.x - me.x) - wide(o) - 2 * me.s)) - wide(me));
}

async function play(g, gF, targets, strike) {
  const p = g.me, a = gF.me, foe = targets[0], dir = Math.sign(foe.x - p.x) || 1;
  const s = a.s, c = colors(a, p), shield = itemPx(a, 'aspis'), reach = reachOf(itemPx(a, 'spear'));
  const him = footing(a), her = footing(p);
  // Seen from her towards the opponent: he comes from beyond it or from behind
  // her, or stands in front of her already. She makes room for him.
  const from = (a.x - p.x) * dir, far = (foe.x - p.x) * dir, stands = from > 0 && from < far;
  const back = roomFor(p, -dir, [p, a, foe]), hers = Math.max(-back, (stands ? from : 0) - GUARD * s);
  const goes = stands ? 0 : hers + GUARD * s - from, high = from > far ? 1.2 * (foe.y - foe.bbox.t) + 3 * s : 24 * s;
  // Where that brings him too close to the opponent it backs away first.
  const yields = clamp(from + goes + wide(a) + wide(foe) + 16 * s - far, 0, roomFor(foe, dir, [p, a, foe]));
  // After the kiss she walks off as far as there's room. The rest is a step of his.
  const off = clamp(back + hers + (GUARD - CLOSE) * s, 0, (APART - CLOSE) * s), rest = (APART - CLOSE) * s - off;
  const lunges = clamp(far + yields - wide(p) - wide(foe), 0, 6 * s);
  const hits = [];
  const foeRun = foe.gen, there = () => foe.gen === foeRun && !foe.held;
  let start, its, landed = false, fall, shot, stuck;

  // It aims, lunges at her as the shot leaves it, and flinches when that comes
  // back. As the sky darkens its arms go up.
  function aims(t) {
    const lunge = slide(t, 190, FIRE) - slide(t, 400, 610), awe = t > KISS;
    its.by(dir * (yields * slide(t, 40, 260) + 3 * s * wave(t, 0, 270) - lunges * lunge));
    lift(foe, foe.s * 3 * wave(t, 190, 520));
    setShape(foe, awe ? 'normal' : 'side', awe ? 'front' : 'side', -dir);
    foe.rotAround = 'feet';
    foe.rot = dir * (awe ? .05 + (Math.floor(t / 45) % 2 ? .02 : -.02) : .14 * wave(t, 0, 270) - .24 * lunge + .12 * wave(t, BLOCK, 1050));
    const arm = awe ? 'up' : t > 190 && t < 520 ? 'forward' : 'side';
    Object.assign(foe.pose, { eyes: t < BLOCK ? 'center' : 'wide', armL: arm, armR: arm });
    if (!shot && t >= FIRE) { const q = chest(foe); shot = { x: q.x - dir * foe.shape.bw / 2 * foe.s, y: q.y }; }
  }

  function motion(t) {
    const leap = slide(t, 60, BLOCK - 50), push = wave(t, BLOCK, 1050), walk = slide(t, 5040, END);
    him.by(dir * (goes * leap - push * 2 * s + rest * walk));
    her.by(dir * (hers * slide(t, 120, 790) + (GUARD - CLOSE) * s * slide(t, 3610, 4760) - off * walk));
    lift(a, Math.min(high, Math.max(0, a.y - 20 * s)) * wave(t, 60, BLOCK - 50)
      + s * (5 * wave(t, THROW - 130, THROW + 390) + 3 * wave(t, 4900, 5300)));
    lift(p, p.s * (2 * wave(t, 120, 790) + 4 * wave(t, 1120, 2360) + 2 * wave(t, 3680, 4820)));
    // (He turns round in the air above the opponent.)
    const turn = from > far && t < 300 || t >= 940 && t < LIGHT + 120 || t > HIT;
    setShape(a, 'side', 'side', turn ? -dir : dir);
    setShape(p, 'side', 'side', off && walk && walk < .65 ? -dir : dir);      // (and turns round to him)
    const legs = far => ({ legs: far && walk && walk < 1 ? 'walk' : 'stand', stride: walk * 3 * Math.PI });
    Object.assign(p.pose, legs(off));
    Object.assign(a.pose, legs(rest));
    a.pose.variant = t < 910 ? 'noshield' : null;
    a.pose.grip = t >= THROW && t < CATCH ? EMPTY : 'spear';
    p.pose.grip = EMPTY;
    a.rot = dir * ((from > far ? -.19 : .19) * wave(t, 40, BLOCK) - .23 * push - .28 * wave(t, 2290, 2840)
      + .33 * wave(t, 2830, 3350) - .24 * wave(t, 4900, 5270));
    p.rot = dir * (-.22 * wave(t, 270, 940) + .18 * wave(t, 1420, 2100) + .16 * wave(t, 4220, 4900));
    // At the end he puts up his hand for the spear, his eyes on her.
    const wind = slide(t, 2220, 2790), flung = slide(t, 2790, 2970);
    const catches = slide(t, 4960, CATCH - 60) - slide(t, CATCH + 30, END);
    holdAt(a, .4 + 1.1 * slide(t, 940, 1370) + 2 * wind - 2.3 * flung - 1.2 * slide(t, 3220, 4020) + 2.1 * catches,
      lerp(.18 + .44 * slide(t, 970, 1490) - .43 * wind + .28 * flung, carryAngle(a), slide(t, CATCH, END)));
    p.pose.armR = 2.45 * slide(t, 960, 1460) - .94 * slide(t, KISS, 1920)
      + 1.13 * wave(t, 2290, 3890) + .94 * wave(t, 4320, 4930) - 1.5 * slide(t, 4950, 5310);
    p.pose.eyes = t > 1330 && t < 1810 || t > 4640 && t < 5060 ? 'closed' : t > 2300 && t < 4140 ? 'up' : 'center';
    a.pose.eyes = t > 3000 && t < 4320 ? 'up' : t > 4920 ? 'wide' : 'center';
    if (!start && t >= THROW) start = along(a, fist(a), gripAngle(a), reach);
    if (!its && there()) {
      strike.claim?.(foe);
      its = footing(foe);       // (up to here it was trembling back a little by itself)
    }
    if (t < HIT && its && there()) aims(t);
    if (!landed && t >= HIT) {
      landed = true;
      stuck = chest(foe);
      for (const o of targets) if (strike(o)) {
        hits.push({ o, gen: o.gen, ...chest(o) });
        if (o === foe && there() && foe.anchor) {
          fall = tumble(foe, dir);
          pulse(foe, 'squash');
          foe.pose.eyes = 'closed';
        }
      }
    }
    if (fall && there()) fall(t);
  }

  // Out of the petals his spear comes back over his head, end over end.
  function returns(t) {
    const k = slide(t, HIT + 60, CATCH), end = gripAngle(a), mid = reach / 2;
    const q = along(a, fist(a), end, mid), angle = lerp(dir * 2.6, end - dir * 2 * Math.PI, k);
    const x = lerp(stuck.x, q.x, k), y = lerp(stuck.y, q.y, k) - Math.sin(Math.PI * k) * Math.min(30 * s, him.at().y * .4);
    return { ...along(a, { x, y }, angle, -mid), angle };
  }

  function flight(t) {
    const k = part(t, THROW, HIT), end = chest(foe);
    // Bank around the heart. Even on a very short throw the
    // feathers have room to open before the nose swings down past them.
    const ground = him.at().y, big = Math.min(env.W / 144, ground / 99);
    const u = lerp(s * .23, big, slide(k, 0, .39)) * (1 - .28 * slide(k, .8, 1));
    const bank = Math.sin(Math.PI * k) ** 2;
    // On a short throw the point would pass the target during the
    // turn and have to come back. Give that much room to the tail.
    const gap = Math.abs(end.x - start.x);
    const mid = clamp((start.x + end.x) / 2, 54 * big, env.W - 54 * big);
    const dive = Math.atan2(.5 * ground, (end.x - mid) * dir);
    const angle = lerp(-1.32, dive, slide(k, .15, .95));
    const lead = Math.min(23 * u, .16 * gap);
    const x = lerp(lerp(start.x, end.x, k), mid + dir * ((k - .5) * gap * .78 + lead * Math.cos(angle)), bank);
    const y = lerp(start.y, end.y, k) - (start.y + end.y - .86 * ground) * 2 * k * (1 - k);
    return { x, y: y + bank * 23 * u * Math.sin(angle), angle, dir, u };
  }

  const scene = { owner: p, kind: 'roselance', aboveFloor: true, t: 0,
    draw() {
      if (!isCurrent(g) || !isCurrent(gF)) return;
      const { t } = scene, dusk = slide(t, KISS, THROW) - slide(t, HIT, END);
      if (!dusk) return;
      const { ctx, W } = env;
      ctx.save();
      const ground = him.at().y, step = ground / c.sky.length;
      c.sky.forEach((color, i) => {
        ctx.globalAlpha = dusk * (.33 - .23 * i / c.sky.length);
        const top = Math.round(step * i);
        box(color, 0, top, W, Math.round(step * (i + 1)) - top);
      });
      for (let i = 1; i < 60; i++) {
        const k = .5 + .5 * Math.sin(i * 3 + t / 150);
        ctx.globalAlpha = dusk * (.2 + .75 * k);
        const x = W * ((i * .618) % 1), y = ground * ((i * .423 - t / 8600 + 1) % 1);
        const r = s * (i % 5 ? .57 : 1.7) * (.5 + k);
        star(i % 3 ? c.rose : c.amber, x, y, r);
        if (!(i % 5)) star(c.white, x, y, .65 * r);
      }
      ctx.restore();
      // The loser turns through the shower in front of every petal.
      for (const h of hits) if (h.gen === h.o.gen && !h.o.held) {
        spray(c, h.x, h.y, h.o === foe ? Math.min(W * .32, ground * .66) : 14 * s, part(t, HIT, END), true);
      }
      if (start && t < HIT) {
        ribbons(c, flight(t), t);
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
        const rim = x + dir * 4 * s * lift, { x: x0, y: y0 } = him.at();
        deflect(c, foe, shot, { x: rim + x0 + dir * goes - a.x, y: y + y0 - a.y }, rim, y, dir, s, t, now);
      }
      if (t >= 1420 && t < THROW) {
        const tip = along(a, fist(a), gripAngle(a), reach);
        const k = slide(t, KISS, LIGHT), from = fist(p);
        const x = lerp(from.x, tip.x, k), y = lerp(from.y, tip.y, k) - Math.sin(k * Math.PI) * 7 * s;
        const u = s * (.55 + .3 * k + .25 * wave(t, LIGHT, 2470) - .42 * slide(t, 2510, THROW));
        // The first two feathers unfold on the tip while he winds up.
        const bud = wave(t, LIGHT, THROW);
        if (bud) for (const side of [-1, 1]) {
          for (let i = 0; i < 3; i++) {
            const r = s * (5 - i) * bud, px = x + side * (u * 2 + r * .51), py = y - r + i * s;
            box(c.rose, px - r / 2, py, r, s * 1.8);
            box(c.white, px - r / 2, py, r, s);
          }
        }
        blit(c.heart, x, y, u, now, null);
        spray(c, x, y, 14 * s, part(t, LIGHT, THROW), false);
      }
      if (start && t < HIT) lance(c, flight(t), t);
      if (stuck && t > HIT + 60 && t < CATCH) {
        for (let i = 9; i >= 0; i--) {
          const q = returns(Math.max(HIT + 60, t - i * 22));
          if (i) star(i % 2 ? c.gold : c.amber, q.x, q.y, s * 1.5 * (1 - i / 10));
          else drawTurned(itemPx(a, 'spear'), q.x, q.y, s, q.angle, a.look, now);
        }
      }
      if (t >= CATCH) {
        const q = fist(a);
        star(c.white, q.x, q.y, 6 * s * (1 - part(t, CATCH, CATCH + 200)));
      }
      // Her second kiss is for the man under the helmet.
      if (t > HIT) {
        const k = slide(t, HIT, 4980), from = fist(p);
        const x = lerp(from.x, a.x, k), y = lerp(from.y, a.y - 20 * s, k) - 7 * s * Math.sin(k * Math.PI);
        blit(c.heart, x, y, s * (.62 + .48 * wave(t, 4900, 5300)) * (1 - slide(t, 5260, 5400)), now, null);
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

export default { label: 'The winged spear', together: { stand: 'across', thrown: true, play } };
