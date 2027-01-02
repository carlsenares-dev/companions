// It has happened before, in 1911. A friend looks at her, looks left, looks right, takes her off the wall and walks off with her on
// its head. At its hiding place two small feet come out of the frame, and walk home. When the friend looks up, there's nothing on its
// head, and over there, on her nail, she hangs and smiles.
//
// With nobody about she has to do it herself.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its eyes). steal() is the
// scene with both run tokens, her own first.

import { wait, animate, lerp, clamp, easeInOut, isCurrent, still } from '../core.js';
import { onScreen, setShape, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { placeOn } from './footing.js';
import { pictureProp, hangUp, comeDown, takeDown, withFriend, FRAME, UNDER } from './monaparts.js';

const FAR = 46, LEAST = 20;      // how far off the hiding place is, at most and at least (her pixels)

// Where on her surface it is, `side` of her or the other way, or null where there's no room for one.
function hideout(me, side) {
  const base = baseOf(me.anchor), q = base.geom(), half = 12 * me.s;
  if (!q || q.at) return null;
  const [lo, hi] = onScreen(me, me.s, q.x1 + half, (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - half);
  for (const d of [side, -side]) {
    const x = clamp(me.x + d * FAR * me.s, lo, hi);
    if (Math.abs(x - me.x) >= LEAST * me.s) return { ledge: base, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

export async function steal([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, { s } = me;
  standHere(me);
  if (!me.anchor) return;
  let wall = null, loot = null, nail = null;
  const both = async (o, gg, list, ms) => { for (const eyes of list) { o.pose.eyes = eyes; await wait(ms, gg); } };
  try {
    p.eyes = 'center'; p.variant = null;
    wall = await hangUp(g);
    if (!F) {
      const away = hideout(me, Math.random() < 0.5 ? 1 : -1);
      await both(me, g, ['left', 'right', 'left', 'center'], 420);
      await comeDown(g, wall); wall = null;
      if (!away) return;
      p.variant = 'straight';
      await travelTo(away, g, 'walk');
      p.variant = null;
      wall = await hangUp(g);
      p.eyes = 'left'; await wait(400, g);
      p.eyes = 'center';
      await say(g, 'Nobody saw that.', 1300);
      await comeDown(g, wall); wall = null;
      return;
    }
    // It comes to look at her.
    standHere(F);
    const side = Math.sign(F.x - me.x) || 1, home = { ...me.anchor }, spot = beside(me, side, F);
    if (spot) await travelTo(spot, gF, 'walk');
    if (!sameSurface(me, F)) return;
    still(g);
    const at = Math.sign(F.x - me.x) || 1, to = at > 0 ? 'left' : 'right', den = hideout(me, at);
    setShape(F, 'normal', 'front'); F.pose.eyes = to;
    await wait(900, gF);
    if (!den) { await comeDown(g, wall); wall = null; return; }
    // Left. Right. Nobody.
    await both(F, gF, ['left', 'right', 'left', 'right', to], 330);
    p.eyes = 'wide';
    // Off the wall, and up on its head: she is a picture now, and lies on her side.
    const base = baseOf(me.anchor), stood = placeOn(base, me.x, me.y), up = me.jump + UNDER * s, turn = -at * 1.52, hook = () => ({ x: stood().x, y: stood().y - up, s });
    let k = 0;
    // (On top of all that's drawn of it, which can be higher or lower as it goes: a snake is flat then.)
    let tall = F.shape.bh * F.s;
    const over = () => { if (F.bbox) tall += (F.y - F.bbox.t - s - tall) * 0.2; return { x: F.x - s / 2, y: Math.max((FRAME + 1) * s, F.y - tall) }; };
    loot = pictureProp(me, () => { const q = over(); const h = hook(); return { x: lerp(h.x, q.x, k), y: lerp(h.y, q.y, k), s }; }, { front: true, her: { eyes: 'wide', variant: 'ooh' } });
    nail = pictureProp(me, hook, { bare: true, land: 0, nail: 1, layer: -1 });
    takeDown(me, wall); wall = null;
    me.alpha = 0; me.moving = true;
    await animate(420, g, t => { k = easeInOut(t); loot.turn = turn * k; nail.nail = 1; });
    k = 1;
    F.pose.eyes = 'center'; pulse(F, 'squash');
    await wait(200, gF);
    let off = true;
    const goes = travelTo(den, gF, 'walk').finally(() => { off = false; });
    goes.catch(() => {});
    while (off) await animate(120, g, t => { loot.turn = turn + 0.06 * Math.sin(F.x / (2 * s) + t); });
    await goes;
    if (!sameSurface(me, F)) return;
    // Which side of her place it is on now: the other one, where there was no room on the side it came from (hideout).
    const there = Math.sign(F.x - me.x) || at, back = there > 0 ? 'left' : 'right', after = there > 0 ? 'right' : 'left';
    // Here nobody finds her. It shuts its eyes, quite pleased.
    setShape(F, 'normal', 'front');
    await both(F, gF, ['left', 'right'], 300);
    F.pose.eyes = 'closed';
    await wait(300, g);
    loot.her = { variant: 'smile' };
    await wait(420, g);
    // Down she slides, on her own two feet.
    const drop = placeOn(base, F.x - there * (F.shape.bw / 2 * F.s + 9 * s), F.y);
    loot.at = () => { const a = over(), b = drop(); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y - UNDER * s, k), s }; };
    await animate(380, g, t => { k = easeInOut(t); loot.turn = turn * (1 - k); });
    const q = base.geom();
    if (!q) return;
    me.moving = false;
    me.anchor = { ledge: base, dx: clamp(drop().x - q.x1, 0, q.x2 - q.x1), rest: 'stand' };
    me.x = q.x1 + me.anchor.dx; me.y = q.y;
    props.delete(loot); loot = null; me.alpha = 1;
    pulse(me, 'stretch'); fx.puff(me.x, me.y, s);
    p.eyes = after; await wait(260, g);
    p.eyes = back;
    await travelTo(home, g, 'walk');
    props.delete(nail); nail = null;
    wall = await hangUp(g);
    p.variant = 'smile'; p.eyes = 'center';
    // And now a look at what it's got.
    F.pose.eyes = 'up'; await wait(600, gF);
    F.pose.eyes = 'wide'; await wait(500, gF);
    await both(F, gF, ['left', 'right', 'up'], 260);
    F.pose.eyes = back; await say(gF, '?', 800);
    p.variant = 'grin'; p.eyes = after;
    await wait(900, g);
    await comeDown(g, wall); wall = null;
  } finally {
    for (const o of [loot, nail]) if (o) props.delete(o);
    takeDown(me, wall);
    me.alpha = 1;
    if (isCurrent(g)) { me.moving = false; Object.assign(p, { eyes: 'center', variant: null }); setShape(me, 'normal', 'front'); }
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; setShape(F, 'normal', 'front'); }
  }
}

export default {
  label: 'Gets stolen',
  size: ['small', 'medium'],
  idle: g => withFriend(g, steal),
};
