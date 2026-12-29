// He sits on his wall, and he never falls. (He rocks.) Then he does, and lies there in three pieces. Whoever is about puts him together again, and
// where there is nobody the King's men pop up, who are soldiers of toast. His face is the wrong way up at first; he finds that much better.
// And he didn't fall: the wall jumped.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. fall() is the scene with all the run tokens, his
// own first.

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, chance, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { asOne, free, beside, sameSurface } from './company.js';
import { placeOn } from './footing.js';
import { BROKEN, CRUMBS, composed, wallRoom, wallProp, wallUp, wallDown, inShell, lying, tipped, cracked, shellBits, toastProp, popsUp, popsDown, rocks, thud } from './humptyparts.js';

const AGAIN = 7 * 60000;         // with friends at most once in this long (ms), at normal activity
const NEAR = 130;                // how far away they may be (his pixels)
const WAY = Math.PI;             // which way round his face goes on at first

export async function fall([g, ...gs]) {
  const me = g.me, p = me.pose, { s } = me, out = [], put = o => { out.push(o); return o; }, friends = gs.map(q => q.me);
  standHere(me); for (const F of friends) standHere(F);
  if (!me.anchor || friends.some(F => !F.anchor)) return;
  let shell = null;
  const base = baseOf(me.anchor), home = placeOn(base, me.x, me.y), high = wallRoom(me), all = eyes => { for (const q of gs) if (isCurrent(q)) q.me.pose.eyes = eyes; };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'down'; await wait(320, g);
    const wall = put(wallProp(me, home, high || 1));
    all('wide');
    if (high) await wallUp(g, wall, high); else wall.up = 0;
    all('up');
    Object.assign(p, { variant: 'proud', eyes: 'center' }); await wait(260, g);
    await say(g, 'I never fall.', 1250);
    // A little to the left, a little to the right, and a little too far.
    const dir = chance(0.5) ? 1 : -1;
    p.variant = null;
    await rocks(g, -0.08 * dir, 460);
    p.eyes = dir > 0 ? 'right' : 'left';
    await rocks(g, 0.15 * dir, 520);
    Object.assign(p, { variant: 'oh', eyes: 'wide', armL: 'up', armR: 'up' });
    await rocks(g, -0.24 * dir, 520);
    await animate(420, g, t => { me.rot = dir * 0.42 * easeInOut(t); });
    await wait(150, g);
    // Down.
    const from = me.jump, a = me.rot;
    p.sit = false;
    await animate(300, g, t => { me.rot = lerp(a, dir * 1.5, t); me.jump = lerp(from, 5 * s, t * t); });
    shell = put(inShell(me));
    Object.assign(me, { rot: 0, jump: 0 });
    Object.assign(p, { variant: null, eyes: 'closed', armL: 'side', armR: 'side' });
    shellBits(me, me.x, me.y - 4 * s, 16);
    fx.burst(me.x, me.y, s, ['#FFFFFF', '#E9E2D8'], 10, 13, 0, 380);
    const q = base.geom(), left = q ? (me.x - q.x1) / s : 99, right = q ? (q.x2 - me.x) / s : 99, spread = side => Math.max(3, Math.min(10, (side < 0 ? left : right) - 4));
    const lie = { cap: lying(BROKEN, 'cap', dir * spread(dir), WAY + 0.12 * dir), face: lying(BROKEN, 'face', -dir * spread(-dir), WAY * 0.94), seat: lying(BROKEN, 'seat', dir, 1.45 * dir) };
    const hit = Object.fromEntries(Object.keys(lie).map(k => [k, tipped(BROKEN, k, dir * 1.5, 5)]));
    await animate(460, g, t => { for (const k of Object.keys(lie)) { const H = hit[k], L = lie[k], o = shell.off[k]; o.x = lerp(H.x, L.x, t); o.y = lerp(H.y, L.y, t) - 26 * t * (1 - t); o.rot = lerp(H.rot, L.rot, t); } });
    for (const q of gs) if (isCurrent(q)) pulse(q.me, 'stretch');
    all('down');
    await wait(520, g);
    for (const [eyes, ms] of [['center', 420], ['left', 380], ['right', 380], ['center', 260]]) { p.eyes = eyes; await wait(ms, g); }
    // His legs are up first, and have a look round for the rest of him.
    const seat = shell.off.seat, L = lie.seat;
    await animate(380, g, t => { const k = easeInOut(t); seat.x = L.x * (1 - k); seat.y = L.y * (1 - k) - 20 * t * (1 - t); seat.rot = L.rot * (1 - k); });
    Object.assign(seat, { x: 0, y: 0, rot: 0 });
    fx.burst(me.x, me.y, s, ['#E9E2D8'], 4, 6, 0, 260);
    for (const by of [-2, 2]) await animate(300, g, t => { seat.x = by * Math.sin(Math.PI * t); seat.y = -Math.abs(Math.sin(t * Math.PI * 2)); });
    // One on each side of him: a friend, or one of the King's men.
    const helps = await Promise.all([-1, 1].map(async side => {
      const at = friends.findIndex((F, k) => (friends.length > 1 ? k === (side < 0 ? 0 : 1) : (Math.sign(F.x - me.x) || 1) === side)), gF = gs[at], F = gF?.me;
      if (F) {
        const spot = beside(me, side, F);
        if (spot && Math.sign((base.geom()?.x1 ?? 0) + spot.dx - me.x) === side) await travelTo(spot, gF, 'walk');       // (without room on its side it stays where it is)
        setShape(F, 'normal', 'front');
        const toHim = F.x > me.x ? 'left' : 'right';
        F.pose.eyes = toHim;
        return { looks: eyes => { F.pose.eyes = eyes === 'him' ? toHim : eyes; }, act: () => animate(280, gF, t => { F.jump = 4 * F.s * 4 * t * (1 - t); Object.assign(F.pose, t < 1 ? { armL: 'up', armR: 'up' } : { armL: 'side', armR: 'side' }); }), over: () => happyHop(gF, 2) };
      }
      const room = side < 0 ? left : right, off = Math.min(16, room - 3);
      if (off < 11) return { looks() {}, act: () => wait(200, g), over: async () => {} };
      const man = put(toastProp(me, placeOn(base, home().x + side * off * s, me.y)));
      fx.burst(home().x + side * off * s, me.y, s, CRUMBS, 5, 8, 30, 320);
      await popsUp(g, man);
      man.eyes = side < 0 ? 'right' : 'left';
      return { looks: eyes => { man.eyes = eyes === 'him' ? (side < 0 ? 'right' : 'left') : eyes; }, act: () => animate(280, g, t => { man.hop = 20 * t * (1 - t); }), over: () => popsDown(g, man) };
    }));
    if (friends.some(F => !sameSurface(me, F))) return;
    const mine = side => helps[side < 0 ? 0 : 1], goes = (piece, to, ms, up = 20) => { const o = shell.off[piece], a = { ...o }; return animate(ms, g, t => { const k = easeInOut(t); o.x = a.x * (1 - k); o.y = a.y * (1 - k) - 4 * up * t * (1 - t) * 0.5; o.rot = lerp(a.rot, to, k); }); };
    await wait(220, g);
    const helped = mine(-dir).act();
    helped.catch(() => {});
    await goes('face', WAY, 420);
    Object.assign(shell.off.face, { x: 0, y: 0 });
    fx.star(me.x, me.y - 12 * s, 260);
    await helped; await wait(160, g);
    const capped = mine(dir).act();
    capped.catch(() => {});
    await goes('cap', 2 * WAY, 420);
    Object.assign(shell.off.cap, { x: 0, y: 0, rot: 0 });
    fx.star(me.x, me.y - 17 * s, 260);
    await capped;
    // There. (Something is different.)
    p.eyes = 'closed'; await wait(320, g);
    p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g); p.eyes = 'center'; await wait(200, g);
    await say(g, 'Much better.', 1250);
    for (const h of helps) h.looks('center');
    await wait(560, g);
    for (const h of helps) h.looks('him');
    await wait(260, g);
    const turned = mine(-dir).act();
    turned.catch(() => {});
    await animate(520, g, t => { shell.off.cap.y = -7 * Math.sin(Math.PI * t); shell.off.face.y = -2 * Math.sin(Math.PI * t); shell.off.face.rot = WAY + WAY * easeInOut(t); });
    await turned;
    shell.done();
    p.patch = cracked(1);
    thud(me, 4);
    fx.star(me.x + 5 * s, me.y - 14 * s, 420);
    await animate(760, g, t => { p.patch = cracked(1 - t); });
    // He turns to the wall.
    Object.assign(p, { eyes: 'up' }); await wait(420, g);
    Object.assign(p, { variant: 'proud', eyes: 'center' }); await wait(200, g);
    await say(g, high ? 'The wall jumped.' : 'The ground jumped.', 1350);
    // (It did? It does.)
    if (high) { await animate(300, g, t => { wall.hop = 12 * t * (1 - t); }); wall.hop = 0; fx.burst(home().x, home().y, s, ['#E9E2D8', '#D8CFC2'], 6, 12, 0, 300); }
    all('wide');
    p.variant = 'oh'; p.eyes = 'wide'; await wait(460, g);
    p.variant = null; p.eyes = 'center';
    await Promise.all([high ? wallDown(g, wall) : null, ...helps.map(h => h.over())]);
    await wait(200, g);
  } finally {
    shell?.done();
    for (const o of out) props.delete(o);
    if (isCurrent(g)) composed(me); else p.patch = null;
    for (const q of gs) if (isCurrent(q)) { q.me.jump = 0; Object.assign(q.me.pose, { eyes: 'center', armL: 'side', armR: 'side' }); setShape(q.me, 'normal', 'front'); }
  }
}

// He rocks on a short seat, holds at the edge and lifts a hand to his brow.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const high = 3, wall = wallProp(me, () => me, high);
  const sit = t => { wall.up = t; me.jump = Math.round(high * t) * me.s; };
  try {
    p.eyes = 'down';
    await animate(1250, g, t => { sit(easeInOut(t)); p.sit = me.jump >= 2 * me.s; });
    p.eyes = 'center';
    await rocks(g, -0.14, 1800);
    p.eyes = 'right';
    await animate(1450, g, t => { me.rot = 0.27 * easeInOut(t); });
    p.variant = 'oh';
    await wait(1250, g);
    await animate(1500, g, t => { me.rot = 0.27 * (1 - easeInOut(t)); });
    Object.assign(p, { eyes: 'closed', variant: 'proud' });
    await animate(1700, g, t => { p.armR = 3.65 * Math.sin(Math.PI * t) ** 2; });
    p.eyes = 'center';
    await animate(1300, g, t => { sit(1 - easeInOut(t)); p.sit = me.jump >= 2 * me.s; });
  } finally {
    props.delete(wall);
    composed(me);
  }
}

export default {
  label: 'Never falls',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    if (due && chance(me.idle ? 0.6 : 1)) {
      const about = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b)), first = about[0];
      // The nearest, and the nearest on his other side.
      const friends = first ? [first, about.find(o => Math.sign(o.x - me.x) !== Math.sign(first.x - me.x))].filter(Boolean).sort((a, b) => a.x - b.x) : [];
      if (friends.length && hooks.playWith?.(me, friends, asOne(fall))) { me.metAt = clockNow(); return; }      // together from here
    }
    await fall([g]);
  },
};
