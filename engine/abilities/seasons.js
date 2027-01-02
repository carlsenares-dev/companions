// Her season turns (Persephone): half the year she is the maiden of spring above, half the queen
// of the underworld below. Now and then, on her own, her season turns.
//
// Into winter: she looks up as a cold wind blows dry leaves past, the petals of her flower crown
// blow away, and from the top of her head down, a shimmer of frost turns her into the queen of
// the dead: the dark crown with its garnet, the deep plum gown, her skin gone pale. The garnet
// glints, and pale asphodel, the flower of the underworld, comes up at her feet for a moment.
// Into spring: she looks down as the ground thaws and flowers spring up around her, and from her
// feet up, a shimmer of new green turns her back into the maiden; her flower crown bursts into
// bloom, and she gives a little hop for joy. In an outfit that has only one season (Kore, always
// the maiden; the Winter Queen) her season only stirs: flowers come up around her, petals swirl up
// and she turns about among them.
//
// The seasons are colors: her drawing is one drawing whose letters each have a spring color (the
// palette) and a winter color ("winter": { "colors" } in design.json, an own skin's "winter" too),
// so a flower of her crown is iron in winter, or nothing at all. winterOf() is her design in its
// winter colors; her winter look is her skin's look of that, keeping her skin's key and label (her
// settings never see the season). An own skin with "season" in it has only that one. In a skin somebody made for
// themselves the seasons change what is ours: the palette, and the colors that came along with the skin of ours it was
// started from. What they chose or painted stays in both.
// Winter lies over the skin chosen, and so does the change while it's on (look-over.js): when that skin becomes another
// one, it's in the same season, and the change goes on where it was. One that has only one season is in that.

import { may, env, clamp, hash, wait, animate, rand, pick, chance, easeInOut } from '../core.js';
import { standHere } from '../acts.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { chosenIn, lookFor } from '../skins.js';
import { layOver, takeOff, withLayer } from '../look-over.js';
import { baseOf } from '../travel.js';
import { blendHex, opaque } from '../color.js';
import * as fx from '../particles.js';
import { bloomOf, petalsOf, petals, ring, meadow, WITHERED } from './blossoms.js';
import { fitted } from './anybody.js';

const EDGE = 0.16;                          // the shimmer along the change, a share of her height
const FROST = ['#F4EEFF', '#D6C8F4', '#A898D0'];
const THAW = ['#F4FFD8', '#C8F09A', '#FFF2A8'];
const LEAVES = ['#C8742A', '#A8541E', ...WITHERED];

// ---------- the seasons ----------
// The design in its winter colors (and its own skins with a winter in theirs), worked out once.
const winters = new WeakMap();
export function winterOf(design) {
  if (!design.winter) return null;
  if (!winters.has(design)) {
    const w = design.winter, body = { ...design.body, palette: { ...design.body.palette, ...w.colors } };
    if (w.aura) body.aura = w.aura;
    const skins = Object.fromEntries(Object.entries(design.skins || {}).map(([k, s]) => [k, s.winter ? skinInWinter(k, s) : s]));
    winters.set(design, { ...design, body, skins });
  }
  return winters.get(design);
}

function skinInWinter(key, skin) {
  const { colors, aura } = skin.winter, chosen = chosenIn(key, skin), turned = Object.entries(colors || {}).filter(([k]) => !Object.hasOwn(chosen, k));
  return { ...skin, colors: { ...skin.colors, ...Object.fromEntries(turned) }, under: [...(skin.under || []), ...turned.map(([k]) => k)],
    ...(aura && skin.body ? { body: { ...skin.body, aura } } : {}) };
}

// The look of her skin in spring (what her settings chose), whatever season she's in.
export const springOf = me => me.look.spring || me.look;
const ownSkin = ({ skins }, key) => (skins?.[key]?.label ? skins[key] : null);
// Her season now: 'spring' or 'winter'.
export const seasonOf = me => me.look.season || ownSkin(me.design, springOf(me).key)?.season || 'spring';
// Whether her season can turn: her own colors and the shared skins have both seasons, an own skin
// only if it has a winter, and one somebody made for themselves ("my-") over her own colors: what they chose stays in
// both. Not while she's painted (paintover.js: a coat).
export const canTurn = me => !me.look.coat && hasBoth(me.design, springOf(me).key);
function hasBoth(design, key) {
  const skin = ownSkin(design, key), mine = key?.startsWith('my-') && !skin?.season;
  return !!winterOf(design) && (skin && !mine ? !!skin.winter : true);
}

// Her winter look, for a skin in spring: worked out once per skin.
const winterLooks = new WeakMap();
function winterLook(spring, design) {
  if (!winterLooks.has(spring)) {
    const winter = winterOf(design), w = lookFor(winter, spring.key, spring.paint);
    winterLooks.set(spring, Object.assign(Object.create(w), { key: spring.key, label: spring.label, season: 'winter', spring, design: w.design || winter }));
  }
  return winterLooks.get(spring);
}
const WINTER = { make: (spring, design) => (hasBoth(design, spring.key) ? winterLook(spring, design) : null) };
export const lookIn = (me, season) => (season === 'winter' ? withLayer(springOf(me), WINTER, me.design) : springOf(me));

// ---------- the change ----------
const invisible = c => c.length === 9 && c.endsWith('00');
// Her look changing over her into the other season, over her skin in spring: the cells the change has reached (k, 0..1
// of the way: from the top of her head down into winter, or from her feet up into spring) are drawn in that one, with a
// shimmer of `glow` along its ragged edge.
function changing(me, down, glow) {
  const top = Math.min(-2, me.rig ? me.rig.top : -(me.shape.bh + me.shape.leg)), height = -top;
  const change = { k: 0, make: (spring, design) => (hasBoth(design, spring.key) ? halfway(change, spring, winterLook(spring, design), { down, glow, top, height }) : null) };
  return change;
}
function halfway(change, spring, winter, { down, glow, top, height, under }) {
  const [from, to] = down ? [spring, winter] : [winter, spring], look = Object.assign(Object.create(under || to), { spring });
  look.color = (tag, c, r, now, ink) => {
    // 0 at the top of her head, 1 at her feet; her arms and legs (drawn from their joints) count as the bottom.
    const f = r < 0 ? (r - top) / height : 1 + r / height, along = down ? f : 1 - Math.min(1, f);
    if (!glow) {
      const k = clamp((change.k - along) / 0.2, 0, 1), a = from.color(tag, c, r, now, ink);
      if (!k) return a;
      const b = to.color(tag, c, r, now, ink);
      if (k === 1 || a === b) return b;
      const alpha = Math.round(opaque(a) * (1 - k) + opaque(b) * k);
      return blendHex(invisible(a) ? b : a, invisible(b) ? a : b, k) + alpha.toString(16).padStart(2, '0');
    }
    const past = change.k * (1 + 2 * EDGE) - along - EDGE * hash(c + 40, 6, 2);
    if (past < 0) return from.color(tag, c, r, now, ink);
    const col = to.color(tag, c, r, now, ink);
    if (past > EDGE || invisible(col) || col[0] !== '#') return col;
    return blendHex(col.slice(0, 7), glow[Math.floor(hash(c + 40, r + 40, Math.floor(now / 90)) * glow.length)], 0.7 * (1 - past / EDGE));
  };
  return look;
}

// Her season turns to `to` ('spring' or 'winter'), the change sweeping over her in ms.
export async function turnTo(g, to, ms = 1500) {
  const me = g.me, s = me.s, p = me.pose, before = seasonOf(me), winter = to === 'winter';
  const ledge = me.anchor ? baseOf(me.anchor) : null, { bw, bh, leg } = me.shapes.normal, high = bh + leg, head = () => pointOf(me, [(bw - 1) / 2, bh < 16 ? 1 : 3]), dir = chance(0.5) ? 1 : -1;
  const change = changing(me, winter, winter ? FROST : THAW), over = season => takeOff(me, change, season === 'winter' ? WINTER : null);
  let blooms = null;
  try {
    setShape(me, 'normal', 'front');
    if (winter) {
      // A cold wind: dry leaves blow past, and the petals of her crown go with them.
      p.eyes = 'up';
      await animate(700, g, t => {
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(14, 22) * s, y: me.y - rand(2, high + 3) * s, vx: dir * rand(28, 40) * s, vy: rand(-3, 5) * s,
          g: 4 * s, life: rand(700, 1000), size: rand(0.5, 0.8), color: pick(LEAVES), fade: 0.95 });
        if (t > 0.4 && Math.random() < 0.35) petals(me, head().x + rand(-5, 5) * s, head().y, { n: 1, vx: dir * 24, vy: -2, spread: 4, fall: 5 });
      });
      p.eyes = 'closed';
    } else {
      // The ground thaws: green shoots, and flowers spring up around her.
      p.eyes = 'down';
      blooms = ring(me, me.x, me.y, { ledge, n: 8, w: 11, grow: 420, stagger: 380, life: Infinity, colors: bloomOf(me, lookIn(me, to)) });
      await wait(600, g);
      p.eyes = 'closed';
    }
    // The change sweeps over her. (Not when she has got a coat of paint meanwhile, or a skin with one season.)
    if (canTurn(me) && seasonOf(me) === before) { if (winter) layOver(me, change); else takeOff(me, WINTER, change); }
    await animate(ms, g, t => {
      change.k = easeInOut(t);
      const y = winter ? me.y - (1 - change.k) * (high + 1) * s : me.y - change.k * (high + 1) * s;   // where the edge is, about
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y, vx: rand(-2, 2) * s, vy: (winter ? 1 : -1) * rand(4, 9) * s,
        life: rand(400, 700), size: rand(0.35, 0.6), color: pick(winter ? FROST : [...THAW, ...petalsOf(me)]), shrink: true, fade: 0.9 });
    });
    over(to);
    // The crown: its garnet glints, or her flowers burst into bloom.
    const q = head();
    if (winter) {
      fx.star(q.x, q.y - s, 520);
      fx.burst(q.x, q.y, s, FROST, 10, 9, 0, 420);
      p.eyes = 'center';
      pulse(me, 'stretch');
      // Pale asphodel comes up at her feet for a moment.
      blooms = ring(me, me.x, me.y, { ledge, n: 6, w: 10, grow: 380, stagger: 300, life: 1200 });
      await wait(1500, g);
      blooms.wiltAll(500);
      blooms = null;
    } else {
      petals(me, q.x, q.y, { n: 12, vy: -10, spread: 10, fall: 8 });
      fx.star(q.x + 3 * s, q.y - 2 * s, 480);
      p.eyes = 'center';
      await hopForJoy(g);
      await wait(600, g);
      blooms.wiltAll(700);
      blooms = null;
    }
    await wait(500, g);
  } finally {
    over(change.k > 0.5 ? to : before);
    blooms?.end();
    p.eyes = 'center';
  }
}

// A little hop.
async function hopForJoy(g) {
  const me = g.me, s = me.s;
  pulse(me, 'squash');
  await wait(90, g);
  await animate(380, g, t => { me.jump = Math.sin(Math.PI * t) * 4 * s; });
  me.jump = 0;
  pulse(me, 'squash');
}

// One season only: flowers come up around her, petals swirl up, and she turns about among them.
export async function stir(g) {
  const me = g.me, s = me.s, p = me.pose, ledge = me.anchor ? baseOf(me.anchor) : null;
  const blooms = ring(me, me.x, me.y, { ledge, n: 8, w: fitted(11, me.shapes.normal.bw, 13, 18), size: Math.max(1, Math.round(fitted(1, me.shapes.normal.bw, 13, 18))), grow: 400, stagger: 360, life: Infinity });
  try {
    p.eyes = 'down';
    await wait(700, g);
    p.eyes = 'closed';
    for (const face of [1, -1, 1]) {
      setShape(me, 'side', 'side', face);
      petals(me, me.x, me.y - 6 * s, { n: 4, vy: -14, spread: 9, fall: 4 });
      await wait(260, g);
    }
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(900, g);
    blooms.wiltAll(700);
    await wait(700, g);
  } finally { blooms.end(); p.eyes = 'center'; }
}

// The other season creeps halfway across and recedes, or one flower rises and sinks.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { eyes } = p, { target } = me, down = seasonOf(me) === 'spring';
  const height = me.shapes.normal.bh + me.shapes.normal.leg;
  const change = { k: 0, make(under, design) {
    const spring = springOf({ look: under });
    if (!hasBoth(design, spring.key)) return null;
    const look = halfway(change, spring, winterLook(spring, design), { down, top: -height, height, under });
    look.moves = true;
    return look;
  } };
  let bed, flower;
  const show = t => {
    if (flower) flower.shown = t;
    else change.k = 0.64 * t;
  };
  try {
    setShape(me, 'normal', 'front');
    if (canTurn(me)) layOver(me, change);
    else {
      const colors = bloomOf(me), side = me.x < env.W / 2 ? 1 : -1;
      colors.A = blendHex(colors.A, '#AC3561', 0.4);
      colors.v = blendHex(colors.v, '#255635', 0.4);
      bed = meadow(me, { front: true });
      bed.where = () => ({ x: me.x + (side * 5 + 0.5) * me.s, y: me.y });
      flower = bed.plant(me.x, me.y, { kind: 'cup', colors, life: Infinity, shown: 0 });
    }
    const way = flower || !down ? 'down' : 'up';
    p.eyes = way;
    await animate(3800, g, show);
    p.eyes = flower ? 'closed' : 'center';
    await wait(2100, g);
    p.eyes = way;
    await animate(3800, g, t => show(1 - t));
  } finally {
    bed?.end();
    takeOff(me, change);
    p.eyes = eyes;
    me.target = target;
  }
}

export default {
  label: 'New season',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    if (canTurn(me)) await turnTo(g, seasonOf(me) === 'winter' ? 'spring' : 'winter');
    else await stir(g);
  },
};
