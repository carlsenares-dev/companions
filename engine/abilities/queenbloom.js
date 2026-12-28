// One seed grows a flower that chews and spits its guest back out. If it misses, it snaps shut on air and wilts.
import { env, clamp, easeOut, easeInOut, lerp, hash, Cancelled } from '../core.js';
import { cast, setShape, handPoint, rigOf, drawCompanion } from '../companion.js';
import { props } from '../stage.js';
import { thinkPixels } from '../props.js';
import { floorY, windowList } from '../world.js';
import { fallDown } from '../travel.js';
import { duelOn } from '../duel.js';
import { sprite, blit } from '../pixels.js';
import { bloomOf, flowerPx } from './blossoms.js';
import { flowerArt, unit } from './royalbloom.js';

import { animateUntil, emptyPlace, room } from './miss.js';

const LIFT = 2750, MISS_END = 3870;
const BITE = 6180, SPIT = 7410, END = 9680;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const wave = (t, a, b) => Math.sin(Math.PI * part(t, a, b));
const heart = sprite('.pp.pp.\npwwpprp\npwprrrp\n.prrrp.\n..prp..\n...p...', { w: '#FFFFFF', p: '#FFE593', r: '#FA3673' }, -3, -6);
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
  ctx.beginPath(); ctx.rect(0, 0, W, floorY()); ctx.clip();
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
  const check = t > 2040 && t < 2770, pick = part(t, 8540, 8790) - part(t, 8880, 9150);
  setShape(me, check ? 'normal' : kneel > 0.6 || pick > 0.55 ? 'sideSquash' : 'side', check ? 'front' : 'side', dir);
  p.eyes = check || kneel || pick ? 'down' : t > 2900 && t < 8230 ? 'up' : t < 440 || t > 9150 ? 'closed' : 'center';
  p.grip = t > 900 ? 'none' : null;
  const surprise = t > 6040 && t < 6730;
  p.armR = check ? 'crossed' : surprise || t > 2770 && t < 3600 ? 'up' : t > 960 && t < 1890 ? 1.6 - kneel + pat : t > 8500 ? 1.69 - pick : 'side';
  p.armL = check ? 'reach' : surprise ? 'up' : 'side';
  me.rot = dir * (0.32 * kneel + 0.27 * pick + 0.1 * wave(t, 230, 720) - 0.16 * wave(t, 2790, 3700));
  me.jump = me.s * (4 * wave(t, 2810, 3330) + 6 * wave(t, BITE, BITE + 480));
}

function plant(me, dir, art, t) {
  if (t <= 900 || t >= 3070) return;
  const q = handPoint(me, 'R'), s = me.s, x = me.x + dir * 7 * s, k = easeInOut(part(t, 1140, 1470));
  art.seed(lerp(q.x, x, k), lerp(q.y, me.y, k), s * (1.3 - 0.4 * wave(t, 1550, 1780)) * (1 - part(t, 2690, 2870)));
  if (t > 2040 && t < 2770 && me.bbox) blit(thinkPixels(t - 2040, 0), me.x, me.bbox.t, s, t, null);
  if (t > 2510) sparkle(x, me.y - 5 * s, Math.round(2 * s * wave(t, 2510, 3070)), art.ink.g);
}

// Each passenger stays anchored to the surface it will come back to. The jump and turn are put on
// just before it is drawn, after the duel's own trembling and the little steps it takes backwards.
function passenger(target, i) {
  let foe = target;
  const gen = foe.gen, duel = duelOn(), fighter = duel?.fighters.includes(foe);
  const saved = { eyes: foe.pose.eyes, armL: foe.pose.armL, armR: foe.pose.armR };
  const last = {}, put = values => { Object.assign(last, values); Object.assign(foe, values); };
  const o = { i, delay: i * 83,
    get foe() { return foe; },
    get here() { return !o.gone && target.gen === gen && !target.held && (target.alpha >= 0.5 || !!o.picture) && cast.includes(target); },
    bite(strike) {
      // The duel makes spectators and defeated enemies pop before the spit. Keep the look they
      // had at the bite for the flight, only while the same run is waiting to bring them back.
      if (o.here && duel && !(duel.friendly && fighter)) {
        o.picture = { ...foe, pose: { ...foe.pose }, shape: { ...foe.shape }, hit: null, tint: null };
      }
      o.struck = true;
      strike(target);
    },
    restore(cut) {
      if (o.gone) return;
      const up = foe.jump === last.jump ? foe.jump : 0, fall = cut && duel && o.here && up > 0 && !fighter;
      o.gone = true;
      o.resetX();
      if (foe !== target) return;
      if (foe.rot === last.rot && foe.rotAround === last.rotAround) foe.rotAround = 'feet';
      for (const [k, value] of Object.entries({ rot: 0, jump: 0, sink: 0 })) if (foe[k] === last[k]) foe[k] = value;
      if (foe.gen !== gen || foe.held) return;
      if (!duel || !o.struck) Object.assign(foe.pose, saved);
      if (fall) {
        Object.assign(foe, { anchor: null, x: o.airX ?? foe.x, y: foe.y - up });
        fallDown({ me: foe, n: gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
      }
    },
    // The sideways offset belongs only to the picture. Leaving it on would make follow()
    // think the window had moved underneath the passenger at the next frame.
    resetX() {
      if (last.x !== undefined && foe.x === last.x) foe.x = o.home;
      delete last.x;
    },
    ride(t, now) {
      if (!o.here) { o.restore(false); return; }
      if (o.picture && target.alpha < 0.5 && foe === target) {
        if (target.sink === last.sink) target.sink = 0;
        if (target.jump === last.jump) target.jump = 0;
        foe = o.picture;
      }
      if (foe !== target) {
        if (target.alpha >= 0.5 || t > 8900) { o.restore(false); return; }
        foe.alpha = 1 - part(t, 8620, 8900);
      }
      if (t < 2750) {
        return;
      }
      o.resetX();
      o.home = foe.x;
      const { x, y, size, open, rise } = o.bloom = bloom(o, t);
      const flight = part(t, SPIT, SPIT + 980), hop = wave(t, SPIT + 980, SPIT + 1190);
      const tall = Math.max(height(foe), -rigOf(foe, now).hatTop * foe.s);
      const happy = t > 4130 && t < 4850;
      if (!o.struck || !duel) Object.assign(foe.pose, { eyes: happy || t > 5100 ? 'closed' : 'wide', armL: happy ? 'side' : 'up', armR: happy ? 'side' : 'up' });
      const inside = t > 5120 && t < SPIT;
      const seat = y - (t < 4880 ? 28 - open * 23 : 5 + 6 * (1 - open)) * size;
      let feet = Math.max(Math.min(foe.y, tall + 2 * foe.s), Math.min(foe.y, seat));
      if (t > 3600 + o.delay) feet = lerp(feet, seat, easeInOut(part(t, 3600 + o.delay, 4110 + o.delay)));
      if (t >= SPIT) {
        o.launch ??= { x, y: y - 11 * size };
        const high = Math.max(tall + 6 * foe.s, env.H * 0.15);
        const peak = Math.min(o.launch.y, foe.y, high);
        feet = peak + (flight < 0.36 ? (o.launch.y - peak) * (1 - flight / 0.36) ** 2 : (foe.y - peak) * ((flight - 0.36) / 0.64) ** 2) - hop * 4 * foe.s;
        put({ x: lerp(o.launch.x, o.home, flight) });
      } else if (rise) put({ x });
      o.airX = foe.x;
      const turning = flight > 0 && flight < 1;
      put({ jump: foe.y - feet, rotAround: turning ? 'center' : 'feet', rot: turning ? flight * Math.PI * 2 : 0,
        sink: inside ? (env.H + tall * 2) / height(foe) : 0 });
    } };
  return o;
}

// The roots stay where the guests stand. Give the smaller heads room to open and keep
// the ones next to the big flower below its skirt, so we can see all the passengers.
function makeRoom(list) {
  const first = list[0], others = list.slice(1).filter(o => o.here);
  if (!others.length) return;
  const u = unit(), scale = Math.min(0.39, 2 / others.length);
  const gap = Math.min(env.W / others.length, 56 * u * scale);
  const mid = first.here ? clamp(first.foe.x, 28 * u, env.W - 28 * u) : Infinity;
  others.sort((a, b) => a.foe.x - b.foe.x);
  let left = gap / 2;
  for (const [j, o] of others.entries()) {
    const right = env.W - gap * (others.length - j - 0.5);
    const x = clamp(o.foe.x, left, right);
    o.across = x - o.foe.x;
    o.short = Math.abs(mid - x) < 32 * u;
    o.scale = o.short ? Math.min(scale, 0.28) : scale;
    left = x + gap;
  }
}

// First the bud, then a soft seat. One slow sideways chew, a pause, then the hard one.
function bloom(o, t) {
  const { foe, i, delay } = o, ground = floorY(), u = unit() * (o.scale ?? 1);
  const rise = easeInOut(part(t, 2720 + delay, 3640 + delay)), gone = easeInOut(part(t, 7690, 8430));
  const open = easeOut(part(t, 3520 + delay * 0.6, 4180 + delay * 0.6)) - easeInOut(part(t, 4880, 5250)) + easeOut(part(t, 7330, 7620));
  const soft = wave(t, 5260, 5830), bite = easeInOut(part(t, 6010, BITE)) - easeInOut(part(t, 6420, 6940));
  const gulp = part(t, 6820, 7410), swallow = Math.sin(gulp * Math.PI);
  const grow = (1 - gone) * rise, size = u * grow * (0.88 + 0.11 * open + 0.38 * bite - 0.22 * swallow);
  const root = { x: o.home ?? foe.x, y: ground };
  const lean = (Math.sign(env.W / 2 - root.x) || 1) * (easeInOut(part(t, 6890, 7360)) - easeInOut(part(t, 7530, 8010)));
  const tilt = 0.05 * Math.sin(t / 330 + i) + 0.42 * soft - 0.27 * wave(t, 5790, 6170) + 0.1 * bite + lean * (0.41 - 0.78 * part(t, 7260, 7490));
  const inset = Math.min(env.W / 2, 28 * u), sway = clamp(root.x + (o.across ?? 0), inset, env.W - inset) - root.x;
  const x = root.x + grow * (sway + u * (1.3 * Math.sin(t / 340 + i) + 6 * soft - 4 * bite + 23 * lean));
  const reach = i ? env.H * (o.short ? 0.17 : 0.28 + 0.09 * (i % 3)) : ground - 37 * u;
  const y = ground - grow * (reach + u * (2 * wave(t, 3400 + delay, 3910 + delay) - 6 * soft - 4 * bite - 8 * swallow));
  const flex = 0.11 * Math.sin(t / 190 + i) + 0.39 * soft - 0.52 * wave(t, 6030, 6610) + 0.5 * swallow;
  return { x, y, size, root, grow, tilt, open, bite: bite + 0.36 * soft, gulp, rise, flex };
}

// At the bite the six seeds fly out on spokes of pollen. The calyx recoils underneath them.
function pollen(art, x, y, u, t, small = false) {
  const { ctx } = env, k = part(t, BITE, BITE + 970), { ink } = art;
  ctx.save();
  ctx.globalAlpha = 1 - k * k;
  const n = small ? 18 : 54;
  for (let i = 0; i < n; i++) {
    const a = i * Math.PI * 2 / n + 0.19, along = Math.cos(a), up = Math.sin(a);
    const d = (12 + easeOut(k) * (20 + 26 * hash(i, 4, 3))) * u;
    const px = x + d * along, py = y + d * up + 22 * u * k * k;
    if (i % (n / 6) === 0) art.seed(px, py, 1.25 * u, a + Math.PI / 2 + k);
    else if (!small && i % 6 === 2) art.petal(px, py, 0.32 * u, a + 7 * k);
    else sparkle(px, py, Math.max(1, Math.round(u * (i % 3 ? 0.5 : 1))), i % 2 ? '#FF922A' : ink.g);
    if (!small && i % 3 === 0 && k < 0.62) {
      const start = u * (12 + k * 20);
      art.ray(x + start * along, y + start * up, u * (1 - k) * (i % 2 ? 0.78 : 1.15), a + Math.PI / 2);
    }
  }
  ctx.restore();
}

function flowers(me, list, art, dir) {
  const colors = bloomOf(me), s = me.s;
  const little = flowerPx('star', colors), pink = flowerPx('cup', colors);
  const scene = { owner: me, kind: 'queenbloom', t: 0, list,
    draw(now) {
      const t = scene.t;
      art.prepare();
      winter(me, dir, t);
      if (scene.empty) list[0].bloom = missedBloom(scene.empty, t);
      else for (const o of list) o.ride(t, now);
      // A ripple of crocuses carries spring from the seed to the first stalk.
      if (t > 2590 && t < 4090 && list[0]?.here) {
        const from = me.x + dir * 7 * s, to = list[0].home ?? list[0].foe.x;
        const count = Math.min(20, Math.ceil(Math.abs(to - from) / (6 * s)));
        for (let j = 0; j < count; j++) {
          const k = j / count, at = t - k * 490, size = Math.round(s * wave(at, 2590, 3600));
          if (size) blit(j % 3 ? pink : little, lerp(from, to, k), floorY(), size, now, null);
        }
      }
      paint(t, false);
      for (const o of list) if (o.here && o.picture === o.foe && t >= SPIT) drawCompanion(o.foe, now);
    },
    drawFront(now) {
      const t = scene.t;
      paint(t, true);
      plant(me, dir, art, t);
      if (t > 8400) {
        const q = handPoint(me, 'R'), x = me.x + dir * 7 * s, k = easeInOut(part(t, 8800, 9090));
        blit(little, lerp(x, q.x, k), lerp(me.y, q.y, k), s * 1.5, now, null);
      }
      for (const { here, foe, i } of list) {
        if (!here || scene.empty) continue;
        const top = foe.bbox?.t ?? foe.y - foe.jump - height(foe);
        if (t > 4170 && t < 4910) blit(heart, foe.x, top - s * (2 + 8 * part(t, 4170, 4910)), s, now, null);
        if (t > 7790 && t < 9570) art.seed(foe.x, top - 8 * s * wave(t, 7810, 8320) - 6 * s * wave(t, 8370, 8800), s * 1.32);
        if (t > 8390) for (let j = -4; j <= 4; j++) {
          const k = part(t, 8390 + Math.abs(j) * 55, 8620 + Math.abs(j) * 55) - part(t, 9250, END);
          if (j && k > 0) blit((j + i) % 2 ? pink : little, foe.x + j * 5 * s, foe.y, Math.ceil(s * k), now, null);
        }
      }
      if (!scene.empty) for (const o of list) o.resetX();
    } };
  function paint(t, front) {
    const { ctx } = env;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (!o.here || !o.bloom) continue;
      const { x, y, size, root, grow, tilt, open, bite, gulp, flex } = o.bloom;
      if (size < 0.1) continue;
      if (!front) art.stem(x, y, root, unit() * (o.scale ?? 1) * grow, grow, gulp, flex);
      art.head(x, y, size, tilt, open, bite, front);
      if (front && t >= BITE && t < BITE + 970) {
        o.burst ??= { x, y: y - 12 * size, size };
        pollen(art, o.burst.x, o.burst.y, o.burst.size, t, i !== 0);
      }
    }
    ctx.restore();
  }
  return scene;
}

// The bud grows straight up through the empty mark. Even at an edge it stays
// within the space between the two places where the other god can land.
function missedBloom({ x, y }, t) {
  const ground = floorY(), grow = easeOut(part(t, LIFT, 3170)) * (1 - easeInOut(part(t, 3460, MISS_END)));
  const open = wave(t, 2820, 3320), tilt = 0.62 * easeInOut(part(t, 3320, 3720));
  const size = Math.min(unit() * 0.59, room() / 42, y / 38) * grow;
  return { x, y: lerp(ground, Math.min(ground * 0.49, y), grow), size, root: { x, y: ground },
    grow, tilt, open, bite: wave(t, 3280, 3520), gulp: 0, flex: tilt };
}

async function ultra(g, targets, strike, slips = () => null) {
  const me = g.me, dir = Math.sign(targets[0]?.x - me.x) || 1, art = flowerArt(me);
  const list = targets.filter(Boolean).map(passenger), scene = flowers(me, list, art, dir);
  const pose = { ...me.pose }, shape = { ...me.shape }, { target, view, face, rot, jump } = me;
  props.add(scene);
  try {
    await animateUntil(END, g, k => {
      const t = k * END;
      if (scene.t < 2290 && t >= 2290 && list.length === 1) {
        scene.empty = emptyPlace(slips, targets[0], LIFT - t);
        if (scene.empty) list[0] = { foe: scene.empty, here: true, i: 0 };
      }
      if (!scene.empty && scene.t < 2720 && t >= 2720) makeRoom(list);
      scene.t = t;
      gardener(me, dir, t);
      if (scene.empty) {
        me.pose.eyes = 'wide';
        me.rot += dir * 0.26 * wave(t, 3240, MISS_END);
        return t >= MISS_END;
      }
      for (const o of list) if (!o.struck && t >= BITE) o.bite(strike);
    });
  } finally {
    props.delete(scene);
    art.release();
    if (!scene.empty) for (const o of list) o.restore(scene.t < END);
    Object.assign(me.pose, pose);
    Object.assign(me, { shape, target, view, face, rot, jump });
  }
}

export default { label: 'Queen of spring', ultra, clear: () => [{ side: 1 }, { side: -1 }] };
