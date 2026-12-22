// Hunting under the snow, a fox's favorite thing. A heap of snow, and something in it. It listens
// with its head on one side, and on the other, creeps up, springs, and in it goes, nose first, up to
// its middle, hind legs kicking in the air and tail whirling. What it comes up with is never a mouse:
// a mitten somebody lost, a striped sock, now and then a gold star. It's as proud as if it were.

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
import { drift, dive, kick, wriggleOut, shake, settleDown, snowBurst } from './snowdive.js';

const AHEAD = 24;                // how far off the snow is, its pixels
const art = (rows, colors) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r, colors[ch]]])));
// What it finds, hanging from its mouth at (0, 0).
const FINDS = [
  art(['.WWW.', '.wWw.', '.RRR.', 'RRRRR', 'RRRRR', 'r.RRR', '..rr.'], { R: '#3E8ED0', r: '#2C6CA6', W: '#FFFFFF', w: '#D9E4EE' }),   // a mitten
  art(['.RRR.', '.WWW.', '.RRR.', '.WWW.', '.RRRR', '..WWW'], { R: '#3FA66B', W: '#F2B632' }),                                    // a sock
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

export default {
  label: 'Hunts under the snow',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const lo = q.x1 + 11 * s, hi = (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 11 * s;
    const dir = [me.face, -me.face].find(d => me.x + d * AHEAD * s >= lo && me.x + d * AHEAD * s <= hi) || (me.x - lo > hi - me.x ? -1 : 1);
    const x = clamp(me.x + dir * AHEAD * s, lo, hi), heap = drift(me, x, me.y);
    let find = null;
    me.moving = true;
    try {
      await animate(420, g, t => { heap.w = 17 * easeOut(t); });
      // It listens.
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      rustle(x, me.y, s);
      await wait(400, g);
      await tilt(g, dir);
      rustle(x, me.y, s);
      await wait(700, g);
      await tilt(g, -dir, 320);
      rustle(x, me.y, s);
      await wait(650, g);
      await tilt(g, 0, 180);
      p.eyes = 'center';
      // Quite still, and up.
      onFeet(me, dir);
      await animate(500, g, t => { p.tail = 0.15 * Math.sin(t * 12); });
      await dive(g, x, { deep: 0.55, onIn: () => snowBurst(x, me.y, s, 18) });
      await kick(g, 1700);
      const star = chance(0.25);
      find = findProp(me, star ? FINDS[2] : pick(FINDS.slice(0, 2)));
      await wriggleOut(g);
      const flat = animate(500, g, t => { heap.w = 17 * (1 - t); });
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
      fx.puff(me.x - dir * 9 * s, me.y - 3 * s, s, '#FFFFFF');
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
