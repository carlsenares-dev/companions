// His hunting bag. He puts it down in front of him with its mouth wide open, whistles, and looks somewhere else. The pest stops before it.
// He looks even harder somewhere else. So in it walks, and he pulls the string. That is all there is to hunting, according to him.
//
// In a duel the other won't walk in: there he whistles, and has the bag over it in one go. It looks out over the string, and kicks until
// the bag has had enough.

import { wait, animate, lerp, rand, pick, easeOut, isCurrent } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { blit, mirror, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { drawTurned, shove } from './weapons.js';
import { eyeRows, grab, homeOf, inside, isFlat, sizeOf, throwOut } from './caught.js';
import { footing, placeOn } from './footing.js';
import { DUST } from './pussparts.js';

const INK = { B: '@B', b: '@b', G: '@G', y: '#E8D3A6', K: '#2E211C', k: '#493428' };
// Lying there, its mouth to the right, and tied up. (0, 0) is under its middle.
const OPEN = sprite(`
........bbb..
...bBBBBByKb.
..BBBBBBByKKb
.BBBBBBBByKKb
BBBBBBBBByKKb
BBbBBBBBByKKb
BBBbBBBBByKkb
.BBBbbBBBykb.`, INK, -7, -8);
const TIED = sprite(`
..B...B..
..bB.Bb..
...BBB...
..yGGGy..
...BBB...
..BBBBB..
.BBBBBBb.
BBBBBBBBb
BBBBBBBBb
BBBBBBBbb
.BBBBBbb.`, INK, -4, -11);
const NOTE = ['#D9992A', '#E5463C'];
const AHEAD = 12;                // how far in front of him it lies (his pixels)

// The bag at at() ({ x, y }). dir: where its mouth is; tied; rot; up: how far off the ground (its pixels); cord: whether he holds its string.
function bagProp(me, dir, at) {
  const o = { kind: 'puss-bag', owner: me, at, dir, tied: false, rot: 0, up: 0, size: 1, cord: true, full: false, alpha: 1 };
  o.drawFront = now => {
    const { s } = me, q = o.at(), y = q.y - o.up * s;
    if (o.cord) {
      const a = handPoint(me, me.view === 'side' || dir > 0 ? 'R' : 'L'), b = { x: q.x + (o.tied ? 0 : dir * 2 * s), y: y - (o.tied ? 7.5 : 7) * s }, n = Math.round(Math.abs(b.x - a.x) / s);
      const line = [];
      for (let k = 0; k <= n; k++) line.push([Math.round((a.x + (b.x - a.x) * k / (n || 1)) / s), Math.round((a.y + (b.y - a.y) * k / (n || 1) + (o.tied ? 0 : 1.5 * s * Math.sin(Math.PI * k / (n || 1)))) / s), INK.y]);
      blit(line, 0, 0, s, now, me.look);
    }
    const px = !o.tied ? OPEN : o.full ? TIED.filter(([, r]) => r > -9) : TIED;      // (somebody looks out at the top)
    drawTurned(dir > 0 ? px : mirror(px), q.x, y, Math.max(1, Math.round(s * o.size)), o.rot, me.look, now);
  };
  props.add(o);
  return o;
}
const note = (me, side, k) => fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, NOTE[k % 2]]), x: me.x - side * 6 * me.s, y: me.y - 15 * me.s,
  vx: -side * rand(3, 6) * me.s, vy: -rand(5, 8) * me.s, life: 1000, scale: Math.max(1, Math.round(me.s * 0.6)), wobble: true });
// Whistling, as if nothing were: n notes, off to the side he looks to.
async function whistles(g, side, n, ms) {
  const me = g.me;
  for (let k = 0; k < n; k++) { note(me, side, k); await animate(ms, g, t => { me.jump = Math.round(Math.sin(Math.PI * t)) * me.s; }); }
  me.jump = 0;
}
// Somebody kicks in there.
async function kicks(g, bag, ms) {
  const me = g.me;
  await animate(ms, g, t => {
    const beat = t * ms / 130, side = Math.floor(beat) % 2 ? 1 : -1, k = Math.sin(Math.PI * (beat % 1));
    bag.rot = side * 0.2 * k; bag.up = 0.8 * k;
  });
  bag.rot = bag.up = 0;
  fx.burst(bag.at().x, bag.at().y, me.s, DUST, 4, 6, 8, 260);
}

// In a duel.
async function over(g, mite, dir) {
  const me = g.me, p = me.pose, { s } = me, F = mite.foe, s0 = mite.s;
  const bag = bagProp(me, dir, () => ({ x: me.x + dir * AHEAD * s, y: me.y }));
  let it = null;
  try {
    p.eyes = 'closed';
    await whistles(g, dir, 2, 170);
    p.eyes = 'center';
    await shove(g, me.x + dir * 2 * s, 110);
    if (!grab(mite)) { await wait(260, g); return; }
    const home = homeOf(mite), { w, h } = sizeOf(F), flat = isFlat(F), small = Math.max(1, Math.round(s0 * 0.7)), long = (flat ? w : h) * small;
    // Its eyes look out over the string, and the rest of it is in there. (A flat one stands on end.)
    const deep = flat ? 0.4 * long : Math.max(1, Math.min(h - 2, -eyeRows(F)[1] - 1)) * small, rim = () => ({ x: bag.at().x, y: bag.at().y - (bag.up + 8) * s });
    bag.tied = bag.full = true;
    props.delete(bag);
    it = inside(me, mite, now => { const q = rim(); return { x: q.x, y: q.y + deep - long / 2, s: small, rot: (flat ? -dir * Math.PI / 2 : 0) + bag.rot + 0.08 * Math.sin(now / 60), clip: { l: -1e5, t: -1e5, r: 1e5, b: q.y + 2 * s } }; });
    props.add(bag);
    fx.burst(rim().x, rim().y, s, DUST, 6, 8, 10, 300);
    pulse(me, 'sideSquash');
    p.armR = 1.2;
    await kicks(g, bag, 650);
    // The bag has had enough.
    p.eyes = 'wide';
    const from = { ...rim(), s: small };
    props.delete(it); it = null;
    bag.tied = false; bag.cord = false;
    await throwOut(g, mite, home, { from, s: s0, ms: 440, high: 9 });
    mite.down();
  } finally {
    if (it) props.delete(it);
    props.delete(bag);
  }
}

export default {
  label: 'Bag trap',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || 1, toIt = dir > 0 ? 'right' : 'left', away = dir > 0 ? 'left' : 'right';
    let bag = null;
    try {
      setShape(me, 'side', 'side', dir);
      await wait(180, g);
      if (mite.foe) { await over(g, mite, dir); return; }
      const ground = placeOn(mite.ledge, me.x + dir * AHEAD * s, me.y);
      bag = bagProp(me, dir, ground);
      pulse(me, 'sideSquash');
      fx.burst(ground().x, ground().y, s, DUST, 4, 6, 8, 280);
      await wait(260, g);
      // He isn't even looking.
      setShape(me, 'normal', 'front'); p.eyes = away;
      const comes = miteTo(g, mite, me.x + dir * (AHEAD + 12) * s, 900);
      comes.catch(() => {});
      await whistles(g, dir, 3, 300);
      await comes;
      // Well?
      p.eyes = toIt;
      await wait(420, g);
      p.eyes = away;
      await whistles(g, dir, 2, 260);
      await miteTo(g, mite, me.x + dir * (AHEAD + 1) * s, 620);
      // Got it.
      mite.hit = 1; mite.alpha = 0;
      setShape(me, 'side', 'side', dir);
      p.eyes = 'center'; p.armR = 2.3;
      bag.tied = true;
      await animate(200, g, t => { bag.up = 3 * Math.sin(Math.PI * t); });
      await kicks(g, bag, 900);
      mite.alive = false; props.delete(mite);
      // Back onto his belt with it.
      p.eyes = 'closed'; bag.cord = false;
      const a = ground();
      bag.at = () => ({ x: lerp(a.x, me.x, bag.k), y: lerp(a.y, me.y - 4 * s, bag.k) });
      await animate(300, g, t => { bag.k = easeOut(t); bag.up = 5 * Math.sin(Math.PI * t); bag.size = 1 - 0.6 * t; p.armR = 2.3 * (1 - t); });
      props.delete(bag); bag = null;
      fx.star(me.x + dir * 3 * s, me.y - 6 * s, 420);
      p.armR = 'side';
      setShape(me, 'normal', 'front');
      await wait(600, g);
    } finally {
      if (bag) props.delete(bag);
      if (isCurrent(g)) { me.jump = 0; Object.assign(p, { armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    }
  },
};
