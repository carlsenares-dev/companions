// Work, as long as nobody looks (Heinzel). When the pointer has been still or away for a while, he looks
// round once more, and off he goes: he sweeps the dust together, or finds a nail that sticks out and
// knocks it in. The moment the pointer moves he's gone, his tool falls over, and only his cap stands there.
// He comes up again once it's quiet. If you're there from the start, he just stands about and whistles, as
// if he had never held a broom in his life. (Shown on request, he's caught in the end.)

import { clockNow } from '../clock.js';
import { may, tick, wait, animate, lerp, rand, chance, isCurrent, Cancelled, stoppable } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { travelTo, baseOf, stopHere } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, linePx } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { turn } from './bounce.js';
import { holdAt } from './weapons.js';
import { unseen, seenSince, vanish, pickUp, peek, comeUp, BROOM, HAMMER } from './capgone.js';

const QUIET = 2500;              // ms the pointer must have been still
const HIDES = 9000;              // ms he stays away at most
const WAY = 26;                  // how far he sweeps, its pixels
const GREY = ['#B9B2A6', '#A39B8D', '#CFC8BC'], SPARKS = ['#FFF6C8', '#FFD23F', '#FFFFFF'];
const HEAP = [[0, 0], [1, 0], [-1, 0], [0, -1], [1, -1], [2, 0], [-1, -1], [0, -2]];
const RAISED = [Math.PI * 0.42, Math.PI * 0.3], STRUCK = [Math.PI * 0.42, Math.PI * 0.78];

// He's there to look at, so he does nothing at all.
async function whistle(g) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  try {
    p.variant = 'oh'; p.eyes = 'up';
    for (let k = 0; k < 4; k++) {
      const b = me.bbox;
      if (b) fx.emit({ kind: 'sprite', art: NOTES[k % 2].map(([c, r]) => [c, r, '#4A4660']), x: me.x + 5 * s, y: b.t + 7 * s, vx: rand(2, 5) * s, vy: -7 * s, life: 1000, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
      p.eyes = ['up', 'left', 'up', 'right'][k];
      await wait(420, g);
    }
  } finally { if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' }); }
}

// The way he can sweep: 1, -1, or 0 when there's no room.
function wayToSweep(me) {
  const base = baseOf(me.anchor), q = base.geom(), s = me.s;
  if (!q || q.at) return 0;
  const hi = (base === FLOOR ? castleLeft() : q.x2) - 9 * s, right = me.x + (WAY + 10) * s < hi, left = me.x - (WAY + 10) * s > q.x1 + 9 * s;
  return right && left ? (chance(0.5) ? 1 : -1) : right ? 1 : left ? -1 : 0;
}

// He sweeps the dust ahead of him into a heap. In no time.
async function sweep(g, tools) {
  const me = g.me, p = me.pose, s = me.s, base = baseOf(me.anchor), q = base.geom(), dir = wayToSweep(me);
  if (!dir || !q) return;
  const from = me.x - q.x1;                              // (its places along what he's on, which may move)
  const dust = Array.from({ length: 8 }, (_, i) => ({ dx: from + dir * (8 + i * 3.4 + rand(-1, 1)) * s, color: GREY[i % 3], heap: -1 }));
  let swept = 0;
  const front = () => me.x + dir * 7 * s;
  const scene = { kind: 'sweeping', owner: me, broom: false, drawFront(now) {
    const geo = base.geom();
    if (!geo) return;
    const swing = Math.floor(now / 90) % 2;
    for (const d of dust) {
      const [c, r] = d.heap < 0 ? [0, 0] : HEAP[d.heap];
      blit([[0, 0, d.color]], (d.heap < 0 ? geo.x1 + d.dx : front() + dir * 2 * s + c * s) - s / 2, geo.y - s + r * s, s, now, null);
    }
    if (!scene.broom) return;
    const h = handPoint(me, 'R'), foot = [Math.round((front() - dir * swing * s) / s), Math.round(geo.y / s)];
    blit(linePx(foot[0], foot[1] - 4, Math.round(h.x / s) - dir, Math.round(h.y / s) - 4, '#9C6B3E'), 0, 0, s, now, null);
    blit(BROOM.filter(b => b[1] > -4), foot[0] * s, geo.y, s, now, null);
  } };
  tools.art = BROOM; tools.side = dir;
  props.add(scene);
  try {
    turn(me, dir);
    p.eyes = 'down';
    await wait(300, g);
    scene.broom = true;
    p.armR = 'forward';
    me.hurry = true;
    let done = false;
    const going = travelTo({ ledge: base, dx: from + dir * WAY * s, rest: 'stand' }, g, 'walk').finally(() => { done = true; });
    going.catch(() => {});
    while (!done) {
      await tick(g);
      p.armR = 'forward';
      const geo = base.geom();
      if (!geo) break;
      for (const d of dust) if (d.heap < 0 && dir * (front() + dir * 2 * s - geo.x1 - d.dx) > 0) {
        d.heap = swept++;
        fx.emit({ kind: 'square', x: geo.x1 + d.dx, y: geo.y - s, vx: dir * rand(2, 7) * s, vy: -rand(3, 8) * s, g: 20 * s, life: 300, size: 0.5, color: d.color, fade: 1 });
      }
    }
    await going;
    // One last stroke, and it's all gone.
    await wait(160, g);
    const x = front() + dir * 2 * s;
    fx.burst(x, me.y - 2 * s, s, [...GREY, '#FFFFFF'], 12, 9, -8, 420);
    fx.star(x, me.y - 5 * s, 460);
    dust.length = 0;
    await wait(260, g);
  } finally {
    props.delete(scene);
    me.hurry = false;
    if (isCurrent(g)) Object.assign(p, { armR: 'side', eyes: 'center' });
  }
}

// A nail sticks out of what he stands on. Not for long. `caught`: on which blow he's found out (a Show me).
async function hammer(g, tools, caught = 0) {
  const me = g.me, p = me.pose, s = me.s, dir = chance(0.5) ? 1 : -1;
  const nail = { kind: 'nail', owner: me, up: 5, drawFront(now) {
    const x = me.x + dir * 8 * s - s / 2;
    blit([[-1, -nail.up, '#8D95A5'], [0, -nail.up, '#8D95A5'], [1, -nail.up, '#8D95A5'], ...Array.from({ length: nail.up - 1 }, (_, k) => [0, -1 - k, '#6F7787'])], x, me.y, s, now, null);
  } };
  tools.art = HAMMER; tools.side = dir;
  props.add(nail);
  try {
    turn(me, dir);
    p.eyes = 'down';
    await wait(350, g);
    p.grip = 'hammer';
    holdAt(me, ...RAISED);
    await wait(250, g);
    for (let k = 1; k <= 4; k++) {
      await animate(90, g, t => holdAt(me, lerp(RAISED[0], STRUCK[0], t * t), lerp(RAISED[1], STRUCK[1], t * t)));
      nail.up = Math.max(1, 5 - k);
      for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: me.x + dir * 8 * s, y: me.y - nail.up * s, vx: rand(-9, 9) * s, vy: -rand(5, 11) * s, g: 45 * s, life: rand(200, 340), size: 0.5, color: SPARKS[i % 3], fade: 1 });
      await animate(150, g, t => holdAt(me, lerp(STRUCK[0], RAISED[0], t), lerp(STRUCK[1], RAISED[1], t)));
      if (k === caught) return;
      await wait(60, g);
    }
    fx.star(me.x + dir * 8 * s, me.y - 3 * s, 420);
    await wait(250, g);
  } finally {
    props.delete(nail);
    if (isCurrent(g)) Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Secret work',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, shown = !me.idle;
    standHere(me);
    if (!me.anchor) return;
    if ((!shown && !unseen(QUIET)) || !may(g, 'medium')) { await whistle(g); return; }
    const t0 = clockNow(), tools = { art: null, side: 1 }, base = baseOf(me.anchor);
    // His work, over as soon as somebody looks.
    const gg = stoppable(g, () => !shown && seenSince(t0));
    let caught = shown;
    try {
      p.eyes = 'left'; await wait(300, gg);
      p.eyes = 'right'; await wait(300, gg);
      p.eyes = 'center';
      if (shown) { await sweep(gg, tools); await hammer(gg, tools, 2); }
      else if (another(me, 'unseenwork', { sweeps: 0.55, hammers: 0.45 }, work => work === 'hammers' || !!wayToSweep(me)) === 'sweeps') await sweep(gg, tools);
      else await hammer(gg, tools);
    } catch (e) {
      if (!(e instanceof Cancelled) || !isCurrent(g)) throw e;
      caught = true;
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
      me.hurry = false;
      if (me.moving || !me.anchor) await stopHere(g, [base]);
    }
    if (!me.anchor) return;
    if (!caught) { setShape(me, 'normal', 'front'); p.eyes = 'center'; await wait(200, g); return; }
    // You're looking!
    turn(me, 0);
    p.eyes = 'wide'; p.variant = 'oh';
    if (shown) await wait(420, g);
    const lost = await vanish(g, { tool: tools.art, side: tools.side }), gone = clockNow();
    await wait(1100, g);
    while (!shown && !unseen(1500) && clockNow() - gone < HIDES) await wait(200, g);
    await peek(g);
    await pickUp(g, lost);
    await comeUp(g);
    p.eyes = 'center';
    await wait(200, g);
  },
};
