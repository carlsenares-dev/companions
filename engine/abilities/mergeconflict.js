// Two versions of itself that disagree (Codi). It flickers, and there are two of it: a blue one and a green one. The
// blue one stands on tiptoe, arms up; the green one ducks. They see it. So the blue one ducks, and the green one gets
// up. And round again, quicker. They stare at each other. Then they run into each other and are one: everything is
// there twice, a ribbon on either side and four eyes that can't agree where to look (its design's "both" look). It
// thinks about that, and takes it back. One small green square is left over.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, isCurrent, easeOut, easeInOut } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { ramp, lightness, hexToRgb } from '../color.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { sizeTo } from './glyphlooks.js';
import { lookalike, placesFor } from './lookalikes.js';

const APART = [22, 19, 17];      // how far from it the other one stands (its pixels), as far as there's room
const GREENS = ramp(['#003D30', '#2BC4A4', '#E6FFF8']), BLUES = ramp(['#00263F', '#23A8F1', '#EAF7FF']);

// The colors of the other version: green, or blue for one that is green itself.
function otherColors(me) {
  const main = me.look.main, [r, gr, b] = main[0] === '#' ? hexToRgb(main) : [0, 0, 1], ink = gr > b && gr > r ? BLUES : GREENS, made = new Map();
  return color => {
    if (color[0] !== '#' || color.length !== 7 || color === '#FFFFFF' || color === me.look.eye) return color;
    if (!made.has(color)) made.set(color, ink.at(lightness(color)));
    return made.get(color);
  };
}

// The marks between them, three little arrow heads pointing each way over their heads, and a line in the middle.
function marksProp(me, at) {
  const marks = { kind: 'mergemarks', owner: me, k: 0, drawFront() {
    const s = me.s, u = Math.max(1, Math.round(s * 0.6)), { x, y, tint } = at(), ctx = env.ctx, H = Math.round(12 * s * marks.k / u);
    ctx.fillStyle = '#8A93A0';
    for (let r = 0; r < H; r += 4) { ctx.fillRect(Math.round(x) - u, Math.round(y) - (r + 2) * u, u, 2 * u); ctx.fillRect(Math.round(x) + u, Math.round(y) - (r + 2) * u, u, 2 * u); }
    if (marks.k < 1) return;
    const main = me.look.color('@main', 0, 0, clockNow());
    for (const [side, color] of [[-1, tint < 0 ? tintOf(main) : main], [1, tint < 0 ? main : tintOf(main)]]) for (let i = 0; i < 3; i++) for (const [c, r] of [[2, 0], [1, 1], [0, 2], [1, 3], [2, 4]]) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x + side * (5 + i * 4 - 3 + c) * u) - (side < 0 ? u : 0), Math.round(y) - H * u - (9 - r) * u, u, u);
    }
  } };
  const tintOf = otherColors(me);
  props.add(marks);
  return marks;
}

// Everything twice, over its "both" look: the half on `side` in the other colors, and a second pair of eyes under
// the first, looking at eyes[1] while the first looks at eyes[0] ([column, row] of the pupil in the eye, or null: shut).
function bothProp(me, side, eyes) {
  const other = otherColors(me);
  const prop = { kind: 'bothversions', owner: me, eyes, drawFront(now) {
    if (me.pose.variant !== 'both' || !me.rig) return;
    const s = me.s, X = me.x, Y = me.y - me.jump + me.bob, body = me.rig.px.filter(([c, , tag]) => tag[0] === '@' && tag !== '@arms' && tag !== '@legs' && c * side >= (side > 0 ? 1 : 0));
    blit(body, X, Y, s, now, me.look, other);
    const L0 = me.rig.L0, top = me.rig.top;
    me.design.body.variants.both.eyes.forEach(([c], i) => {
      for (const [k, r] of [[0, 4], [1, 8]]) {
        const look = prop.eyes[k], x = L0 + c, y = top + r;
        if (!look) blit([[x, y, me.look.color('@main', 0, 0, now)], [x + 1, y, me.look.color('@main', 0, 0, now)], [x, y + 1, me.look.eye], [x + 1, y + 1, me.look.eye]], X, Y, s, now, me.look, i === (side > 0 ? 1 : 0) ? q => (q === me.look.eye ? q : other(q)) : null);
        else blit([[x, y, '#FFFFFF'], [x + 1, y, '#FFFFFF'], [x, y + 1, '#FFFFFF'], [x + 1, y + 1, '#FFFFFF'], [x + (look[0] ?? 1 - i), y + look[1], me.look.eye]], X, Y, s, now, null);
      }
    });
  } };
  props.add(prop);
  return prop;
}
const LOOKS = { left: [0, 1], right: [1, 1], up: [null, 0], down: [null, 1], shut: null };

export default {
  label: 'Disagrees with itself',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor || !me.design.body.variants?.both) return;
    setShape(me, 'normal', 'front');
    const first = chance(0.5) ? 1 : -1, dx = placesFor(me, APART.flatMap(o => [first * o, -first * o]))[0];
    const x0 = me.x, side = Math.sign(dx || first), toward = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right', other = otherColors(me);
    // What each of them does: up on tiptoe with its arms up, or ducked.
    const UP = { armL: 'up', armR: 'up' }, DOWN = { armL: 'down', armR: 'down' }, REST = { armL: 'side', armR: 'side' };
    const at = { x: x0, y: 0, eyes: 'center', does: REST, shape: 'normal' };
    let twin = null, marks = null, both = null, leftover = null;
    try {
      // It flickers.
      me.tint = c => (Math.floor(clockNow() / 90) % 3 === 1 ? other(c) : c);
      p.eyes = 'wide';
      await wait(700, g);
      me.tint = null;
      if (dx !== undefined) {
        // And there are two.
        twin = lookalike(me, c => { Object.assign(c, { x: at.x + me.x - x0, tint: other, shape: me.shapes[at.shape], jump: at.y * s, bob: 0 }); Object.assign(c.pose, at.does, { eyes: at.eyes, blink: false }); });
        me.moving = true;
        p.eyes = 'center';
        await animate(420, g, t => { at.x = x0 + dx * easeOut(t); at.y = 4 * 3 * t * (1 - t); });
        at.y = 0;
        fx.puff(x0 + dx / 2, me.y - 6 * s, s);
        p.eyes = toward; at.eyes = back;
        await wait(620, g);
        // One up, one down. Both of them see it. The other way round, then.
        for (const [k, ms] of [620, 460, 300, 170, 120, 120].entries()) {
          const tall = k % 2 === 0;
          setShape(me, tall ? 'tall' : 'squash'); snapShape(me);
          Object.assign(p, tall ? UP : DOWN);
          Object.assign(at, { shape: tall ? 'squash' : 'tall', does: tall ? DOWN : UP });
          await wait(ms, g);
        }
        setShape(me, 'normal'); snapShape(me);
        Object.assign(p, REST);
        Object.assign(at, { shape: 'normal', does: REST });
        // They stare at each other, the marks between them.
        marks = marksProp(me, () => ({ x: me.x + dx / 2, y: me.y, tint: side < 0 ? -1 : 1 }));
        await animate(260, g, t => { marks.k = t; });
        await wait(950, g);
        props.delete(marks); marks = null;
        // Back a little, and into each other.
        const step = 4 * s * side;
        await animate(300, g, t => { me.x = x0 - step * easeOut(t); at.x = x0 + dx + 2 * step * easeOut(t); });
        await wait(160, g);
        await animate(230, g, t => { const k = t * t; me.x = x0 - step * (1 - k); at.x = x0 + (dx + 2 * step) * (1 - k); });
        me.x = x0; me.moving = false;
        props.delete(twin); twin = null;
      }
      // Everything twice.
      const look = me.design.body.variants.both;
      p.variant = 'both';
      p.eyes = 'center';
      sizeTo(me, look.art[0].length, look.art.length);
      both = bothProp(me, side, [LOOKS.up, LOOKS.up]);
      const now = clockNow();
      fx.burst(me.x, me.y - 8 * s, s, ['#FFFFFF', me.look.main, other(me.look.color('@main', 0, 0, now))], 18, 15, 0, 480);
      fx.star(me.x, me.y - 17 * s, 480);
      await animate(260, g, t => { me.jump = 4 * 2.5 * s * t * (1 - t); });
      me.jump = 0;
      for (const [a, b, ms] of [['left', 'right', 620], ['right', 'left', 480], ['up', 'down', 480], ['shut', 'left', 170], ['left', 'shut', 170], ['left', 'left', 300], ['down', 'down', 950], ['shut', 'shut', 260]]) {
        both.eyes = [LOOKS[a], LOOKS[b]];
        p.armL = a === 'left' ? 'up' : 'side'; p.armR = b === 'left' ? 'up' : 'side';
        await wait(ms, g);
      }
      // No. Back to how it was.
      props.delete(both); both = null;
      Object.assign(p, { variant: null, armL: 'side', armR: 'side', eyes: 'closed' });
      setShape(me, 'normal', 'front'); snapShape(me);
      pulse(me, 'squash');
      fx.puff(me.x + side * 8 * s, me.y - 7 * s, s, other(me.look.color('@main', 0, 0, clockNow())));
      // One square of the other one is left on its head.
      leftover = { kind: 'leftover', owner: me, x: 0, y: 0, k: 1, draw() {}, drawFront(at2) {
        if (!me.bbox) return;
        blit([[0, 0, other(me.look.color('@main', 0, 0, at2))]], me.x + 5 * s + leftover.x, me.bbox.t - s + leftover.y, s, at2, null);
      } };
      props.add(leftover);
      await wait(520, g);
      p.eyes = 'up';
      await wait(620, g);
      p.armR = 'head';
      await wait(160, g);
      await animate(560, g, t => { leftover.x = (3 + 12 * t) * s; leftover.y = (30 * t * t - 14 * t) * s; });
      p.armR = 'side';
      props.delete(leftover); leftover = null;
      p.eyes = 'right';
      await wait(420, g);
    } finally {
      me.tint = null;
      for (const prop of [twin, marks, both, leftover]) if (prop) props.delete(prop);
      if (isCurrent(g)) { Object.assign(me, { x: x0, moving: false, jump: 0 }); Object.assign(p, { variant: null, ...REST, eyes: 'center' }); setShape(me, 'normal', 'front'); snapShape(me); }
    }
  },
};
