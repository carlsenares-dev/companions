// How Red Riding Hood goes far: she whistles, and he comes up from behind the edge right under her, so that she sits on his back. One long
// leap (or a few, along the ground), and he goes down again and puts her on her feet.

import { wait, animate, lerp, clamp, easeOut, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, tripLength, pulse } from '../companion.js';
import { baseOf, hopTo, arrive } from '../travel.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { placeOn, settingOff, onSpot } from './footing.js';
import { wolf, backOf, leaps, dust, BACK } from './wolfparts.js';

const SHORT = 24;                // nearer than this she just hops (her pixels)
const SEAT = 3;                  // she sits this far behind the middle of him
const STRIDE = 46;               // how far one leap along the ground goes

// (`end`: where the spot was when it was last seen. It can be gone at any look.)
async function rides(spot, end, g, start) {
  const me = g.me, p = me.pose, s0 = me.s, s1 = spotScale(me, spot);
  let his = null;
  const goal = () => (end = spotPoint(me, spot) || end);
  const from = placeOn(start, me.x, me.y), dir = Math.sign(end.x - me.x) || me.face || 1;
  // She sits on him as he is just now (`k`: how far she is up on his back already).
  const sits = (k = 1) => { const q = backOf(his.c); me.x = lerp(me.x, q.x, k); me.y = q.y + (his.c.sink * BACK) * his.c.s; me.rot = his.c.rot; };
  try {
    await settingOff(g, start, from, async g => {
      setShape(me, 'side', 'side', dir);
      p.armR = 2.2;
      fx.emit({ kind: 'sprite', art: NOTES[0].map(([c, r]) => [c, r, '#8E8BA0']), x: me.x + dir * 6 * s0, y: me.y - 12 * s0, vx: dir * 5 * s0, vy: -7 * s0, life: 800, scale: Math.max(1, Math.round(s0 * 0.5)), wobble: true });
      await wait(420, g);
      p.armR = 'side';
      his = wolf(g, start, from().x + dir * SEAT * s0, { face: dir });
      if (!his) return;
      dust(me.x, me.y, s0);
      p.sit = true;
      await animate(340, g, t => { his.c.sink = 1 - easeOut(t); me.jump = easeOut(t) * BACK * s0; });
    });
    if (!his) return;
    const { c } = his;
    c.sink = 0; me.jump = 0;
    sits();
    p.sit = true; p.armR = 'reach';
    // Off he goes, on the ground in leaps, or up or down in one.
    const level = Math.abs(goal().y - me.y) < 3 * s0 && baseOf(spot).id === start?.id, a = { x: c.x, y: c.y };
    const far = Math.abs(goal().x - from().x) / s0, bounds = level ? clamp(Math.round(far / STRIDE), 1, 5) : 1;
    const there = () => { const q = goal(); return { x: q.x + dir * SEAT * s1, y: q.y }; };
    for (let k = 1; k <= bounds; k++) {
      const to = () => { const q = there(); return { x: lerp(a.x, q.x, k / bounds), y: lerp(a.y, q.y, k / bounds) }; };
      const long = Math.hypot(to().x - c.x, to().y - c.y) / s0, rise = Math.max(0, c.y - to().y) / s0;
      await leaps(g, his, to, level ? 9 : clamp(long * 0.18, 8, 16) + rise * 0.12, clamp(long * 7, 330, 950), t => {
        if (k === bounds) { const now = Math.round(lerp(s0, s1, t)); me.s = c.s = now; }
        sits();
      });
    }
    me.s = c.s = s1; me.rot = 0;
    // Down behind the edge with him, and there she stands.
    const base = baseOf(spot), q = base.geom();
    if (q) arrive(c, { ledge: base, dx: c.x - q.x1, rest: 'stand' });
    const at = onSpot(g, spot);
    p.armR = 'side';
    await animate(300, at, t => { c.sink = t; me.jump = (1 - t) * BACK * s1; });
    me.jump = 0; p.sit = false;
    props.delete(his); his = null;
    setShape(me, 'normal', 'front');
    pulse(me, 'squash');
    dust(me.x, me.y, s1);
    await wait(200, at);
  } finally {
    if (his) props.delete(his);
    if (isCurrent(g)) {
      Object.assign(me, { rot: 0, jump: 0 });
      Object.assign(p, { sit: false, armR: 'side', eyes: 'center' });
      setShape(me, 'normal', 'front');
    }
  }
}

export default {
  label: 'Rides the wolf',
  size: 'medium',
  goes: (me, spot) => tripLength(me, spot) >= SHORT,
  async travel(spot, g, start) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (!start?.geom() || Math.hypot(end.x - me.x, end.y - me.y) < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    await rides(spot, end, g, start);
  },
};
