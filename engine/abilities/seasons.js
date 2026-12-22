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
// settings never see the season). An own skin with "season" in it has only that one.

import { hash, wait, animate, rand, pick, chance, easeInOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { lookFor } from '../skins.js';
import { baseOf } from '../travel.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { bloomOf, petalsOf, petals, ring, WITHERED } from './blossoms.js';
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
    const skins = Object.fromEntries(Object.entries(design.skins || {}).map(([k, s]) => [k, !s.winter ? s
      : { ...s, colors: { ...s.colors, ...s.winter.colors }, ...(s.winter.aura && s.body ? { body: { ...s.body, aura: s.winter.aura } } : {}) }]));
    winters.set(design, { ...design, body, skins });
  }
  return winters.get(design);
}

// The look of her skin in spring (what her settings chose), whatever season she's in.
export const springOf = me => me.look.spring || me.look;
const ownSkin = me => { const s = me.design.skins?.[springOf(me).key]; return s?.label ? s : null; };
// Her season now: 'spring' or 'winter'.
export const seasonOf = me => me.look.season || ownSkin(me)?.season || 'spring';
// Whether her season can turn: her own colors and the shared skins have both seasons, an own skin
// only if it has a winter. Not while she's painted (paintover.js: a coat).
export function canTurn(me) {
  const skin = ownSkin(me);
  return !!winterOf(me.design) && !me.look.coat && (skin ? !!skin.winter : true);
}

// Her winter look, for the skin she wears: worked out once per skin.
const winterLooks = new WeakMap();
function winterLook(me) {
  const spring = springOf(me);
  if (!winterLooks.has(spring)) {
    const winter = winterOf(me.design), w = lookFor(winter, spring.key, me.paint);
    winterLooks.set(spring, Object.assign(Object.create(w), { key: spring.key, label: spring.label, season: 'winter', spring, design: w.design || winter }));
  }
  return winterLooks.get(spring);
}
export const lookIn = (me, season) => (season === 'winter' ? winterLook(me) : springOf(me));

// ---------- the change ----------
const invisible = c => c.length === 9 && c.endsWith('00');
// Her look changing over her from `from` to `to`: the cells the change has reached (state.k, 0..1
// of the way: from the top of her head down, or from her feet up) are drawn in `to`, with a
// shimmer of `glow` along its ragged edge.
function changing(me, from, to, down, glow) {
  const top = Math.min(-2, me.rig ? me.rig.top : -(me.shape.bh + me.shape.leg)), height = -top, state = { k: 0 };
  const look = Object.assign(Object.create(to), { spring: springOf(me) });
  look.color = (tag, c, r, now) => {
    // 0 at the top of her head, 1 at her feet; her arms and legs (drawn from their joints) count as the bottom.
    const f = r < 0 ? (r - top) / height : 1 + r / height, along = down ? f : 1 - Math.min(1, f);
    const past = state.k * (1 + 2 * EDGE) - along - EDGE * hash(c + 40, 6, 2);
    if (past < 0) return from.color(tag, c, r, now);
    const col = to.color(tag, c, r, now);
    if (past > EDGE || invisible(col) || col[0] !== '#') return col;
    return blendHex(col.slice(0, 7), glow[Math.floor(hash(c + 40, r + 40, Math.floor(now / 90)) * glow.length)], 0.7 * (1 - past / EDGE));
  };
  return { look, state };
}

// Her season turns to `to` ('spring' or 'winter'), the change sweeping over her in ms.
export async function turnTo(g, to, ms = 1500) {
  const me = g.me, s = me.s, p = me.pose, from = me.look, next = lookIn(me, to), winter = to === 'winter';
  const ledge = me.anchor ? baseOf(me.anchor) : null, head = () => pointOf(me, [6, 3]), dir = chance(0.5) ? 1 : -1;
  const { look, state } = changing(me, from, next, winter, winter ? FROST : THAW);
  let blooms = null;
  try {
    setShape(me, 'normal', 'front');
    if (winter) {
      // A cold wind: dry leaves blow past, and the petals of her crown go with them.
      p.eyes = 'up';
      await animate(700, g, t => {
        if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x - dir * rand(14, 22) * s, y: me.y - rand(2, 24) * s, vx: dir * rand(28, 40) * s, vy: rand(-3, 5) * s,
          g: 4 * s, life: rand(700, 1000), size: rand(0.5, 0.8), color: pick(LEAVES), fade: 0.95 });
        if (t > 0.4 && Math.random() < 0.35) petals(me, head().x + rand(-5, 5) * s, head().y, { n: 1, vx: dir * 24, vy: -2, spread: 4, fall: 5 });
      });
      p.eyes = 'closed';
    } else {
      // The ground thaws: green shoots, and flowers spring up around her.
      p.eyes = 'down';
      blooms = ring(me, me.x, me.y, { ledge, n: 8, w: 11, grow: 420, stagger: 380, life: Infinity, colors: bloomOf(me, next) });
      await wait(600, g);
      p.eyes = 'closed';
    }
    // The change sweeps over her.
    if (me.look === from) me.look = look;
    await animate(ms, g, t => {
      state.k = easeInOut(t);
      const y = winter ? me.y - (1 - state.k) * 22 * s : me.y - state.k * 22 * s;   // where the edge is, about
      if (Math.random() < 0.5) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y, vx: rand(-2, 2) * s, vy: (winter ? 1 : -1) * rand(4, 9) * s,
        life: rand(400, 700), size: rand(0.35, 0.6), color: pick(winter ? FROST : [...THAW, ...petalsOf(me)]), shrink: true, fade: 0.9 });
    });
    if (me.look === look) me.look = next;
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
    if (me.look === look) me.look = state.k > 0.5 ? next : from;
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

export default {
  label: 'Her season turns',
  async idle(g) {
    const me = g.me;
    if (!me.anchor || me.anchor.rest === 'lean') return;
    if (canTurn(me)) await turnTo(g, seasonOf(me) === 'winter' ? 'spring' : 'winter');
    else await stir(g);
  },
};
