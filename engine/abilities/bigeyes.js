// "What big eyes you have." She knows how that goes on, so whoever she meets has to be looked at closely: one tug, and it's really that one.
// A piece of cake for it, for being so patient. She puts her basket down for that, and behind her somebody in a nightcap sees to the rest.
//
// With nobody about it is the wolf himself, as her grandmother: big ears, big eyes, and such a big mouth. The better to eat cake with.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. looks() is the scene with both run
// tokens, her own first.

import { wait, animate, isCurrent, easeInOut, lerp } from '../core.js';
import { setShape, handPoint, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { itemPx, EMPTY } from './weapons.js';
import { sameSurface } from './company.js';
import { canMeet, comeBeside } from './gatherflowers.js';
import { withFriend } from './monaparts.js';
import { mouthOf as faceOf } from './anybody.js';
import { footing, placeOn } from './footing.js';
import { wolf, comesUp, goesDown, sideFor, crumbs, wags } from './wolfparts.js';

const FAR = 16, BASKET = 9, BEHIND = 19;      // where he comes up, the basket stands and he comes up behind that (her pixels from her)

function cakeProp(me, at) {
  const px = itemPx(me, 'cake'), o = { kind: 'cake', owner: me, alpha: 1, at, drawFront(now) { const q = o.at(); blit(px, Math.round(q.x), Math.round(q.y), me.s, now, me.look); } };
  props.add(o);
  return o;
}
// The cake goes from her hand to where that mouth is, and is gone.
async function feeds(g, cake, to, ms = 380) {
  const { s } = g.me, a = cake.at();
  await animate(ms, g, t => { const b = to(), k = easeInOut(t); cake.at = () => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - 3 * s * Math.sin(Math.PI * k) }); });
  props.delete(cake);
  crumbs(g.me, to().x, to().y, 8);
}

function gap(me, friend) {
  const far = (me.shapes.normal.bw * me.s + friend.shapes.normal.bw * friend.s) / 2 + 5 * Math.max(me.s, friend.s);
  return Math.ceil(far / friend.s);
}

export async function looks([g, gF]) {
  const me = g.me, p = me.pose, { s } = me, F = gF?.me;
  standHere(me);
  if (!me.anchor) return;
  if (!F) { await grandmother(g); return; }
  let his = null, cake = null, basket = null, foot = null;
  try {
    // (How far off is counted in the friend's pixels, and either may be much bigger than the other.)
    const side = await comeBeside(g, gF, gap(me, F));
    if (!side || !sameSurface(me, F)) return;
    const arm = side > 0 ? 'armL' : 'armR', hand = side > 0 ? 'L' : 'R', to = side > 0 ? 'left' : 'right', back = side > 0 ? 'right' : 'left';
    F.pose.eyes = back; p.eyes = to;
    await wait(500, g);
    await say(g, 'What big eyes you have.', 1300);
    F.pose.eyes = 'wide'; pulse(F, 'stretch');
    await wait(500, g);
    // And who is this really? A tug.
    p[arm] = 'hold';
    await wait(260, g);
    foot = footing(F);
    for (let k = 0; k < 2; k++) {
      pulse(F, 'stretch');
      await animate(260, g, t => { foot.by(side * 1.6 * s * Math.sin(Math.PI * t)); });
      foot.restore();
      await wait(130, g);
    }
    p[arm] = 'side'; p.eyes = 'closed';
    await wait(320, g);
    p.eyes = to;
    await say(g, 'Oh. It is you.', 1000);
    // For being so patient.
    // (The basket, down behind her. Where there's no room behind her she keeps it.)
    const room = sideFor(me, BEHIND, side) === side;
    if (room) {
      const at = placeOn(baseOf(me.anchor), me.x + side * BASKET * s, me.y), px = itemPx(me, 'basket'), low = Math.max(...px.map(([, r]) => r)) + 1;
      basket = { kind: 'basket', owner: me, alpha: 1, redraw: 'still', drawFront(now) { const q = at(); blit(px, Math.round(q.x), Math.round(q.y) - low * s, s, now, me.look); } };
      props.add(basket);
      Object.assign(p, { holdArm: 'L', grip: EMPTY });
      pulse(me, 'squash');
      await wait(320, g);
    }
    cake = cakeProp(me, () => { const h = handPoint(me, hand); return { x: h.x, y: h.y - s }; });
    p[arm] = 'hold';
    F.pose.eyes = back;
    // (Up behind it comes a nightcap.)
    if (room) {
      his = wolf(g, baseOf(me.anchor), me.x + side * BEHIND * s, { view: 'front', face: -side });
      if (his) { his.c.outfit = { ...his.c.outfit, head: 'nightcap' }; his.c.pose.eyes = to; await comesUp(g, his, 1, 500); }
    }
    await wait(420, g);
    await feeds(g, cake, () => faceOf(F)); cake = null;
    p[arm] = 'side';
    F.pose.eyes = 'closed';
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    const glad = happyHop(gF, 2);
    glad.catch(() => {});
    if (his) {
      const { c } = his;
      for (let k = 0; k < 3; k++) {
        await animate(200, g, t => { c.rot = -side * 0.4 * Math.sin(Math.PI * t); });
        crumbs(me, me.x + side * BASKET * s, me.y - 6 * s, 6);
        await wait(120, g);
      }
      c.rot = 0;
      await glad;
      // There she turns round. He has never seen that basket.
      p.eyes = back; c.pose.eyes = 'up';
      await wait(600, g);
      await say(g, 'Hello, Grandmother.', 1200);
      c.pose.eyes = 'closed';
      await goesDown(g, his, 420); his = null;
    }
    if (basket) { props.delete(basket); basket = null; Object.assign(p, { holdArm: 'R', grip: null }); pulse(me, 'squash'); }
    await glad;
    p.eyes = 'center';
    await wait(350, g);
  } finally {
    foot?.restore();
    for (const o of [his, cake, basket]) if (o) props.delete(o);
    if (isCurrent(g)) { Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', holdArm: 'R', grip: null }); setShape(me, 'normal', 'front'); }
    if (gF && isCurrent(gF)) F.pose.eyes = 'center';
  }
}

async function grandmother(g) {
  const me = g.me, p = me.pose, { s } = me, side = sideFor(me, FAR, 1);
  let his = null, cake = null;
  try {
    setShape(me, 'normal', 'front');
    if (!side) { p.eyes = 'up'; await wait(700, g); return; }
    const to = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right', arm = side > 0 ? 'armR' : 'armL', hand = side > 0 ? 'R' : 'L';
    his = wolf(g, baseOf(me.anchor), me.x + side * FAR * s, { view: 'front', face: -side });
    if (!his) return;
    const { c } = his;
    c.outfit = { ...c.outfit, head: 'nightcap' };
    await comesUp(g, his, 1, 600);
    p.eyes = to; c.pose.eyes = back;
    await wait(400, g);
    await say(g, 'What big eyes you have.', 1100);
    c.pose.eyes = 'wide'; pulse(c, 'stretch');
    await wait(500, g);
    c.pose.eyes = back;
    await say(g, 'What big ears you have.', 1100);
    for (let k = 0; k < 4; k++) { await animate(110, g, t => { c.jump = s * Math.sin(Math.PI * t); }); }
    c.jump = 0;
    await say(g, 'And what a big mouth.', 1200);
    // The better to eat cake with.
    setShape(c, 'side', 'side', -side); c.pose.variant = 'gape';
    await wait(420, g);
    cake = cakeProp(me, () => { const h = handPoint(me, hand); return { x: h.x, y: h.y - s }; });
    p[arm] = 'hold';
    await wait(450, g);
    await feeds(g, cake, () => ({ x: c.x - side * 9 * s, y: c.y - 6 * s })); cake = null;
    c.pose.variant = null; c.pose.eyes = 'closed';
    p[arm] = 'side'; p.eyes = 'closed';
    fx.heart(c.x, c.y - 17 * s, s);
    await wags(g, his, 900);
    await goesDown(g, his); his = null;
    p.eyes = 'center';
    await wait(250, g);
  } finally {
    for (const o of [his, cake]) if (o) props.delete(o);
    if (isCurrent(g)) Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
  }
}

export default {
  label: 'What big eyes',
  size: 'medium',
  idle: g => withFriend(g, looks, (me, friend) => canMeet(me, friend, gap(me, friend), false)),
};
