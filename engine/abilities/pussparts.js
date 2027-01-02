// What Puss in Boots has: his hat in his hand, his boots without him, and his bow. All of it in the colors he wears just now.
// Not an ability itself.

import { wait, animate, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, handPoint, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { mirror, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';
import { endsOf } from './endsof.js';
import { asLongAs, everyFrame, footing } from './footing.js';

export const DUST = ['#E9E2D8', '#D8CFC2'];
export const SHINE = ['#FFE38A', '#FFFFFF', '#F8C642'];

// His hat, seen from the side as he wears it, and what his ear hides of it there. (0, 0) is where he holds it, in front on the brim.
const HIDDEN = [[10, 3, 'O'], [10, 4, 'h'], [11, 4, 'h'], [12, 4, 'h'], [10, 2, 'H']], GRIP = [14, 4];
function hatArt(me) {
  const { side, hat } = designOf(me).body, px = [];
  side.art.forEach((row, r) => [...row].forEach((ch, c) => { if (hat.letters.includes(ch)) px.push(square(c - GRIP[0], r - GRIP[1], '@' + ch, inkAt(designOf(me).body, 'side', c, r))); }));
  return [...px, ...HIDDEN.map(([c, r, ch]) => square(c - GRIP[0], r - GRIP[1], '@' + ch))];
}

// One of his boots, seen from the side: the far one (0) or the near one (1). (0, 0) is under the heel's middle.
const bootArt = (me, i) => {
  const { body } = designOf(me), art = body.legs.sideArt[i];
  return art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [square(c - 2, r - art.length, '@' + ch, inkAt(body, `legSide.${i}`, c, r))])));
};

// Where both stand under him.
const under = (me, dir) => boots => boots.forEach((b, i) => { b.x = me.x + dir * (i ? 1 : -3) * me.s; b.y = me.y; });
// Both without him. boots[0], the far one, and boots[1]: x, y on screen (under it), rot (forward is more). dir: where they point.
// place(boots) puts them where they belong by now, for every picture (his window can move at any moment): under him, if nothing else
// is said. null: whoever asked for them moves them.
export function bootsProp(me, dir, place = under(me, dir)) {
  const boots = [0, 1].map(i => ({ px: dir > 0 ? bootArt(me, i) : mirror(bootArt(me, i)), x: me.x, y: me.y, rot: 0 }));
  const o = { kind: 'puss-boots', owner: me, boots, s: me.s, alpha: 1 }, paint = (b, now) => drawTurned(b.px, b.x, b.y, o.s, dir * b.rot, me.look, now);
  place?.(boots);
  o.draw = now => { place?.(boots); paint(boots[0], now); };
  o.drawFront = now => paint(boots[1], now);
  props.add(o);
  return o;
}
// He without them, side-on, on his bare paws.
export function unshod(me, dir) {
  const { art } = designOf(me).body.side.variants.unshod;
  Object.assign(me.pose, { variant: 'unshod', legs: 'none', legTurns: null });
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'side', face: dir };
  snapShape(me);
}
// ... and with them on again.
export function shod(me, dir) {
  Object.assign(me.pose, { variant: null, legs: 'stand', legTurns: null });
  setShape(me, 'side', 'side', dir);
  snapShape(me);
}

// Whether the hat he has on is his own: another one stays on his head.
export const ownHat = me => me.outfit.head === 'none';

// His hat as a thing of its own: x, y where it is held, turned by rot (forward is more), front: before him or behind him.
// place(hat): puts it where it belongs by now, for every picture.
export function hatProp(me, dir, place) {
  const o = { kind: 'puss-hat', owner: me, x: me.x, y: me.y, rot: 0, front: true, alpha: 1 }, px = dir > 0 ? hatArt(me) : mirror(hatArt(me));
  const paint = now => { if (ownHat(me)) drawTurned(px, o.x, o.y, me.s, dir * o.rot, me.look, now); };
  place(o);
  o.draw = now => { place(o); if (!o.front) paint(now); };
  o.drawFront = now => { if (o.front) paint(now); };
  props.add(o);
  return o;
}
// The run token g for while he has it in his hand: another one chosen meanwhile counts, and back() takes his own one away.
export const inHand = (g, back) => everyFrame(g, () => { if (!ownHat(g.me)) back(); });

// The run token g for a move with something that stands on the same surface: over when somebody puts him on another one.
export function onIt(g) {
  const me = g.me, { id } = baseOf(me.anchor);
  return asLongAs([g], () => !!me.anchor && baseOf(me.anchor).id === id)[0];
}

// He bends at the hips by `a` (radians), his boots where they are (foot: footing of him).
export function bend(me, dir, a, foot) {
  const leg = me.shapes.side.leg * me.s;
  me.rot = a ? dir * a : 0;
  me.pose.legTurns = a ? [-a + 0.45 * Math.max(0, a), -a] : null;      // (the far one goes back a little)
  me.bob = -leg * (1 - Math.cos(a)) - me.s * Math.max(0, Math.sin(a));
  foot?.by(-dir * leg * Math.sin(a));
}
const upright = (me, foot) => { bend(me, 1, 0); foot?.restore(); };

// A bow to the side `dir`: off comes the hat, down goes he, and the feather sweeps the floor behind him, `sweeps` times to and fro.
// low(): what happens while he is down there. He is turned to the side then, and stays so.
const UP = 2.5, DOWN = -0.35;    // his arm at his hat, and with it down by the floor (radians)
export async function deepBow(g, dir, { sweeps = 1, low = null, deep = 0.82 } = {}) {
  const me = g.me, p = me.pose, { s } = me, foot = me.anchor ? footing(me) : null;
  let hat = null, bent = 0, swept = 0;
  const putOn = () => { if (hat) { props.delete(hat); hat = null; p.variant = null; } };
  g = inHand(g, putOn);
  // k: how far down he is, and the hat on its way from his head to the floor; `back`: how far back his arm has swept it.
  const down = (k, back = 0) => {
    bent = k; swept = back;
    bend(me, dir, deep * k + 0.1 * back, foot);
    p.armR = lerp(UP, DOWN, k) - 0.75 * back; p.tail = 0.5 * k + 0.25 * back;
  };
  const along = hat => {
    const back = swept, hand = handPoint(me, 'R'), a = pointOf(me, [14, 4]), u = easeInOut(clamp(bent * 1.6, 0, 1)), q = endsOf(me);
    hat.x = lerp(a.x, hand.x, u); hat.y = lerp(a.y, me.y - s / 2, u);
    hat.x -= dir * 2.5 * back * s;
    // (On a narrow place its feather stays on it, too.)
    if (q) hat.x = dir > 0 ? Math.max(hat.x, Math.min(me.x + 4 * s, q.x1 + 13 * s)) : Math.min(hat.x, Math.max(me.x - 4 * s, q.x2 - 13 * s));
    hat.rot = lerp(me.rot * dir, 0, u) + 0.45 * Math.sin(Math.PI * u);
    hat.front = u < 0.5;
  };
  try {
    setShape(me, 'side', 'side', dir);
    await wait(170, g);
    await animate(170, g, t => { p.armR = UP * easeOut(t); });
    if (ownHat(me)) { hat = hatProp(me, dir, along); p.variant = 'bare'; }
    await wait(80, g);
    p.eyes = 'closed';
    await animate(520, g, t => down(easeInOut(t)));
    const meanwhile = low?.();
    meanwhile?.catch?.(() => {});
    for (let i = 0; i < sweeps; i++) {
      await animate(620, g, t => {
        down(1, Math.sin(Math.PI * t) ** 2);
        if (hat && Math.random() < 0.2) fx.burst(hat.x - dir * 12 * s, me.y - s / 2, s, t < 0.5 ? DUST : SHINE, 1, 5, 0, 420);
      });
    }
    await meanwhile;
    await animate(420, g, t => down(1 - easeInOut(t)));
    putOn();
    upright(me, foot);
    p.eyes = 'center';
    fx.star(me.x + dir * 5 * s, me.y - 15 * s, 320);
    await animate(150, g, t => { p.armR = UP * (1 - t); });
    p.armR = 'side';
  } finally {
    if (hat) props.delete(hat);
    if (bent) upright(me, foot);
    Object.assign(p, { armR: 'side', tail: 0, variant: null, eyes: 'center' });
  }
}
