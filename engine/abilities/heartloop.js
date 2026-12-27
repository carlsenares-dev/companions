// The arrow he can't let go of. Its point describes the heart. His hands follow a little
// way behind on the same curve, so that the shaft swings round with him on the turns.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash } from '../core.js';
import { cast, setShape, spotPoint, handPoint } from '../companion.js';
import { floorY } from '../world.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { heartPx, heartColors } from './hearts.js';
import { letterColor } from './fire.js';
import { middleOf } from './godsclash.js';

const SHOT = 2610, CLOSED = 5190, DIVE = 5510, HIT = 6020, END = 9370;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
const between = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const along = (p, a, d) => ({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
const gold = '#FFB62E', shine = '#FFF395', white = '#FFFFFF';
const head = sprite(`
...yyyyy...yyyyy...
..ywwwwwy.ywwwwwy..
.ywwwwyyygwwyyyyyg.
ywwyygggggyyggggggo
ywyggpppgggpppgggoo
yyggpwwpppppppcggoa
yggpwwpppppppccgooa
.gogppppppppccggoa.
..gogppppppccggoa..
...gogppppccggoa...
....gogppccggoa....
.....gogccggoa.....
......goggyoa......
.......gyyoa.......
........ygo........
.........y.........`, { w: white, y: shine, g: gold, o: '#ED7823', a: '#B93645', p: '@A', c: '@C' }, -9, -16);
const thumb = sprite(`.SS...
.SS...
.SSSSs
WSSSSS
WSSSSs
.ssss.`, { S: '@S', s: '@s', W: '@G' });
const unit = () => Math.min(env.W / 176, floorY() / 106);

function star(x, y, s, color) {
  const { ctx } = env;
  s = Math.round(s);
  if (!s) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - 1.5 * s), Math.round(y - s / 2), 3 * s, s);
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - 2.5 * s), s, 5 * s);
}

function arrow(me, tip, a, length, size, now) {
  if (size <= 0) return;
  const { ctx } = env;
  ctx.save();
  ctx.translate(Math.round(tip.x), Math.round(tip.y)); ctx.rotate(a);
  ctx.scale(size, size);
  const n = Math.round(length / size);
  // White flight feathers, slashed with two rose chevrons. Gold bands on a lacquered shaft.
  for (let j = 1; j <= 6; j++) {
    for (const sign of [-1, 1]) {
      const x = -n - 4 - j, y = sign > 0 ? j : -j - 1;
      ctx.fillStyle = letterColor(me, sign > 0 ? 'w' : 'W'); ctx.fillRect(x, y, 15, 1);
      ctx.fillStyle = letterColor(me, sign > 0 ? 'C' : 'A');
      ctx.fillRect(x + 3, y, 2, 1); ctx.fillRect(x + 7, y, 2, 1);
    }
  }
  ctx.fillStyle = '#AE2955'; ctx.fillRect(-n - 5, -1, n - 6, 3);
  ctx.fillStyle = '#FF5680'; ctx.fillRect(-n - 5, -1, n - 6, 2);
  ctx.fillStyle = white; ctx.fillRect(-n - 5, -1, n - 6, 1);
  for (const x of [-n + 11, -n + 14, -21, -18, -16]) {
    ctx.fillStyle = gold; ctx.fillRect(x, -2, 2, 5);
    ctx.fillStyle = shine; ctx.fillRect(x, -2, 2, 2);
  }
  ctx.rotate(-Math.PI / 2);
  ctx.translate(-0.5, 0);
  blit(head, 0, 0, 1, now, me.look);
  ctx.restore();
}

// Four cubic arcs. Space the marks by distance so the arrow doesn't race through the
// lobes and stall at the cleft. The last mark and first mark are one and the same.
function loop(dir) {
  const pt = (x, y) => ({ x: env.W * (0.5 + dir * x), y: floorY() * y });
  const marks = [pt(0, 0.30)];
  let length = 0;
  function arc(b, c, d) {
    const a = marks.at(-1);
    for (let i = 1; i <= 160; i++) {
      const k = i / 160, mid = between(b, c, k);
      const q = between(between(between(a, b, k), mid, k), between(mid, between(c, d, k), k), k);
      const p = marks.at(-1);
      length += Math.hypot(q.x - p.x, q.y - p.y);
      marks.push({ ...q, length });
    }
  }
  arc(pt(0.13, -0.07), pt(0.45, 0.01), pt(0.45, 0.37));
  arc(pt(0.45, 0.66), pt(0.19, 0.83), pt(0, 0.98));
  arc(pt(-0.19, 0.83), pt(-0.45, 0.66), pt(-0.45, 0.37));
  arc(pt(-0.45, 0.01), pt(-0.13, -0.07), pt(0, 0.30));
  let j = 0;
  return Array.from({ length: 361 }, (_, i) => {
    while (j < marks.length - 1 && (marks[j].length || 0) < i * length / 360) j++;
    return marks[j];
  });
}
function ribbon(scene, now) {
  const { ctx, W } = env, { t, path, count, colors, end } = scene, u = unit();
  const on = part(t, 300, 1840) * (1 - part(t, end + 420, end + 1740));
  ctx.globalAlpha = on * 0.29; ctx.fillStyle = '#351034'; ctx.fillRect(0, 0, W, floorY());
  ctx.globalAlpha = on;
  for (let i = 0; i < 38; i++) {
    star(hash(i, 1, 3) * W, hash(i, 2, 3) * floorY(), u * (0.38 + 0.36 * Math.sin(i + t / 320)), i % 2 ? white : shine);
  }
  const beat = wave(t, CLOSED - 30, DIVE + 130) + wave(t, HIT - 30, HIT + 550);
  const fade = part(t, end + 140, end + 990);
  for (let i = 1; i <= count; i++) {
    const p = path[i], q = path[i - 1], dx = p.x - q.x, dy = p.y - q.y;
    const size = Math.ceil(u * (1 + beat * 1.7)), w = Math.ceil(Math.abs(dx)), h = Math.ceil(Math.abs(dy));
    const x = Math.round(Math.min(p.x, q.x) - size / 2), y = Math.round(Math.min(p.y, q.y) - size / 2);
    ctx.globalAlpha = (1 - fade) * 0.31; ctx.fillStyle = colors[2];
    ctx.fillRect(x - size, y - size, w + size * 3, h + size * 3);
    ctx.globalAlpha = 1 - fade; ctx.fillStyle = beat > 0.3 ? shine : colors[1];
    ctx.fillRect(x, y, w + size, h + size);
    if (i % 15 === 0) {
      ctx.globalAlpha = 1 - fade * fade;
      blit(heartPx(1, colors), p.x, p.y - fade * 12 * u, Math.ceil(u * (1 + beat * 0.5)), now, null);
      star(p.x + 2 * u, p.y - (3 + fade * 12) * u, u * (0.6 + beat), white);
    }
  }
  ctx.globalAlpha = 1;
}

// At the blow the little wings on his back open behind the one he hits, in gold and pearl.
function wings(scene, at, age, now, small) {
  const { ctx } = env, { colors, owner } = scene;
  const open = easeOut(part(age, 0, 260)), fall = part(age, 310, 1060), u = unit() * (small ? 0.45 : 1);
  if (fall === 1 || !open) return;
  ctx.save(); ctx.translate(Math.round(at.x), Math.round(at.y));
  ctx.globalAlpha = 1 - fall * fall;
  for (let i = 0; i < 29; i++) {
    const a = i * Math.PI / 28, r = (13 + (43 + 34 * hash(i, 3, 5)) * easeOut(part(age, 0, 570))) * u;
    const x = Math.cos(a) * r, y = -Math.sin(a) * r + fall * fall * 18 * u;
    if (i % 3) star(x, y, u * (i % 2 ? 1 : 1.6), i % 2 ? white : gold);
    else blit(heartPx(2, colors), x, y, Math.ceil(1.6 * u), now, null);
    ctx.save(); ctx.rotate(-a); ctx.fillStyle = i % 2 ? shine : gold;
    ctx.fillRect(r * 0.38, 0, r * 0.49 * (1 - fall), u); ctx.restore();
  }
  const palette = ['#E49B34', shine, letterColor(owner, 'v'), letterColor(owner, 'w'), letterColor(owner, 'W')];
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side * u * open, u * open);
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate(-1.28 + i * (0.06 + open * 0.14) + fall * 0.35);
      const long = 67 - i * 6;
      for (let j = 0; j < 5; j++) {
        ctx.fillStyle = palette[j];
        ctx.fillRect(3, -5, long - j * 2, 11 - j * 2);
        ctx.fillRect(long - j * 2, -6, 7, 7 - j);
        ctx.fillRect(long + 5 - j * 2, -8, 5, 5 - j);
      }
      ctx.restore();
    }
    ctx.restore();
  }
  blit(heartPx(3, colors), 0, -11 * u * open, Math.ceil(3 * u * open), now, null);
  ctx.restore();
}

function picture(me, dir, end) {
  const scene = { kind: 'heartloop', owner: me, end, t: 0, count: 0, path: loop(dir), colors: heartColors(me), blows: [],
    draw(now) {
      const { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      ribbon(scene, now);
      for (const b of scene.blows) wings(scene, b.at, scene.t - b.time, now, b.small);
      if (scene.shot) {
        const { tip, a, length, size } = scene.shot;
        arrow(me, tip, a, length, size, now);
        const q = along(tip, a - 0.55, -12 * size);
        star(q.x, q.y, size * (1 + 1.1 * wave(scene.t, 1750, 2230)), white);
      }
      ctx.restore();
    },
    drawFront(now) {
      const k = scene.t - end;
      if (k > 1110 && k < 2150) {
        const hand = handPoint(me, 'R');
        blit(thumb, hand.x, hand.y - 5 * me.s, me.s, now, me.look);
        star(hand.x + 4 * me.s, hand.y - 7 * me.s, wave(k, 1120, 1680) * me.s, shine);
      }
    } };
  return scene;
}

function ride(scene, home, dir, t) {
  const { owner: me, path } = scene, { W } = env, u = unit(), p = me.pose;
  const hand = { x: W * (0.5 - dir * 0.374), y: floorY() * 0.62 };
  const shrug = t > 1910 && t < 2320, grab = wave(t, 310, 910);
  setShape(me, shrug ? 'normal' : 'side', shrug ? 'front' : 'side', dir);
  if (t < SHOT) {
    const lift = easeInOut(part(t, 0, 900)), pull = wave(t, 2250, SHOT);
    const start = between(home, hand, lift);
    me.x = start.x - dir * 5 * u * pull;
    me.y = start.y + lift * (4 * me.s - 2 * u * Math.sin(t / 130));
    me.rot = dir * (0.42 * grab - 0.16 * wave(t, 1020, 1810) - 0.25 * pull);
    Object.assign(p, { eyes: grab > 0.6 ? 'closed' : t < 1560 ? 'up' : t < 1910 ? 'down' : 'wide',
      armL: shrug ? 'up' : 'side', armR: shrug ? 'up' : 1.6 - grab * 3, grip: 'bowUp', wrist: 0 });
    const k = easeInOut(part(t, 600, 1830));
    if (k) {
      const base = { x: me.x + dir * 3 * me.s, y: me.y - 4 * me.s };
      const a = angle(hand, path[0]) - dir * (1 - k) * 1.25;
      const length = lerp(20 * u, Math.hypot(path[0].x - base.x, path[0].y - base.y), k);
      scene.shot = { tip: along(base, a, length), a, length, size: u * Math.sqrt(k) };
    }
    return;
  }
  Object.assign(p, { eyes: 'closed', armR: 'reach', armL: 'reach', grip: 'none', variant: 'glide' });
  const n = part(t, SHOT, CLOSED) * 360, i = Math.floor(n);
  scene.count = i;
  const tip = between(path[i], path[Math.min(i + 1, 360)], n - i);
  const j = Math.max(0, i - 33);
  const tail = n < 33 ? between(hand, path[0], n / 33) : between(path[j], path[j + 1], n - i);
  const a = angle(tail, tip);
  scene.shot = { tip, a, length: Math.hypot(tip.x - tail.x, tip.y - tail.y), size: u };
  me.x = tail.x; me.y = tail.y + 5 * me.s;
  me.rot = a + (dir < 0 ? Math.PI : 0) + dir * (0.48 + 0.14 * Math.sin(t / 57));
}

function dive(scene, dir, goal, k) {
  const { owner: me, path } = scene, u = unit();
  const bend = { x: clamp(goal.x + dir * env.W * 0.43, 0.04 * env.W, 0.96 * env.W), y: path[0].y + floorY() * 0.08 };
  const tail = between(path[327], bend, k), tip = between(between(path[0], bend, k), between(bend, goal, k), k);
  const a = angle(tail, tip);
  scene.shot = { tip, a, length: Math.hypot(tip.x - tail.x, tip.y - tail.y), size: u };
  me.x = tail.x; me.y = tail.y + 5 * me.s;
  me.rot = a + (dir < 0 ? Math.PI : 0) + dir * 0.48;
}

function returnFlight(me, start, seat, home, t, dir) {
  const back = easeInOut(part(t, 2130, END - HIT)), flip = part(t, 0, 920);
  const q = between(between(start, seat, flip), home, back);
  const up = wave(t, 0, 920) * floorY() * 0.38 + wave(t, 920, 1110) * 4 * me.s + wave(t, 2130, END - HIT) * floorY() * 0.22;
  me.x = q.x;
  me.y = Math.max(Math.min(q.y, 16 * me.s), q.y - up);
  me.rot = flip < 1 ? lerp(start.rot, dir * Math.PI * 4, flip) : dir * 0.17 * wave(t, 2130, END - HIT);
  const yay = t > 1100 && t < 2150;
  setShape(me, 'normal', 'front', 1);
  Object.assign(me.pose, { variant: yay ? 'tuck' : null, armL: 'side', armR: yay ? 'reach' : 'side', eyes: t < 1030 ? 'closed' : 'center' });
}

async function ultra(g, targets, strike) {
  const me = g.me, dir = Math.sign(targets[0]?.x - me.x) || 1;
  const list = targets.map(o => ({ o, gen: o.gen, at: middleOf(o) })).sort((a, b) => dir * (b.at.x - a.at.x));
  if (!list.length) return;
  const gap = Math.min(290, 830 / Math.max(1, list.length - 1)), end = HIT + gap * (list.length - 1);
  const scene = picture(me, dir, end), duration = end + END - HIT;
  const { x, y, anchor, moving, rotAround, rot, jump, bob, target, view, face } = me;
  const pose = { ...me.pose }, shape = { ...me.shape };
  const here = b => b.gen === b.o.gen && !b.o.held && b.o.alpha >= 0.5 && cast.includes(b.o);
  const home = () => (anchor && spotPoint(me, anchor)) || { x, y };
  let next = 0, start, perch, seat;
  Object.assign(me, { moving: true, anchor: null, rotAround: 'center', jump: 0, bob: 0 });
  me.pose.pace = 2.4;
  props.add(scene);
  try {
    await animate(duration, g, k => {
      const t = scene.t = duration * k;
      if (t < DIVE) return ride(scene, home(), dir, t);
      for (const b of list) if (!b.done && here(b)) b.at = middleOf(b.o);
      if (!next) dive(scene, dir, list[0].at, part(t, DIVE, HIT));
      while (next < list.length && t >= HIT + next * gap) {
        const b = list[next++];
        b.done = true;
        if (strike(b.o) && here(b)) {
          scene.blows.push({ at: b.at, time: t, small: !!scene.blows.length });
          perch = b;
        }
      }
      if (!next) return;
      if (next < list.length) {
        const a = list[next - 1].at, b = list[next].at;
        const tip = between(a, b, part(t, HIT + (next - 1) * gap, HIT + next * gap));
        scene.shot = { tip, a: angle(a, b), length: 44 * unit(), size: unit() };
        me.x = tip.x; me.y = Math.max(14 * me.s, tip.y - 14 * me.s);
        return;
      }
      scene.shot = null;
      start ??= { x: me.x, y: me.y, rot: me.rot };
      seat ??= { x: list.at(-1).at.x, y: Math.max(14 * me.s, list.at(-1).at.y - 6 * me.s) };
      if (perch && here(perch)) {
        const o = perch.o;
        seat = { x: o.x, y: Math.max(14 * me.s, o.bbox?.t ?? o.y - (o.shape.bh + o.shape.leg) * o.s) };
      }
      returnFlight(me, start, seat, home(), t - end, dir);
    });
  } finally {
    props.delete(scene);
    Object.assign(me.pose, pose);
    Object.assign(me, { rotAround, rot, jump, bob, target, view, face, shape });
    if (!me.held) Object.assign(me, home(), { anchor, moving });
  }
}

export default { label: 'Heart loop', ultra };
