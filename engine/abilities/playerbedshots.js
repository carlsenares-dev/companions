// A needle with a trailing thread, or the hook on a line. Test the whole
// path since the previous frame, against the cover before the body.
import { clockNow } from '../clock.js';
import { animate, clamp, easeOut, env, lerp, tick } from '../core.js';
import { handPoint } from '../companion.js';
import { drawBow, drawNeedle } from './playerarcher.js';
import { drawHook, drawRod } from './playerrod.js';
import { hanging, press, thread, threadOf } from './playersewing.js';

const chest = ({ me }) => ({ x: me.x, y: me.y - me.jump - 8 * me.s });
const along = (p, a, r) => ({ x: p.x + Math.sin(a) * r, y: p.y - Math.cos(a) * r });

function weapon(it, hand, a, u) {
  const { by: { me }, dir, pull, flying, caught } = it;
  if (it.kind === 'bow') {
    const { back } = drawBow(me, hand.x, hand.y, a, u, pull, flying ? 1.4 * pull * Math.sin(clockNow() / 10) : 0);
    if (!flying) {
      const p = along(hand, a, (15 + back) * u);
      drawNeedle(me, p.x, p.y, a, u);
    }
    return;
  }
  const bend = dir * (caught ? 4 : -2) * pull;
  drawRod(me, hand.x, hand.y, a, u, bend, pull * 10);
  const tip = along(along(hand, a, 17 * u), a + Math.PI / 2, bend * u);
  const hook = caught ? chest(it.by.foe) : flying ? it.point : along(tip, -dir * pull, -5 * u);
  thread(hanging(tip, hook, caught ? 0 : 3 * u), 0.85 * u, threadOf(me));
  drawHook(hook.x, hook.y, dir * (caught ? 0.45 : -1.2 * pull), u);
}

export function makeShots(F, kit) {
  const { feet, ground, sword, tell } = F;
  function likes(q, k, name) {
    if (kit.live || kit.rider || !k.there || k.walled || k.now < q.shotAt || !q.has[name]) return 0;
    const asked = kit.due(name), bow = name === 'bow';
    if (k.far < (bow ? 3.3 : 2.6) || k.far > (bow ? 13 : 9) || bow && k.mine > k.goal) return 0;
    if (ground.between(chest(q), chest(k.o))) return 0;
    if (asked) return Infinity;
    if (k.o.raiding || k.higher > 0.8) return 36;
    return k.now > q.next && (k.o.b.vx * q.dir < -20 || !bow && k.far < 5) ? 6 : 0;
  }
  // Release from the hand, at one fixed angle. Everything in flight is
  // relative to the window, including the point the hook comes back from.
  async function flies(g, it) {
    const { by: q, dir, kind } = it, { me, foe: o, s } = q, rod = kind === 'rod';
    const hand = handPoint(me, 'R'), target = chest(o), speed = (rod ? 172 : 217) * env.S;
    const seconds = Math.abs(target.x - hand.x) / speed;
    const dx = target.x + clamp(o.b.vx * seconds, -12, 12) * env.S - hand.x;
    const angle = Math.atan2(dx, hand.y - target.y);
    const p = kit.shows(rod ? 'line' : 'needle', hand.x, hand.y, (now, at) => {
      if (!rod) {
        const eye = along(at, angle, -13 * s);
        thread(hanging(eye, along(eye, angle, -13 * s), s, s), 0.85 * s, threadOf(me));
        drawNeedle(me, at.x, at.y, angle, s);
      }
    });
    it.point = p;
    it.flying = true;
    const t0 = clockNow();
    let far = 0;
    try {
      while (kit.live === it && sword.up(o) && !F.decided()) {
        const t = clockNow() - t0, base = F.base.geom();
        if (!base || t > 720) break;
        const to = speed * t / 1000 + (rod ? 16 : 7) * s;
        const from = { x: base.x1 + p.dx, y: base.y - p.up }, next = along(from, angle, to - far);
        if (ground.between(from, next) || next.y > base.y) break;
        it.point = next;
        Object.assign(p, next, { dx: next.x - base.x1, up: base.y - next.y });
        it.pull = Math.max(0, 1 - t / 105);
        q.b.lean = dir * 0.14 * it.pull;
        if (rod) feet.aims(q, 1.75, 0.96 - me.rot * dir);
        const at = chest(o), k = clamp(((at.x - from.x) * Math.sin(angle) - (at.y - from.y) * Math.cos(angle)), 0, to - far);
        const hit = along(from, angle, k);
        if (Math.abs(hit.x - at.x) <= (o.me.shape.bw / 2 + 1) * o.s && Math.abs(hit.y - at.y) < 8 * o.s) return hit;
        if ((next.x - at.x) * dir > 12 * s) break;
        far = to;
        await tick(g);
      }
      return null;
    } finally { kit.drops(p); }
  }
  async function shoots(g, q, kind, last = false) {
    const { me, b, foe: o } = q, dir = Math.sign(o.me.x - me.x) || q.dir, rod = kind === 'rod';
    const it = kit.live = { kind, by: q, dir, pull: 0 };
    if (kit.due(kind) || last) kit.stars(q);
    feet.face(me, o.me);
    feet.grabs(q, { name: kind, draws: (_, hand, a, u) => weapon(it, hand, a, u) });
    tell('aims', q, { kind });
    try {
      await animate(rod ? 330 : last ? 220 : 380, g, t => {
        const e = easeOut(t), cast = clamp((t - 0.65) / 0.35, 0, 1) ** 2;
        const up = Math.atan2(chest(q).y - chest(o).y, Math.abs(o.me.x - me.x));
        b.go = t < 0.38 ? -dir * 36 : 0;
        it.pull = e;
        press(me, Math.round(2 * Math.sin(Math.PI * t)));
        b.lean = dir * (rod ? -0.24 * e + 0.48 * cast : -0.18 * e);
        me.pose.armL = 1.6 - e * 1.85;
        if (rod) feet.aims(q, 1 + 1.9 * e - 1.25 * cast, 0.5 - 1.4 * e + 1.9 * cast);
        else feet.aims(q, lerp(0.65, 1.57 + up, e), 1.57 - up - dir * me.rot);
      });
      if (kit.live !== it || !sword.up(o) || F.decided()) return;
      if (q.has[kind]) q.has[kind]--;
      tell('shot', q, { kind });
      const hit = await flies(g, it);
      if (!hit || kit.live !== it) return;
      const far = Math.abs(me.x - o.me.x) / env.S;
      if (!kit.hurts(o, rod ? 0 : 1, hit, rod ? 'rod' : 'arrow', rod ? [-dir * clamp((far - 12) / 0.32, 34, 145), 65] : [dir * 56, 58], { last })) return;
      if (!rod && ground.feet(o.me) > 8 * o.s) o.b.offTop = dir;
      kit.done(kind);
      tell(rod ? 'hooked' : 'pierced', q, { high: ground.feet(o.me) / o.s });
      if (rod) {
        it.caught = true;
        await animate(315, g, t => {
          it.pull = Math.sin(Math.PI * t);
          b.lean = -dir * it.pull * 0.36;
          press(me, Math.round(3 * it.pull));
          feet.aims(q, 1.5 + t, 1.2 - 1.65 * easeOut(t));
        });
        feet.grabs(q, 'sword');
        if (sword.inReach(q)) await sword.cut(g, q, { raise: 60 });
      }
    } finally {
      if (kit.star === q) kit.star = null;
      if (kit.live === it) kit.live = null;
      q.shotAt = clockNow() + (kit.due(kind) ? 350 : 2200);
      if (kit.due(kind)) q.has[kind] ||= 1;
      b.go = b.lean = 0;
      feet.grabs(q, 'sword');
      press(me, 0);
      me.pose.armL = 'side';
    }
  }
  // Under fire, hurry across. On the roof the guard braces and starts
  // down the step. Somebody already mining finishes the current stroke.
  async function crosses(g, q) {
    const it = kit.live, { me, b } = q;
    feet.face(me, q.foe.me);
    try {
      while (it === kit.live) {
        const high = ground.feet(me) > 4 * q.s;
        b.go = -it.dir * (high ? 6 : 33);
        b.lean = -it.dir * 0.13;
        feet.aims(q, 1.4 + 0.32 * Math.sin(clockNow() / 90), 0.4);
        await tick(g);
      }
    } finally { b.go = b.lean = 0; }
  }
  kit.shoots = shoots;
  return {
    rows: [
      ['crosses under fire', q => kit.star === q.foe && kit.due(kit.live?.kind) && ['bow', 'rod'].includes(kit.live?.kind) ? Infinity : 0, crosses],
      ...['bow', 'rod'].map(name => [name, (q, k) => likes(q, k, name), (g, q) => shoots(g, q, name)]),
    ],
    frame() {}, calm() {},
  };
}
