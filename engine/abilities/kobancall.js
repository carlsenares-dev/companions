// The first two coins are small change. The third is worth stepping back for.
import { clockNow, may, animate, easeInOut, easeOut, lerp, wait } from '../core.js';
import { cast, onScreen, setShape, spotPoint } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { baseOf, travelTo } from '../travel.js';
import { restingX } from './anybody.js';
import { beside, free, sameSurface } from './company.js';
import { footing, placeOn } from './footing.js';
import { endsOf } from './endsof.js';
import { glints, ting } from './gilded.js';
import { beckon, coin, curl, paw } from './kobanbeckon.js';

export async function welcome([g, guest]) {
  const me = g.me, friend = guest?.me, s = me.s;
  standHere(me);
  setShape(me, 'normal', 'front');
  if (!me.anchor) return;
  const tokens = [];
  let foot = null;
  try {
    await beckon(g);
    if (guest && sameSurface(me, friend)) {
      const seat = beside(me, Math.sign(friend.x - me.x) || 1, friend);
      if (seat) await travelTo(seat, guest, 'walk');
    }
    const here = friend && sameSurface(me, friend) ? friend : null;
    const fallback = spotPoint(me, beside(me, 1) ?? me.anchor);
    const dir = Math.sign((here?.x ?? fallback?.x ?? me.x) - me.x) || 1;
    foot = here && footing(here);
    if (here) here.pose.eyes = 'up';
    const make = () => { const token = coin(me); tokens.push(token); return token; };
    for (let k = 0; k < 2; k++) {
      const token = make();
      token.size = 0.62;
      await animate(540, g, t => {
        paw(me, curl(Math.sin(Math.PI * t)));
        const x = here ? (here.x + me.x) / 2 : me.x + dir * 12 * s;
        token.x = x + dir * (k * 4 - 2) * s;
        token.y = me.y - (2 + 19 * (1 - t * t)) * s;
        token.turn = t * Math.PI * 4;
        token.alpha = Math.min(1, t * 5);
      });
      glints(token.x, token.y, s, 2, 1);
      token.at = placeOn(me.anchor && baseOf(me.anchor), token.x, token.y);
      await wait(180, g);
    }
    await wait(430, g);
    const large = make();
    large.size = 1.8;
    if (here) here.pose.eyes = 'wide';
    await animate(980, g, t => {
      const shift = Math.max(0, (t - 0.33) / 0.67);
      const base = here?.anchor && baseOf(here.anchor), geo = base?.geom(), origin = foot?.at().x;
      if (geo) {
        const [lo, hi] = onScreen(here, here.s, geo.x1, geo.x2);
        const room = dir > 0 ? Math.max(origin, Math.min(hi, restingX(here, base, hi))) : Math.min(origin, Math.max(lo, restingX(here, base, lo)));
        foot.by(dir * Math.min(Math.abs(room - origin), 5 * s) * easeOut(shift));
      }
      large.x = me.x + dir * (here ? 0.42 * Math.abs(here.x - me.x) : 13 * s);
      large.y = me.y - (7 + 20 * (1 - t ** 3)) * s;
      large.alpha = Math.min(1, t * 6);
      large.turn = Math.PI * (1 - t);
    });
    ting(large.x, large.y, s);
    const dropped = placeOn(me.anchor && baseOf(me.anchor), large.x, large.y);
    large.at = dropped;
    await wait(380, g);
    large.at = null;
    // The large coin rings to a stop, then the whole windfall folds into a glint.
    await animate(670, g, t => {
      large.turn = Math.PI * t * 4;
      large.size = lerp(1.8, 0.2, t);
      const { x, y } = dropped();
      large.x = x;
      large.y = y + 5 * t * s;
      for (const token of tokens) token.alpha = 1 - t;
    });
    if (here) here.pose.eyes = 'closed';
    await wait(260, g);
    const far = foot ? foot.off() : 0;
    if (far) await animate(300, g, t => foot.by(far * (1 - easeOut(t))));
    await beckon(g, 0.8);
  } finally {
    foot?.restore();
    paw(me);
    if (friend) friend.pose.eyes = 'center';
    for (const token of tokens) props.delete(token);
  }
}

// With its eyes shut it beckons four times, and a single coin lies at its feet.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, patch, armL, armR } = p;
  if (!me.anchor) return;
  const q = endsOf(me), dir = q && me.x - q.x1 > q.x2 - me.x ? -1 : 1;
  const token = coin(me, true), art = (me.look.design || me.design).body.art;
  token.flat = true;
  token.at = () => ({ x: Math.round(me.x) + dir * 8 * me.s, y: Math.round(me.y) - 2 * me.s });
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'closed';
    // (Its shut eyes. The rig lays them over the drawing and keeps the paint on the rest.)
    p.patch = { col: 0, row: 4, rows: art.slice(4, 6).map((row, i) => (i ? row.replaceAll('LNL', 'LLW') : row.replaceAll('L', 'W'))) };
    for (let i = 0; i < 4; i++) {
      if (i === 2) await animate(950, g, t => { token.alpha = easeInOut(t); });
      await beckon(g, 3.8);
    }
    await wait(950, g);
    await animate(1200, g, t => { token.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(token);
    Object.assign(p, { eyes, patch, armL, armR });
  }
}

export default {
  label: 'Windfall',
  size: ['small', 'medium'],
  partners: ['midas'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, now = clockNow();
    const due = !me.idle || now - (me.metAt ?? -Infinity) > 7 * 60000 * gatherings().wait;
    const guest = due && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < 70 * me.s)
      .sort((a, b) => Number(b.design.id === 'midas') - Number(a.design.id === 'midas')
        || Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (guest && hooks.playWith?.(me, [guest], welcome)) {
      me.metAt = now;
      return;
    }
    await welcome([g]);
  },
};
