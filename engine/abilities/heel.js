// Cerberus at its feet, Hades's: it drives its bident into the ground and calls, and Cerberus comes
// bounding over (the Cerberus companion, if it's on screen and free; otherwise one comes up out of
// a crack in the earth for the moment, cerberuscall.js) and sits down at its feet. It pats each of
// the three heads in turn, each shutting its eyes in bliss; one licks its hand, and the serpent
// tail wags. Then off the hound goes, and it takes up its bident.
//
// patHeads is for the other way round too (Cerberus bringing it something: fetch.js).

import { canMakeRoom } from '../records.js';
import { wait, animate, lerp, clamp, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { hooks } from '../hooks.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear, holdAt, fist, shove, EMPTY } from './weapons.js';
import { fireOf } from './fire.js';
import { sitDown, standUp } from './sitdown.js';
import { wag } from './wag.js';
import { headsOf, layout, cellPoint } from './heads.js';
import { callUp, sendBack } from './cerberuscall.js';

export const BESIDE = 16;               // where the hound sits: its middle this far from Hades's, its pixels

// Free to come: on screen, standing somewhere, not busy, asleep or away.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing && o.idle !== false && baseOf(o.anchor).geom();
export const freeCerberus = me => cast.find(o => o.design.id === 'cerberus' && free(me, o)) || null;
export const freeHades = me => cast.find(o => o.design.id === 'hades' && free(me, o)) || null;

// Which side of Hades the hound sits on: the side it comes from (`prefer`: 1 right, -1 left), or
// the other if there's no room there on Hades's surface; its bident goes on the other side. 0: no
// room either side.
export function sideFor(H, prefer = -1) {
  const q = H.anchor && baseOf(H.anchor).geom(), s = H.s;
  if (!q) return 0;
  const room = side => (side < 0 ? H.x - (BESIDE + 12) * s > q.x1 : H.x + (BESIDE + 12) * s < q.x2);
  return room(prefer) ? prefer : room(-prefer) ? -prefer : 0;
}

// The hound (C, on its own run token gC) sits at Hades's side (H, on gH), facing it, and Hades pats
// its heads one by one. Hades's bident is in the ground on its other side (`stuck`, see weapons.js).
export async function patHeads(gH, gC, side) {
  const H = gH.me, C = gC.me, s = H.s, p = H.pose, face = -side;   // the hound faces Hades
  await sitDown(gC, face);
  if (Math.abs(C.x - (H.x + side * BESIDE * s)) > s) await shove(gC, H.x + side * BESIDE * s, 300, easeOut);   // (it scoots up close)
  const heads = headsOf(C), st = heads.st;
  try {
    setShape(H, 'side', 'side', side);
    await wait(300, gH);
    p.grip = EMPTY;
    p.eyes = 'down';
    // Each head in turn: its arm goes out to it, a few pats, and that head shuts its eyes in bliss.
    for (const i of [2, 1, 0]) {
      const at = layout(C)?.[i] || [0, 0], top = () => cellPoint(C, [at[0] + 3, at[1]]);
      // (its arm's turn out from hanging that points it at the top of the head)
      const aim = () => { const f = fist(H), q = top(); return clamp(Math.PI - Math.atan2((q.x - f.x) * side, -(q.y - f.y)), 0.9, 2.6); };
      const out0 = typeof p.armR === 'number' ? p.armR : 0, a = aim();
      await animate(260, gH, t => holdAt(H, lerp(out0, a, t), Math.PI / 2));
      st[i].shut = true;
      for (let k = 0; k < 3; k++) {
        await animate(180, gH, t => holdAt(H, a - 0.18 * Math.sin(Math.PI * t), Math.PI / 2));
      }
      fx.heart(top().x, top().y - 2 * s, s);
      if (i === 1) { st[i].tongue = true; pulse(C, 'stretch'); }
      await wait(220, gH);
      st[i].shut = false; st[i].tongue = false;
    }
    // The serpent tail wags; a last look.
    await animate(260, gH, t => holdAt(H, lerp(p.armR, 0, t), Math.PI / 2));
    p.eyes = side > 0 ? 'right' : 'left';
    if (C.design.body.side?.tail) await wag(gC, 900, 0.35);
    await wait(250, gH);
  } finally {
    heads.done();
    Object.assign(p, { wrist: 0, armR: 'side', eyes: 'center' });   // (its hand stays empty: its bident is in the ground)
  }
  setShape(H, 'normal', 'front');
  await standUp(gC);
}

export default {
  label: 'Calls Cerberus',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, real = freeCerberus(me), side = sideFor(me, real ? Math.sign(real.x - me.x) || -1 : -1);
    if (!side || me.anchor?.rest === 'lean') return;
    // The real one comes when it's free; the rest of this goes on both their run tokens.
    if (real && canMakeRoom([me, real, { x: me.x + side * BESIDE * me.s, y: me.y }], 16 * me.s) && hooks.playWith?.(me, [real], ([gH, gC]) => comeToHeel(gH, gC, side))) return;
    if (cast.some(o => o.design.id === 'cerberus' && o.alpha > 0.5)) return;   // (it's here, but busy: no second one)
    if (hooks.makeRoom?.([me, { x: me.x + side * BESIDE * s, y: me.y }], 16 * s) === false) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    const stuck = await plantSpear(g, -side * 8);
    let pup = null;
    try {
      // It calls (its crown flares); one comes up out of the earth at its side.
      p.eyes = side > 0 ? 'right' : 'left';
      callOut(me);
      await wait(300, g);
      pup = await callUp(g, baseOf(me.anchor), me.x + side * BESIDE * s, -side);
      if (pup) {
        await patHeads(g, pup.gC, side);
        await sendBack(g, pup, me.x + side * BESIDE * s);
        pup = null;
      }
    } finally { if (pup) pup.remove(); }
    await pullSpear(g, stuck);
  },
};

// Its call: the flames of its crown flare up.
function callOut(H) {
  const s = H.s, fire = fireOf(H), top = H.bbox ? H.bbox.t : H.y - 17 * s;
  fx.burst(H.x, top + 2 * s, s, fire.slice(0, 3), 12, 8, -10, 380);
  fx.star(H.x, top, 360);
}

// The real Cerberus called to heel: it calls, the hound comes bounding over and sits, the pats.
async function comeToHeel(gH, gC, side) {
  const H = gH.me, C = gC.me, s = H.s;
  standHere(H); standHere(C);
  if (hooks.makeRoom?.([H, C, { x: H.x + side * BESIDE * s, y: H.y }], 16 * s) === false) return;   // (anyone standing where it'll sit moves aside)
  setShape(H, 'normal', 'front');
  const stuck = await plantSpear(gH, -side * 8);
  try {
    H.pose.eyes = C.x < H.x ? 'left' : 'right';
    const q = baseOf(H.anchor).geom();
    callOut(H);
    C.pose.eyes = H.x < C.x ? 'left' : 'right';
    pulse(C, 'stretch');
    await travelTo({ ledge: baseOf(H.anchor), dx: H.x + side * (BESIDE + 5) * s - q.x1, rest: 'stand' }, gC);
    await patHeads(gH, gC, side);
  } finally { H.pose.eyes = 'center'; }
  await pullSpear(gH, stuck);
}
