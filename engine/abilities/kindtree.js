// The Tin Woodman's way to somewhere far. A tree grows up in front of him, and he is a woodman. He raises the axe. He can't. He strokes it
// instead. And the tree bows down, takes him up on its crown, and hands him over to where he wanted to go.
// (It stands on what it grew out of. When that is gone, the tree pulls in its roots until only leaves are left, and he falls if it has him.)

import { animate, clamp, easeInOut, easeOut, env, isCurrent, lerp, wait } from '../core.js';
import { clockNow, later } from '../clock.js';
import { pulse, setShape, snapShape, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { bezier } from './water.js';
import { FLOOR } from '../world.js';
import { onSpot, placeOn, settingOff } from './footing.js';
import { roomAlong } from './quixoteparts.js';
import { axeOver, shoulder } from './tinparts.js';

const TALL = 19, NEAR = 12, DEEP = 7.5;                      // how high its crown is at first, how far off it stands, and how deep the crown is (his pixels)
const BARK = ['#A9744A', '#8A5A34', '#6B4226'];
const COLORS = { G: '#63B04E', g: '#3F8A3E', L: '#8FD068', l: '#B9E68A', r: '#E8505B' };
// Its crown. (0, 0): the middle of its top, where somebody stands in it. What is drawn in front hides his feet.
const CROWN = sprite(`
....lLLLLL...
..lLLLLGLLGG.
.lLLrLGGGGGGg
.LLLGGGLLGrGg
LLGGGLLGGGGgg
LGGrGGGGGgGgg
.GGGGGGrGGgg.
.gGGgGGGggg..
...ggggg.....`, COLORS, -6, -1);
const LEAVES = sprite(`
.lL..LlL..lL.
lLLLLLLGLLLGg`, COLORS, -6, -1);
const TUFT = [COLORS.L, COLORS.G, COLORS.g];
const HALF = 7, WITHERS = 170;                   // half its crown and a little (his pixels), and how long it takes to go when it has nothing to stand on (ms)

// x moved onto that surface, so that there is room for `half` on either side of it (its middle where it is too short for that).
function within(ledge, x, half) {
  const q = ledge?.geom();
  return !q ? x : q.x2 - q.x1 > 2 * half ? clamp(x, q.x1 + half, q.x2 - half) : (q.x1 + q.x2) / 2;
}
// A place on it that goes along with it (placeOn), and never beyond its ends, wherever those go.
function rootedAt(ledge, x, y, half) {
  const at = placeOn(ledge, x, y);
  return () => { const q = at(); return { x: within(ledge, q.x, half), y: q.y }; };
}

// It stands at foot(), its crown at o.crown ({ x, y } on screen); grown: how much of it there is (0 to 1). withers(): it goes, whatever its
// owner does by then.
function treeProp(me, foot) {
  const o = { kind: 'tree', owner: me, s: me.s, grown: 0, crown: null, holds: false, since: null,
    top() { const q = foot(); return o.crown ?? { x: q.x, y: q.y - TALL * o.s }; },
    withers() {
      if (o.since !== null) return;
      const q = o.top();
      Object.assign(o, { owner: null, holds: false, since: clockNow() });
      if (o.grown > 0.25) { rustle(q.x, q.y + 3 * o.s, o.s, 10); later(() => rustle(q.x, q.y + 4 * o.s, o.s, 7), WITHERS); }
      later(() => props.delete(o), WITHERS);
    },
    draw(now) {
      if (o.grown < 0.03) return;
      const s = o.s, root = foot(), full = o.top(), b = { x: lerp(root.x, full.x, o.grown), y: lerp(root.y, full.y, o.grown) };
      // (Without anything to stand on it is drawn up into its crown.)
      const gone = o.since === null ? 0 : clamp((now - o.since) / WITHERS, 0, 1), a = { x: lerp(root.x, b.x, gone), y: lerp(root.y, b.y, gone) };
      // Up out of the ground, and over to where its crown is.
      const wide = Math.abs(b.x - a.x), high = Math.min(a.y, b.y) - Math.min(wide * 0.22, 30 * s), c1 = { x: a.x, y: lerp(a.y, high, 0.8) }, c2 = { x: lerp(a.x, b.x, 0.75), y: wide > 2 * s ? high : lerp(a.y, b.y, 0.7) };
      const n = Math.max(1, Math.ceil((Math.hypot(b.x - a.x, b.y - a.y) + 2 * Math.abs(a.y - high)) / s)), { ctx } = env;
      let lastC = null, lastR = null;
      for (let k = 0; k <= n; k++) {
        const q = bezier(a, c1, c2, { x: b.x, y: b.y + 3 * s }, k / n), c = Math.round((q.x - a.x) / s), r = Math.round((q.y - a.y) / s);
        if (c === lastC && r === lastR) continue;
        lastC = c; lastR = r;
        if (r > 0 && Math.abs(c) < 3) continue;
        // (Three squares wide, whichever way it runs, and two toward its crown.)
        const next = bezier(a, c1, c2, { x: b.x, y: b.y + 3 * s }, Math.min(1, (k + 1) / n)), lies = Math.abs(next.x - q.x) > Math.abs(next.y - q.y);
        for (let d = -1; d <= (k > n * 0.6 ? 0 : 1); d++) { ctx.fillStyle = BARK[d + 1]; ctx.fillRect(Math.round(a.x + (c + (lies ? 0 : d) - 0.5) * s), Math.round(a.y + (r - 1 + (lies ? d : 0)) * s), s, s); }
      }
      if (o.grown < 0.25) return;
      // (Close to its foot it comes up out of the ground, and goes back into it.)
      ctx.save();
      if (wide < 16 * s && b.y > a.y - 9 * s) { ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, a.y + 1e5); ctx.clip(); }
      blit(CROWN, Math.round(b.x), Math.round(b.y), s, now);
      ctx.restore();
    },
    drawFront(now) { if (o.holds) { const q = o.top(); blit(LEAVES, Math.round(q.x), Math.round(q.y), o.s, now); } } };
  props.add(o);
  return o;
}
const rustle = (x, y, s, n = 5) => fx.burst(x, y, s, TUFT, n, 7, 14, 620);

export default {
  label: 'A tree lifts him',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    // It grows before him; where there is no room there, behind him.
    const s0 = me.s, s1 = spotScale(me, spot), toward = Math.sign(end.x - me.x) || me.face || 1, here = from ? { ledge: from } : me.anchor;
    const dir = roomAlong(me, toward, NEAR, here) >= NEAR - 2 || roomAlong(me, -toward, NEAR, here) < NEAR - 2 ? toward : -toward, off = Math.min(NEAR, roomAlong(me, dir, NEAR, here));
    const stood = rootedAt(from, me.x, me.y, 2 * s0), foot = rootedAt(from, me.x + dir * off * s0, me.y, HALF * s0), tree = treeProp(me, foot), look = dir > 0 ? 'right' : 'left';
    const stands = () => !from || !!from.geom();
    let axe = null;
    try {
      await settingOff(g, from, stood, async onIt => {
        setShape(me, 'side', 'side', dir);
        p.eyes = look;
        fx.puff(foot().x, foot().y, s0);
        await animate(620, onIt, t => { tree.grown = easeOut(t); });
        rustle(tree.top().x, tree.top().y + 3 * s0, s0, 4);
        // A tree. Well then.
        axe = axeOver(me);
        await animate(300, onIt, t => { axe.raise(easeOut(t)); me.rot = -dir * 0.08 * t; });
        await animate(520, onIt, t => axe.raise(1, 0.07 * Math.sin(t * 10 * Math.PI)));
        p.eyes = 'closed';
        await wait(220, onIt);
        // No.
        await animate(320, onIt, t => { axe.raise(1 - easeInOut(t)); me.rot = -dir * 0.08 * (1 - t); });
        me.rot = 0;
        props.delete(axe);
        shoulder(me);
        p.eyes = look;
        fx.heart(tree.top().x, tree.top().y - 2 * s0, s0);
        await wait(240, onIt);
        // It bows, right before his feet.
        await animate(460, onIt, t => { const k = easeInOut(t), q = stood(), f = foot(), a = { x: f.x, y: f.y - TALL * s0 }, b = { x: within(from, q.x + dir * 4 * s0, HALF * s0), y: q.y - DEEP * s0 }; tree.crown = { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) - 3 * s0 * Math.sin(Math.PI * k) }; });
      });
      // Up he hops, and up it goes with him. (When what the tree stands on is gone, he falls, as anybody does who moves along it. The
      // floor only goes up and down.)
      me.moving = true;
      if (from !== FLOOR) me.along = from;
      const c0 = placeOn(from, tree.crown.x, tree.crown.y);
      p.legs = 'kick';
      await animate(260, g, t => { const q = stood(), c = tree.crown = c0(); me.x = lerp(q.x, c.x, t); me.y = lerp(q.y, c.y + s0, t) - 5 * s0 * 4 * t * (1 - t) * 0.6; });
      p.legs = 'stand'; p.eyes = 'wide';
      tree.holds = true;
      rustle(me.x, me.y, s0);
      const tall = (me.shapes.normal.bh + me.shapes.normal.leg) * s0, far = Math.hypot(end.x - me.x, end.y - me.y), arch = clamp(far * 0.14, 6 * s0, 26 * s0);
      await animate(clamp(700 + far / s0 * 4.5, 900, 1700), g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), c = c0(), y = lerp(c.y, end.y - DEEP * s1, k) - arch * 4 * k * (1 - k);
        tree.crown = { x: lerp(c.x, end.x, k), y: Math.max(Math.min(tall, c.y, end.y - DEEP * s1), y) };
        me.x = tree.crown.x; me.y = tree.crown.y + s0;
        me.s = t > 0.5 ? s1 : s0;
        me.rot = dir * 0.07 * Math.sin(t * 2 * Math.PI);
        if (t > 0.35) p.eyes = 'center';
      });
      // There. Down he hops, and it goes home.
      const c1 = placeOn(spot.ledge, tree.crown.x, tree.crown.y), high = me.y - end.y, start = clockNow();
      tree.holds = false; me.along = null;
      const leaves = () => {
        if (!stands()) { tree.withers(); return; }
        const t = clamp((clockNow() - start) / 900, 0, 1), k = easeInOut(t), q = foot(), b = { x: q.x, y: q.y - TALL * s0 }, c = c1();
        tree.crown = { x: lerp(c.x, b.x, k), y: lerp(c.y, b.y, k) - arch * 2 * k * (1 - k) };
        tree.grown = 1 - clamp((t - 0.6) / 0.4, 0, 1);
      };
      await animate(230, g, t => { end = spotPoint(me, spot) || end; Object.assign(me, { x: end.x, y: end.y + high * (1 - t * t) - 2 * s1 * 4 * t * (1 - t), s: s1, rot: 0 }); leaves(); });
      Object.assign(me, { x: end.x, y: end.y });
      const there = onSpot(g, spot);
      setShape(me, 'normal', 'front'); snapShape(me);
      pulse(me, 'squash');
      rustle(me.x, me.y - DEEP * s1, s1, 7);
      p.eyes = foot().x > me.x ? 'right' : 'left';
      await animate(260, there, leaves);
      await animate(720, there, t => { leaves(); p.armL = 2.4 + 0.35 * Math.sin(t * 5 * Math.PI); });
      p.armL = 'side'; p.eyes = 'center';
      await wait(160, there);
    } finally {
      if (stands()) props.delete(tree); else tree.withers();
      props.delete(axe);
      me.along = null;
      shoulder(me);
      Object.assign(p, { armL: 'side', legs: 'stand', eyes: 'center' });
      if (isCurrent(g)) { me.rot = 0; setShape(me, 'normal', 'front'); }
    }
  },
};
