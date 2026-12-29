// Hunting under the snow, a fox's favorite thing. A heap of snow, and something in it. It listens
// with its head on one side, and on the other, creeps up, springs, and in it goes, nose first, up to
// its middle, hind legs kicking in the air and tail whirling. What it comes up with is never a mouse:
// a mitten somebody lost, a striped sock, now and then a gold star. It's as proud as if it were.
// Where snow really lies that is its heap (snow), and all it comes up with is snow: on its head, and on its nose.

import { wait, animate, chance, clamp, pick, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';
import { onFeet } from './catposes.js';
import { tilt } from './headtilt.js';
import { snowOn, snowUnder, onHead } from './insnow.js';
import { drift, dive, kick, wriggleOut, shake, settleDown, snowBurst } from './snowdive.js';

const AHEAD = 20;                // how far off the snow is, its pixels
const WIDE = 14;                 // and how wide
const art = (rows, colors) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r, colors[ch]]])));
// What it finds, hanging from its mouth at (0, 0).
const FINDS = [
  art(['.WWW.', '.RRR.', 'RRRRR', 'RRRRR', 'r.RRR', '..rr.'], { R: '#3E8ED0', r: '#2C6CA6', W: '#FFFFFF' }),   // a mitten
  art(['.WWW.', '.RRR.', '.WWW.', '.RRRR', '..WWW'], { R: '#3FA66B', W: '#F2B632' }),                                    // a sock
  art(['..Y..', '..Y..', 'YYHYY', '.YYY.', '.Y.Y.'], { Y: '#FFC93C', H: '#FFF3B0' }),                                             // a star
];

function findProp(me, find) {
  const f = { kind: 'find', owner: me, drawFront(now) {
    const m = cellPoint(me, me.design.body.side.mouths[0]);
    if (me.view === 'side' && me.sink < 0.3) blit(find, m.x, m.y, me.s, now, null);
  } };
  props.add(f);
  return f;
}

// Little rings of sound off the snow: there is something in there.
function rustle(x, y, s) {
  for (const k of [-1, 0, 1]) fx.emit({ kind: 'square', x: x + k * 3 * s, y: y - 5 * s, vx: k * 4 * s, vy: -6 * s, life: 380, size: 0.5, color: '#9DB7D6', fade: 1 });
}

// Its head on one side, and on the other: what is that in there, over on that side of it (at())?
async function listen(g, dir, at, [first, one, other]) {
  const { me } = g, heard = () => { const { x, y } = at(); rustle(x, y, me.s); };
  setShape(me, 'normal', 'front');
  me.pose.eyes = dir > 0 ? 'right' : 'left';
  heard();
  await wait(first, g);
  await tilt(g, dir);
  heard();
  await wait(one, g);
  await tilt(g, -dir, 320);
  heard();
  await wait(other, g);
  await tilt(g, 0, 180);
  me.pose.eyes = 'center';
}
const NOSE = art(['.W.', 'WWw'], { W: '#FFFFFF', w: '#E6EFFA' });       // snow on its nose

export default {
  label: 'Hunts in snow',
  snowSize: 'medium',
  size: 'big',
  wide: AHEAD + 10,
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), face = me.face || 1, to = d => snow.room(d, AHEAD * s);
    const dir = snow && [face, -face].find(d => to(d) >= 10 * s && (!snow.lies || snow.deep(me.x + d * to(d)) >= 1));
    if (!dir) return false;
    const far = dir * to(dir), there = snow.at(me.x + far), heap = snow.heap(me.x + far);
    let on = null, kept = 0;
    try {
      if (heap) await animate(380, g, t => { heap.w = WIDE * easeOut(t); });
      await listen(g, dir, there, [250, 400, 350]);
      onFeet(me, dir);
      await animate(380, g, t => { p.tail = 0.15 * Math.sin(t * 10); });
      await dive(g, me.x + far, { deep: 0.55, foot: snow.foot, onIn() {
        const { x, y } = there();
        snow.wades(3);
        snowBurst(x, y, s, 18);
        snow.fling(snow.dig(x - 4 * s, x + 4 * s, { most: 0.7 }), x, { far: [6, 13] });
      } });
      await kick(g, 1250);
      // And up it comes, with all of that on it.
      kept = snow.dig(me.x - 5 * s, me.x + 5 * s, { to: 1.2 });
      snow.wades(1);
      on = snowOn(me, () => { const nose = cellPoint(me, (me.view === 'side' ? me.design.body.side : me.design.body).nose); return [onHead(me, 7), [NOSE, nose.x, nose.y - 2 * s]]; });
      const out = wriggleOut(g);
      out.catch(() => {});
      if (heap) await animate(300, g, t => { heap.w = WIDE * (1 - t); });
      await out;
      setShape(me, 'normal', 'front');
      p.eyes = 'center';
      await wait(750, g);
      p.eyes = 'closed';
      await wait(130, g);
      p.eyes = 'up';
      await wait(520, g);
      props.delete(on);
      snow.fling(kept, me.x, { y: me.y - 9 * s, n: 14, high: [2, 7] });
      await shake(g, 520);
    } finally {
      p.nod = p.stride = 0;
      settleDown(me);
      if (heap) props.delete(heap);
      if (on) props.delete(on);
    }
    p.eyes = 'closed';
    await wait(450, g);
    p.eyes = 'center';
  },
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const lo = q.x1 + 9 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 9 * s;
    const dir = [me.face, -me.face].find(d => me.x + d * AHEAD * s >= lo && me.x + d * AHEAD * s <= hi) || (me.x - lo > hi - me.x ? -1 : 1);
    const x = clamp(me.x + dir * AHEAD * s, lo, hi), heap = drift(me, x, me.y);
    let find = null;
    me.moving = true;
    try {
      await animate(420, g, t => { heap.w = WIDE * easeOut(t); });
      // It listens.
      await listen(g, dir, () => ({ x, y: me.y }), [400, 700, 650]);
      // Quite still, and up.
      onFeet(me, dir);
      await animate(500, g, t => { p.tail = 0.15 * Math.sin(t * 12); });
      await dive(g, x, { deep: 0.55, onIn: () => snowBurst(x, me.y, s, 18) });
      await kick(g, 1700);
      const star = chance(0.25);
      find = findProp(me, star ? FINDS[2] : pick(FINDS.slice(0, 2)));
      await wriggleOut(g);
      const flat = animate(500, g, t => { heap.w = WIDE * (1 - t); });
      flat.catch(() => {});
      await shake(g);
      await flat;
      // Look what it's got!
      if (star) { const m = cellPoint(me, me.design.body.side.mouths[0]); fx.star(m.x, m.y + 2 * s, 700); }
      for (let k = 0; k < 2; k++) {
        await animate(260, g, t => { me.jump = 2.5 * s * Math.sin(Math.PI * t); p.tail = 0.3 * Math.sin(t * 9); });
        me.jump = 0;
        await wait(160, g);
      }
      setShape(me, 'side', 'side', -dir);
      await wait(900, g);
      fx.puff(me.x - dir * 8 * s, me.y - 3 * s, s, '#FFFFFF');
      props.delete(find);
      await wait(350, g);
    } finally {
      p.nod = 0;
      settleDown(me);
      me.moving = false;
      props.delete(heap); if (find) props.delete(find);
      const at = base.geom();
      if (at && me.anchor) me.anchor = { ledge: base, dx: me.x - at.x1, rest: 'stand' };
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
