// Dealing with pests the way a pointer deals with things (Cursor): it points its tip at the pest
// and clicks it away (a click ring, and it flips over), double-clicks it open (two rings, and it
// pops), or grabs it and drags it into the recycle bin: a little bin pops up beside it (or, with
// Binny the recycle bin close by, into Binny), in it goes, the lid shuts and the bin is gone. In a
// duel each is a blow; dragged into the bin, the other is gone a moment and pops back out.

import { wait, animate, lerp, clamp, weighted } from '../core.js';
import { cast, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { become, asArrow, clickRing } from './cursorshapes.js';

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

// A little recycle bin, 7 by 9 of its pixels, its lid open or shut.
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

async function intoTheBin(g, mite) {
  const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  await close(g, mite);
  // Binny close by and about takes it; else a bin of its own pops up on its other side.
  const binny = cast.find(o => o.design.id === 'recycle-bin' && o.alpha > 0.5 && !o.held && !o.atHome
    && Math.abs(o.x - me.x) < 50 * s && Math.abs(o.y - me.y) < 4 * s);
  let bin = null;
  const drop = binny ? () => ({ x: binny.x, y: binny.bbox ? binny.bbox.t : binny.y - 12 * s })
    : () => ({ x: bin.x, y: bin.y - 9 * Math.max(1, Math.round(s * 0.8)) });
  try {
    if (!binny) {
      bin = binProp(me, clamp(me.x - dir * 14 * s, 6 * s, Infinity), me.y);
      fx.puff(bin.x, bin.y - 4 * s, s);
      await animate(220, g, t => { bin.grown = t; });
    }
    // The fist closes on it...
    become(me, 'grab');
    pulse(me, 'squash');
    await wait(160, g);
    mite.ledge = null; mite.hit = 1;
    const x0 = mite.x, y0 = mite.y, mx0 = me.x;
    // ...and carries it up and over, into the bin.
    const over = drop(), base = me.anchor && baseOf(me.anchor);
    me.moving = true;                                          // (it moves along with it, on what it stands on)
    try {
      await animate(650, g, t => {
        mite.x = lerp(x0, over.x, t); mite.y = lerp(y0, over.y - 3 * s, t) - 8 * s * Math.sin(Math.PI * t);
        me.x = lerp(mx0, over.x, t * 0.6);
      });
    } finally {
      me.moving = false;
      const q = base?.geom();
      if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 };
    }
    mite.hit = 0;
    await animate(200, g, t => { mite.y = over.y - 3 * s + 4 * s * t; mite.alpha = 1 - t; });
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
  { id: 'click', move: { label: 'Clicks it away', attack: click }, near: 3, duel: 2 },
  { id: 'double', move: { label: 'Double-clicks it', attack: doubleClick }, near: 2, duel: 1.5 },
  { id: 'bin', move: { label: 'Drags it into the bin', attack: intoTheBin }, near: 1.5, duel: 1 },
];

export default {
  label: 'Clicks pests away',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, m = weighted(MOVES, ({ id, near }) => (id === me.lastMove ? 0 : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
