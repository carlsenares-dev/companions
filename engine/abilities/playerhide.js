// Hide and seek (the player skins), with someone else on screen: the other one shuts its eyes and
// counts, and it puts up a row of its cushions in a hurry and squeezes in under one of them. All that's
// to be seen is a row of cushions, and under one of them, when nobody looks that way, two eyes. The
// other one looks left and right, lifts one: nothing. Lifts another: nothing. It gives up and sits down,
// on the very one. That gives a hiccup. It looks about. A bigger one. It looks down. And up it goes:
// there stands the one it was looking for, with a cushion on its head and the other one on top.
//
// Made of its own cushions (playerbox.js). Anyone not too big can be the other one. hideAndSeek() is
// the whole of it, with both run tokens. Whenever one of them is called away it all tumbles down.

import { clockNow } from '../clock.js';
import { animate, wait, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { HIGH, LONG } from './playerblocks.js';
import { cushion, drawCushion, toss, tumble, dust, darkGap, letGoOf, meanwhile, look, halfOf, highOf, handsOf, asTwo, placeAt, partnerFor } from './playerbox.js';
import { roomFor } from './playerbedparts.js';
import { walkOver } from './pond.js';

const AGAIN = 6 * 60000;          // this seldom at most, whoever starts it (ms, at normal activity)
// All in its pixels, from where it hides: a cushion there, one to either side and one further on.
const STEP = LONG + 0.5;
const TALL = 42;                  // the other one on the cushion on its head
const PEEP = 3;                   // how far the cushion lifts for it to look out
let last = -Infinity;

const fits = (me, o) => halfOf(me, o) <= 9 && highOf(me, o) <= 20;

// Where the row goes, with the other one on its side d (1 right, -1 left): { ledge, x, d } or null.
export function rowSpot(me, o) {
  const near = Math.sign(o.x - me.x) || 1, there = 1.5 * STEP + 2 * halfOf(me, o) + 5, here = 1.5 * STEP + 1;
  for (const d of [near, -near]) {
    const spot = roomFor(me, d > 0 ? here : there, d > 0 ? there : here, TALL, [o]);
    if (spot) return { ...spot, d };
  }
  return null;
}

// The row: its own cushion (over it) and the others. peep: how far up its own is, and which way the
// eyes under it look (null: shut).
function rowProp(me, at, d) {
  const row = { kind: 'cushionrow', owner: null, own: cushion(me, 1, 0, HIGH / 2), others: [cushion(me, 0, -d * STEP, HIGH / 2), cushion(me, 2, d * STEP, HIGH / 2)], peep: 0, eyes: 0, open: false, at };
  row.drawFront = () => {
    for (const c of row.others) drawCushion(me, at, c);
    if (row.peep > 0.3 && !row.open) darkGap(me, at, 0, 0, LONG - 1.5, row.peep + 1, row.eyes);
    row.own.dup = row.peep;
    drawCushion(me, at, row.own);
  };
  row.falls = () => {
    if (!props.has(row)) return;
    props.delete(row);
    tumble(me, at, [...row.others, row.own]);
  };
  props.add(row);
  return row;
}

export async function hideAndSeek([mine, others]) {
  const me = mine.me, o = others.me, p = me.pose, s = me.s;
  const [g, h] = asTwo(mine, others);
  let row = null, hidden = false;
  standHere(me); standHere(o);
  const spot = rowSpot(me, o);
  if (!spot) return;
  try {
    const { d } = spot, w = halfOf(me, o), at = placeAt(spot), dx = spot.x - spot.ledge.geom().x1;
    const x = u => at().x + d * u * s, counts = 1.5 * STEP + w + 3;
    // Both to their places. The other one shuts its eyes and counts.
    const comes = meanwhile((async () => { await travelTo({ ledge: spot.ledge, dx: dx + d * counts * s, rest: 'stand' }, h); setShape(o, 'normal', 'front'); })());
    if (Math.abs(spot.x - me.x) > 1) await walkOver(g, spot.ledge, spot.x);
    setShape(me, 'normal', 'front');
    await comes;
    look(me, d); look(o, -d);
    await wait(300, g);
    handsOf(o, 'up'); o.pose.eyes = 'closed';
    const count = meanwhile((async () => { for (let k = 0; k < 3; k++) { await wait(430, h); pulse(o, 'squash'); } })());
    await wait(260, g);
    // Quick! Where? A row of cushions, and in under the middle one.
    for (const e of [-d, d, 0]) { look(me, e); await wait(110, g); }
    row = rowProp(me, at, d);
    for (const c of [...row.others, row.own]) {
      const a = at(), key = c.x < 0 ? 'armL' : 'armR', up = c === row.own;
      if (up) { handsOf(me, 2.9); me.target = { ...me.shapes.normal, bw: 8, bh: 6, leg: 0, view: 'front', face: me.face }; p.legs = 'none'; }
      else p[key] = 2.6;
      const flies = meanwhile(toss(g, c, { x: a.x + Math.sign(c.x) * 4 * s, y: a.y - (up ? 19 : 13) * s }, { ms: up ? 330 : 210, over: up ? 3 : 4, spin: up ? 6.28 : -Math.sign(c.x) * 3.14 }).then(() => dust(me, at, c.x)));
      if (up) { await animate(330, g, t => { p.armL = p.armR = t < 0.6 ? lerp(2.9, 0.6, t / 0.6) : 'none'; }); await flies; } else { await animate(110, g, t => { p[key] = lerp(2.6, 0.4, easeOut(t)); }); p[key] = 'side'; }
    }
    handsOf(me, 'none');
    hidden = true; me.alpha = 0;                          // (hair and hats stick out of anything)
    await animate(150, g, t => { row.own.flat = -1.6 * Math.sin(t * Math.PI); });   // (a bit tight)
    row.own.flat = 0;
    await count;
    // Ready or not. Nobody there.
    handsOf(o, 'side');
    const peep = (up, ms = 110) => { const from = row.peep; return animate(ms, g, t => { row.peep = lerp(from, up, easeOut(t)); }); };
    for (const [e, ms] of [[0, 260], [d, 320]]) { look(o, e); await wait(ms, g); }
    // It has a look at who's looking the other way.
    row.eyes = d;
    await peep(PEEP);
    await wait(420, g);
    look(o, -d);
    await peep(0, 60);
    await wait(260, g);
    // Under this one? Nothing. Under that one, over on the other side? Nothing.
    const lifts = async (c, side) => {
      o.pose[side * d > 0 ? 'armL' : 'armR'] = 'hold';
      const up = t => { c.dup = 5 * t; c.turn = -side * d * 0.3 * t; };
      await animate(170, g, t => up(easeOut(t)));
      await wait(230, g);
      await animate(110, g, t => up(1 - t));
      up(0); dust(me, at, c.x);
      handsOf(o, 'side');
    };
    const [beyond, near] = row.others;
    await lifts(near, 1);
    await wait(100, g);
    // Up onto the row, and along to the far end of it. (Its own one gives under it, and looks out after it.)
    const hop = async (u, up, ms, over = 5) => {
      const from = { u: (o.x - at().x) / s / d, up: o.jump / s };
      o.moving = true;
      await animate(ms, h, t => { const a = at(); o.x = a.x + d * lerp(from.u, u, t) * s; o.y = a.y; o.jump = (lerp(from.up, up, t) + 4 * over * t * (1 - t)) * s; });
      pulse(o, 'squash');
    };
    const give = (c, ms = 150) => meanwhile(animate(ms, g, t => { c.flat = 2 * Math.sin(t * Math.PI); }).then(() => { c.flat = 0; }));
    pulse(o, 'squash');
    await wait(90, g);
    await hop(STEP, HIGH, 300); give(near);
    await wait(60, g);
    await hop(-STEP, HIGH, 420, 7); give(beyond);
    look(o, -d);
    row.eyes = -d;
    await wait(170, g);
    await peep(PEEP);
    await wait(360, g);
    look(o, 0);
    await peep(0, 60);
    look(o, d);
    await wait(300, g);
    // Gone. It sits down, right there.
    await hop(0, HIGH, 330);
    give(row.own, 200);
    const sits = () => { Object.assign(o.pose, { sit: true, legs: 'stand' }); };
    sits();
    look(o, 0);
    await wait(260, g);
    o.pose.eyes = 'closed';
    await wait(480, g);
    // Hic.
    const ride = (up, ms) => animate(ms, g, t => {
      const e = Math.sin(t * Math.PI), a = at();
      row.peep = up * e; o.x = a.x; o.y = a.y; o.jump = (HIGH + up * e * 1.25) * s;
    });
    row.eyes = 0;
    look(o, 0);
    await ride(2.6, 200);
    dust(me, at, 0);
    await wait(260, g);
    for (const [e, ms] of [[-1, 260], [1, 260], [0, 330]]) { look(o, e); await wait(ms, g); }
    await ride(4.6, 260);
    dust(me, at, 0);
    handsOf(o, 'hold');
    await wait(330, g);
    // Up it comes, with the cushion on its head, and whoever's on that.
    row.open = true;
    hidden = false; me.alpha = 1;
    const tall = me.shapes.normal.bh + me.shapes.normal.leg;
    me.target = { ...me.shapes.normal, view: 'front', face: me.face }; p.legs = 'stand';
    look(me, 0);
    handsOf(o, 'up'); handsOf(me, 'side');
    await animate(300, g, t => {
      const a = at(), up = Math.max(me.shape.bh + me.shape.leg - 0.5, tall * easeOut(t)) + 4 * Math.sin(t * Math.PI) * 0.6;
      row.peep = up; o.x = a.x; o.y = a.y; o.jump = (HIGH + up) * s;
    });
    const rest = tall - 0.5;
    const holds = ms => animate(ms, g, () => { const a = at(); row.peep = rest; o.x = a.x; o.y = a.y; o.jump = (HIGH + rest) * s; });
    pulse(me, 'squash');
    fx.star(x(-7), at().y - 20 * s, 420);
    await animate(260, g, t => { p.armL = p.armR = lerp(0.4, 2.7, easeOut(t)); row.peep = rest; o.jump = (HIGH + rest) * s; });
    await holds(620);
    // The two of them look for each other: one up, one down.
    o.pose.eyes = 'closed';
    fx.heart(o.x, o.y - o.jump - (highOf(me, o) + 2) * s, s);
    p.eyes = 'closed';
    await holds(620);
    look(me, 0); look(o, d);
    await holds(180);
    // Down again.
    o.pose.sit = false;
    handsOf(o, 'hold');
    await hop(counts, 0, 480, 6);
    o.jump = 0; o.moving = false;
    const q = spot.ledge.geom();
    if (q && o.anchor) o.anchor = { ledge: spot.ledge, dx: o.x - q.x1, rest: 'stand' };
    handsOf(o, 'side');
    row.falls();
    handsOf(me, 'side'); look(me, d); look(o, -d);
    pulse(me, 'squash');
    await wait(520, g);
  } finally {
    row?.falls();
    if (hidden) me.alpha = 1;
    await letGoOf([mine, others]);
  }
}

export default {
  label: 'Hide-and-seek',
  size: [null, 'medium'],
  async idle(g) {
    const me = g.me;
    if (!me.anchor || g.together) return;
    if (me.idle && clockNow() - last <= AGAIN * gatherings().wait) return;
    const o = partnerFor(me, o => fits(me, o) && rowSpot(me, o));
    if (o && hooks.playWith?.(me, [o], hideAndSeek)) last = clockNow();
  },
};
