// Good as new (Binny). A friend has a note that didn't work out, crumples it up and throws it in. It
// spins, faster and faster, ping, and out comes a crown, for the friend, who keeps it on for a while.
//
// With nobody free it makes something of what it has in it: a flower comes up over the rim, and another one, until it's
// a vase. A butterfly likes it, and sits down on the vase's nose. That tickles.
//
// It needs the host's hooks.playWith (runtime/index.js), and of a friend only what every companion has: its eyes and the
// top of its head. remade is the meeting with both run tokens (Binny's first).

import { clockNow, later } from '../clock.js';
import { wait, animate, lerp, chance, rand, pick, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, pulse, pointOf } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { sameSurface } from './company.js';
import { friendNear, nextTo } from './gentlefive.js';
import { seat } from './hitchhike.js';
import { itsTurn } from './nowandthen.js';
import { headFree, wearsHats } from './wearawhile.js';
import { CROWN, FLOWERS, NOTE, NOTE_BITS, butterfly, inside, remakes, rim, thing, toss } from './binparts.js';
import { everyFrame } from './footing.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const KEEPS = 9000;              // how long the friend keeps the crown on (ms)

export async function remade([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const things = [];
  const put = (...args) => { const it = thing(me, ...args); things.push(it); return it; };
  try {
    if (!(await nextTo(g, F)) || !sameSurface(me, F)) return;
    const side = Math.sign(F.x - me.x) || 1;
    p.eyes = side > 0 ? 'right' : 'left'; q.eyes = 'down';
    // The note is crumpled up...
    const hand = () => ({ x: F.x - side * (F.shape.bw / 2 + 1) * F.s, y: F.y - (F.shape.leg + F.shape.bh * 0.35) * F.s });
    const note = put(NOTE, hand().x, hand().y);
    await animate(620, g, t => { Object.assign(note, hand()); note.turn = Math.sin(t * 7 * Math.PI) * 0.5; if (Math.random() < 0.12) fx.burst(note.x, note.y - s, s, NOTE_BITS, 2, 5, 20, 240); });
    note.turn = 0;
    q.eyes = 'closed';
    await wait(380, g);
    // ...and goes where such things go.
    q.eyes = side > 0 ? 'left' : 'right';
    p.variant = 'open'; p.eyes = 'up';
    pulse(F, 'stretch');
    await toss(g, note, () => rim(me), 560, 9, -side);
    props.delete(note);
    p.variant = null; p.eyes = 'closed';
    pulse(me, 'squash');
    await wait(420, g);
    p.eyes = 'center';
    await remakes(g);
    // Ping.
    p.variant = 'open'; p.eyes = 'up';
    pulse(me, 'stretch');
    const crown = put(CROWN, rim(me).x, rim(me).y);
    q.eyes = 'up';
    const over = t => { crown.x = rim(me).x; crown.y = rim(me).y - 9 * s * easeOut(t); };
    await animate(520, g, over);
    for (let i = 0; i < 5; i++) fx.star(crown.x + rand(-6, 6) * s, crown.y - rand(-1, 7) * s, 380 + i * 70);
    await animate(420, g, () => over(1));
    p.variant = null; p.eyes = side > 0 ? 'right' : 'left';
    await toss(g, crown, () => { const at = seat(F); return { x: at.x, y: at.y + F.s }; }, 560, 4);
    props.delete(crown);
    crownOn(F, s);
    pulse(F, 'squash');
    q.eyes = 'wide';
    await wait(420, g);
    q.eyes = 'center'; p.eyes = 'closed';
    fx.heart((me.x + F.x) / 2, Math.min(me.y, F.y) - 19 * s, s);
    await Promise.all([happyHop(gF, 2), wait(700, g)]);
    await wait(300, g);
  } finally {
    for (const it of things) props.delete(it);
    if (p.variant === 'open') p.variant = null;
    p.eyes = 'center';
    if (isCurrent(gF)) q.eyes = 'center';
  }
}

// The crown on a friend's head, wherever it goes, for a while. Then it's gone in a twinkle.
function crownOn(F, s) {
  const crown = thing(F, CROWN, F.x, F.y), draw = crown.drawFront;
  // (Nobody's: what a companion owns is cleared as soon as it does something else.)
  Object.assign(crown, { kind: 'papercrown', owner: null, me: F, wearer: F, until: clockNow() + KEEPS });
  for (const o of [...props]) if (o !== crown && o.kind === 'papercrown' && o.wearer === F) props.delete(o);     // (one at a time)
  crown.drawFront = now => {
    if (!cast.includes(F)) props.delete(crown);                                    // (off the screen: it goes along)
    if (!cast.includes(F) || F.alpha < 0.5 || !headFree(F)) return;
    const at = seat(F);
    crown.s = s; crown.x = at.x; crown.y = at.y + F.s; crown.turn = F.rot;
    draw(now);
  };
  later(() => { if (props.delete(crown) && cast.includes(F) && F.alpha > 0.5) fx.burst(crown.x, crown.y - 2 * s, s, ['#FFD23F', '#FFF3B0'], 9, 8, 0, 500); }, KEEPS);
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, things = [];
  try {
    p.eyes = 'closed';
    pulse(me, 'squash');
    await wait(300, g);
    p.eyes = 'center';
    await remakes(g);
    // One flower, and another one.
    p.variant = 'open'; p.eyes = 'up';
    const places = [[0, 7], [-3.5, 4.5], [3.5, 5], [-0.2, 3.2]], flowers = [];
    g = everyFrame(g, () => flowers.forEach((f, k) => { const at = rim(me); f.x = at.x + places[k][0] * s; f.y = at.y + (10 - f.up) * s; }));
    for (const [i, [dx, up]] of places.entries()) {
      const flower = thing(me, FLOWERS[i], me.x, me.y, { front: false });
      things.push(flower); flowers.push(flower);
      flower.clip = inside(me);
      flower.up = 0;
      pulse(me, 'stretch');
      await animate(360, g, t => { flower.up = (up + 3) * easeOut(t) + Math.sin(t * Math.PI) * 1.2; });
      fx.star(flower.x, flower.y - 9 * s, 420);
      await wait(130, g);
    }
    p.eyes = 'closed';
    await wait(500, g);
    // Somebody likes it.
    const dir = me.face || 1, fly = thing(me, butterfly(0), me.x + dir * 34 * s, me.y - 34 * s);
    things.push(fly);
    const x0 = fly.x, y0 = fly.y, nose = () => { const at = pointOf(me, [6, 6]); return { x: at.x, y: at.y + s / 2 }; };
    await animate(1900, g, t => {
      const to = nose(), k = easeInOut(t);
      fly.px = butterfly(clockNow());
      fly.x = lerp(x0, to.x, k) + Math.sin(t * 13) * 4 * s * (1 - t); fly.y = lerp(y0, to.y, k) + Math.cos(t * 17) * 3 * s * (1 - t);
      if (t > 0.4) p.eyes = dir > 0 ? 'right' : 'left';
    });
    p.eyes = 'down';
    const sits = { x: fly.x - me.x, y: fly.y - me.y }, flutter = (dx, dy, slow = 1) => Object.assign(fly, { px: butterfly(clockNow() / slow), x: me.x + sits.x + dx, y: me.y + sits.y + dy });
    await animate(1100, g, () => flutter(0, 0, 3));
    // That tickles.
    p.eyes = 'closed';
    await animate(620, g, t => { me.jump = -Math.sin(t * Math.PI / 2) * 1.2 * s; me.rot = -0.1 * dir * t; flutter(0, 0, 3); if (t > 0.5) p.eyes = 'up'; });
    p.eyes = 'closed';
    pulse(me, 'stretch');
    for (const f of flowers) for (let i = 0; i < 9; i++) fx.emit({ kind: 'square', x: f.x + rand(-3, 3) * s, y: f.y - rand(6, 10) * s, vx: (dir * rand(2, 16) + rand(-6, 6)) * s, vy: -rand(4, 18) * s, g: 16 * s, life: rand(900, 1700), size: rand(0.6, 1.1), color: pick(['#FF6FA5', '#FFB3CF', '#3EB6F2', '#B58CF0', '#FFFFFF', '#FFE27A']), fade: 1, wobble: true });
    for (const f of flowers) props.delete(f);
    await animate(900, g, t => {
      me.jump = -1.2 * s * Math.max(0, 1 - t * 5); me.rot = 0.12 * dir * Math.max(0, 1 - t * 3);
      flutter(dir * 40 * s * easeOut(t), -(26 * t + 4 * Math.sin(t * 14)) * s); fly.alpha = Math.min(1, (1 - t) * 4);
    });
    p.variant = null;
    p.eyes = 'center';
    await wait(500, g);
    p.eyes = 'up';
    await wait(500, g);
  } finally {
    for (const it of things) props.delete(it);
    if (p.variant === 'open') p.variant = null;
    p.eyes = 'center';
    Object.assign(me, { rot: 0, jump: 0 });
  }
}

export default {
  label: 'Recycles',
  size: ['big', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.remadeAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? friendNear(me, wearsHats) : null;
    if (friend && hooks.playWith?.(me, [friend], remade)) { me.remadeAt = clockNow(); return; }     // together from here
    if (itsTurn(me, 'goodasnew', 3, 7)) await alone(g);
  },
};
