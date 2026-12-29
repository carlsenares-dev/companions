// Dealing with pests the way a pointer deals with things (Cursor): it points its tip at the pest
// and clicks it away (a click ring, and it flips over), double-clicks it open (two rings, and it
// pops), or grabs it and drags it into the bin: a little one pops up beside it (or, with
// Binny the waste-paper basket close by, into Binny), in it goes, the lid shuts and the bin is gone. In a
// duel each is a blow; the bin is bigger then, and the other sits in it, the lid on its head, and pops out again.

import { wait, animate, lerp, clamp, weighted } from '../core.js';
import { flurry } from './knockback.js';
import { recipient } from './recipient.js';
import { cast, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { become, asArrow, clickRing } from './cursorshapes.js';
import { grab, homeOf, inside, sizeOf, throwOut, upToEyes } from './caught.js';

// Its tip turned toward the pest (a smooth turn of the whole drawing, around its middle).
async function aim(g, mite) {
  const me = g.me, dir = Math.sign(mite.x - me.x) || 1;
  me.rotAround = 'center';
  await animate(220, g, t => { me.rot = dir * 0.35 * t; });
}
async function unaim(g) {
  const me = g.me, r0 = me.rot;
  await animate(180, g, t => { me.rot = r0 * (1 - t); });
  me.rot = 0; me.rotAround = 'feet';
}
// The pest comes up close to it first, as to any attacker.
const close = (g, mite) => miteTo(g, mite, g.me.x + (Math.sign(mite.x - g.me.x) || 1) * 15 * g.me.s, 600);
// Where a click on the pest lands: its middle.
const middle = mite => ({ x: mite.x, y: mite.y - 2 * mite.s });

async function click(g, mite) {
  const me = g.me;
  await close(g, mite);
  try {
    await aim(g, mite);
    pulse(me, 'squash');
    const at = middle(mite);
    clickRing(at.x, at.y, me.s);
    mite.hit = 1;
    await wait(160, g);
    killMite(mite);
    await wait(200, g);
  } finally { await unaim(g).catch(() => {}); }
}

async function doubleClick(g, mite) {
  const me = g.me;
  await close(g, mite);
  try {
    await aim(g, mite);
    flurry(g, mite, 150, 0.75);
    for (let k = 0; k < 2; k++) {
      pulse(me, 'squash');
      const at = middle(mite);
      clickRing(at.x, at.y, me.s, { double: k === 1 });
      mite.hit = 1;
      await wait(110, g);
      mite.hit = 0;
      await wait(60, g);
    }
    fx.burst(mite.x, mite.y - 2 * mite.s, me.s, mite.colors || ['#FFFFFF'], 10, 9, 0, 380);
    killMite(mite);
    await wait(250, g);
  } finally { await unaim(g).catch(() => {}); }
}

// A little bin, 7 by 9 of its pixels, its lid open or shut.
const BIN = { B: '#7FA2C8', b: '#5D7FA6', L: '#A9C3DE', l: '#8DAACB', D: '#3E5677' };
const binArt = open => [
  ...(open ? ['L......', '.lL....', '..lL...'] : ['.......', 'LLLLLLL', 'lllllll']),
  '.BBBBB.', '.BbBbB.', '.BbBbB.', '.BbBbB.', '.BbBbB.', '..DDD..',
].map(row => [...row]);
function binProp(me, x, y) {
  const bin = { kind: 'bin', owner: me, x, y, open: true, grown: 0, draw(now) {
    const k = Math.max(1, Math.round(me.s * 0.8 * bin.grown)), px = [];
    binArt(bin.open).forEach((row, r) => row.forEach((ch, c) => { if (ch !== '.') px.push([c - 3, r - 9, BIN[ch]]); }));
    blit(px, bin.x, bin.y, k, now, null);
  } };
  props.add(bin);
  return bin;
}

// The bin in a duel, `w` of its owner's pixels wide, standing on x, y: only so much of it has come up as `grown` says. Its lid is where
// `lid` says, in its pixels over the rim (null: off).
const TALL = 10;
function bigBin(me, w, x, y) {
  const s = me.s, half = Math.floor(w / 2), px = [], bin = { kind: 'bin', owner: me, x, y, grown: 0, lid: null };
  for (let c = 0; c < w; c++) {
    px.push([c - half, -TALL, BIN.L], [c - half, -TALL + 1, BIN.l]);
    if (c > 0 && c < w - 1) for (let r = 2; r < TALL; r++) if (r < TALL - 1 || (c > 1 && c < w - 2)) px.push([c - half, r - TALL, r === TALL - 1 ? BIN.D : c % 3 === 2 ? BIN.b : BIN.B]);
  }
  const lid = [];
  for (let c = 0; c < w; c++) lid.push([c - half, 0, BIN.l], ...(c > 0 && c < w - 1 ? [[c - half, -1, BIN.L]] : []), ...(Math.abs(c - half) < 2 ? [[c - half, -2, BIN.l]] : []));
  bin.drawFront = now => {
    const up = Math.round(TALL * bin.grown);
    blit(px.filter(([, r]) => r < up - TALL).map(([c, r, col]) => [c, r + TALL - up, col]), bin.x, bin.y, s, now, null);
    if (bin.lid !== null) blit(lid, bin.x, bin.y - (TALL + 1) * s - Math.round(bin.lid * s), s, now, null);
  };
  props.add(bin);
  return bin;
}

// In a duel: the fist closes on the other and swings it overhead into a bin on its other side. It looks out over the rim, the lid comes
// down on its head, twice, and out it pops.
async function binned(g, mite) {
  const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, F = mite.foe, s0 = mite.s, { w, h } = sizeOf(F), small = Math.max(1, Math.round(s0 * 0.67));
  const wide = Math.ceil(w * small / s) + 4, geo = me.anchor && baseOf(me.anchor).geom(), far = (sizeOf({ shape: me.shape }).w / 2 + wide / 2 + 1) * s;
  const bin = bigBin(me, wide, geo ? clamp(me.x - dir * far, geo.x1 + wide / 2 * s, geo.x2 - wide / 2 * s) : me.x - dir * far, me.y);
  let it = null;
  try {
    fx.puff(bin.x, bin.y - 4 * s, s);
    await animate(200, g, t => { bin.grown = t; });
    become(me, 'grab');
    pulse(me, 'squash');
    await wait(140, g);
    if (!grab(mite)) { await wait(260, g); return; }
    const home = homeOf(mite), rim = () => bin.y - TALL * s, low = upToEyes(F), from = { x: F.x, y: F.y - (h / 2) * s0 };
    // Its middle when it sits in there, looking out.
    let bob = 0, k = 0;
    const seat = () => rim() + (low - h / 2) * small;
    me.rotAround = 'feet';
    // (In front of everybody: it goes over the fist, and into the bin.)
    it = inside(me, mite, now => ({ x: lerp(from.x, bin.x, k), y: lerp(from.y, seat(), k) - 11 * s * Math.sin(Math.PI * k) - bob * s, s: k > 0.6 ? small : s0, rot: k < 1 ? -dir * 2 * Math.PI * k : 0.06 * Math.sin(now / 60),
      ...(k > 0.75 && { clip: { l: -1e5, t: -1e5, r: 1e5, b: rim() } }), pose: k < 1 ? {} : { eyes: Math.floor(now / 170) % 2 ? 'left' : 'right' } }));
    await animate(430, g, t => { k = t; me.rot = -dir * 0.3 * Math.sin(Math.PI * t); });
    k = 1; me.rot = 0;
    fx.burst(bin.x, rim(), s, [BIN.L, '#FFFFFF', ...mite.colors.slice(0, 2)], 8, 8, 20, 300);
    // The lid, down on its head.
    const top = (h - low) * small / s;
    for (let n = 0; n < 2; n++) {
      await animate(120, g, t => { bin.lid = top + (n ? 4 : 9) * (1 - t * t); bob = 0; });
      fx.burst(bin.x, rim() - top * s, s, ['#FFFFFF', BIN.L], 5, 8, 0, 200);
      await animate(120, g, t => { bob = -1.5 * Math.sin(Math.PI * t); bin.lid = top + bob + (n ? 0 : 4 * t); });
    }
    // And out: the lid flies off.
    props.delete(it);
    const lid = animate(260, g, t => { bin.lid = top + 14 * t; if (t === 1) bin.lid = null; }).then(() => animate(160, g, t => { bin.grown = 1 - t; }));
    lid.catch(() => {});
    await throwOut(g, mite, home, { from: { x: bin.x, y: seat() - 2 * s, s: small }, s: s0, ms: 440, high: 13 });
    mite.down();
    await lid;
  } finally {
    for (const prop of [bin, it]) if (prop) props.delete(prop);
    me.rot = 0;
    asArrow(me);
  }
  await wait(80, g);
}

async function intoTheBin(g, mite) {
  if (mite.foe) { await binned(g, mite); return; }
  const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  await close(g, mite);
  // Binny close by and about takes it; else a bin of its own pops up on its other side.
  const near = o => o.design.id === 'recycle-bin' && o.alpha > 0.5 && !o.held && !o.atHome
    && Math.abs(o.x - me.x) < 50 * s && Math.abs(o.y - me.y) < 4 * s;
  const binny = cast.find(near), here = binny && recipient(binny);
  let bin = null;
  const drop = () => {
    if (!bin && (!here?.() || !near(binny))) {
      bin = binProp(me, clamp(me.x - dir * 14 * s, 6 * s, Infinity), me.y);
      fx.puff(bin.x, bin.y - 4 * s, s);
      bin.grown = 1;
    }
    return bin ? { x: bin.x, y: bin.y - 9 * Math.max(1, Math.round(s * 0.8)) }
      : { x: binny.x, y: binny.bbox ? binny.bbox.t : binny.y - 12 * s };
  };
  try {
    if (!binny) {
      drop();
      bin.grown = 0;
      await animate(220, g, t => { bin.grown = t; });
    }
    // The fist closes on it...
    become(me, 'grab');
    pulse(me, 'squash');
    await wait(160, g);
    mite.ledge = null; mite.hit = 1;
    const x0 = mite.x, y0 = mite.y, mx0 = me.x;
    // ...and carries it up and over, into the bin.
    let over = drop();
    const checkBin = () => { if (!bin && (!here() || !near(binny))) over = drop(); };
    const base = me.anchor && baseOf(me.anchor);
    me.moving = true;                                          // (it moves along with it, on what it stands on)
    try {
      await animate(650, g, t => {
        checkBin();
        mite.x = lerp(x0, over.x, t); mite.y = lerp(y0, over.y - 3 * s, t) - 8 * s * Math.sin(Math.PI * t);
        me.x = lerp(mx0, over.x, t * 0.6);
      });
    } finally {
      me.moving = false;
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    }
    mite.hit = 0;
    await animate(200, g, t => { checkBin(); mite.x = over.x; mite.y = over.y - 3 * s + 4 * s * t; mite.alpha = 1 - t; });
    mite.alive = false; props.delete(mite);
    if (bin) { bin.open = false; fx.puff(bin.x, bin.y - 6 * s, s); }
    else fx.burst(over.x, over.y, s, ['#FFFFFF', '#CFE0F2'], 6, 5, 0, 300);
    await wait(300, g);
    if (bin) await animate(200, g, t => { bin.grown = 1 - t; });
  } finally {
    if (bin) props.delete(bin);
    asArrow(me);
  }
  await wait(150, g);
}

const MOVES = [
  { id: 'click', move: { label: 'Click', attack: click }, near: 3, duel: 2 },
  { id: 'double', move: { label: 'Double click', attack: doubleClick }, near: 2, duel: 1.5 },
  { id: 'bin', move: { label: 'Drag to bin', attack: intoTheBin }, near: 1.5, duel: 1 },
];

export default {
  label: 'Mouse clicks',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, near }) => (id === me.lastMove ? 0 : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
