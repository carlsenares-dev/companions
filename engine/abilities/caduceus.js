// The herald's staff, not a sword: its two snakes unwind as ribbons of divine light and coil
// round the pest. Or Hermes darts in on his sandals, gives it a staff tap and is back in a wink.
// Both work on any pest and on a duelling companion; fights.js judges the blow as it lands.
import { env, wait, animate, lerp, chance } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import { travelTo } from '../travel.js';
import { EMPTY, itemProp, fist, holdAt, carryAngle } from './weapons.js';
import { flyAt, takeWing, wingbeat } from './wingflight.js';
import { sandalWings, sandalTrail } from './hermesparts.js';
import { starlightOf, sparkle } from './starlight.js';

async function coils(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, light = starlightOf(me);
  setShape(me, 'side', 'side', dir);
  p.grip = 'caduceus';
  let ribbon = null;
  try {
    await animate(260, g, t => holdAt(me, 1.4 * t, lerp(carryAngle(me), 0.5, t)));
    await wait(200, g);
    const h = fist(me), target = { x: mite.x, y: mite.y - 2 * (mite.s || s) };
    ribbon = { kind: 'heraldSnakes', owner: me, x: h.x + dir * 2.5 * s, y: h.y - 4.5 * s, coil: 0, alpha: 1, drawFront(now) {
      const ctx = env.ctx, k = Math.max(1, Math.round(s * 0.55));
      for (let snake = 0; snake < 2; snake++) {
        for (let i = 0; i < 18; i++) {
          const u = i / 17, a = u * Math.PI * 3.2 + snake * Math.PI + now / 220;
          const radius = lerp(1.4, 5, ribbon.coil) * s;
          const x = ribbon.x + Math.sin(a) * radius, y = ribbon.y + (u - 0.5) * (4 + 8 * ribbon.coil) * s;
          ctx.fillStyle = i === 17 ? light[0] : light[snake ? 3 : 2];
          ctx.fillRect(Math.round(x), Math.round(y), k, k);
          if (i === 17) { ctx.fillStyle = '#43514D'; ctx.fillRect(Math.round(x + k / 2), Math.round(y), Math.max(1, k / 2 | 0), Math.max(1, k / 2 | 0)); }
        }
      }
    } };
    props.add(ribbon);
    const a = { x: ribbon.x, y: ribbon.y };
    await animate(430, g, t => { ribbon.x = lerp(a.x, target.x, t); ribbon.y = lerp(a.y, target.y, t) - Math.sin(Math.PI * t) * 4 * s; });
    await animate(380, g, t => { ribbon.coil = t; });
    sparkle(me, target.x, target.y, 10, 6);
    killMite(mite);
    await animate(320, g, t => { ribbon.coil = 1 - t * 0.6; ribbon.alpha = 1 - t; });
    await animate(220, g, t => holdAt(me, 1.4 * (1 - t), lerp(0.5, carryAngle(me), t)));
  } finally {
    if (ribbon) props.delete(ribbon);
    Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
}

async function swiftTap(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  const home = me.anchor;
  if (!home) return coils(g, mite);
  const target = { x: mite.x - dir * 9 * s, y: mite.y + (mite.foe ? 8 : 0) * s };
  let wings = null, staff = null;
  try {
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(230, g);
    takeWing(me); wings = sandalWings(me);
    await flyAt(g, () => { sandalTrail(me); return target; }, 300, { lift: 4 });
    // A rigid staff pivots in his fist, taps once, and returns to its carrying angle.
    p.grip = EMPTY;
    staff = itemProp(me, 'caduceus', { ...fist(me), angle: carryAngle(me), front: true });
    const angle = dir * 1.65;
    await animate(140, g, t => { Object.assign(staff, fist(me)); staff.angle = lerp(dir * carryAngle(me), angle, t); });
    sparkle(me, mite.x, mite.y - 2 * s, 8, 4);
    killMite(mite);
    await wait(100, g);
    props.delete(staff); staff = null; p.grip = null;
    const back = () => spotPoint(me, home) || { x: me.x, y: me.y };
    await flyAt(g, () => { sandalTrail(me); return back(); }, 320, { lift: 3 });
    await travelTo(home, g, 'talaria');
  } finally {
    if (wings) props.delete(wings);
    if (staff) props.delete(staff);
    wingbeat(me, false); me.bob = 0;
    Object.assign(p, { grip: null, armR: 'side', wrist: 0, eyes: 'center' });
  }
  setShape(me, 'normal', 'front');
}

const COILS = { label: 'Unwinds the caduceus snakes', attack: coils }, TAP = { label: 'Darts in with a staff tap', attack: swiftTap };
export default {
  label: 'Caduceus snakes and a swift staff tap', range: 'far',
  moves: [{ id: 'coils', move: COILS, duel: 2, reach: 64 }, { id: 'swifttap', move: TAP, duel: 2, reach: 64 }],
  showcase: [[COILS.label, coils], [TAP.label, swiftTap]],
  attack: (g, mite) => (chance(0.5) ? coils(g, mite) : swiftTap(g, mite)),
};
