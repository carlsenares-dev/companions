// Queen of spring. One seed, a very long wait, then a flower big enough to swallow somebody whole.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash, Cancelled } from '../core.js';
import { cast, setShape, handPoint, rigOf } from '../companion.js';
import { props } from '../stage.js';
import { floorY, windowList } from '../world.js';
import { fallDown } from '../travel.js';
import { duelOn } from '../duel.js';
import { sprite, blit } from '../pixels.js';
import { bloomOf, flowerPx } from './blossoms.js';
import { flowerArt, unit } from './royalbloom.js';

const BITE = 6180, SPIT = 7410, END = 9680;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
const heart = sprite('.p.p.\nprrrp\n.rrr.\n..r..', { p: '#FF8DA0', r: '#ED265A' }, -2, -4);
const height = o => (o.shape.bh + o.shape.leg) * o.s;

function sparkle(x, y, s, color) {
  const { ctx } = env;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - 1.5 * s), Math.round(y - s / 2), 3 * s, s);
  ctx.fillRect(Math.round(x - s / 2), Math.round(y - 2.5 * s), s, 5 * s);
}

function winter(me, dir, t) {
  const { W, H, ctx } = env, s = me.s, cold = part(t, 230, 930) * (1 - part(t, 2720, 3280));
  if (!cold) return;
  ctx.save();
  ctx.globalAlpha = cold * 0.26; ctx.fillStyle = '#29477B'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = cold;
  const reach = easeOut(part(t, 430, 1740)) * W;
  function ice(l, r, y) {
    const a = Math.round(Math.max(0, l, me.x - reach)), b = Math.round(Math.min(W, r, me.x + reach));
    if (b <= a || y < s || y > floorY()) return;
    ctx.fillStyle = '#D5F5FF'; ctx.fillRect(a, y - s, b - a, s);
    ctx.fillStyle = '#FFFFFF';
    for (let x = Math.ceil(a / (5 * s)) * 5 * s; x < b - s; x += 5 * s) {
      if (hash(x, y, 4) < 0.45) ctx.fillRect(x, y - 2 * s, s, s);
    }
  }
  ice(0, W, floorY());
  for (const w of windowList()) if (w.r - w.l > 24 * s) ice(w.l, w.r, w.t);
  for (let i = 0; i < 50; i++) {
    const x = W * hash(i, 2, 4) + 4 * s * Math.sin(t / 450 + i), y = (H * hash(i, 6, 8) + t * H / 3700) % H;
    if (i % 6) ctx.fillRect(Math.round(x), Math.round(y), s, s);
    else sparkle(x, y, s, '#FFFFFF');
  }
  for (let i = 0; i < 17; i++) {
    const k = part(t, 230 + i * 18, 970 + i * 18);
    if (k === 1) continue;
    ctx.globalAlpha = 1 - k;
    sparkle(me.x + dir * s * (6 + k * 36), me.y - s * (7 + k * (i - 5)), s, '#FFFFFF');
  }
  ctx.restore();
}

function gardener(me, dir, t) {
  const p = me.pose, kneel = part(t, 1030, 1360) - part(t, 1850, 2120), pat = wave(t, 1470, 1810);
  const check = t > 2140 && t < 2770, pick = part(t, 8660, 8910) - part(t, 8910, 9150);
  setShape(me, check ? 'normal' : kneel > 0.6 || pick > 0.55 ? 'sideSquash' : 'side', check ? 'front' : 'side', dir);
  p.eyes = check || kneel || pick ? 'down' : t > 2900 && t < 8230 ? 'up' : t < 440 || t > 9150 ? 'closed' : 'center';
  p.grip = t > 900 && t < 9130 ? 'none' : null;
  p.armR = check ? 'crossed' : t > 2770 && t < 3600 ? 'up' : t > 960 && t < 1890 ? 1.6 - kneel + pat : pick ? 0.7 : 'side';
  p.armL = check ? 'reach' : 'side';
  me.rot = dir * (0.32 * kneel + 0.27 * pick + 0.1 * wave(t, 230, 720) - 0.16 * wave(t, 2790, 3700));
  me.jump = me.s * (4 * wave(t, 2810, 3330) + 2 * wave(t, BITE, BITE + 330));
}

// Each passenger stays anchored to the surface it will come back to. The jump and turn are put on
// just before it is drawn, after the duel's own trembling and the little steps it takes backwards.
function passenger(foe, i) {
  const gen = foe.gen, duel = duelOn(), fighter = duel?.fighters.includes(foe);
  const saved = { eyes: foe.pose.eyes, armL: foe.pose.armL, armR: foe.pose.armR };
  const last = {}, put = values => Object.assign(foe, Object.assign(last, values));
  const o = { foe, i, delay: i * 83, pops: duel && !(duel.friendly && fighter),
    get here() { return !o.gone && foe.gen === gen && !foe.held && foe.alpha >= 0.5 && cast.includes(foe); },
    restore(cut) {
      if (o.gone) return;
      const up = foe.jump === last.jump ? foe.jump : 0, fall = cut && o.here && up > 0 && !fighter;
      o.gone = true;
      if (foe.gen !== gen || foe.held) return;
      if (last.x !== undefined && last.x === foe.x) foe.x = o.home;
      for (const [k, value] of Object.entries({ rot: 0, jump: 0, sink: 0, rotAround: 'feet' })) if (foe[k] === last[k]) foe[k] = value;
      if (!duel || !o.struck) Object.assign(foe.pose, saved);
      if (fall) {
        Object.assign(foe, { anchor: null, y: foe.y - up });
        fallDown({ me: foe, n: gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
      }
    },
    ride(t, now) {
      if (!o.here) { o.restore(false); return; }
      if (t < 2750) {
        if (t > 720) put({ rot: 0.065 * Math.sin(t / 24) });
        return;
      }
      if (last.x === foe.x) foe.x = o.home;
      o.home = foe.x;
      const { x, y, size, open, rise } = bloom(o, t);
      const flight = part(t, SPIT, SPIT + 980), hop = wave(t, SPIT + 980, SPIT + 1190);
      const tall = Math.max(height(foe), -rigOf(foe, now).hatTop * foe.s);
      const happy = t > 4130 && t < 4850;
      if (!o.struck || !duel) Object.assign(foe.pose, { eyes: happy || t > 5100 ? 'closed' : 'wide', armL: happy ? 'side' : 'up', armR: happy ? 'side' : 'up' });
      const inside = t > 5120 && t < SPIT;
      let feet = lerp(foe.y, Math.max(tall + 2 * foe.s, y - (28 - open * 23) * size), rise);
      if (t >= SPIT) {
        o.launch ??= { x, y: y - 11 * size };
        const toward = Math.sign(env.W / 2 - o.home) || 1, high = Math.max(tall + 6 * foe.s, env.H * 0.15);
        const peak = Math.min(o.launch.y, foe.y, high);
        feet = peak + (flight < 0.36 ? (o.launch.y - peak) * (1 - flight / 0.36) ** 2 : (foe.y - peak) * ((flight - 0.36) / 0.64) ** 2) - hop * 4 * foe.s;
        put({ x: lerp(o.launch.x, o.home, flight) + toward * env.H * 0.14 * Math.sin(flight * Math.PI) });
      } else if (rise) put({ x });
      put({ jump: foe.y - feet, rotAround: 'center', rot: flight > 0 && flight < 1 ? flight * Math.PI * 2 : 0,
        sink: inside ? (env.H + tall * 2) / height(foe) : 0 });
    } };
  return o;
}

// First the bud, then a soft seat. One slow sideways chew, a pause, then the hard one.
function bloom(o, t) {
  const { foe, i, delay } = o, ground = floorY(), u = unit() * (i ? 0.39 : 1);
  const rise = easeInOut(part(t, 2720 + delay, 3640 + delay)), gone = easeInOut(part(t, 7690, 8430));
  const open = easeOut(part(t, 3520 + delay * 0.6, 4180 + delay * 0.6)) - easeInOut(part(t, 4880, 5250)) + easeOut(part(t, 7330, 7620));
  const soft = wave(t, 5260, 5830), bite = easeInOut(part(t, 6010, BITE)) - easeInOut(part(t, 6420, 6940));
  const gulp = part(t, 6820, 7410), swallow = Math.sin(gulp * Math.PI);
  const grow = (1 - gone) * rise, size = u * grow * (0.88 + 0.11 * open + 0.38 * bite - 0.22 * swallow);
  const tilt = 0.05 * Math.sin(t / 330 + i) + 0.37 * soft - 0.21 * wave(t, 5790, 6170) + 0.1 * bite;
  const root = { x: o.home ?? foe.x, y: ground };
  const inset = Math.min(env.W / 2, 28 * u), sway = clamp(root.x, inset, env.W - inset) - root.x;
  const x = root.x + grow * (sway + u * (1.3 * Math.sin(t / 340 + i) + 5 * soft - 4 * bite));
  const reach = i ? env.H * (0.29 + 0.083 * (i % 3)) : ground - 37 * u;
  const y = ground - grow * (reach + u * (2 * wave(t, 3400 + delay, 3910 + delay) - 6 * soft - 4 * bite - 8 * swallow));
  return { x, y, size, root, grow, tilt, open, bite: bite + 0.48 * soft, gulp, rise };
}

// At the bite the six seeds fly out on spokes of pollen.
function pollen(art, x, y, u, t) {
  const { ctx } = env, k = part(t, BITE, BITE + 840), { ink } = art;
  ctx.save();
  ctx.globalAlpha = 1 - k * k;
  for (let i = 0; i < 36; i++) {
    const a = i * Math.PI / 18 + 0.08, d = (18 + easeOut(k) * (16 + 26 * hash(i, 4, 3))) * u;
    const px = x + d * Math.cos(a), py = y + d * Math.sin(a) + 18 * u * k * k;
    if (i % 6 === 0) art.seed(px, py, 1.25 * u, a + 1.57 + k);
    else sparkle(px, py, Math.max(1, Math.round(u * (i % 3 ? 0.42 : 0.85))), i % 2 ? ink.G : ink.g);
  }
  ctx.restore();
}

function flowers(me, list, art, dir) {
  const colors = bloomOf(me), { ctx } = env, s = me.s;
  const little = flowerPx('star', colors), pink = flowerPx('cup', colors);
  const scene = { owner: me, kind: 'queenbloom', t: 0, list,
    draw(now) {
      const t = scene.t;
      winter(me, dir, t);
      for (const o of list) o.ride(t, now);
      paint(t, false);
    },
    drawFront(now) {
      const t = scene.t;
      paint(t, true);
      const q = handPoint(me, 'R'), x = me.x + dir * 7 * s;
      if (t > 900 && t < 2850) {
        const k = easeInOut(part(t, 1140, 1470));
        art.seed(lerp(q.x, x, k), lerp(q.y, me.y, k), s);
      }
      if (t > 8400 && t < 9140) {
        const k = easeInOut(part(t, 8910, 9140));
        blit(little, lerp(x, q.x, k), lerp(me.y, q.y, k), s, now, null);
      }
      for (const { here, foe, i } of list) {
        if (!here) continue;
        const top = foe.bbox?.t ?? foe.y - foe.jump - height(foe);
        if (t > 4170 && t < 4910) blit(heart, foe.x, top - s * (2 + 8 * part(t, 4170, 4910)), s, now, null);
        if (t > 8020 && t < 9450) art.seed(foe.x, top - 7 * s * wave(t, 8300, 8720), s);
        if (t > 8390) for (let j = -4; j <= 4; j++) {
          const k = part(t, 8390 + Math.abs(j) * 55, 8620 + Math.abs(j) * 55) - part(t, 9250, END);
          if (j && k > 0) blit((j + i) % 2 ? pink : little, foe.x + j * 5 * s, foe.y, Math.ceil(s * k), now, null);
        }
      }
    } };
  function paint(t, front) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      if (!o.here) continue;
      const { x, y, size, root, grow, tilt, open, bite, gulp } = bloom(o, t);
      if (size < 0.1) continue;
      if (!front) art.stem(x, y, root, unit() * (i ? 0.39 : 1) * grow, grow, gulp);
      art.head(x, y, size, tilt, open, bite, front);
      if (front && t >= BITE && t < BITE + 840) pollen(art, x, y - size * 14, size, t);
    }
    ctx.restore();
  }
  return scene;
}

async function ultra(g, targets, strike) {
  const me = g.me, dir = Math.sign(targets[0]?.x - me.x) || 1, art = flowerArt(me);
  const list = targets.filter(Boolean).map(passenger), scene = flowers(me, list, art, dir);
  const pose = { ...me.pose }, { shape, target, view, face, rot, jump } = me;
  props.add(scene);
  try {
    await animate(END, g, k => {
      const t = scene.t = k * END;
      gardener(me, dir, t);
      // A spectator vanishes as soon as the duel gets it back. Keep it until it lands.
      for (const o of list) if (!o.struck && t >= (o.pops ? SPIT + 980 : BITE)) {
        o.struck = true;
        strike(o.foe);
      }
    });
  } finally {
    props.delete(scene);
    art.release();
    for (const o of list) o.restore(scene.t < END);
    Object.assign(me.pose, pose);
    Object.assign(me, { shape, target, view, face, rot, jump });
  }
}

export default { label: 'Queen of spring', ultra };
