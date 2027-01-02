// Fifty-fifty, as everybody knows it who has ever played: it stands on a 1 with a covered tile on either side of it, and the mine is
// under one of them. Which? It puts its flag on the left one. On the right one. No, the left one. It sweats. Then it shuts its eyes and
// jumps. Half the time that goes well.

import { clockNow } from '../clock.js';
import { env, may, wait, animate, lerp, easeInOut, chance, rand, isCurrent } from '../core.js';
import { setShape, pulse, groundLift } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { footing } from './footing.js';
import { confetti } from './confetti.js';
import { PITCH, TALL, drawTile, tileRow, roomFor, hopTo, flagProp, plant, onHead, lamp } from './tiles.js';
import { kaboom, smoulder } from './kaboom.js';

const sweat = me => { for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * 6 * me.s, y: me.y - me.jump - 12 * me.s, vx: d * rand(3, 6) * me.s, vy: -7 * me.s, g: 34 * me.s, life: 520, size: 0.9, color: '#7FC8F2', fade: 0.7 }); };

// lucky: whether it jumps on the right one. first: the side it puts its flag on first (-1 left, 1 right).
export async function guess(g, lucky = another(g.me, 'fiftyfifty', ['well', 'badly'], how => how === 'well' || may(g, 'big')) === 'well', first = chance(0.5) ? 1 : -1) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return;
  const base = baseOf(me.anchor);
  let row = null, flag = null, bang = null;
  try {
    setShape(me, 'normal', 'front');
    const foot = footing(me), dist = k => row.at(k).x - foot.at().x;
    // Three flags' worth of doubt: it ends on the side it began with, and then it jumps on the other one.
    if (!lucky && !may(g, 'big')) lucky = true;
    const flagged = first > 0 ? 2 : 0, jumped = 2 - flagged, mine = lucky ? flagged : jumped;
    row = tileRow(me, base, me.x - PITCH * s, 1, 3, [mine]);
    row.small = true;
    p.eyes = 'down';
    row.rise(1); await animate(240, g, () => { me.jump = Math.max(0, row.top(1)) * s; });
    row.rise(0); row.rise(2); await wait(260, g);
    row.tiles[1].press = 1; me.jump = row.top(1) * s; row.open(1); await wait(110, g);
    row.tiles[1].press = 0; me.jump = row.top(1) * s;
    await wait(560, g);
    p.variant = 'oh';
    for (const eyes of ['left', 'right', 'left', 'right']) { p.eyes = eyes; await wait(eyes === 'left' ? 260 : 300, g); }
    p.variant = null; p.eyes = 'up';
    flag = flagProp(me, () => onHead(me)); await wait(380, g);
    const on = k => () => ({ x: row.at(k).x, y: row.at(k).y - row.top(k) * s });
    let ms = 380;
    for (const k of [flagged, jumped, flagged, jumped, flagged]) {
      p.eyes = k ? 'right' : 'left';
      await plant(g, flag, on(k), { ms, high: 12 });
      if (ms < 330) sweat(me);
      await wait(ms * 1.1, g);
      ms *= 0.82;
    }
    p.eyes = jumped ? 'right' : 'left'; sweat(me); await wait(420, g);
    p.eyes = 'down'; await wait(300, g);
    p.eyes = 'closed'; p.variant = 'asleep';
    await animate(520, g, t => { me.rot = 0.04 * Math.sin(clockNow() / 15); if (chance(0.06)) sweat(me); });
    me.rot = 0; pulse(me, 'squash'); await wait(140, g);
    const at = { d: 0, h: row.top(1) * s };
    await hopTo(g, me, foot, at, { d: dist(jumped), h: () => row.top(jumped) * s }, { high: 9, ms: 420 });
    row.tiles[jumped].press = 1; me.jump = row.top(jumped) * s; pulse(me, 'squash');
    await wait(620, g);
    if (lucky) {
      row.open(jumped); await wait(300, g);
      row.tiles[jumped].press = 0; me.jump = row.top(jumped) * s;
      p.eyes = 'down'; await wait(420, g);
      p.variant = 'grin'; p.eyes = 'wide';
      props.delete(flag); flag = null; row.open(flagged);
      confetti(me.x, me.y - me.jump - 12 * s, s, 26);
      for (let k = 0; k < 3; k++) await animate(300, g, t => { me.jump = row.top(jumped) * s + 5 * s * 4 * t * (1 - t); });
      await wait(350, g);
      const h = me.jump, dur = row.drop();
      await animate(dur, g, t => { me.jump = Math.min(h, Math.max(0, row.top(jumped)) * s); foot.by(lerp(dist(jumped), 0, t)); });
    } else {
      p.eyes = 'center'; lamp(me, true); await wait(110, g); p.eyes = 'wide'; await wait(160, g);
      row.tiles[jumped].gone = true; row.open(flagged);
      bang = kaboom(me, () => ({ x: row.at(jumped).x, y: row.at(jumped).y - TALL / 2 * s }), { size: 16, shards: 14 });
      p.variant = 'oh'; me.rotAround = 'center';
      const h0 = me.jump, turn = -first * 2 * Math.PI;
      props.delete(flag); flag = null;
      await animate(880, g, t => { me.jump = h0 * (1 - t) + 24 * s * 4 * t * (1 - t); me.rot = turn * t; if (chance(0.3)) smoulder(me); });
      Object.assign(me, { rot: 0, jump: 0 }); pulse(me, 'squash'); fx.puff(me.x, me.y, s); lamp(me, false);
      await animate(260, g, t => { me.rot = -first * 0.7 * Math.sin(t * Math.PI); me.jump = groundLift(me, me.rot) * s; });
      Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' });
      p.variant = 'asleep'; p.eyes = 'closed'; for (let k = 0; k < 3; k++) { smoulder(me); await wait(130, g); }
      p.variant = 'blush'; p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g);
      p.eyes = 'down';
      await say(g, 'Oops.', 800);
      await wait(row.drop(), g);
    }
    Object.assign(me, { jump: 0 });
    p.eyes = 'center'; await wait(350, g);
  } finally {
    for (const o of [row, flag, bang]) if (o) props.delete(o);
    lamp(me, false);
    if (isCurrent(g)) { Object.assign(me, { jump: 0, rot: 0, rotAround: 'feet' }); Object.assign(p, { variant: null, eyes: 'center' }); }
  }
}

// It studies a single covered tile and lowers a little flag onto it.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  const tall = 7, x = () => Math.round(me.x) - 4 * me.s, y = () => Math.round(me.y);
  const tile = { kind: 'tilerow', owner: me, alpha: 0, drawFront() {
    const ctx = env.ctx;
    ctx.save(); ctx.translate(x(), y());
    drawTile(ctx, me.s, { tall });
    ctx.restore();
  } };
  let flag = null, up = 4;
  props.add(tile);
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'down';
    await animate(1250, g, t => { tile.alpha = easeInOut(t); });
    await wait(3000, g);
    flag = flagProp(me, () => ({ x: x() - 2 * me.s, y: y() - (tall + up) * me.s }), { height: 6, flutter: false });
    flag.alpha = 0;
    await animate(2000, g, t => { up = Math.round(4 * (1 - easeInOut(t))); flag.alpha = Math.min(1, t * 1.65); });
    p.eyes = 'closed';
    await wait(2350, g);
    await animate(1250, g, t => { tile.alpha = flag.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(tile);
    if (flag) props.delete(flag);
    p.eyes = eyes;
  }
}

export default {
  label: 'Fifty-fifty',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (await roomFor(g, PITCH * 1.5 + 2)) await guess(g);
  },
};
