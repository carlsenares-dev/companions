// Hermes knows every road: two little wayside markers rise, he taps his staff and takes a
// shortcut between them in a ribbon of light. The markers turn to dust after he tips his cap.
import { wait, animate, lerp } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { sparkle, mote } from './starlight.js';

const MARKER = ['..Y..', '.wWv.', '.wwv.', 'GGGGg', '.wwv.', '.wWv.', 'vvwvv'];
function marker(me, at, dir) {
  const p = { kind: 'waymarker', owner: me, alpha: 1, open: 0, draw(now) {
    const q = at(), s = me.s, n = Math.round(p.open * MARKER.length);
    const px = MARKER.flatMap((row, r) => [...row].flatMap((ch, c) => ch === '.' || r < MARKER.length - n ? [] : [[(c - 2) * dir, r - MARKER.length, '@' + ch]]));
    blit(px, q.x - dir * 6 * s, q.y, s, now, me.look);
  } };
  props.add(p);
  return p;
}

export default {
  label: 'Takes a shortcut at a crossroads',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y, q0 = from?.geom?.(), dx = q0 ? x0 - q0.x1 : 0;
    const start = () => { const q = from?.geom?.(); return q ? { x: q.x1 + dx, y: q.y } : { x: x0, y: y0 }; };
    const goal = () => (end = spotPoint(me, spot) || end), dir = Math.sign(end.x - x0) || 1;
    const a = marker(me, start, dir), b = marker(me, goal, -dir);
    try {
      setShape(me, 'side', 'side', dir);
      p.eyes = 'down';
      await animate(260, g, t => { a.open = b.open = t; });
      p.armR = 'hold';
      sparkle(me, start().x - dir * 6 * s0, start().y - 7 * s0, 7, 3);
      await wait(180, g);
      // His whole drawing fades; the road stays a brief arc of little motes, never over text.
      await animate(170, g, t => { me.alpha = 1 - t; });
      await animate(360, g, t => {
        const q = goal(), k = t * t;
        me.x = lerp(start().x, q.x, k); me.y = lerp(start().y, q.y, k) - Math.sin(Math.PI * k) * 5 * s0;
        me.s = Math.round(lerp(s0, s1, t));
        mote(me, me.x, me.y - 2 * me.s);
      });
      const q = goal(); Object.assign(me, { x: q.x, y: q.y, s: s1 });
      sparkle(me, me.x, me.y - 7 * me.s, 10, 6);
      await animate(180, g, t => { me.alpha = t; });
      setShape(me, 'normal', 'front');
      p.armL = 'head'; p.armR = 'side'; p.eyes = 'closed';
      await wait(280, g);
      await animate(260, g, t => { a.alpha = b.alpha = 1 - t; });
    } finally {
      props.delete(a); props.delete(b);
      me.alpha = 1;
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
