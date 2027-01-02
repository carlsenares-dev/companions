// Fetch, Cerberus's present for its master: it sniffs along the ground, all three noses down, digs,
// and unearths a pomegranate (Persephone's fruit). With Hades on screen and free it trots over with
// it in its middle mouth and drops it at his feet; he picks it up, pleased, and pats each of its
// heads (heel.js). Without him, it tosses the fruit up, the heads snapping at it, and buries it
// again for later.
//
// For a companion with three heads (heads.js: Cerberus).

import { canMakeRoom } from '../records.js';
import { wait, animate, lerp, rand, pick, chance, isCurrent } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { plantSpear, pullSpear } from './weapons.js';
import { headsOf, mouthOf } from './heads.js';
import { patHeads, freeHades, sideFor, BESIDE } from './heel.js';
import { FRUIT } from './pomegranate.js';

const DIRT = ['#8A6A4A', '#6E5038', '#A8885E'];

// The fruit as a prop, at (x, y) (its bottom middle), or held in head i's mouth.
function fruitProp(me) {
  const f = { kind: 'fruit', owner: me, alpha: 1, x: 0, y: 0, held: null, drawFront(now) {
    const k = Math.max(1, Math.round(me.s * 0.7));
    if (f.held !== null) { const m = mouthOf(me, f.held); f.x = m.x; f.y = m.y + 3 * k; }
    blit(FRUIT, f.x - 2.5 * k, f.y - 5 * k, k, now, null);
  } };
  props.add(f);
  return f;
}

// Nose down, sniffing along, then digging, dirt flying: up comes the fruit, into its middle mouth.
async function digUp(g, dir) {
  const me = g.me, s = me.s, heads = headsOf(me), st = heads.st;
  try {
    setShape(me, 'side', 'side', dir);
    await wait(250, g);
    for (const h of st) h.sniff = true;
    await animate(900, g, t => { me.rot = dir * 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.3)); });
    for (const h of st) h.sniff = false;
    // Digging.
    await animate(1000, g, t => {
      me.rot = dir * (0.1 + Math.sin(t * 50) * 0.03);
      if (Math.random() < 0.6) fx.emit({ kind: 'square', x: me.x + dir * 6 * s, y: me.y - s, vx: -dir * rand(10, 22) * s, vy: -rand(6, 14) * s, g: 60 * s,
        life: rand(300, 500), size: rand(0.5, 0.9), color: pick(DIRT), fade: 1 });
    });
    me.rot = 0;
    const fruit = fruitProp(me);
    fruit.x = me.x + dir * 12 * s; fruit.y = me.y;
    fx.burst(fruit.x, fruit.y, s, DIRT, 8, 8, 40, 360);
    fx.star(fruit.x, fruit.y - 4 * s, 420);
    await wait(400, g);
    st[1].open = 1;
    await wait(160, g);
    st[1].open = 0;
    fruit.held = 1;
    pulse(me, 'stretch');
    await wait(300, g);
    return fruit;
  } finally { heads.done(); me.rot = 0; }
}

function roomForPair(me, H, side = sideFor(H, Math.sign(me.x - H.x) || 1)) {
  return side && canMakeRoom([me, H, { x: H.x + side * BESIDE * H.s, y: H.y }], 16 * H.s);
}

export default {
  roomForPair,
  label: 'Brings fruit',
  size: 'medium',
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  partners: ['hades'],
  async idle(g) {
    const me = g.me, s = me.s;
    if (me.anchor?.rest !== 'stand') return;
    const H = freeHades(me), side = H ? sideFor(H, Math.sign(me.x - H.x) || 1) : 0;
    if (H && side && roomForPair(me, H, side) && hooks.playWith?.(me, [H], ([gC, gH]) => bring(gC, gH, side))) return;
    // Nobody to bring it to: a game with it, and it's buried again for later.
    const dir = chance(0.5) ? 1 : -1, fruit = await digUp(g, dir), heads = headsOf(me), st = heads.st;
    try {
      for (const i of [1, 2, 0]) {
        fruit.held = null;
        const from = { x: fruit.x, y: fruit.y };
        st[i].open = 1;
        await animate(420, g, t => { const m = mouthOf(me, i); fruit.x = lerp(from.x, m.x, t); fruit.y = lerp(from.y, m.y + 3 * s, t) - Math.sin(Math.PI * t) * 12 * s; });
        st[i].open = 0;
        fruit.held = i;
        pulse(me, 'sideSquash');
        await wait(200, g);
      }
      fruit.held = null;
      await animate(300, g, t => { fruit.y = lerp(fruit.y, me.y, t); fruit.x = lerp(fruit.x, me.x + dir * 12 * s, t); });
      await animate(700, g, t => {
        me.rot = dir * (0.1 + Math.sin(t * 50) * 0.03);
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + dir * 8 * s, y: me.y - s, vx: dir * rand(4, 10) * s, vy: -rand(4, 9) * s, g: 60 * s, life: 400, size: 0.7, color: pick(DIRT), fade: 1 });
        fruit.y = me.y + t * 4 * s;
      });
    } finally { props.delete(fruit); heads.done(); me.rot = 0; }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};

// To its master with it: it digs it up, trots over and drops it at his feet; he picks it up,
// pleased, and pats each of its heads.
async function bring(gC, gH, side) {
  const C = gC.me, H = gH.me, s = H.s;
  standHere(C); standHere(H);
  if (hooks.makeRoom?.([C, H, { x: H.x + side * BESIDE * s, y: H.y }], 16 * s) === false) return;   // (anyone in the way moves aside)
  const fruit = await digUp(gC, Math.sign(H.x - C.x) || 1);
  let stuck = null;
  try {
    // (If he was called away while it dug, picked up or left without a surface, it gives up.)
    const base = isCurrent(gH) && H.anchor ? baseOf(H.anchor) : null, q = base?.geom();
    if (!q) return;
    H.pose.eyes = C.x < H.x ? 'left' : 'right';
    await travelTo({ ledge: base, dx: H.x + side * (BESIDE + 5) * s - q.x1, rest: 'stand' }, gC);
    // It drops it at his feet.
    setShape(C, 'side', 'side', -side);
    await wait(250, gC);
    fruit.held = null;
    const from = { x: fruit.x, y: fruit.y };
    await animate(380, gC, t => { fruit.x = lerp(from.x, H.x + side * 5 * s, t); fruit.y = lerp(from.y, H.y, t) - Math.sin(Math.PI * t) * 4 * s; });
    pulse(C, 'stretch');
    // He drives his bident into the ground and picks it up, pleased.
    setShape(H, 'normal', 'front');
    H.pose.eyes = 'down';
    stuck = await plantSpear(gH, -side * 8);
    const arm = side > 0 ? 'R' : 'L';
    H.pose['arm' + arm] = 'down';
    await wait(250, gH);
    H.pose['arm' + arm] = 'hold';
    await animate(300, gH, () => { const h = handPoint(H, arm); fruit.x = h.x; fruit.y = h.y - s; });
    fx.heart(H.x, H.bbox ? H.bbox.t : H.y - 17 * s, s);
    fx.star(fruit.x, fruit.y - 4 * s, 420);
    await wait(600, gH);
    props.delete(fruit);
    fx.burst(fruit.x, fruit.y - 3 * s, s, ['#FFB3C6', '#FFFFFF', '#FF8AA8'], 8, 6, 0, 360);   // tucked away for her
    H.pose['arm' + arm] = 'side';
    await patHeads(gH, gC, side);
  } finally { props.delete(fruit); }
  await pullSpear(gH, stuck);
}
