// Queen of spring. One seed, a very long wait, then a flower big enough to swallow somebody whole.
import { env, animate, clamp, easeOut, easeInOut, lerp, hash, Cancelled, clockNow } from '../core.js';
import { cast, setShape, handPoint, rigOf, drawCompanion } from '../companion.js';
import { props } from '../stage.js';
import { thinkPixels } from '../props.js';
import { floorY, windowList } from '../world.js';
import { fallDown } from '../travel.js';
import { duelOn } from '../duel.js';
import { sprite, blit } from '../pixels.js';
import { bloomOf, flowerPx } from './blossoms.js';
import { flowerArt, unit } from './royalbloom.js';
import { before, flies, clash } from './godsclash.js';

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
        if (t > 720) put({ rot: 0.065 * Math.sin(t / 24) });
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
      for (const o of list) o.ride(t, now);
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
        if (!here) continue;
        const top = foe.bbox?.t ?? foe.y - foe.jump - height(foe);
        if (t > 4170 && t < 4910) blit(heart, foe.x, top - s * (2 + 8 * part(t, 4170, 4910)), s, now, null);
        if (t > 7790 && t < 9570) art.seed(foe.x, top - 8 * s * wave(t, 7810, 8320) - 6 * s * wave(t, 8370, 8800), s * 1.32);
        if (t > 8390) for (let j = -4; j <= 4; j++) {
          const k = part(t, 8390 + Math.abs(j) * 55, 8620 + Math.abs(j) * 55) - part(t, 9250, END);
          if (j && k > 0) blit((j + i) % 2 ? pink : little, foe.x + j * 5 * s, foe.y, Math.ceil(s * k), now, null);
        }
      }
      for (const o of list) o.resetX();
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

async function ultra(g, targets, strike) {
  const me = g.me, dir = Math.sign(targets[0]?.x - me.x) || 1, art = flowerArt(me);
  const list = targets.filter(Boolean).map(passenger), scene = flowers(me, list, art, dir);
  const pose = { ...me.pose }, shape = { ...me.shape }, { target, view, face, rot, jump } = me;
  props.add(scene);
  try {
    await animate(END, g, k => {
      const t = k * END;
      if (scene.t < 2720 && t >= 2720) makeRoom(list);
      scene.t = t;
      gardener(me, dir, t);
      for (const o of list) if (!o.struck && t >= BITE) o.bite(strike);
    });
  } finally {
    props.delete(scene);
    art.release();
    for (const o of list) o.restore(scene.t < END);
    Object.assign(me.pose, pose);
    Object.assign(me, { shape, target, view, face, rot, jump });
  }
}

// In a duel of gods the central petal, thirty squares from the calyx, stops just short.
function pointed(art, root, tip, tilt, size, open) {
  const { ctx } = env, x = tip.x - 30 * size * Math.sin(tilt), y = tip.y + 30 * size * Math.cos(tilt);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
  art.stem(x, y, root, size, 1);
  art.head(x, y, size, tilt, open, 0, false);
  art.head(x, y, size, tilt, open, 0, true);
  ctx.restore();
}

// The head droops first, the stem folds after it. One last petal rocks down onto the victor.
function wilts(me, art, root, tip, tilt, size, foe) {
  const since = clockNow(), dir = Math.sign(tilt);
  const wilt = { kind: 'wilt', owner: me, draw(now) {
    const t = now - since, k = easeOut(part(t, 0, 470));
    if (k === 1) return;
    const head = { x: lerp(tip.x, root.x, k), y: lerp(tip.y, root.y, k * k) };
    pointed(art, root, head, lerp(tilt, dir * Math.PI, k), size * (1 - k), 0.18 + 0.35 * k);
  }, drawFront(now) {
    const t = now - since, fall = part(t, 0, 840), fade = part(t, 1130, 1450);
    if (fade === 1) { props.delete(wilt); return; }
    const x = lerp(tip.x, foe.x, fall) + 6 * size * Math.sin(fall * 7), top = foe.bbox?.t ?? foe.y - foe.jump - height(foe);
    art.petal(x, lerp(tip.y - 20 * size, top, fall * fall), size * 0.24 * (1 - fade), dir * (1.45 + 0.85 * Math.sin(13 * fall)));
  } };
  return wilt;
}

const LEAN = 4680;
async function comes(g, foe, hold) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, art = flowerArt(me), at = before(foe, me), u = unit();
  const pose = { ...me.pose }, waitHere = dir * 2.67, o = { i: 0, delay: 0, foe: at };
  const root = () => ({ x: clamp(at.x - dir * 24 * u, 3 * u, env.W - 3 * u), y: floorY() });
  const size = () => Math.min(u * 0.9, Math.max(u * 0.38, at.y / 35));
  const scene = { owner: me, kind: 'queenbloom', t: 0, draw() {
    const t = scene.t, k = easeInOut(part(t, 4120, LEAN)), base = root();
    art.prepare();
    winter(me, dir, t);
    o.home = base.x;
    const b = bloom(o, t);
    if (b.size < 0.1) return;
    const tilt = lerp(b.tilt, waitHere, k), s = lerp(b.size, size(), k);
    const tip = { x: lerp(b.x + 30 * s * Math.sin(tilt), at.x, k), y: lerp(b.y - 30 * s * Math.cos(tilt), at.y, k) - 13 * s * Math.sin(Math.PI * k) };
    pointed(art, base, tip, tilt, s, lerp(b.open, 0.18, k));
  }, drawFront() { plant(me, dir, art, scene.t); } };
  props.add(scene);
  try {
    await animate(LEAN, g, k => { scene.t = k * LEAN; gardener(me, dir, scene.t); });
    await hold.until(g, () => ({ x: at.x, y: at.y }), () => {
      props.delete(scene);
      hold.leaves(wilts(me, art, root(), { x: at.x, y: at.y }, waitHere, size(), foe));
    });
    me.pose.eyes = 'wide';
    await hold.struck(g);
  } finally {
    props.delete(scene);
    art.release();
    Object.assign(me.pose, pose);
    me.rot = me.jump = 0;
  }
}

// The flower in her hand becomes the very same bud, thrust out on a stem.
async function through(g, from, foe, hit) {
  const me = g.me, dir = Math.sign(foe.x - me.x) || 1, art = flowerArt(me), pose = { ...me.pose };
  const hand = () => handPoint(me, 'R'), u = unit();
  const bud = { kind: 'springBud', owner: me, head: null, charge: 0, draw() {
    const q = hand(), at = bud.head;
    if (!at) { art.prepare(); art.seed(q.x, q.y, me.s * bud.charge); return; }
    const { x, y, way, t } = at, size = Math.min(1.13 * u, Math.max(me.s * 0.25, at.far / 27));
    // At ground level strike diagonally down, keeping the bud above the floor and its tip on course.
    const along = lerp(dir * Math.PI / 2, Math.atan2(way[0], -way[1]), part(t, 1, 1.25));
    const down = part(y, floorY() - 24 * size, floorY() - 3 * size);
    const tilt = lerp(along, dir * 2.25, down * part(t, 1, 1.32));
    pointed(art, q, { x, y }, tilt, size * (1 - (bud.fold || 0)), 0.04 + 0.52 * wave(t, 1, 2));
  } };
  props.add(bud);
  try {
    setShape(me, 'side', 'side', dir);
    Object.assign(me.pose, { grip: 'none', eyes: 'wide' });
    await animate(420, g, k => {
      bud.charge = easeOut(k);
      me.rot = -dir * 0.17 * k;
      me.pose.armR = 2.5 * easeOut(k);
    });
    await from.comes(g);
    await animate(110, g, k => { me.rot = dir * lerp(-0.17, 0.16, k); me.pose.armR = 2.5 - k; });
    await flies(g, hand(), from, foe, at => { bud.head = at; }, hit);
    const { x, y } = bud.head;
    const shower = { kind: 'pollen', owner: me, drawFront() {
      const { ctx } = env;
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
      pollen(art, x, y, u * 0.65, BITE + shower.t);
      ctx.restore();
    }, t: 0 };
    from.leaves(shower);
    await animate(610, g, k => {
      shower.t = 970 * k;
      bud.fold = easeInOut(part(k, 0.22, 0.66));
      if (bud.fold === 1) props.delete(bud);
      me.rot = dir * 0.16 * (1 - k);
      me.pose.armR = 1.5 * (1 - k);
    });
    props.delete(shower);
  } finally {
    props.delete(bud);
    art.release();
    Object.assign(me.pose, pose);
    me.rot = 0;
  }
}

export default { label: 'Queen of spring', ultra, meets: { lands: LEAN, clash }, comes, through };
