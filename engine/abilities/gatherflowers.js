// Gathering flowers (Persephone), as she was in the meadow the day the earth opened: flowers come
// up around her, and she bends down and picks them one by one and tucks each into her crown. Now
// and then, as she picks the last, the ground trembles under her for a moment; she looks about
// wide-eyed, and the meadow lets its petals go.
//
// With Hades on screen (and free) she visits him instead: she goes over to stand beside him and
// holds out a pomegranate, and he takes it, a heart rising between them. She raises her arms and
// flowers spring up all around him; the lord of the dead looks about at them, and closes his eyes,
// contented. She waves and goes on her way, and the flowers fade behind her.
//
// Playing with Hades needs the host's hooks.playWith (runtime/index.js), and only what every
// companion has (where it is, walking, a pose, its hands): it works whatever Hades carries.
// comeBeside() is for her other meetings too (Cerberus: bellyrub.js).

import { doing, canMakeRoom } from '../records.js';
import { modeOf } from '../modes.js';
import { clockNow } from '../clock.js';
import { wait, animate, lerp, rand, pick, chance, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse, fits, handPoint, pointOf } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { EMPTY, shove } from './weapons.js';
import { FRUIT } from './pomegranate.js';
import { ring, petals, petalsOf, flowerPx, blitRaw } from './blossoms.js';
import { sameSurface } from './company.js';

const GAP = 14;                  // between her and Hades, side by side (her pixels)
const AGAIN = 120000;            // on her own, at most one visit in this long (ms)

// Free to meet: on screen, standing somewhere, not busy, asleep or away.
export const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing && o.idle !== false && !!baseOf(o.anchor).geom();
const at = (ledge, x) => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };

// The same side and footprint before either run is taken over.
export function canMeet(me, friend, gap, either = true) {
  return !modeOf(me) || !!roomBeside(me, friend, gap) || (either && !!roomBeside(friend, me, gap, 0, me));
}

export function roomBeside(M, S, gap, prefer = 0, sender = M) {
  const s = S.s;
  const base = S.anchor && baseOf(S.anchor), q = base?.geom();
  if (!q || !fits(M, base)) return null;
  const from = prefer || Math.sign(M.x - S.x) || 1, room = k => S.x + k * gap * s > q.x1 + 8 * s && S.x + k * gap * s < q.x2 - 8 * s;
  const side = [from, -from].find(room);
  if (!side) return null;
  const players = [sender, sender === M ? S : M, { x: S.x + side * gap * s, y: S.y }];
  return canMakeRoom(players, 14 * s) ? { base, side, players } : null;
}

// `mover` (gM) comes over to stand `gap` of its pixels beside `stay` (gS) on its surface, on the side
// it comes from if there's room (or `prefer`), and both face the front. Returns which side of
// `stay` it stands on (1 right, -1 left), or 0 if there's no room for it there.
export async function comeBeside(gM, gS, gap, prefer = 0) {
  const M = gM.me, S = gS.me, s = S.s;
  standHere(M); standHere(S);
  const place = roomBeside(M, S, gap, prefer, doing(M)?.asker === S ? S : M);
  if (!place) return 0;
  const { base, side } = place;
  if (hooks.makeRoom?.(place.players, 14 * s) === false) return 0;
  S.pose.eyes = side > 0 ? 'right' : 'left';
  await travelTo(at(base, S.x + side * gap * s), gM);
  if (!sameSurface(M, S) || baseOf(S.anchor).id !== base.id) return 0;   // (either may have lost its place meanwhile)
  setShape(M, 'normal', 'front'); setShape(S, 'normal', 'front');
  M.pose.eyes = side > 0 ? 'left' : 'right';
  return side;
}

// ---------- alone: gathering flowers ----------
async function gather(g) {
  const me = g.me, s = me.s, p = me.pose, ledge = me.anchor ? baseOf(me.anchor) : null;
  const blooms = ring(me, me.x, me.y, { ledge, n: 6, w: 10, grow: 380, stagger: 300 });
  let carried = null;
  try {
    p.eyes = 'down';
    await wait(900, g);
    // She picks them one by one, each side in turn, and tucks each into her crown.
    const where = f => blooms.back.where(f) || { x: me.x, y: me.y };
    const pool = [...blooms.back.flowers, ...blooms.front.flowers].sort((a, b) => Math.abs(where(a).x - me.x) - Math.abs(where(b).x - me.x));
    const picks = [pool.find(f => where(f).x < me.x), pool.find(f => where(f).x > me.x)].filter(Boolean);
    const trembles = chance(0.35);
    for (const [i, f] of picks.entries()) {
      const fx0 = where(f).x, side = Math.sign(fx0 - me.x) || 1, arm = side > 0 ? 'armR' : 'armL';
      p.eyes = side > 0 ? 'right' : 'left';
      if (arm === 'armR') p.grip = EMPTY;
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      await animate(260, g, t => { p[arm] = lerp(0, 0.9, easeOut(t)); });
      // Picked: off the ground and up into her crown.
      for (const m of [blooms.back, blooms.front]) { const k = m.flowers.indexOf(f); if (k >= 0) m.flowers.splice(k, 1); }
      fx.burst(fx0, me.y - s, s, ['#8C7B6B', f.colors.V], 4, 5, 30, 240);
      setShape(me, 'normal', 'front');
      const from = handPoint(me, side > 0 ? 'R' : 'L'), crown = () => pointOf(me, [5 + side * 3, 1]);
      carried = { kind: 'posy', owner: me, alpha: 1, x: from.x, y: from.y, drawFront(now) { blitRaw(flowerPx(f.kind, f.colors), carried.x - s / 2, carried.y, s, now); } };
      props.add(carried);
      await animate(380, g, t => {
        p[arm] = lerp(0.9, 2.6, easeOut(t));
        const c = crown();
        carried.x = lerp(from.x, c.x, t); carried.y = lerp(from.y, c.y + 3 * s, easeInOut(t)) - Math.sin(Math.PI * t) * 3 * s;
      });
      props.delete(carried); carried = null;
      fx.star(crown().x, crown().y - s, 380);
      if (trembles && i === picks.length - 1) {
        // The ground trembles...
        p.eyes = 'wide';
        await animate(500, g, t => { me.bob = Math.round(Math.sin(t * 50) * 0.5 * s); if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + rand(-12, 12) * s, y: me.y - s, vy: -rand(3, 8) * s, g: 40 * s, life: 300, size: 0.5, color: pick(['#8C7B6B', '#A89584']), fade: 1 }); });
        me.bob = 0;
        for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(300, g); }
      }
      p[arm] = 'side'; p.grip = null; p.eyes = 'center';
      await wait(350, g);
    }
    p.eyes = 'closed';
    pulse(me, 'stretch');
    await wait(600, g);
    p.eyes = 'center';
    blooms.wiltAll(700);
    for (const m of [blooms.back, blooms.front]) for (const f of m.flowers) petals(me, where(f).x, me.y - 3 * s, { n: 2, vy: -6, spread: 5 });
    await wait(700, g);
  } finally {
    blooms.end();
    if (carried) props.delete(carried);
    Object.assign(p, { armL: 'side', armR: 'side', grip: null, eyes: 'center' });
    me.bob = 0;
  }
}

// ---------- with Hades: the pomegranate, and flowers all around him ----------
export async function visit(gP, gH) {
  const P = gP.me, H = gH.me, s = P.s, pp = P.pose, hp = H.pose;
  const side = await comeBeside(gP, gH, GAP, -1);       // (on his left, where his hand is free)
  if (!side) return;
  const ledge = baseOf(H.anchor);
  const near = { P: side > 0 ? 'L' : 'R', H: side > 0 ? 'R' : 'L' };      // the hands nearest each other
  const armOf = k => (k === 'L' ? 'armL' : 'armR');
  let blooms = null;
  const k = Math.max(1, Math.round(s * 0.7));                              // (the fruit's pixels)
  const fruit = { kind: 'pomegranate', owner: P, alpha: 1, x: 0, y: 0, shown: false, drawFront(now) {
    if (fruit.shown) blit(FRUIT, fruit.x - 2.5 * k, fruit.y - 4 * k, k, now, null);
  } };
  props.add(fruit);
  try {
    await wait(300, gP);
    // She holds out a pomegranate...
    if (near.P === 'R') pp.grip = EMPTY;
    pp[armOf(near.P)] = 'hold';
    await wait(200, gP);
    const h0 = handPoint(P, near.P);
    Object.assign(fruit, { x: h0.x, y: h0.y, shown: true });
    fx.burst(h0.x, h0.y - 3 * s, s, [...petalsOf(P), '#C8243C'], 8, 6, 0, 340);
    await wait(500, gP);
    // ...and he takes it; a heart rises between them.
    if (near.H === 'R') hp.grip = EMPTY;
    hp[armOf(near.H)] = 'hold';
    await wait(250, gP);
    const a = handPoint(P, near.P);
    await animate(320, gP, t => { const b = handPoint(H, near.H); fruit.x = lerp(a.x, b.x, t); fruit.y = lerp(a.y, b.y, t) - Math.sin(Math.PI * t) * 2 * s; });
    pp[armOf(near.P)] = 'side'; pp.grip = null;
    fx.heart((P.x + H.x) / 2, Math.min(P.bbox?.t ?? P.y - 17 * s, H.bbox?.t ?? H.y - 17 * s), s);
    await animate(500, gP, () => { const b = handPoint(H, near.H); fruit.x = b.x; fruit.y = b.y; });
    // She raises her arms, and flowers spring up all around him.
    await shove(gP, P.x + side * 3 * s, 240, easeOut);
    pp.armL = pp.armR = 'up';
    pp.eyes = side > 0 ? 'left' : 'right';
    pulse(P, 'stretch');
    blooms = ring(P, H.x, H.y, { ledge, n: 10, w: 12, grow: 380, stagger: 520 });
    petals(P, H.x, H.y - 4 * s, { n: 10, vy: -10, spread: 12 });
    await wait(400, gP);
    // He looks about at them, and closes his eyes, contented.
    for (const e of ['left', 'right', 'down']) {
      hp.eyes = e;
      fruit.x = handPoint(H, near.H).x; fruit.y = handPoint(H, near.H).y;
      await wait(380, gP);
    }
    pp.armL = pp.armR = 'side';
    pulse(H, 'stretch');
    hp.eyes = 'closed';
    fx.heart(H.x, H.bbox?.t ?? H.y - 17 * s, s);
    await animate(900, gP, () => { const b = handPoint(H, near.H); fruit.x = b.x; fruit.y = b.y; });
    // He tucks the pomegranate away; she waves and goes on her way.
    fruit.shown = false;
    fx.star(handPoint(H, near.H).x, handPoint(H, near.H).y - 3 * s, 360);
    hp[armOf(near.H)] = 'side'; hp.grip = null; hp.eyes = 'center';
    for (let k = 0; k < 2; k++) { pp[armOf(near.P)] = 'up'; await wait(220, gP); pp[armOf(near.P)] = 'side'; await wait(180, gP); }
    const q = ledge.geom();
    if (q) await travelTo(at(ledge, Math.max(q.x1 + 9 * s, Math.min(q.x2 - 9 * s, P.x + side * 12 * s))), gP, 'walk');
    blooms.wiltAll(900);
    blooms = null;
    await wait(500, gP);
  } finally {
    props.delete(fruit);
    blooms?.end();
    Object.assign(pp, { armL: 'side', armR: 'side', grip: null, eyes: 'center' });
    Object.assign(hp, { armL: 'side', armR: 'side', grip: null, eyes: 'center' });
  }
  setShape(P, 'normal', 'front'); setShape(H, 'normal', 'front');
}

export default {
  label: 'Picks flowers',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me, hades = cast.find(o => o.design.id === 'hades' && free(me, o));
    if (!me.anchor || me.anchor.rest === 'lean') return;
    // (On her own, not too often; asked to, any time.)
    const due = !me.idle || clockNow() - (me.visitedAt ?? -Infinity) > AGAIN;
    if (hades && due && (!modeOf(me) || roomBeside(me, hades, GAP, -1)) && hooks.playWith?.(me, [hades], ([gP, gH]) => visit(gP, gH))) { me.visitedAt = clockNow(); return; }   // together from here
    standHere(me);
    await gather(g);
  },
};
