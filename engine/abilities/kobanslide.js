// The foot slides on a shelf. Between shelves one coin carries the whole figure.
import { animate, clamp, doing, easeInOut, easeOut, lerp, wait } from '../core.js';
import { onScreen, setShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { restingX } from './anybody.js';
import { onSpot, placeOn, settingOff } from './footing.js';
import { glints } from './gilded.js';
import { beckon, coin, curl, paw } from './kobanbeckon.js';

export default {
  label: 'Rides a coin',
  size: 'medium',
  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, q = ledge.geom();
    if (!q) return false;
    const from = me.x - q.x1;
    const [lo, hi] = onScreen(me, me.s, q.x1, q.x2);
    const leaving = (toX < q.x1 || toX > q.x2) && doing(me)?.kind === 'crossing';
    const end = (leaving ? toX : clamp(restingX(me, ledge, toX), lo, hi)) - q.x1;
    const dir = Math.sign(end - from);
    if (!dir) return true;
    setShape(me, 'side', 'side', dir);
    try {
      await wait(140, g);
      const speed = (me.hurry ? 44 : 27) * me.s;
      const ms = clamp(Math.abs(end - from) / speed * 1000, 360, 5600);
      await animate(ms, g, t => {
        const geo = ledge.geom();
        if (!geo) return;
        const [left, right] = onScreen(me, me.s, geo.x1, geo.x2);
        const x = geo.x1 + lerp(from, end, easeInOut(t));
        me.x = leaving ? x : clamp(x, left, right);
        me.y = geo.y;
        paw(me, curl(0.55 * Math.sin(Math.PI * t)));
      });
      await wait(135, g);
    } finally { paw(me); }
    if (!stayTurned) setShape(me, 'normal', 'front');
    return !!ledge.geom();
  },
  async travel(spot, g, start) {
    const me = g.me, token = coin(me), s0 = me.s, s1 = spotScale(me, spot);
    const from = placeOn(start, me.x, me.y);
    const end = () => spotPoint(me, spot);
    const at = end();
    try {
      if (!at) return;
      const dir = Math.sign(at.x - me.x) || 1;
      const setOff = async run => {
        await beckon(run, 0.9);
        await animate(480, run, t => {
          token.x = me.x - dir * (23 * (1 - easeOut(t))) * s0;
          token.y = me.y - (3 - 3 * t + 5 * Math.sin(Math.PI * t)) * s0;
          token.size = lerp(0.45, 1.65, easeOut(t));
          token.alpha = Math.min(1, t * 5);
          token.turn = Math.PI * 2 * t;
        });
      };
      await settingOff(g, start, from, setOff);
      const a = from();
      setShape(me, 'side', 'side', dir);
      token.flat = true;
      const ms = clamp(1400 + Math.hypot(at.x - me.x, at.y - me.y) * 2, 1500, 3300);
      await animate(ms, g, t => {
        const b = end();
        if (!b) return;
        const p = easeInOut(t);
        me.s = Math.round(lerp(s0, s1, p));
        me.x = lerp(a.x, b.x, p);
        me.y = lerp(a.y, b.y, p) - 6 * me.s * Math.sin(Math.PI * t);
        me.jump = 2 * me.s * Math.sin(Math.PI * t);
        token.x = me.x;
        token.y = me.y - me.jump;
      });
      setShape(me, 'normal', 'front');
      glints(me.x, me.y - me.s, me.s, 4, 5);
      await animate(390, onSpot(g, spot), t => {
        token.x = me.x;
        token.y = me.y - 2 * me.s * t;
        token.size = 1.65 * (1 - 0.9 * t);
        token.alpha = 1 - t;
      });
    } finally {
      me.jump = 0;
      paw(me);
      props.delete(token);
    }
  },
};
