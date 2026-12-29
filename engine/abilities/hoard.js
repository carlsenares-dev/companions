// Its hoard: a little pile of shiny things (gold coins, gems, a button), as dragons keep. Now and
// then it brings out its pile to admire it, spots something shiny glinting a little way off,
// patters over and picks it up in its mouth, brings it back and drops it on the pile, clink, and
// gives the pile a happy hug. To sleep, the treasure tumbles together into a pile under it, it
// climbs on top, turns round once and naps curled up on it (its side view's "curl" look, at its
// own size), a wisp of smoke curling from its nose now and then; waking, it hops down with a yawn
// (a tiny flame) and tucks its treasure away again.

import { rand, chance, pick, wait, animate } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { mouthOf } from './firebreath.js';
import { fireOf } from './fire.js';
import { turnTo } from './jump.js';
import { cellPoint } from './heads.js';
import { noseOf, wisp, firePuff } from './smokering.js';

const TREASURE = {
  Y: '#F7CF4E', y: '#D9A52A', o: '#B07A1A', W: '#FFF4BF',      // gold coins
  R: '#E8455E', r: '#B02A44', E: '#43C27E', e: '#2A8A57',      // a ruby, an emerald
  U: '#5E9BF2', u: '#3466C2', P: '#F7A6C4', p: '#C76E93',      // a sapphire, a pink button
};
const art = rows => sprite(rows.join('\n'), TREASURE, -Math.floor(rows[0].length / 2), -rows.length);
// The pile, from the ground up (each row a little narrower).
const PILE = [
  '....PPp....',
  '..yYRYy.U..',
  '.YoEYWyYUu.',
  'yYWyeYyRYyo',
];
const PILE_PX = art(PILE);
const HEAP = PILE.length;                              // how high it is, its pixels
// Shiny things on their own: a coin, a gem, the button.
const FINDS = [art(['.Y.', 'YWY', '.y.']), art(['.R.', 'RWr', '.r.']), art(['.U.', 'UWu', '.u.']), art(['PP', 'pP'])];
const SPARKLE = ['#FFFFFF', '#FFF4BF', '#F7CF4E'];
const FAR = 22;                                        // how far off something shiny turns up, its pixels
const PILE_AT = 9;                                     // where its pile comes out, on its other side
const CLINK = ['#FFF4BF', '#FFFFFF'];

// The pile on `ledge` at x: it heaps up from the ground (p.grown, 0 to 1), glinting now and then.
function pileProp(me, ledge, x) {
  const q = ledge.geom(), p = { kind: 'hoard', redraw: 'still', owner: me, ledge, dx: x - q.x1, x, y: q.y, s: me.s, grown: 0, nextGlint: 0 };
  p.draw = now => {
    const rows = Math.round(HEAP * p.grown);
    if (rows <= 0) return;
    blit(PILE_PX.filter(([, r]) => r >= -rows).map(([c, r, t]) => [c, r + HEAP - rows, t]), p.x, p.y, p.s, now, null);
    if (p.grown >= 1 && now > p.nextGlint) {
      p.nextGlint = now + rand(900, 1800);
      fx.star(p.x + rand(-5, 5) * p.s, p.y - rand(1, HEAP) * p.s, 500);
    }
  };
  props.add(p);
  return p;
}

// A shiny thing tossed from `from` in a little arc, landing on `to` after ms.
function toss(px, from, to, s, ms = 300) {
  const T = ms / 1000, vy = -10 * s;
  fx.emit({ kind: 'sprite', art: px, x: from.x, y: from.y, vx: (to.x - from.x) / T, vy, g: 2 * (to.y - from.y - vy * T) / (T * T), life: ms, scale: s });
}

// Treasure tumbling in from around onto the pile, n pieces, each with a clink: it heaps up.
async function heapUp(g, pile, n = 5) {
  const s = pile.s;
  for (let i = 0; i < n; i++) {
    toss(pick(FINDS), { x: pile.x + pick([-1, 1]) * rand(6, 12) * s, y: pile.y - rand(8, 14) * s }, { x: pile.x + rand(-3, 3) * s, y: pile.y - 2 * s }, s, 280);
    await wait(260, g);
    pile.grown = Math.min(1, (i + 1) / n);
    fx.burst(pile.x + rand(-3, 3) * s, pile.y - HEAP * pile.grown * s, s, CLINK, 4, 6, 0, 240);
  }
  pile.grown = 1;
}

// Tucked away again: the pile glints and is gone in a twinkle of gold.
async function tuckAway(g, pile) {
  fx.burst(pile.x, pile.y - 2 * pile.s, pile.s, SPARKLE, 12, 9, 0, 420);
  fx.star(pile.x, pile.y - 4 * pile.s, 500);
  await animate(300, g, t => { pile.grown = 1 - t; });
  props.delete(pile);
}

// Something shiny it carries in its mouth, drawn there every frame while `item.carried`.
function carry(me, px) {
  const item = { kind: 'find', owner: me, carried: true, drawFront(now) {
    if (!item.carried) return;
    const m = mouthOf(me);
    blit(px, m.x, m.y + 2 * me.s, me.s, now, null);
  } };
  props.add(item);
  return item;
}

// Up onto the pile and round once, then curled up on top, asleep.
async function curlUpOn(g, pile) {
  const me = g.me, p = me.pose, s = me.s, art = me.design.body.side.variants.curl.art;
  const face = chance(0.5) ? 1 : -1;
  turnTo(me, face);
  await animate(320, g, t => { me.jump = HEAP * s * t + 4 * 3 * s * t * (1 - t); });
  me.jump = HEAP * s;
  pulse(me, 'sideSquash');
  await wait(250, g);
  turnTo(me, -face); await wait(260, g);                 // round once, like a puppy in its basket
  turnTo(me, face); await wait(200, g);
  Object.assign(p, { variant: 'curl', legs: 'none', eyes: 'closed' });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face };
  snapShape(me);
  fx.burst(me.x, me.y - me.jump, s, CLINK, 5, 5, 0, 260);
  await wait(300, g);
}

const piles = new WeakMap();

export default {
  label: 'Guards treasure',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), geo = base?.geom(), s = me.s;
    if (!geo) return;
    // Somewhere a little way off on its surface for something shiny to turn up, and room for its pile.
    const sides = chance(0.5) ? [1, -1] : [-1, 1];
    const on = x => x > geo.x1 + 6 * s && x < geo.x2 - 6 * s;
    const side = sides.find(d => on(me.x + d * FAR * s) && on(me.x - d * PILE_AT * s));
    if (!side) { await lookAround(g); return; }
    const home = me.x - geo.x1;
    setShape(me, 'normal', 'front');
    // Out comes its pile, beside it.
    const pile = pileProp(me, base, me.x - side * PILE_AT * s);
    let item = null, find = null;
    try {
      await heapUp(g, pile, 4);
      p.eyes = 'closed';
      fx.heart(pile.x, pile.y - 8 * s, s);
      await wait(700, g);
      p.eyes = 'center';
      // Something glints over there.
      const at = me.x + side * FAR * s, px = pick(FINDS);
      find = { kind: 'find', owner: me, ledge: base, dx: at - geo.x1, x: at, y: geo.y, draw: now => blit(px, find.x, find.y, s, now, null) };
      props.add(find);
      fx.star(at, geo.y - 3 * s, 600);
      await wait(300, g);
      p.variant = 'awe';
      p.eyes = side > 0 ? 'right' : 'left';
      await wait(800, g);
      p.variant = null;
      // Over it patters, and picks it up in its mouth.
      await travelTo({ ledge: base, dx: at - side * 8 * s - geo.x1, rest: 'stand' }, g, 'walk');
      turnTo(me, side);
      me.rotAround = 'feet';
      await animate(200, g, t => { me.rot = side * 0.18 * Math.sin(Math.PI * t); });
      me.rot = 0;
      props.delete(find); find = null;
      item = carry(me, px);
      fx.star(mouthOf(me).x, mouthOf(me).y, 400);
      await wait(200, g);
      // Back to its pile, and onto it it goes: clink.
      await travelTo({ ledge: base, dx: home, rest: 'stand' }, g, 'walk');
      turnTo(me, -side);
      await wait(200, g);
      item.carried = false; props.delete(item); item = null;
      toss(px, mouthOf(me), { x: pile.x, y: pile.y - (HEAP - 1) * s }, s, 320);
      await wait(330, g);
      fx.burst(pile.x, pile.y - HEAP * s, s, CLINK, 6, 7, 0, 300);
      fx.star(pile.x, pile.y - (HEAP + 2) * s, 500);
      // A happy hug for its hoard.
      setShape(me, 'normal', 'front');
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) { pulse(me, 'squash'); fx.heart(me.x + rand(-3, 3) * s, me.y - 13 * s, s); await wait(450, g); }
      await wait(500, g);
      p.eyes = 'center';
      await tuckAway(g, pile);
    } finally {
      props.delete(pile);
      if (find) props.delete(find);
      if (item) props.delete(item);
      me.rot = 0;
      p.variant = null;
    }
  },
  sleep: {
    cutShort(me) { delete me.nextWisp; },
    zeds: me => {
      const top = cellPoint(me, [10, 0]);
      return { x: top.x, y: top.y - 2 * me.s };
    },
    async fallAsleep(g) {
      const me = g.me, base = me.anchor && baseOf(me.anchor);
      if (!base?.geom()) return;
      me.pose.sit = false;
      setShape(me, 'normal', 'front');
      const pile = pileProp(me, base, me.x);
      piles.set(me, pile);
      await heapUp(g, pile, 5);
      await curlUpOn(g, pile);
    },
    sleeping(me, now) {
      if (now < (me.nextWisp || 0)) return;
      me.nextWisp = now + rand(2600, 4200);
      wisp(me, noseOf(me), 2);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, s = me.s, pile = piles.get(me), base = me.anchor && baseOf(me.anchor);
      piles.delete(me);
      p.eyes = 'center';
      await wait(300, g);
      // Uncurled, and down off its pile with a hop, beside it.
      Object.assign(p, { variant: null, legs: 'stand' });
      setShape(me, 'side', 'side', me.face);
      snapShape(me);
      pulse(me, 'sideSquash');
      await wait(250, g);
      const h = me.jump, x0 = me.x, geo = base?.geom();
      const room = d => !geo || (x0 + d * 9 * s < geo.x2 - 6 * s && x0 + d * 9 * s > geo.x1 + 6 * s);
      const dir = room(me.face) ? me.face : -me.face;
      if (dir !== me.face) { turnTo(me, dir); await wait(150, g); }
      await animate(320, g, t => { me.jump = h * (1 - t) + 4 * 2.5 * s * t * (1 - t); me.x = x0 + dir * 9 * s * t; });
      me.jump = 0;
      if (geo) arrive(me, { ledge: base, dx: me.x - geo.x1, rest: 'stand' });
      // A big yawn, and a tiny flame comes out with it.
      setShape(me, 'normal', 'front');
      await wait(150, g);
      p.variant = 'roar'; p.eyes = 'closed';
      const m = mouthOf(me);
      firePuff(me, m.x, m.y, fireOf(me), { size: 1.4 });
      await wait(700, g);
      p.variant = null;
      if (pile) await tuckAway(g, pile);
    },
  },
};
