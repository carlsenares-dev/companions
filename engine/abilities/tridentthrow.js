// Hurling the trident, the sea god's: it turns side-on and raises the trident over its shoulder,
// water spiralling up the shaft to the prongs, leans back and hurls it. The trident flies point
// first in an arc, spray streaming off it, and strikes the pest in a splash; it stands quivering in
// the ground where it struck while a spring of water wells up around it. Then the thrower holds out
// its hand: the spring rises, lifts the trident out of the ground and carries it home on a stream
// of water through the air, back into its hand.
//
// It needs block arms and a trident (or a spear) among its own items (weapons.js); the water takes
// its outfit's colors (water.js).

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, itemProp, groundOf } from './weapons.js';
import { waterOf, splash, drops, pool, stream, bezier } from './water.js';

const RAISED = 3.25, THROWN = 1.15;      // the arm's turn out from hanging (radians, forward): cocked back, and thrown

// Where the point goes from `from` to `to` along an arc `lift` high, at t, and which way it points.
function arcAt(from, to, lift, t) {
  const cx = (from.x + to.x) / 2, cy = Math.min(from.y, to.y) - lift, u = 1 - t;
  const x = u * u * from.x + 2 * u * t * cx + t * t * to.x, y = u * u * from.y + 2 * u * t * cy + t * t * to.y;
  const vx = 2 * u * (cx - from.x) + 2 * t * (to.x - cx), vy = 2 * u * (cy - from.y) + 2 * t * (to.y - cy);
  return { x, y, angle: Math.atan2(vx, -vy) };
}

export default {
  label: 'Hurls its trident',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, water = waterOf(me);
    const weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const hold = (out, angle) => holdAt(me, out, angle);
    const facing = a => (dir > 0 ? a : -a);                     // a screen angle, from one as if it faced right
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    let trident = null, spring = null, road = null;
    try {
      // Up over its shoulder, leaning back, and the water spirals up the shaft to the prongs.
      p.grip = weapon;
      const a0 = carryAngle(me), aim = Math.PI / 2 - 0.45;
      await animate(420, g, t => { const k = easeInOut(t); hold(lerp(0, RAISED, k), lerp(a0, aim, k)); me.rot = -dir * 0.07 * k; });
      await animate(460, g, t => {
        const turn = t * 14, q = along(me, fist(me), gripAngle(me), reach * t), side = Math.sin(turn) * 1.5 * s, a = gripAngle(me);
        fx.emit({ kind: 'square', x: q.x + Math.cos(a) * side, y: q.y + Math.sin(a) * side, life: 260, size: 0.6, color: pick(water.slice(0, 3)), fade: 1 });
      });
      const glint = along(me, fist(me), gripAngle(me), reach);
      fx.star(glint.x, glint.y, 360);
      await wait(120, g);
      // The throw: the arm whips forward, and the trident leaves the hand on the way.
      let from = null;
      await animate(130, g, t => {
        const k = t * t;
        hold(lerp(RAISED, THROWN, k), lerp(aim, aim + 0.3, k));
        me.rot = dir * lerp(-0.07, 0.09, k);
        if (!from && p.armR < 2.3) { from = along(me, fist(me), gripAngle(me), reach); p.grip = EMPTY; }
      });
      from ||= along(me, fist(me), gripAngle(me), reach);
      p.grip = EMPTY;
      // Its flight: point first along an arc to the pest, spray streaming off it.
      const ground = () => groundOf(mite);
      const target = () => ({ x: mite.x, y: Math.min(ground(), mite.y - 1.5 * s) });
      const dist = Math.abs(target().x - from.x), lift = clamp(dist * 0.25, 4 * s, 16 * s);
      trident = itemProp(me, weapon, { x: from.x, y: from.y, angle: 0, front: true });
      const place = q => { const back = along(me, q, q.angle, -reach); Object.assign(trident, { x: back.x, y: back.y, angle: q.angle }); };
      const start = { ...from };
      await animate(clamp(dist / (95 * s), 0.3, 0.75) * 1000, g, t => {
        const q = arcAt(start, target(), lift, t);
        place(q);
        for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: q.x - Math.sin(q.angle) * rand(2, 6) * s, y: q.y + Math.cos(q.angle) * rand(2, 6) * s, vx: rand(-2, 2) * s, vy: rand(-2, 3) * s,
          g: 30 * s, life: rand(220, 400), size: rand(0.45, 0.75), color: pick(water.slice(0, 4)), shrink: true, fade: 1 });
      });
      me.rot = 0;
      hold(0.6, Math.PI / 2);
      // It strikes, in a splash. A trident that struck something off the ground (another
      // companion) drops into the ground below.
      const hit = target();
      splash(me, hit.x, Math.min(ground(), hit.y + 2 * s), water, 1.3);
      fx.burst(hit.x, hit.y, s, ['#FFFFFF', ...mite.colors.slice(0, 2)], 8, 10, 20, 320);
      fx.star(hit.x, hit.y - 2 * s, 360);
      mite.hit = 1;
      await wait(120, g);
      killMite(mite);
      const settled = trident.angle, y0 = trident.y, drop = ground() - along(me, trident, settled, reach).y;
      if (drop > s) await animate(220, g, t => { trident.y = y0 + drop * t * t; });
      // It quivers where it stuck, and a spring wells up around it.
      const tip = along(me, trident, settled, reach), base = { x: tip.x, y: ground() };
      spring = pool(me, base.x, base.y, water, { r: 0, look: 'calm' });
      await animate(560, g, t => {
        const a = settled + Math.sin(t * 28) * 0.12 * (1 - t), h = along(me, tip, a, -reach);
        Object.assign(trident, { x: h.x, y: h.y, angle: a });
        spring.r = 6 * easeOut(t);
      });
      Object.assign(trident, { ...along(me, tip, settled, -reach), angle: settled });
      // Home: it holds out its hand, the spring bursts up and lifts the trident out of the ground,
      // and a stream of water carries it back into its hand.
      hold(1.5, Math.PI / 2);
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(160, g);
      drops(me, base.x, base.y, water, { n: 10, speed: 26, up: 0.9 });
      const out = { x: trident.x, y: trident.y }, up = along(me, out, settled, -4);
      await animate(240, g, t => { trident.x = lerp(out.x, up.x, easeOut(t)); trident.y = lerp(out.y, up.y, easeOut(t)); });
      const end = facing(Math.PI / 2), mid = reach * 0.45, lifted = { x: trident.x, y: trident.y };
      const c0 = along(me, lifted, settled, mid);
      const path = t => { const f = fist(me), c1 = along(me, f, end, mid), lift = 10 * s + Math.abs(c1.x - c0.x) * 0.3;
        return bezier(c0, { x: lerp(c0.x, c1.x, 0.2), y: c0.y - lift }, { x: lerp(c0.x, c1.x, 0.8), y: c1.y - lift }, c1, t); };
      road = stream(me, path, water, { w: 2.6 });
      await animate(260, g, t => { road.to = easeOut(t); });
      const ride = clamp(dist / (90 * s), 0.5, 0.9) * 1000;
      await animate(ride, g, t => {
        const k = easeInOut(t), c = path(k), angle = lerp(settled, end, k);
        Object.assign(trident, along(me, c, angle, -mid), { angle });
        road.from = Math.max(0, k - 0.08);
      });
      props.delete(road); road = null;
      props.delete(trident); trident = null;
      p.grip = weapon;
      const h = fist(me);
      splash(me, h.x, h.y + 2 * s, water, 0.6);
      fx.star(h.x, h.y - 2 * s, 320);
      animate(400, g, t => { if (spring) spring.r = 6 * (1 - t); }).catch(() => {});
      await animate(280, g, t => hold(lerp(1.5, 0, easeInOut(t)), lerp(Math.PI / 2, a0, easeInOut(t))));
      p.eyes = 'center';
      await wait(140, g);
    } finally {
      for (const q of [trident, spring, road]) if (q) props.delete(q);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
