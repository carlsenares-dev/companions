// The last sliver of day. Two arrows catch the rim from opposite sides and turn
// point for point. The ring tips with them and strikes edge on.
import { animate, clamp, clockNow, easeInOut, easeOut, env, hash, lerp, still } from '../core.js';
import { handPoint, hoverBob, setShape, spotPoint } from '../companion.js';
import { hexToRgb, rgbToHex } from '../color.js';
import { keeps } from '../lost.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { aimAt, arrowTip } from './archery.js';
import { lastSeen } from './miss.js';
import { moonOf } from './moonlight.js';
import { sunOf } from './sunlight.js';

const LOOSE = 2920, JOIN = 3470, HIT = 4140, TURN = 4970, AWAY = 5060, END = 5260;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const smooth = (t, a, b) => easeInOut(part(t, a, b));
const arch = t => t === 1 ? 0 : Math.sin(Math.PI * t);
const shade = (col, k) => rgbToHex(hexToRgb(col).map(v => v * k));
const middle = ({ x, y, jump, shape, s }, bob = 0) => ({ x, y: y - jump + bob - (shape.bh / 2 + shape.leg) * s });
const round = Math.round;

function box(c, color, x, y, w, h = w) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), round(w), round(h));
}
function star(c, light, x, y, r) {
  const u = Math.max(1, round(r / 4));
  box(c, light[2], x - r, y - u / 2, 2 * r, u);
  box(c, light[1], x - u / 2, y - 1.4 * r, u, 2.8 * r);
  box(c, light[0], x - u, y - u, 2 * u);
}

// Tiny stamps. Craters have a bright lip opposite the sun. The ring is open
// in the middle so the descending arrows and the companion under it stay visible.
function pictures(day, night, dark) {
  const craters = [[-11, -9, 7], [-4, -15, 4], [10, 9, 6], [14, -8, 3], [-9, 15, 3], [-17, 7, 2]];
  const paint = {
    sun(x, y, d) {
      const row = y + 3 * Math.sin(x / 8 + y / 6) + hash(x, y, 0) * 2;
      if (d > 28) return day[4];
      if (d > 26 || row > 17) return day[2];
      if (row > 9) return day[1];
      return d < 19 && row < 2 ? day[0] : day[1];
    },
    moon(x, y, d) {
      if (d > 28) return night[3];
      if (Math.hypot(x + 5, y + 6) > 30) return night[2];
      for (const [a, b, r] of craters) {
        if ((x - a) ** 2 + (y - b) ** 2 <= r * r) return y < b - r / 2 ? night[3] : night[2];
        if ((x - a) ** 2 + (y - b - 1) ** 2 <= r * r) return night[0];
      }
      return d < 25 ? night[1] : night[0];
    },
    shadow: (x, y, d) => d > 29 ? night[3] : dark,
    rim(x, y, d) {
      if (d < 25) return null;
      const light = x < 0 ? day : night;
      return d < 26 ? light[2] : d < 28 ? light[0] : d < 29 ? light[1] : light[4];
    },
  };
  const stamps = new Map(), release = keeps(() => stamps.clear());
  function make(name) {
    if (stamps.has(name)) return stamps.get(name);
    const pic = document.createElement('canvas');
    const glow = name === 'moon' || name === 'sun';
    const half = glow ? 33 : 30;
    pic.width = pic.height = half * 2 + 1;
    const c = pic.getContext('2d');
    // Bake the pale edge into the same stamp as the light.
    if (glow) {
      c.globalAlpha = .18;
      for (let y = -half; y <= half; y++) {
        const w = round(Math.sqrt(half * half - y * y));
        box(c, name === 'moon' ? night[3] : day[2], half - w, half + y, 2 * w + 1, 1);
      }
      c.globalAlpha = 1;
    }
    for (let y = -30; y <= 30; y++) {
      let last, start;
      for (let x = -30; x <= 31; x++) {
        const d = Math.sqrt(x * x + y * y), col = d <= 30.4 ? paint[name](x, y, d) : null;
        if (last !== col) {
          if (last) box(c, last, start + half, y + half, x - start, 1);
          last = col; start = x;
        }
      }
    }
    stamps.set(name, pic);
    return pic;
  }
  // Shade the tiny moon before enlarging it. Once the arrows touch,
  // the shadow recedes inside the ring. Both use the same scratch space.
  function shaded(name, shade) {
    if (!shade) return make(name);
    if (name === 'moon' && shade === 1) return make('shadow');
    if (!stamps.has('phase')) stamps.set('phase', document.createElement('canvas'));
    const pic = stamps.get('phase');
    pic.width = pic.height = make(name).width;
    const c = pic.getContext('2d');
    if (name === 'moon') c.drawImage(make(name), 0, 0);
    c.globalAlpha = shade;
    if (name === 'moon') c.drawImage(make('shadow'), 3, 3);
    else {
      c.imageSmoothingEnabled = false;
      c.drawImage(make('shadow'), 4, 4, 53, 53);
      c.globalAlpha = 1;
      c.drawImage(make(name), 0, 0);
    }
    return pic;
  }
  function show(c, name, x, y, r, h = r, phase = 0) {
    const pic = shaded(name, phase), k = pic.width / 61;
    c.drawImage(pic, round(x - r * k), round(y - h * k), round(2 * r * k), round(2 * h * k));
  }
  return { make, show, release };
}

function sky(c, { t, dark, day, night, sign }) {
  const dim = smooth(t, 350, 2750) * (1 - smooth(t, HIT, HIT + 1120));
  if (!dim) return;
  const { W, H } = env, u = Math.max(1, round(H / 204));
  // Dusk falls on the side of the sky the eclipse travels through.
  const depth = H * .72;
  for (let i = 0; i < 24; i++) {
    const top = round(depth * i / 24), bottom = round(depth * (i + 1) / 24);
    c.globalAlpha = dim * .33 * (1 - smooth(i, 11, 24));
    box(c, dark, 0, sign > 0 ? top : H - bottom, W, bottom - top);
  }
  for (let i = 0; i < 95; i++) {
    const x = W * hash(i, 2, 8), y = H * hash(i, 1, 4), light = i % 3 ? night : day;
    const k = .6 + .4 * Math.sin(i + t / 210);
    c.globalAlpha = dim * k;
    if (i % 7) box(c, light[1], x, y, u);
    else star(c, light, x, y, (1.4 + k) * u);
  }
  c.globalAlpha = 1;
}

// Gold rays roll back into the sun as the moon passes. At totality the
// diamonds on the rim catch the light, one after another.
function corona(c, day, r, t, flare) {
  c.save();
  c.rotate(t / 2300);
  for (let i = 0; i < 32; i++) {
    c.rotate(Math.PI / 16);
    const l = r * ((i % 4 === 0 ? .41 : i % 2 ? .12 : .24) + flare * .1 + .05 * Math.sin(i * 5 + t / 120));
    for (let j = 0; j < 5; j++) {
      const w = r * (5 - j) / 32;
      const x = r * .97 + l * j / 5, y = j * j * r / 240;
      box(c, day[4], x, y - w / 2, l / 5 + 1, Math.max(w, 1));
      if (j < 4) box(c, day[j ? 2 : 1], x, y - w / 2, l / 5 + 1, w * .68);
    }
    if (!(i % 4)) {
      const pulse = .5 + .5 * Math.sin(i - t / 125);
      star(c, day, r + l + r * .06, r * .08, r * (.04 + flare * pulse * .07));
    }
  }
  c.restore();
}

// Tip at the origin. A forked head and three flights, lit along the spine.
function arrow(c, light, x, y, angle, length) {
  const u = length / 36;
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(u, u);
  box(c, light[4], -35, -2, 28, 4);
  box(c, light[2], -35, -1, 28, 2);
  box(c, light[0], -35, -1, 31, 1);
  for (const sign of [-1, 1]) {
    c.scale(1, sign);
    for (let j = 0; j < 6; j++) {
      box(c, light[4], -2 * j - 2, j, 2, 1);
      if (j) box(c, light[2], -2 * j - 2, Math.max(0, j - 3), 2, Math.min(j, 3));
      if (j < 4) box(c, light[0], -2 * j - 3, 0, 2, Math.max(1, j));
    }
    for (let i = 0; i < 3; i++) for (let j = 1; j <= 4; j++)
      box(c, light[j === 4 ? 4 : j === 1 ? 0 : 2], -24 - i * 4 - j, j, 3, 1);
  }
  c.restore();
}

// How far from the nearer side of the screen the two lights rise, for an opponent
// `near` it. With little room there the outer one gives way, half off the screen at
// the most, and then the inner one: they come from two sides, never as one heap.
function apart(near, r) {
  const outer = Math.max(near - 1.55 * r, clamp(near - 0.85 * r, 0.5 * r, 1.43 * r));
  return { outer, inner: Math.max(near + 1.55 * r, outer + 2.4 * r) };
}

function heavens(c, scene) {
  const { t, day, night, art, archers, center, impact, r, sign } = scene;
  const rise = easeOut(part(t, 380, 1660)), cross = smooth(t, 1430, 2810);
  if (!rise || t > HIT + 300 || (t >= HIT && !scene.marks[0].hit)) return;
  const fold = smooth(t, JOIN, HIT), fall = part(t, JOIN, HIT) ** 2;
  const x = center.x, y = lerp(center.y, impact.y, fall);
  const flash = arch(part(t, 2580, 3340)) + arch(fold);
  const fade = 1 - part(t, HIT, HIT + 300);
  const size = r * (.22 + .78 * rise) * (1 + .055 * flash + (1 - fade) * .75);
  const tall = size * (1 - .86 * fold);
  const left = x < env.W / 2, { outer, inner } = apart(left ? x : env.W - x, r);
  for (const [i, a] of archers.entries()) {
    const from = a.dir > 0 === left ? outer : inner, away = left ? from : env.W - from;
    const X = lerp(lerp(a.me.x, away, rise), x, cross);
    const Y = lerp(a.me.y - a.me.s * 9, y, rise);
    c.save(); c.translate(X, Y); c.scale(1, tall / size);
    c.globalAlpha = Math.min(1, rise * 1.4) * fade;
    if (!i) {
      corona(c, day, size, t, flash);
      if (cross < 1) art.show(c, 'sun', 0, 0, size);
    } else if (cross < 1) {
      const m = size * (1 - .14 * cross);
      art.show(c, 'moon', 0, 0, m, m, smooth(t, 1830, 2650));
    }
    c.restore();
  }
  if (cross === 1) {
    c.save(); c.translate(x, y); c.scale(archers[0].dir, 1);
    c.globalAlpha = fade;
    art.show(c, 'rim', 0, 0, size, tall, 1 - fold);
    for (const side of [-1, 1]) {
      const light = side < 0 ? day : night;
      const theta = lerp(-.95, .18, smooth(t, 2810, HIT));
      star(c, light, side * Math.cos(theta) * size, Math.sin(theta) * tall, size * (.08 + .21 * flash));
    }
    c.restore();
  }
  if (t < LOOSE) {
    if (t > 2220) for (const a of archers) {
      const tip = arrowTip(a.me), draw = part(t, 2220, LOOSE);
      star(c, a.light, tip.x, tip.y, draw * a.me.s * 3);
    }
    return;
  }
  const flight = part(t, LOOSE, JOIN);
  for (const a of archers) {
    const { dir, tip, light } = a;
    const A = Math.atan2(center.y - tip.y, x - tip.x);
    const turn = Math.atan2(Math.sin(sign * Math.PI / 2 - A), Math.cos(sign * Math.PI / 2 - A));
    const X = lerp(tip.x, x, flight) - dir * r * .1 * fold;
    const Y = lerp(tip.y, y, flight);
    // Trace each arrow back to its bow even when the two heads touch.
    for (let i = 1; i <= 16 && fold < .5; i++) {
      const q = flight * i / 17;
      c.globalAlpha = (1 - fold * 2) * (1 - q);
      const u = r * (.018 + .035 * (1 - q));
      star(c, light, lerp(tip.x, x, q), lerp(tip.y, center.y, q) + u * Math.sin(i + t / 85), u);
    }
    c.globalAlpha = fade;
    arrow(c, light, X, Y, A + turn * fold, lerp(6 * a.me.s, r * 1.21, flight) + r * .39 * fold);
  }
  c.globalAlpha = 1;
}

function afterglow(c, { t, impact, archers, r, art, marks, sign }) {
  const k = part(t, HIT, HIT + 940);
  if (t < HIT || !marks[0].hit) return;
  const { x, y } = impact;
  if (k < 1) {
    for (let i = 0; i < 46; i++) {
      const a = i * Math.PI * 2 / 46, light = archers[i % 2].light;
      const far = easeOut(k) * (1 + 2.8 * hash(i, 4, 5)) * r;
      c.save(); c.translate(x, y); c.rotate(a);
      c.globalAlpha = 1 - k;
      box(c, light[2], far * (.35 + k * .65), 0, far * .65 * (1 - k), Math.max(1, r * .047));
      star(c, light, far, 0, r * .084 * (1 - k));
      c.restore();
    }
  }
  // Slivers of the rim reach the onlookers on their own ledges.
  for (const [i, mark] of marks.entries()) {
    if (!i) continue;
    const at = mark.seen();
    if (!at.here) continue;
    const light = archers[i % 2].light;
    if (!mark.done) {
      const end = middle(at, mark.me.bob + hoverBob(mark.me, clockNow())), q = part(t, HIT, mark.at);
      const X = lerp(x, end.x, q), Y = lerp(y, end.y, q) - r * .26 * arch(q);
      arrow(c, light, X, Y, Math.atan2(end.y - y - r * .26 * Math.PI * Math.cos(Math.PI * q), end.x - x), r * .32);
    } else if (mark.hit && t < mark.at + 260) {
      const end = middle(at);
      star(c, light, end.x, end.y, r * .22 * (1 - part(t, mark.at, mark.at + 260)));
    }
  }
  for (const [i, a] of archers.entries()) {
    const q = part(t, HIT + 60, HIT + 700 + i * 60);
    if (!q) continue;
    const hand = handPoint(a.me, a.dir > 0 ? 'R' : 'L');
    const X = lerp(x, hand.x + a.dir * 3 * a.me.s, easeOut(q));
    const Y = lerp(y, hand.y, q) - sign * arch(q) * r * 1.14;
    const u = (a.me.s * 1.4 + r * .028 * arch(q)) * (1 - smooth(t, AWAY - 140, AWAY));
    if (u > 0) {
      const light = archers[1 - i].light;
      c.save(); c.translate(X, Y - 3 * u);
      if (i) for (let j = 0; j < 8; j++) {
        c.rotate(Math.PI / 4);
        box(c, light[2], 3 * u, -u / 2, 1.25 * u, u);
      }
      art.show(c, i ? 'sun' : 'moon', 0, 0, 3 * u);
      star(c, light, 2 * a.dir * u, -2 * u, u * (1.3 + (q === 1 ? 1.4 : 0)));
      c.restore();
    }
  }
}

// Keep the ledge for a moving window, but put the feet where they are seen.
// On an interruption the duel takes over the fall from its last drawn frame.
function liftFrom(me, y = me.y) {
  const { moving } = me;
  return height => {
    const at = me.anchor && spotPoint(me, me.anchor);
    if (at) me.x = at.x;
    me.y = (at ? at.y : y) - height;
    me.moving = height > 0 || moving;
  };
}

// Both arrows arrive at once. There is no sideways kick towards either archer.
function rebound(mark, strike, dir) {
  const { me } = mark;
  const { here, y, shape, s } = mark.seen();
  if (!here) return;
  const { rot, rotAround, pose } = me, before = { ...pose };
  const lift = liftFrom(me, y);
  const high = Math.min(env.H * .27, Math.max(0, y - (shape.bh + shape.leg + 3) * s));
  strike.claim?.(me);
  Object.assign(pose, { eyes: 'closed', legs: 'spread', armL: 'up', armR: 'up' });
  me.rotAround = 'center';
  return t => {
    if (!mark.seen().here) return;
    const spin = part(t, HIT, HIT + 780), bounce = part(t, HIT + 780, END);
    lift(high * 4 * (spin * (1 - spin) + .16 * bounce * (1 - bounce)));
    me.rot = dir * Math.PI * 2 * spin;
    if (t >= END) {
      Object.assign(me, { rot, rotAround });
      Object.assign(pose, before);
    }
  };
}

function pose(a, t, center, i) {
  const { me, dir } = a, p = me.pose, look = dir > 0 ? 'right' : 'left';
  const nod = arch(part(t, i * 210, 390 + i * 210)), bow = t > 1160 && t < HIT + 240;
  const lift = arch(part(t, i ? 2080 : 1390, i ? 3650 : 4010));
  const kick = arch(part(t, LOOSE, LOOSE + 320));
  a.lift(a.height * lift);
  me.rot = dir * (.21 * nod - .16 * lift - .19 * kick + .18 * arch(part(t, HIT + 560 + i * 60, AWAY)));
  setShape(me, bow ? 'side' : 'normal', bow ? 'side' : 'front', dir);
  // Before the end both turn to the opponent, for the step back that follows: narrower
  // first, then from the side, as wide as they were.
  if (t >= AWAY) me.target = { ...a.before.shape, view: 'side', face: dir };
  else if (t >= TURN) me.target.bw -= 2;
  p.eyes = nod > .75 ? 'closed' : t > 570 && t < JOIN ? (center.y < me.y ? 'up' : 'down') : look;
  p.legs = lift > .12 ? 'spread' : 'stand';
  p.variant = bow ? 'nobow' : null;
  p.grip = bow ? (t > 2220 && t < LOOSE ? 'bowDrawn' : 'bowUp') : null;
  p.armR = p.armL = 'side';
  if (bow) {
    const aim = aimAt(me, center);
    p.armR = lerp(.36, aim, smooth(t, 1310, 2570) * (1 - smooth(t, JOIN, HIT + 210))) + .15 * kick;
  } else if (t > 330 + i * 110 && t < 1150 || t > HIT + 370 && t < AWAY) {
    p[dir > 0 ? 'armR' : 'armL'] = 'up';
  }
  if (!a.tip && t >= LOOSE) a.tip = arrowTip(me);
}

async function play(g, gF, targets, strike) {
  if (!targets.length) return;
  const day = sunOf(g.me), night = moonOf(gF.me), dark = shade(night[4], .23);
  const archers = [g, gF].map(({ me }, i) => ({
    me, light: i ? night : day, dir: Math.sign(targets[0].x - me.x) || 1,
    gen: me.gen, pose: { ...me.pose }, lift: liftFrom(me),
    height: Math.min(Math.max(0, me.y - 19 * me.s), env.H * (i ? .14 : .1)),
    before: { rot: me.rot, target: me.target, view: me.view, face: me.face, shape: { ...me.shape }, nextMorph: me.nextMorph },
  }));
  const marks = targets.map((me, i) => ({ me, seen: lastSeen(me), at: i ? HIT + 185 + 310 * Math.abs(me.x - targets[0].x) / env.W : HIT }));
  const art = pictures(day, night, dark);
  const scene = { owner: g.me, kind: 'eclipse', aboveFloor: true, day, night, dark, art, archers, marks,
    draw() {
      if (!scene.center) return;
      const c = env.ctx;
      c.save(); c.imageSmoothingEnabled = false;
      sky(c, scene);
      heavens(c, scene);
      afterglow(c, scene);
      c.restore();
    } };
  props.add(scene);
  let tumble;
  try {
    let next = 0;
    const names = ['sun', 'moon', 'shadow', 'rim'];
    await animate(END, g, k => {
      still(gF);
      if (next < names.length) art.make(names[next++]);
      const t = scene.t = k * END, foe = targets[0];
      if (!marks[0].done) {
        const seen = marks[0].seen();
        const at = scene.impact = middle(seen, seen.here ? foe.bob + hoverBob(foe, clockNow()) : 0), bottom = floorY();
        const sign = scene.sign ??= at.y < bottom * .39 ? -1 : 1;
        const room = sign > 0 ? at.y : bottom - at.y;
        scene.r = Math.min(room * .286, env.W * .165, 350 * env.unit);
        scene.center = { x: at.x, y: at.y - sign * room * .59 };
      }
      archers.forEach((a, i) => pose(a, t, scene.center, i));
      for (const m of marks) {
        if (!m.done && t >= m.at) {
          m.done = true;
          m.hit = strike(m.me);
          if (m === marks[0] && m.hit) tumble = rebound(m, strike, archers[0].dir);
        }
      }
      tumble?.(t);
    });
  } finally {
    props.delete(scene);
    art.release();
    tumble?.(END);
    for (const a of archers) if (a.me.gen === a.gen) {
      a.lift(0);
      Object.assign(a.me.pose, a.pose);
      Object.assign(a.me, a.before);
    }
  }
}

export default { label: 'Eclipse', together: { stand: 'across', thrown: true, play } };
