// The wolf comes up behind her. He is her grandmother. He is somebody else who is on the screen just now (cut out of cardboard, and he
// behind it, all but his ears). He is a tree. She knows every time, and says hello to whoever he is. Trees like cake, too.

import { env, wait, animate, pick, isCurrent, may, lerp, easeInOut } from '../core.js';
import { cast, setShape, handPoint } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { buildCompanion } from '../rig.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { itemPx } from './weapons.js';
import { wolf, comesUp, goesDown, sideFor, wags, crumbs } from './wolfparts.js';

const FAR = 17;                  // where he comes up (her pixels from her)
const TWIG = sprite(`
.L.L.
LlLlL
.LBL.
L.B..
.BB..
..B..
`, { L: '#5E9C45', l: '#8CC46A', B: '#7A5230' }, -2, -5);

// Somebody in cardboard, as they look just now: [the drawing, its white rim].
function cardboard(o) {
  const { px } = buildCompanion(o.look.design || o.design, { ...o.pose, eyes: 'center', legs: 'stand', armL: 'side', armR: 'side', variant: null, sit: false, breath: false, blink: false, swap: null, patch: null,
    outfit: o.outfit, eyeColors: o.look.eyes, extra: o.look.extra, view: 'front', face: 1, ...o.shapes.normal }, 0);
  const full = new Set(px.map(([c, r]) => `${c},${r}`)), rim = new Map();
  for (const [c, r] of px) for (const [x, y] of [[c - 1, r], [c + 1, r], [c, r - 1]]) if (!full.has(`${x},${y}`)) rim.set(`${x},${y}`, [x, y, '#FFFFFF']);
  return [px, [...rim.values()]];
}

// What he comes as. It is in front of him, and comes up with him.
const AS = {
  granny(his) { his.c.outfit = { ...his.c.outfit, head: 'nightcap' }; return ['Hello, Grandmother.']; },
  somebody(his, me) {
    const o = pick(cast.filter(one => one !== me && one.alpha > 0.5 && !one.evil && !one.atHome)) || me, { c } = his, { s } = c, [px, rim] = cardboard(o);
    const high = o.shapes.normal.bh + o.shapes.normal.leg;
    c.jump = Math.max(0, high - 12) * s;                     // (on tiptoe, or not even his ears would show)
    his.more = now => {
      const { ctx } = env, x = Math.round(c.x), y = Math.round(c.y);
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 60 * s, y - 80 * s, 120 * s, 80 * s); ctx.clip();
      const at = Math.round(y + c.sink * (high + 2) * s);
      blit(rim, x, at, s, now, null); blit(px, x, at, s, now, o.look);
      ctx.restore();
    };
    return [saying('Hello, {name}.'), { vars: { name: o.design.name } }];
  },
  tree(his) {
    const { c } = his;
    Object.assign(c.pose, { armL: 'up', armR: 'up' });
    his.more = now => {
      if (c.sink > 0.5) return;
      for (const [arm, dx] of [['L', -1], ['R', 1]]) { const h = handPoint(c, arm); blit(TWIG, Math.round(h.x + dx * c.s), Math.round(h.y), c.s, now, null); }
      const q = { x: c.x, y: c.y - 15 * c.s };
      blit(TWIG, Math.round(q.x), Math.round(q.y), c.s, now, null);
    };
    return [saying('What a nice tree.')];
  },
};

// Nobody there, so she takes the cake herself, in two bites.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target } = me, { armR, armsFront, eyes } = p;
  const px = itemPx(me, 'cake');
  const cake = { kind: 'cake', owner: me, alpha: 0, left: 1, drawFront(now) {
    const h = handPoint(me, 'R'), s = me.s * cake.left;
    if (s > 0) blit(px, h.x - s, h.y, s, now, me.look);
  } };
  try {
    setShape(me, 'normal', 'front');
    for (const look of ['left', 'right', 'down']) { p.eyes = look; await wait(950, g); }
    p.armsFront = true;
    props.add(cake);
    await animate(1300, g, t => { cake.alpha = easeInOut(t); p.armR = -1.2 * cake.alpha; });
    await wait(1100, g);
    p.eyes = 'closed';
    for (const left of [0.55, 0]) {
      await animate(950, g, t => { p.armR = -1.2 - 1.3 * easeInOut(t); });
      const from = cake.left;
      await animate(800, g, t => { cake.left = lerp(from, left, easeInOut(t)); });
      await animate(900, g, t => { p.armR = -2.5 + 1.3 * easeInOut(t); });
    }
    await animate(1000, g, t => { p.armR = -1.2 * (1 - easeInOut(t)); });
  } finally {
    props.delete(cake);
    Object.assign(p, { armR, armsFront, eyes });
    me.target = target;
  }
}

export default {
  label: 'Bad disguises',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const side = sideFor(me, FAR, 1), to = side > 0 ? 'right' : 'left', off = side > 0 ? 'left' : 'right';
    let his = null, cake = null;
    try {
      // No room for him: she looks round for him, though.
      if (!side) { for (const e of ['left', 'right', 'center']) { p.eyes = e; await wait(450, g); } return; }
      const all = ['granny', 'somebody', 'tree'];
      for (const [k, as] of all.entries()) {
        p.eyes = off;
        his = wolf(g, baseOf(me.anchor), me.x + side * FAR * s, { view: 'front', face: -side });
        if (!his) return;
        const { c } = his, [words, opts] = AS[as](his, me);
        c.pose.eyes = side > 0 ? 'left' : 'right';
        await comesUp(g, his, 0.45, 420);
        await wait(k ? 260 : 480, g);
        await comesUp(g, his, 1, 260);
        await wait(320, g);
        // She looks. He is as still as can be.
        c.pose.eyes = 'center';
        p.eyes = to;
        await wait(520, g);
        await say(g, words, 1050, opts);
        p.eyes = 'center';
        await wait(280, g);
        if (k < all.length - 1) { await goesDown(g, his, 300); his = null; await wait(260, g); }
      }
      // A piece of cake for the tree.
      const arm = side > 0 ? 'armR' : 'armL', hand = side > 0 ? 'R' : 'L', px = itemPx(me, 'cake'), { c } = his;
      p.eyes = to;
      cake = { kind: 'cake', owner: me, alpha: 1, drawFront(now) { const h = handPoint(me, hand); blit(px, Math.round(h.x), Math.round(h.y - s), s, now, me.look); } };
      props.add(cake);
      p[arm] = 'hold';
      await say(g, 'Some cake, tree?', 1100);
      c.pose.eyes = side > 0 ? 'left' : 'right';
      await wait(380, g);
      const h = handPoint(me, hand);
      await animate(130, g, t => { c.rot = -side * 0.35 * t; });
      props.delete(cake); cake = null;
      crumbs(me, h.x, h.y - 2 * s, 9);
      await animate(170, g, t => { c.rot = -side * 0.35 * (1 - t); });
      c.pose.eyes = 'closed'; p[arm] = 'side'; p.eyes = 'closed';
      fx.heart(c.x, c.y - 19 * s, s);
      await wags(g, his, 800);
      await wait(350, g);
      await goesDown(g, his); his = null;
      p.eyes = 'center';
      await wait(250, g);
    } finally {
      for (const o of [his, cake]) if (o) props.delete(o);
      if (isCurrent(g)) Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
    }
  },
};
