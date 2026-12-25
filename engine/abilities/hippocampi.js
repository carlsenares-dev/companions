// The hippocampi, the sea horses that draw Poseidon's chariot: horses in front, fish behind. Called
// up by the sea god (seacall.js), a wave rises behind it and two of them burst out of it, galloping
// on the air in long leaping arcs, manes of foam streaming, and come down on the pest one after the
// other: the first knocks it flying, the second tramples it. They dive into the ground in a splash
// beyond it and are gone.
//
// drawHippocampus draws one anywhere (the sea chariot, seachariot.js). They're drawn in the sea's
// colors of the companion's outfit (water.js): the coat and tail its deep water, the chest its aqua,
// the mane its foam, and the fins and the tail's fan its gold.

import { env, wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, onSurfaceOf } from './weapons.js';
import { waterOf, wave, splash } from './water.js';
import { letterColor } from './fire.js';

// Its head, neck and chest, facing right: coat K, its shade k and light chest j, the mane M, the
// eye E and nostril N. Its fish tail joins its chest on the left.
const FRONT = [
  '.......kk...',
  '......kKKk..',
  '.....MKKKKK.',
  '....MMKEKKKK',
  '...MMMKKKKKK',
  '..MMMKK..KKN',
  '..MMKKK.....',
  '.MMKKKK.....',
  '.MKKKKKj....',
  'KKKKKKjj....',
  'KKKKKKjj....',
  'kKKKKjj.....',
  '.kKKKj......',
];
// Its front legs, galloping, under its chest: two looks, each leg ending in a webbed fin (F).
const LEGS = [
  ['..K..K..', '.K....K.', 'FF.....FF'],   // reaching out
  ['...KK...', '....KK..', '...FF.FF'],    // tucked
];
const TAIL = 11;                  // its fish tail's length, its pixels
const ROOT = [0.5, 10.5];         // where the tail joins its chest
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, ch]])));
const FRONT_PX = art(FRONT), LEG_PX = LEGS.map(art);
const spare = document.createElement('canvas'), spareCtx = spare.getContext('2d');
const BOX = { l: -16, r: 14, t: -8, b: 18 };     // what's drawn lies within these, its pixels around its chest's top-left

// The colors of its parts from the companion's sea (water.js) and gold.
export function hippoColors(me) {
  const water = waterOf(me), gold = letterColor(me, 'G') || '#F4C02E';
  return { water, K: water[3], k: water[4], j: water[2], gold };
}

// One hippocampus facing `dir`, the top-left of its chest at (x, y), pitched `pitch` (radians, nose
// up when negative facing right), galloping at `phase` (its legs and the sway of its tail). Drawn
// into a spare canvas and placed turned, so it pitches as one smooth piece.
export function drawHippocampus(x, y, s, { dir = 1, pitch = 0, phase = 0, colors, now }) {
  const w = (BOX.r - BOX.l) * s, h = (BOX.b - BOX.t) * s, dpr = window.devicePixelRatio || 1, ctx = env.ctx;
  spare.width = Math.ceil(w * dpr); spare.height = Math.ceil(h * dpr);
  spareCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  spareCtx.clearRect(0, 0, w, h);
  const { water, gold } = colors, ox = -BOX.l * s, oy = -BOX.t * s, cell = [];
  // The tail: discs from its chest back along a swaying curve, thinner and thinner, curling up
  // into a fan of gold at its end.
  const along = t => ({ x: ROOT[0] - t * TAIL, y: ROOT[1] + Math.sin(t * 3 + phase * 0.7) * 1.4 * t + t * 2 - t * t * 9 });
  for (let i = TAIL * 2; i >= 0; i--) {                       // (from its tip, so the thicker part lies over it)
    const t = i / (TAIL * 2), { x: cx, y: cy } = along(t), r = lerp(3.2, 0.9, t);
    for (let yy = -Math.ceil(r); yy <= Math.ceil(r); yy++) for (let xx = -Math.ceil(r); xx <= Math.ceil(r); xx++) {
      if (Math.hypot(xx, yy) > r + 0.3) continue;
      const scale = (Math.round(cx) + Math.round(cy + yy)) % 3 === 0 && yy < 0;
      cell.push([Math.round(cx + xx), Math.round(cy + yy), yy > r * 0.6 ? colors.j : scale || yy > r * 0.2 ? colors.k : colors.K]);
    }
  }
  // Its fan: two lobes of gold out of the tail's tip, one up and one back.
  const end = along(1);
  for (let k = 1; k <= 4; k++) {
    cell.push([Math.round(end.x - k * 0.5), Math.round(end.y - k), k === 4 ? water[0] : gold], [Math.round(end.x - k), Math.round(end.y - k * 0.3), k === 4 ? water[0] : gold]);
    if (k > 1 && k < 4) cell.push([Math.round(end.x - k * 0.75), Math.round(end.y - k * 0.65), gold]);
  }
  // Its legs, then its front over them; the mane flows like water.
  for (const [c, r, ch] of LEG_PX[Math.floor(phase / Math.PI) % 2]) cell.push([c + 1, r + 13, ch === 'F' ? gold : colors.K]);
  for (const [c, r, ch] of FRONT_PX) {
    if (ch !== 'M') { cell.push([c, r, ch === 'E' ? '#FFFFFF' : ch === 'N' ? colors.k : colors[ch]]); continue; }
    cell.push([c, r, Math.sin(c * 1.3 + r - now / 90) > 0.4 ? water[0] : water[1]]);
    // The mane streams back off its neck in locks of foam that come and go.
    if (FRONT[r][c - 1] !== 'M' && Math.sin(r * 2.1 - now / 110 + phase) > -0.2) cell.push([c - 1, r + 1, water[1]], [c - 2, r + 1, water[0]]);
  }
  spareCtx.save(); spareCtx.translate(ox, oy);
  for (const [c, r, color] of cell) { spareCtx.fillStyle = color; spareCtx.fillRect(c * s, r * s, s, s); }
  spareCtx.restore();
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(pitch * dir); ctx.scale(dir, 1);
  ctx.imageSmoothingEnabled = Math.abs(pitch) > 0.002;
  ctx.drawImage(spare, BOX.l * s, BOX.t * s, w, h);
  ctx.restore();
}

// A herd of n as one prop, in front of everyone: each at (x, y) (its chest's top-left) facing dir.
function herd(me, n) {
  const colors = hippoColors(me), list = Array.from({ length: n }, (_, i) => ({ x: 0, y: 0, dir: 1, pitch: 0, phase: i * 2, alpha: 0 }));
  let last = null;
  const prop = { kind: 'hippocampi', owner: me, alpha: 1, list, drawFront(now) {
    const dt = last === null ? 0 : Math.min(0.05, (now - last) / 1000), ctx = env.ctx, a = ctx.globalAlpha;
    last = now;
    for (const h of list) {
      if (h.alpha <= 0) continue;
      h.phase += dt * 16;
      ctx.globalAlpha = a * h.alpha;
      ctx.save();
      if (h.ground !== undefined) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, h.ground + 1e5); ctx.clip(); }   // (diving into the ground)
      drawHippocampus(h.x, h.y, me.s, { dir: h.dir, pitch: h.pitch, phase: h.phase, colors, now });
      ctx.restore();
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: h.x - h.dir * rand(4, 14) * me.s, y: h.y + rand(6, 11) * me.s, vx: -h.dir * rand(4, 10) * me.s, vy: rand(-2, 4) * me.s, g: 40 * me.s,
        life: rand(260, 420), size: rand(0.5, 0.8), color: pick(colors.water.slice(0, 3)), fade: 1 });
    }
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Hippocampi',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, water = waterOf(me), dir = Math.sign(mite.x - me.x) || 1, duel = !!mite.foe;
    const ground = () => groundOf(mite);
    const h = herd(me, 2);
    let surf = null;
    try {
      // A wave rises behind the summoner...
      const back = { x: me.x - dir * 18 * s, y: me.y };
      surf = wave(me, back.x, back.y, dir, water, { h: 0, len: 16 });
      await animate(duel ? 260 : 560, g, t => { surf.h = 16 * easeOut(t); surf.curl = 0.8 * t; });
      // ...and out of it they burst, one after the other, in long leaping arcs at the pest: the
      // first knocks it flying, the second comes down on it.
      const leap = (i, ms) => {
        // (high over the summoner's head, out of the crest of the wave and down onto the pest)
        const hp = h.list[i], from = { x: back.x - dir * 2 * s, y: back.y - 18 * s }, high = clamp(from.y / s - 14, 4, 24 + i * 5);   // (on the screen)
        const at = k => { const to = { x: mite.x - dir * 6 * s, y: ground() - 12 * s }; return { x: lerp(from.x, to.x, k), y: lerp(from.y, to.y, k) - Math.sin(Math.PI * k) * high * s }; };
        return animate(ms, g, t => {
          const k = easeInOut(t), { x, y } = at(k), ahead = at(Math.min(1, k + 0.02));
          Object.assign(hp, { x, y, dir, alpha: Math.min(1, t * 6), pitch: clamp(Math.atan2(ahead.y - y, Math.abs(ahead.x - x) + 0.01), -0.6, 0.6) });
        });
      };
      const first = leap(0, duel ? 760 : 1150);
      first.catch(() => {});
      await wait(duel ? 260 : 380, g);
      const second = leap(1, duel ? 760 : 1150);
      second.catch(() => {});
      await first;
      // The first knocks it flying... (another companion flies off by itself: fights.js)
      const at = { x: mite.x, y: ground() };
      splash(me, at.x, at.y, water, 1.2);
      fx.burst(at.x, at.y - 3 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 20, 320);
      mite.hit = 1;
      let hop = null;
      if (!duel) {
        mite.ledge = null;
        const mx = mite.x, my = mite.y;
        hop = animate(560, g, t => { mite.x = mx + dir * 8 * s * t; mite.y = my - Math.sin(Math.PI * t) * 8 * s; mite.face = Math.floor(t * 10) % 2 ? 1 : -1; });
        hop.catch(() => {});
      }
      const dive = (i, ms) => {
        const hp = h.list[i], from = { x: hp.x, y: hp.y }, to = { x: onSurfaceOf(mite, hp.x + dir * 22 * s, 4 * s), y: ground() + 6 * s };
        hp.ground = ground();
        return animate(ms, g, t => {
          Object.assign(hp, { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t * t), pitch: 0.5 * t, alpha: t > 0.75 ? (1 - t) / 0.25 : 1 });
        }).then(() => splash(me, to.x, ground(), water, 1));
      };
      const d1 = dive(0, duel ? 420 : 520);
      d1.catch(() => {});
      animate(duel ? 320 : 500, g, t => { surf.h = 16 * (1 - t); }).catch(() => {});
      await second;
      await hop;
      // ...and the second comes down on it, and that's that.
      splash(me, mite.x, ground(), water, 1.5);
      fx.burst(mite.x, ground() - 3 * s, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 10, 12, 20, 360);
      fx.star(mite.x, ground() - 6 * s, 380);
      if (!mite.missed) mite.hit = 1;                          // (in a duel, somebody who got out of the first one's way is out of this one's)
      if (!duel) await wait(100, g);
      if (!mite.missed) killMite(mite);
      await Promise.all([d1, dive(1, duel ? 420 : 560)]);
      if (!duel) await wait(200, g);
    } finally {
      props.delete(h);
      if (surf) props.delete(surf);
    }
    if (mite.alive && !mite.missed) killMite(mite);
  },
};
