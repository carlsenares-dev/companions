// The arrow he can't let go of. Its point describes the heart. His hands follow a little
// way behind on the same curve, so that the shaft swings round with him on the turns.
import { env, animate, clamp, clockNow, easeOut, easeInOut, lerp, hash, isCurrent } from '../core.js';
import { cast, setShape, spotPoint, handPoint } from '../companion.js';
import { floorY } from '../world.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { heartPx, heartColors } from './hearts.js';
import { letterColor } from './fire.js';
import { before, clash, flies, middleOf } from './godsclash.js';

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
const thumb = sprite(`..SS....
..SS....
..SS....
..SSSSSs
GGSSSSSS
GGSSSSSs
ggSSSSSS
..ssssss`, { S: '@S', s: '@s', G: '@G', g: '@g' });
const quiver = sprite(`.A..A..
AAA.AA.
.g..g.A
.g..g.g
GGGGGGG
gCCCAAg
.CZAAC.
.CZCAC.
.CGGGC.
..ggg..`, { A: '@A', C: '@C', Z: '@Z', g: '@g', G: '@G' });
const unit = () => Math.min(env.W / 176, floorY() / 106);

function star(x, y, s, color) {
  const { ctx } = env;
  s = Math.round(s);
  if (!s) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - 1.5 * s), Math.round(y - s / 2), 3 * s, s);
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - 2.5 * s), s, 5 * s);
}

// Three tiny pictures for the whole flight, including the jewels on every pair
// of wings. The next arrow will pick up the colors of the outfit then worn.
function jewels(me) {
  const colors = heartColors(me);
  function stamp(px, w, h, dx, dy) {
    const tile = document.createElement('canvas');
    tile.width = w; tile.height = h;
    blit(px, dx, dy, 1, clockNow(), me.look, null, tile.getContext('2d'));
    return (x, y, s) => {
      env.ctx.imageSmoothingEnabled = false;
      env.ctx.drawImage(tile, Math.round(x) - dx * s, Math.round(y) - dy * s, w * s, h * s);
    };
  }
  return { colors, jewel: stamp(head, 19, 16, 9, 16), bead: stamp(heartPx(1, colors), 5, 4, 2, 2), spark: stamp(heartPx(2, colors), 7, 6, 3, 3) };
}

function arrow({ owner: me, jewel }, tip, a, length, size) {
  if (size <= 0) return;
  const { ctx } = env;
  ctx.save();
  ctx.translate(Math.round(tip.x), Math.round(tip.y)); ctx.rotate(a);
  ctx.scale(size, size);
  const n = Math.round(length / size);
  // White flight feathers, slashed with two rose chevrons. Gold bands on a lacquered shaft.
  for (let j = 1; j <= 6; j++) {
    for (const sign of [-1, 1]) {
      const x = -n + 10 - j, y = sign > 0 ? j : -j - 1;
      ctx.fillStyle = letterColor(me, sign > 0 ? 'w' : 'W'); ctx.fillRect(x, y, 11, 1);
      ctx.fillStyle = letterColor(me, sign > 0 ? 'C' : 'A');
      ctx.fillRect(x + 3, y, 2, 1); ctx.fillRect(x + 7, y, 2, 1);
    }
  }
  ctx.fillStyle = '#AE2955'; ctx.fillRect(-n - 5, -1, n - 6, 3);
  ctx.fillStyle = '#FF5680'; ctx.fillRect(-n - 5, -1, n - 6, 2);
  ctx.fillStyle = white; ctx.fillRect(-n - 5, -1, n - 6, 1);
  for (const x of [-n, -n + 3, -21, -18, -16]) {
    ctx.fillStyle = gold; ctx.fillRect(x, -2, 2, 5);
    ctx.fillStyle = shine; ctx.fillRect(x, -2, 2, 2);
  }
  ctx.rotate(-Math.PI / 2);
  ctx.translate(-0.5, 0);
  jewel(0, 0, 1);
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
  arc(pt(0.13, -0.045), pt(0.44, 0.045), pt(0.44, 0.37));
  arc(pt(0.44, 0.66), pt(0.19, 0.81), pt(0, 0.955));
  arc(pt(-0.19, 0.81), pt(-0.44, 0.66), pt(-0.44, 0.37));
  arc(pt(-0.44, 0.045), pt(-0.13, -0.045), pt(0, 0.30));
  let j = 0;
  return Array.from({ length: 361 }, (_, i) => {
    while (j < marks.length - 1 && (marks[j].length || 0) < i * length / 360) j++;
    return marks[j];
  });
}
function ribbon(scene) {
  const { ctx, W } = env, { t, path, count, colors, end } = scene, u = unit();
  const on = part(t, 300, 1840) * (1 - part(t, end + 420, end + 1740));
  ctx.globalAlpha = on * 0.29; ctx.fillStyle = '#351034'; ctx.fillRect(0, 0, W, floorY());
  ctx.globalAlpha = on;
  for (let i = 0; i < 38; i++) {
    star(hash(i, 1, 3) * W, hash(i, 2, 3) * floorY(), u * (0.38 + 0.36 * Math.sin(i + t / 320)), i % 2 ? white : shine);
  }
  const beat = wave(t, CLOSED - 30, DIVE + 130) + wave(t, HIT - 30, HIT + 550);
  const fade = part(t, end + 140, end + 990);
  // Finish the whole dark edge before lighting the thread through its middle.
  if (fade < 1) for (const core of [false, true]) {
    const size = Math.max(1, Math.round(u * (core ? 0.45 + beat : 1.5 + 2.5 * beat)));
    ctx.globalAlpha = (1 - fade) * (core ? 1 : 0.75);
    ctx.fillStyle = core ? beat > 0.12 ? white : colors[0] : beat > 0.12 ? gold : colors[2];
    for (let i = 1; i <= count; i++) {
      const p = path[i], q = path[i - 1];
      const x = Math.round(Math.min(p.x, q.x) - size / 2), y = Math.round(Math.min(p.y, q.y) - size / 2);
      ctx.fillRect(x, y, Math.ceil(Math.abs(p.x - q.x)) + size, Math.ceil(Math.abs(p.y - q.y)) + size);
    }
  }
  ctx.globalAlpha = 1 - fade * fade;
  for (let i = 15; i <= count && fade < 1; i += 15) {
    const p = path[i], y = p.y - fade * 18 * u;
    scene.bead(p.x, y, Math.round(u * (1.1 + beat * 0.6)));
    star(p.x + 2 * u, y - 3 * u, u * (0.65 + beat), white);
  }
  ctx.globalAlpha = 1;
}

// A flight feather, on its side. A curved quill, a soft overlap at the root and a
// stepped gold tip. Each shorter feather is tucked behind the one above it.
function feather(ctx, ink, n) {
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = ink[i];
    const x = n - i * 2;
    ctx.fillRect(0, -6, x - 12, 14 - 2 * i);
    ctx.fillRect(x - 12, -7, 7, 13 - i);
    ctx.fillRect(x - 5, -9, 6, 12 - i);
    ctx.fillRect(x + 1, -12, 5, 11 - i);
    ctx.fillRect(x + 6, -16, 4, 10 - i);
    ctx.fillRect(x + 10, -20, 3, 8 - i);
  }
}

function wings(scene, at, age, small) {
  const { ctx } = env, { owner } = scene;
  const open = easeOut(part(age, 0, 245)), fall = part(age, 300, small ? 650 : 1080), u = unit() * (small ? 0.46 : 1);
  if (fall === 1 || !open) return;
  ctx.save(); ctx.translate(Math.round(at.x), Math.round(at.y));
  // Give a high opponent the same sweep of wings, opening below its feet.
  const up = at.y < floorY() * 0.45 ? -1 : 1;
  ctx.scale(1, up);
  ctx.globalAlpha = 1 - fall * fall;
  const rays = small ? 8 : 32;
  for (let i = 0; i <= rays; i++) {
    const a = i * Math.PI / rays, r = (14 + (52 + 39 * hash(i, 3, 5)) * easeOut(part(age, 0, 510))) * u;
    const x = Math.cos(a) * r, y = -Math.sin(a) * r + fall * fall * 18 * u;
    if (i % 5 || small) star(x, y, u * (i % 2 ? 1 : 1.6), i % 2 ? white : gold);
    else scene.spark(x, y, Math.ceil(1.4 * u));
    ctx.save(); ctx.rotate(-a); ctx.fillStyle = i % 2 ? shine : gold;
    ctx.fillRect(r * 0.38, 0, r * 0.49 * (1 - fall), u); ctx.restore();
  }
  const ink = [gold, shine, letterColor(owner, 'v'), letterColor(owner, 'w'), letterColor(owner, 'W')];
  for (const side of [-1, 1]) {
    ctx.save(); ctx.scale(side * u * open, u * open);
    ctx.translate(8, -16);
    ctx.rotate(-0.15 - (1 - open) * 0.95 + 0.45 * fall);
    if (small) {
      ctx.fillStyle = ink[3]; ctx.fillRect(0, -10, 21, 14);
      ctx.fillStyle = ink[4]; ctx.fillRect(0, -13, 26, 12);
      ctx.fillRect(19, -20, 13, 13); ctx.fillRect(29, -26, 7, 10);
    } else {
      for (let i = 3; i >= 0; i--) {
        ctx.save();
        ctx.translate(2, -8 + 5 * i);
        ctx.rotate(-0.37 + i * 0.21 + 0.09 * Math.sin(age / 110 + i * 0.6));
        feather(ctx, ink, 53 - i * 7);
        ctx.restore();
      }
      ctx.fillStyle = ink[2]; ctx.fillRect(1, -10, 17, 15);
      ctx.fillStyle = ink[4]; ctx.fillRect(0, -13, 15, 15);
      star(16, -10, 2, shine);
    }
    ctx.restore();
  }
  ctx.scale(1, up);
  const size = u * open * (small ? 1.65 : 2.25) * (1 - fall * 0.4);
  ctx.translate(0, -up * 22 * u * open);
  ctx.scale(size, size);
  scene.jewel(0, 8, 1);
  star(-5, -5, 2, white);
  ctx.restore();
}

function picture(me, dir, end) {
  const scene = { kind: 'heartloop', owner: me, end, t: 0, count: 0, path: loop(dir), ...jewels(me), blows: [],
    draw(now) {
      const { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      ribbon(scene);
      if (scene.t < 1600) {
        ctx.save();
        ctx.translate(me.x - dir * 4 * me.s, me.y - 5 * me.s);
        ctx.rotate(-dir * 0.45);
        blit(quiver, -3 * me.s, -8 * me.s, me.s, now, me.look);
        ctx.restore();
      }
      for (const b of scene.blows) wings(scene, b.at, scene.t - b.time, b.small);
      if (scene.shot) {
        const { tip, a, length, size } = scene.shot;
        arrow(scene, tip, a, length, size);
        const q = along(tip, a + 0.55 * dir, -12 * size);
        star(q.x, q.y, size * (0.65 + 1.1 * wave(scene.t, 1750, 2160)), white);
      }
      ctx.restore();
    },
    drawFront(now) {
      const k = scene.t - end;
      if (scene.t > 1660 && scene.t < 2040) {
        const { ctx } = env, s = me.s;
        const x = Math.round(me.x - 3 * dir * s), y = Math.round(me.y - (19 + wave(scene.t, 1660, 2040) * 2) * s);
        ctx.fillStyle = '#BC234D';
        ctx.fillRect(x, y, 2 * s, 5 * s); ctx.fillRect(x, y + 6 * s, 2 * s, 2 * s);
      }
      if (k > 1110 && k < 2150) {
        const hand = handPoint(me, 'R');
        blit(thumb, hand.x, hand.y - 6 * me.s, me.s, now, me.look);
        star(hand.x + 5 * me.s, hand.y - 8 * me.s, wave(k, 1120, 1680) * me.s, gold);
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
  const j = Math.max(0, i - 43);
  const tail = n < 43 ? between(hand, path[0], n / 43) : between(path[j], path[j + 1], n - i);
  const a = angle(tail, tip);
  scene.shot = { tip, a, length: Math.hypot(tip.x - tail.x, tip.y - tail.y), size: u };
  me.x = tail.x; me.y = Math.min(floorY(), tail.y + 5 * me.s);
  me.rot = a + (dir < 0 ? Math.PI : 0) + dir * (0.48 + 0.14 * Math.sin(t / 57));
}

function dive(scene, dir, goal, k) {
  const { owner: me, path } = scene, u = unit();
  const bend = { x: clamp(goal.x + dir * env.W * 0.43, 0.04 * env.W, 0.96 * env.W), y: path[0].y + floorY() * 0.08 };
  const tail = between(path[317], bend, k), tip = between(between(path[0], bend, k), between(bend, goal, k), k);
  const a = angle(tail, tip);
  scene.shot = { tip, a, length: Math.hypot(tip.x - tail.x, tip.y - tail.y), size: u };
  me.x = tail.x; me.y = tail.y + 5 * me.s;
  me.rot = a + (dir < 0 ? Math.PI : 0) + dir * 0.48;
}

function returnFlight(me, start, seat, home, t, dir, extra) {
  const back = easeInOut(part(t, 2130, END - HIT)), flip = part(t, -extra, 960);
  const q = between(between(start, seat, flip), home, back);
  const up = Math.sin(Math.PI * flip) * floorY() * 0.36 + wave(t, 960, 1110) * 4 * me.s + wave(t, 2130, END - HIT) * floorY() * 0.22;
  me.x = q.x;
  me.y = Math.max(Math.min(q.y, 16 * me.s), q.y - up);
  me.rot = flip < 1 ? start.rot * (1 - flip) + dir * Math.PI * 4 * flip : dir * 0.17 * wave(t, 2130, END - HIT);
  const yay = t > 1100 && t < 2150;
  setShape(me, 'normal', 'front', 1);
  Object.assign(me.pose, { sit: yay, variant: yay ? 'tuck' : null, armL: 'side', armR: yay ? 'reach' : 'side', eyes: t < 1030 ? 'closed' : 'center' });
}

// For one beat the thread lifts them into the heart. Use their actual height
// so that a new run or a hand takes them from there. Keep the ledge for the
// return, leaving their own hops and steps to the duel.
function floatInside(b, t) {
  const o = b.o;
  if (t <= 2290 || b.done || !o.anchor || o.dest || o.along || (o.moving && !b.up)) return;
  const ground = spotPoint(o, o.anchor);
  if (!ground) return;
  const lift = easeInOut(part(t, 2290, 3250)) - easeInOut(part(t, DIVE - 80, HIT - 60));
  if (lift > 0) {
    const side = Math.abs(o.x / env.W - 0.5);
    const level = floorY() * (0.66 - side * 0.32 + Math.sin(t / 250 + side * 8) * 0.014);
    const tall = Math.max(o.shape.bh + o.shape.leg, -(o.rig?.hatTop ?? 0)) * o.s;
    b.up = o.moving = true;
    o.y = lerp(ground.y, Math.min(ground.y, Math.max(level, tall + 3 * o.s)), lift);
  } else if (b.up) {
    o.y = ground.y;
    b.up = o.moving = false;
  }
}

async function ultra(g, targets, strike) {
  const me = g.me, dir = Math.sign(targets[0]?.x - me.x) || 1;
  const list = targets.map(o => ({ o, gen: o.gen, at: middleOf(o) })).sort((a, b) => dir * (b.at.x - a.at.x));
  if (!list.length) return;
  const gap = Math.min(290, 830 / Math.max(1, list.length - 1)), end = HIT + gap * (list.length - 1);
  const scene = picture(me, dir, end), duration = end + END - HIT;
  const { x, y, anchor, moving, rotAround, rot, jump, bob, target, view, face, gen } = me;
  const pose = { ...me.pose }, shape = { ...me.shape };
  const here = b => b.gen === b.o.gen && !b.o.held && b.o.alpha >= 0.5 && cast.includes(b.o);
  const home = () => (anchor && spotPoint(me, anchor)) || { x, y };
  let next = 0, start, perch, incoming;
  let seat = { x: targets[0].x, y: Math.max(14 * me.s, targets[0].y - 10 * me.s) };
  // Keep the ledge while moving so the runtime can follow it or interrupt the
  // flight if it closes. The duel frees his feet for the fall on interruption.
  Object.assign(me, { moving: true, rotAround: 'center', jump: 0, bob: 0 });
  me.pose.pace = 2.4;
  props.add(scene);
  try {
    await animate(duration, g, k => {
      const t = scene.t = duration * k;
      for (const b of list) if (here(b)) floatInside(b, t);
      if (t < DIVE) return ride(scene, home(), dir, t);
      for (const b of list) if (!b.done && here(b)) b.at = middleOf(b.o);
      if (!next) dive(scene, dir, list[0].at, part(t, DIVE, HIT));
      while (next < list.length && t >= HIT + next * gap) {
        const b = list[next++];
        b.done = true;
        if (strike(b.o) && here(b)) {
          scene.blows.push({ at: b.at, time: t, small: !!scene.blows.length });
          if (b.o === targets[0]) perch = b;
        }
      }
      if (!next) return;
      // He lets go at the first contact. The same arrow goes on through the
      // others while he tumbles, ending up on his opponent, even in a crowd.
      start ??= { x: me.x, y: me.y, rot: Math.atan2(Math.sin(me.rot), Math.cos(me.rot)) };
      incoming ??= scene.shot;
      if (next < list.length) {
        const a = list[next - 1].at, b = list[next].at;
        const f = part(t, HIT + (next - 1) * gap, HIT + next * gap);
        const tip = between(a, b, f), to = angle(a, b);
        const last = next === 1 ? incoming.a : angle(list[next - 2].at, a);
        const turn = Math.atan2(Math.sin(to - last), Math.cos(to - last));
        scene.shot = { tip, a: last + turn * easeOut(Math.min(1, f * 2)), length: lerp(incoming.length, 44 * unit(), part(t, HIT, HIT + gap)), size: unit() };
      } else scene.shot = null;
      if (perch && here(perch)) {
        const o = perch.o;
        seat = { x: o.x, y: Math.max(14 * me.s, o.bbox?.t ?? o.y - (o.shape.bh + o.shape.leg) * o.s) };
      }
      returnFlight(me, start, seat, home(), t - end, dir, end - HIT);
    });
  } finally {
    props.delete(scene);
    for (const b of list) if (b.up && here(b)) {
      const { o } = b;
      if (o.dest || o.along || !o.moving) continue;
      if (g.duel && !isCurrent(g)) o.anchor = null;
      else if (o.anchor) o.y = spotPoint(o, o.anchor)?.y ?? o.y;
      o.moving = false;
    }
    if (!g.duel || me.gen === gen) {
      Object.assign(me.pose, pose);
      Object.assign(me, { rotAround, rot, jump, bob, target, view, face, shape });
      if (g.duel && !isCurrent(g)) me.anchor = null;
      else if (!me.held) Object.assign(me, home(), { anchor, moving });
    }
  }
}

// His own face gleams in the heart as it turns back. The hearts follow him even
// after the other god's blow has knocked him off his feet.
const faceInGold = sprite(`
..yHy..
.YHYHY.
YSSSSSY
YSESESY
.cSmSc.
..SSS..`, { y: '@y', H: '@H', Y: '@Y', S: '@S', c: '@c', m: '@m', E: '#49283C' }, -3, -3);
function backfires(scene) {
  const start = clockNow(), u = unit(), { owner: me, shot, colors } = scene;
  return { kind: 'smitten', owner: me, drawFront(now) {
    const t = now - start, turn = easeOut(part(t, 0, 190)), k = part(t, 206, 400);
    if (t > 1440) return;
    if (k < 1) {
      const { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      const tip = between(shot.tip, middleOf(me), k * k);
      tip.y -= u * 22 * wave(t, 0, 400);
      const a = shot.a + Math.sign(Math.cos(shot.a)) * Math.PI * turn;
      const size = lerp(shot.size, u * 1.25, turn) * (1 - 0.62 * k);
      arrow(scene, tip, a, lerp(shot.length, 34 * size, turn), size);
      const q = along(tip, a, -9 * size);
      blit(faceInGold, q.x, q.y, size, now, me.look);
      star(q.x + 3 * size, q.y - 4 * size, size, white);
      ctx.restore();
    } else {
      const top = me.bbox?.t ?? middleOf(me).y - 6 * me.s;
      // The reflection lingers in a little thought above his head as he goes over.
      const size = Math.round(me.s * 1.35 * (1 - part(t, 720, 980)));
      if (size) {
        const y = top - 15 * me.s;
        env.ctx.save();
        scene.jewel(me.x, y + 8 * size, size);
        blit(faceInGold, me.x, y, size, now, me.look);
        star(me.x - 6 * size, y - 5 * size, size, white);
        env.ctx.restore();
      }
      for (let i = 0; i < 3; i++) {
        const a = t / 180 + i * Math.PI * 2 / 3;
        const s = Math.ceil(wave(t, 400, 1440) * me.s);
        blit(heartPx(2, colors), me.x + (9 * me.s + 6 * size) * Math.cos(a), top - me.s * (6 + 3 * Math.sin(a)), s, now, null);
      }
    }
  } };
}

// He brings the tail back to his own ledge on the last bend, so his opponent can
// shoot straight through the point of the arrow and on to the archer.
async function comes(g, foe, hold) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, scene = picture(me, dir, HIT);
  const { x, y, anchor, moving, rotAround, rot, jump } = me, pose = { ...me.pose };
  const home = () => (anchor && spotPoint(me, anchor)) || { x, y };
  const aim = before(foe, { get x() { return home().x; } });
  const point = () => ({ x: aim.x, y: aim.y });
  const aimAt = k => {
    const tail = between(scene.path[317], middleOf(me), k);
    const tip = between(scene.path[0], point(), k);
    const length = Math.hypot(tip.x - tail.x, tip.y - tail.y);
    const room = Math.min((floorY() - tip.y) / 10, (floorY() - tail.y) / 7);
    const size = Math.min(unit(), Math.max(me.s * 0.42, Math.min(room, length / 36)));
    scene.shot = { tip, a: angle(tail, tip), length: Math.max(length, size * 31), size };
  };
  props.add(scene);
  Object.assign(me, { moving: true, anchor: null, rotAround: 'center', jump: 0 });
  me.pose.pace = 2.4;
  try {
    await animate(HIT, g, k => {
      const t = scene.t = k * HIT;
      if (t < DIVE) return ride(scene, home(), dir, t);
      const land = easeInOut(part(t, DIVE, HIT));
      const q = between(scene.path[317], home(), land);
      me.x = q.x;
      me.y = q.y + 5 * me.s * (1 - land);
      me.rot = dir * 0.68 * (1 - land);
      me.pose.eyes = 'wide';
      aimAt(land);
    });
    Object.assign(me, home(), { anchor, moving });
    await hold.until(g, point, () => {
      props.delete(scene);
      hold.leaves(backfires(scene));
    }, () => aimAt(1));
    setShape(me, 'normal', 'front');
    Object.assign(me.pose, { eyes: 'wide', armR: 'up', armL: 'up', variant: null });
    await hold.struck(g);
  } finally {
    props.delete(scene);
    Object.assign(me.pose, pose);
    Object.assign(me, { rotAround, rot, jump });
  }
}

async function through(g, from, foe, hit) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, pose = { ...me.pose }, u = unit();
  const shot = { owner: me, kind: 'goldArrow', ...jewels(me), head: null, charge: 0, age: 0,
    draw() {
      if (!shot.head) {
        const q = handPoint(me, 'R');
        star(q.x, q.y, shot.charge * me.s * 1.5, shine);
        return;
      }
      const { head, age } = shot;
      const room = (floorY() - head.y) / (10 + 32 * Math.max(0, -head.way[1]));
      const size = Math.min(u, Math.max(me.s * 0.48, room), me.s * 0.5 + head.far / 36) * (1 - part(age, 0, 320));
      const { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      arrow(shot, head, Math.atan2(head.way[1], head.way[0]), clamp(head.far, 32 * size, 56 * size), size);
      if (age) wings(shot, head, age, true);
      ctx.restore();
    } };
  props.add(shot);
  try {
    setShape(me, 'side', 'side', dir);
    Object.assign(me.pose, { eyes: 'wide', grip: 'bowDrawn', wrist: 0 });
    await animate(420, g, k => {
      shot.charge = easeOut(k);
      me.pose.armR = 1.6 * shot.charge;
      me.rot = -dir * 0.19 * k;
    });
    await from.comes(g);
    me.pose.grip = 'bowUp';
    await animate(100, g, k => { me.rot = dir * lerp(-0.19, 0.18, k); });
    await flies(g, handPoint(me, 'R'), from, foe, at => { shot.head = at; }, hit);
    await animate(620, g, k => { shot.age = 620 * k; me.rot = dir * 0.18 * (1 - k); });
  } finally {
    props.delete(shot);
    Object.assign(me.pose, pose);
    me.rot = 0;
  }
}

export default { label: 'Heart loop', ultra, meets: { lands: HIT, clash }, comes, through };
