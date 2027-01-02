// One dot, and another one (Ninety, the snake): a dot appears, and it goes and eats it, and is one square longer. Then
// there's the next one. It goes round in right angles as it always does, and the fourth time round the corner there's
// something in its way, and that's its own tail. It bites. It flickers three times, what it had grown falls off it, and
// it's as short as it was. It looks at the ground for a while, and piles itself up again as if nothing had happened.

import { wait, chance, may, animate, easeInOut } from '../core.js';
import { onScreen, setShape, snapShape } from '../companion.js';
import { standHere } from '../acts.js';
import { FLOOR, castleLeft } from '../world.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { placeOn } from './footing.js';
import { asLine, turnedNow, corners, dotProp, eaten, headOver, into, outOf, spot } from './snakeline.js';

const MS = 120;                  // a square
const ON = 30;                   // how far that takes it (its pixels)
// The dots, and the corners it goes round for them, as many of its pixels on from where it stood.
const DOTS = [[18.5, -1.5], [26.5, -5.5], [22.5, -9.5], [14.5, -5.5]], ROUND = [[10.5, -1.5], [26.5, -1.5], [26.5, -9.5], [14.5, -9.5], [14.5, -1.5], [18.5, -1.5]];

// The side with room for all that, or 0.
function roomSide(me, base) {
  const q = base.geom(), s = me.s;
  if (!q || base.kind === 'text' || q.at) return 0;
  const [lo, hi] = onScreen(me, s, q.x1 + 8 * s, (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 8 * s);
  const ok = [1, -1].filter(d => me.x + d * ON * s >= lo && me.x + d * ON * s <= hi);
  return ok.length ? ok[ok.length > 1 && chance(0.5) ? 1 : 0] : 0;
}

// It bends its head into the hollow of the pile for one dot.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target, tint } = me, { pace, eyes } = p;
  const dir = turnedNow(me) ? 1 : -1;
  let bend = 0, line, dot;
  try {
    setShape(me, 'normal', 'front');
    p.pace = 0;
    await wait(600, g);
    dot = dotProp(me, () => [me.x + (0.5 + 3 * dir) * me.s, me.y - 5.5 * me.s], '@R', false);
    dot.alpha = 0;
    await animate(1000, g, t => { dot.alpha = easeInOut(t); });
    p.eyes = dir > 0 ? 'right' : 'left'; await wait(1100, g);
    p.eyes = 'down';
    line = asLine(me, () => me);
    const head = line.way[line.head];
    line.way[line.head] = () => {
      const [x, y] = head();
      return [x + dir * 2 * bend * me.s, y + 4 * bend * me.s];
    };
    await animate(2000, g, t => { bend = easeInOut(t); });
    props.delete(dot);
    p.eyes = 'closed'; await wait(850, g);
    await animate(2000, g, t => { bend = 1 - easeInOut(t); });
    await wait(900, g);
  } finally {
    if (dot) props.delete(dot);
    line?.done();
    me.tint = tint; me.target = target;
    Object.assign(p, { pace, eyes });
  }
}

export default {
  label: 'Bites tail',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    const base = baseOf(me.anchor), dir = roomSide(me, base);
    setShape(me, 'normal', 'front');
    snapShape(me);
    if (!dir) {                                                      // no room: it looks for a dot, and there is none
      for (const eyes of ['left', 'right', 'up', 'center']) { p.eyes = eyes; await wait(420, g); }
      return;
    }
    const here = placeOn(base, me.x, me.y), at = ([x, y]) => spot(here, dir > 0 ? x : 1 - x, y, s);
    let next = 0, dot = dotProp(me, at(DOTS[0])), line = null, ok = false;
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(900, g);
      me.moving = true;
      line = asLine(me, here);
      const eat = () => {
        if (!dot) return;
        const [x, y] = dot.place(), [hx, hy] = line.place(line.head);
        if (Math.abs(x - hx) + Math.abs(y - hy) > 2 * s) return;
        eaten(me, dot.place, ['@R', '#FFFFFF'].map(c => (c[0] === '@' ? me.look.color(c, 0, 0, 0) : c)));
        props.delete(dot);
        line.long++;
        next++;
        dot = next < DOTS.length ? withPlace(dotProp(me, at(DOTS[next])), at(DOTS[next])) : null;
      };
      withPlace(dot, at(DOTS[0]));
      await line.go(g, outOf(me, here, dir), MS, eat);
      await line.go(g, corners(ROUND.map(at), s), MS, eat);
      // That's its own.
      await line.crash(g);
      line.eyes = 'down'; await wait(900, g);
      line.eyes = 'center'; await wait(420, g);
      line.eyes = 'down'; await wait(420, g);
      // Back to where it was, then.
      line.end = headOver(-dir);
      await line.go(g, into(at(ROUND.at(-1)), here, -dir, s), MS);
      ok = true;
    } finally {
      if (dot) props.delete(dot);
      line?.done(ok && -dir);
      me.moving = false;
      p.eyes = 'center';
    }
    const end = here();
    me.x = end.x; me.y = end.y;
    p.eyes = 'up'; await wait(500, g);
    p.eyes = 'closed'; await wait(300, g);
    p.eyes = 'center';
  },
};
const withPlace = (dot, place) => Object.assign(dot, { place });
