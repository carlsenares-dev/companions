// Always sideways (Ferris), its way to somewhere far. A crab only ever goes sideways, so it works out first where it wants
// to be: it holds a claw out and turns, click, click, click (and one too many, and back), until that way is sideways. Then it
// scuttles there through thin air in a dead straight line. On a longer way it stops in the middle and looks down. There's
// nothing there. It takes note of that and goes on. Up there it clicks itself upright again, as if nothing had been.

import { env, wait, animate, lerp, clamp, clockNow, isCurrent } from '../core.js';
import { setShape, spotPoint, spotScale, groundLift } from '../companion.js';
import { props } from '../stage.js';
import { everyFrame, onSpot, placeOn, settingOff } from './footing.js';

const PACE = 1;                                  // how long all of it takes: 1 as it is, more is calmer
const CLICK = 0.32;                              // how far it turns at a click, at most (radians)
const TOO_FAR = 0.16;                            // and how far it is over it once
const LONG = 75;                                 // from how far on it has a look half way (its pixels)
const STEP = 60, FADES = 420;                    // ms between two steps, and until what it stepped on is gone
const REST = Math.PI, OUT = Math.PI / 2;         // its claws: up, as always, and held straight out

// What it walks on: a short line under each step, there only for as long as it takes.
export function footholds(me, behind = false) {
  const o = { kind: 'footholds', owner: me, marks: [], [behind ? 'draw' : 'drawFront'](now) {
    const ctx = env.ctx, a = ctx.globalAlpha;
    o.marks = o.marks.filter(m => now - m.at < FADES);
    for (const m of o.marks) {
      const k = 1 - (now - m.at) / FADES;
      ctx.save();
      ctx.globalAlpha = a * k; ctx.fillStyle = '#A08D7B';
      ctx.translate(m.x, m.y); ctx.rotate(m.rot);
      ctx.fillRect(-2 * m.s, 0, 4 * m.s, m.s);
      ctx.restore();
    }
    ctx.globalAlpha = a;
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Always sideways',
  size: 'big',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), stood = placeOn(from, me.x, me.y), ground = footholds(me);
    const side = Math.sign(end.x - me.x) || 1, [claw, other] = side > 0 ? ['armR', 'armL'] : ['armL', 'armR'], looks = side > 0 ? 'right' : 'left';
    // How far it has to turn so that the way from q is sideways: a quarter turn at most, or whatever is nearest to how it's turned already.
    const tilt = (q, was = 0) => {
      end = spotPoint(me, spot) || end;
      const t = Math.atan((end.y - q.y) / (end.x - q.x || side * 1e-6));
      return t - Math.PI * Math.round((t - was) / Math.PI);
    };
    const turned = rot => { me.rot = rot; me.jump = groundLift(me, rot) * me.s; };
    // To the clock's beat, and never longer than three clicks take.
    const click = async (to, ms, g) => { const a = me.rot; await animate(60 * PACE, g, t => turned(lerp(a, to, t))); await wait(ms * PACE, g); };
    const clicks = async (from, to, g) => {
      const n = Math.ceil(Math.abs(to - from) / CLICK);
      for (let i = 1; i <= n; i++) await click(lerp(from, to, i / n), Math.min(90, 450 / n - 60), g);
    };
    let half = me.shapes.normal.bh / 2;
    try {
      setShape(me, 'normal', 'front');
      me.rotAround = 'center';
      await settingOff(g, from, stood, async g => {
        p.eyes = looks;
        await animate(220 * PACE, g, t => { p[claw] = lerp(REST, OUT, t); });
        await wait(180 * PACE, g);
        const to = tilt(stood());
        await clicks(0, to, g);
        await click(to + (Math.sign(to) || -1) * TOO_FAR, 230, g);
        p.eyes = 'closed';
        await click(to, 200, g);
        p.eyes = looks;
      });
      // Straight there. Its middle goes along the line, so its feet do too. (Where it's going can be moved: it turns with that.)
      const a = stood(), dist = Math.hypot(end.x - a.x, end.y - a.y) / s0, ms = clamp(500 + dist * 6, 650, 1500) * PACE;
      let { rot } = me, lift = groundLift(me, rot), next = 0, foot = 0;
      half = (me.rig ? (me.rig.bottom - me.rig.top + 1) / 2 : half);
      const at = k => {
        const to = tilt(a, rot);
        if (Math.abs(to - rot) > 0.01) lift = groundLift(me, rot = to);
        Object.assign(me, { x: lerp(a.x, end.x, k), y: lerp(a.y, end.y, k), s: k > 0.6 ? s1 : s0, rot });
        me.jump = lift * me.s;
      };
      const run = async (k0, k1) => animate(ms * (k1 - k0), g, t => {
        at(lerp(k0, k1, t));
        const now = clockNow();
        if (now < next) return;
        next = now + STEP; foot++;
        p.legs = foot % 2 ? 'walkA' : 'walkB';
        const down = half * me.s, along = (foot % 2 ? 4 : -4) * me.s, cy = me.y - me.jump - down, cos = Math.cos(rot), sin = Math.sin(rot);
        ground.marks.push({ x: me.x + along * cos - down * sin, y: cy + along * sin + down * cos, rot, s: me.s, at: now });
      });
      p.eyes = looks;
      if (dist > LONG) {
        await run(0, 0.5);
        // It looks down, and feels for it with its other claw. Nothing. It looks at you.
        const here = everyFrame(g, () => at(0.5));
        p.legs = 'stand';
        await wait(200 * PACE, here);
        p.eyes = 'down';
        await animate(620 * PACE, here, t => { p[other] = lerp(REST, 0.7, Math.min(1, 4 * t, 4 - 4 * t)) + (t > 0.3 && t < 0.7 ? 0.25 * Math.sin(t * 60) : 0); });
        p[other] = 'side';
        p.eyes = 'center';
        await wait(400 * PACE, here);
        p.eyes = looks;
        await run(0.5, 1);
      } else await run(0, 1);
      p.legs = 'stand';
      const there = onSpot(g, spot);
      await wait(120 * PACE, there);
      await clicks(rot, 0, there);
      p.eyes = 'center';
      await animate(180 * PACE, there, t => { p[claw] = lerp(OUT, REST, t); });
    } finally {
      props.delete(ground);
      if (isCurrent(g)) Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    }
  },
};
