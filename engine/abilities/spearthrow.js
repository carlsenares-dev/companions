// A spear throw, like a god's: it turns side-on, raises its spear over its shoulder and hurls it.
// The spear flies in an arc, point first, trailing embers, and strikes the pest, sticking in the
// ground where it was. It quivers there; then the thrower holds out its hand, the spear glows,
// pulls itself out of the ground and flies back, spinning end over end, into its hand.
//
// It needs block arms and a spear among its own items: its weapon (weaponOf in weapons.js). The
// spear's "trail" (colors, in its item) is what streams off it, embers if it doesn't say.

import { wait, animate, lerp, clamp, easeOut, easeInOut, rand, pick } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, designOf, weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, itemProp } from './weapons.js';

const RAISED = 3.25, THROWN = 1.15;      // the arm's turn out from hanging (radians, forward): cocked back, and thrown
const EMBERS = ['#FFE680', '#FFA024', '#E04A14', '#FFFFFF'];

// Where the spear's tip goes from `from` to `to` along an arc `lift` high, at t, and which way it
// points there (its angle, from pointing up, clockwise).
function arcAt(from, to, lift, t) {
  const cx = (from.x + to.x) / 2, cy = Math.min(from.y, to.y) - lift;
  const x = (1 - t) ** 2 * from.x + 2 * (1 - t) * t * cx + t * t * to.x;
  const y = (1 - t) ** 2 * from.y + 2 * (1 - t) * t * cy + t * t * to.y;
  const vx = 2 * (1 - t) * (cx - from.x) + 2 * t * (to.x - cx), vy = 2 * (1 - t) * (cy - from.y) + 2 * t * (to.y - cy);
  return { x, y, angle: Math.atan2(vx, -vy) };
}

export default {
  label: 'Throws its spear',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon)), trail = designOf(me).items?.[weapon]?.trail || EMBERS;
    const hold = (out, angle) => holdAt(me, out, angle);
    const facing = a => (dir > 0 ? a : -a);                     // a screen angle, from one as if it faced right
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    let spear = null;
    try {
      // Up over its shoulder, pointing up at where it's going, leaning back.
      p.grip = weapon;
      const a0 = carryAngle(me), aim = Math.PI / 2 - 0.45;
      await animate(380, g, t => { const k = easeInOut(t); hold(lerp(0, RAISED, k), lerp(a0, aim, k)); me.rot = -dir * 0.07 * k; });
      await wait(260, g);
      // The throw: the arm whips forward, and the spear leaves the hand on the way.
      let from = null;
      await animate(130, g, t => {
        const k = t * t;
        hold(lerp(RAISED, THROWN, k), lerp(aim, aim + 0.3, k));
        me.rot = dir * lerp(-0.07, 0.09, k);
        if (!from && p.armR < 2.3) { from = along(me, fist(me), gripAngle(me), reach); p.grip = EMPTY; }
      });
      from ||= along(me, fist(me), gripAngle(me), reach);
      p.grip = EMPTY;
      // Its flight: point first along an arc to the pest, embers streaming off it.
      const ground = () => mite.ledge?.geom()?.y ?? me.y;
      const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
      const dist = Math.abs(target().x - from.x), lift = clamp(dist * 0.28, 4 * s, 18 * s);
      spear = itemProp(me, weapon, { x: from.x, y: from.y, angle: 0, front: true });
      const place = q => { const back = along(me, q, q.angle, -reach); Object.assign(spear, { x: back.x, y: back.y, angle: q.angle }); };
      const start = { ...from };
      await animate(clamp(dist / (95 * s), 0.3, 0.75) * 1000, g, t => {
        const q = arcAt(start, target(), lift, t);
        place(q);
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: q.x - Math.sin(q.angle) * 3 * s, y: q.y + Math.cos(q.angle) * 3 * s, vx: rand(-2, 2) * s, vy: rand(-3, 1) * s,
          life: rand(200, 380), size: rand(0.35, 0.6), color: pick(trail), shrink: true, fade: 0.9 });
      });
      me.rot = 0;
      hold(0.6, Math.PI / 2);
      // It strikes: a flash, and the pest is done for. A spear that struck something off the
      // ground (another companion) drops into the ground below.
      const hit = target();
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', '#FFE9A8', ...mite.colors.slice(0, 2)], 12, 11, 30, 380);
      fx.star(hit.x, hit.y - 2 * s, 360);
      mite.hit = 1;
      await wait(120, g);
      killMite(mite);
      const settled = spear.angle, y0 = spear.y, drop = ground() - along(me, spear, settled, reach).y;
      if (drop > s) await animate(220, g, t => { spear.y = y0 + drop * t * t; });
      fx.burst(spear.x + Math.sin(settled) * reach * s, ground(), s, ['#E9E2D8', '#CFC6B8'], 6, 6, 20, 300);
      // It quivers where it stuck.
      const tip = along(me, spear, settled, reach);                 // (it quivers around its tip, stuck fast)
      await animate(520, g, t => { const a = settled + Math.sin(t * 28) * 0.12 * (1 - t), h = along(me, tip, a, -reach); Object.assign(spear, { x: h.x, y: h.y, angle: a }); });
      Object.assign(spear, { ...along(me, tip, settled, -reach), angle: settled });
      // Back to its hand: it reaches out, the spear glows, rises out of the ground and flies home
      // spinning, and it catches it.
      hold(1.5, Math.PI / 2);
      p.eyes = dir > 0 ? 'right' : 'left';
      for (let k = 0; k < 6; k++) fx.emit({ kind: 'star', x: spear.x + Math.sin(settled) * rand(0, reach) * s, y: spear.y - Math.cos(settled) * rand(0, reach) * s, life: 380 + k * 40 });
      const out = { x: spear.x, y: spear.y }, up = along(me, out, settled, -3);   // backwards out of the ground
      await animate(220, g, t => { spear.x = lerp(out.x, up.x, easeOut(t)); spear.y = lerp(out.y, up.y, easeOut(t)); });
      const end = facing(Math.PI / 2), spin = end - facing(2 * Math.PI), mid = reach / 2, back = { x: spear.x, y: spear.y };
      await animate(clamp(dist / (110 * s), 0.35, 0.7) * 1000, g, t => {
        // Its middle flies home along an arc, and it spins around its middle once on the way.
        const k = easeInOut(t), angle = lerp(settled, spin, k);
        const c0 = along(me, back, settled, mid), c1 = along(me, fist(me), end, mid);
        const c = { x: lerp(c0.x, c1.x, k), y: lerp(c0.y, c1.y, k) - Math.sin(Math.PI * k) * 8 * s };
        const hnd = along(me, c, angle, -mid);
        Object.assign(spear, { x: hnd.x, y: hnd.y, angle });
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: c.x, y: c.y, life: 260, size: 0.45, color: pick(trail), shrink: true, fade: 0.8 });
      });
      props.delete(spear); spear = null;
      p.grip = weapon;
      const h = fist(me);
      fx.burst(h.x, h.y, s, ['#FFFFFF', '#FFE680'], 6, 6, 0, 260);
      fx.star(h.x, h.y - 2 * s, 320);
      await animate(260, g, t => hold(lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))));
      p.eyes = 'center';
    } finally {
      if (spear) props.delete(spear);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
