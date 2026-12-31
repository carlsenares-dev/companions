// Its cuckoo is late (Ticki). Two little doors in its front fly open, out comes a spring, boing, and there's nobody on
// it. It looks at the spring, at you, at the sky; it tries that again. Then the cuckoo comes flying in from outside, all
// out of breath, with its little bag. The bag goes in first, then the cuckoo, head over tail, and it takes some
// squeezing. And now, properly: out on the spring, feathers in order, "Cuckoo!". The doors shut, on its tail.

import { env, wait, animate, lerp, clamp, clockNow, isCurrent, easeOut, easeInOut, rand } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { blit, mirror } from '../pixels.js';
import { bubbleOf, saying } from '../speech.js';
import * as fx from '../particles.js';
import { art } from './folderparts.js';
import { roomBeside } from './roombeside.js';
import { dial, setHands, realTime } from './clockhands.js';

const AGAIN = 8 * 60000;                               // on its own, once in a while
const CALLS = saying('Cuckoo!');
const FEATHER = '#4E86C6', DARK = '#2F5F9C', WOOD = '#8A5A35';
const TONES = { B: FEATHER, D: DARK, Y: '#F7E3B5', K: '#22252E', W: '#FFFFFF', O: '#F59B23', F: '#C9741A', S: WOOD, s: '#6B4326', H: '#3A2A1C' };
// The cuckoo looking right, from the middle under its feet: its wings up and down, sitting, and calling.
const HEAD = ['...BBB..', '..BBBKB.', '..BBBBOO'], CALL = ['...BBB.O', '..BBBKO.', '..BBBBOO'];
export const birds = {
  up: art(['.DD.....', '..DDBB..', '..DBBKB.', '..BBBBOO', 'DBBYYY..', 'D.BYY...'], TONES, 4),
  down: art([...HEAD, 'DBDDYY..', 'DDDYY...', '.DD.....'], TONES, 4),
  sit: art([...HEAD, '.BDDYY..', 'DBBDYY..', 'D..F.F..'], TONES, 4),
  call: art([...CALL, '.BDDYY..', 'DBBDYY..', 'D..F.F..'], TONES, 4),
  messy: art(['..B.B.B.', '..BBBKB.', '.BBBBBOO', 'B.DDYY.B', 'DBBDYY..', 'D..F.F..'], TONES, 4),
};
const REAR = art(['.D.D.', '..D..', '.BBB.', 'BBBBB', '.F.F.'], TONES), BAG = art(['.H.', 'SSS', 'sSs'], TONES);
const LEFT = new Map([...Object.values(birds), REAR, BAG].map(px => [px, mirror(px)]));      // (each of them the other way round)

// ---------- the doors, round the middle of its face ([6, 9]) ----------
const cells = (c0, c1, r0, r1, tag) => Array.from({ length: (c1 - c0 + 1) * (r1 - r0 + 1) }, (_, i) => [c0 + (i % (c1 - c0 + 1)), r0 + Math.floor(i / (c1 - c0 + 1)), tag]);
const HOLE = '#2B2430', ROOF = '#6B4326', LEAF = '#B0743F', EDGE = '#8A5A35';
const FRAME = [...cells(-1, 1, -3, -3, ROOF), ...cells(-3, 3, -2, -2, ROOF), ...cells(-3, 3, 3, 3, ROOF)];
export const DOORS = [
  [...FRAME, ...cells(-3, 3, -1, 2, EDGE), ...cells(-2, 2, -1, 2, LEAF), ...cells(0, 0, -1, 2, HOLE)],                       // shut
  [...FRAME, ...cells(-3, 3, -1, 2, EDGE), ...cells(-2, 2, -1, 2, LEAF), ...cells(-1, 1, -1, 2, HOLE)],                      // half open
  [...FRAME, ...cells(-3, 3, -1, 2, LEAF), ...cells(-2, 2, -1, 2, HOLE)],                                                    // open
];

export default {
  label: 'Late cuckoo',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (me.idle && clockNow() - (me.cuckooAt ?? -Infinity) < AGAIN) return;
    standHere(me);
    if (!me.anchor) return;
    me.cuckooAt = clockNow();
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), q0 = base.geom(), room = roomBeside(me, 11, { gap: 0 });
    const side = room?.side ?? (me.x < (q0.x1 + q0.x2) / 2 ? 1 : -1), far = room ? 10 : 6;
    // doors: 0 shut, 1 half open, 2 open (null: none). spring: how far out it is. bird, bag: { px, x, y (from the
    // middle of its face, in its pixels), alpha }.
    const it = { doors: null, spring: 0, bounce: 0, plate: true, bird: null, bag: null, tail: null };
    const middle = () => { const q = pointOf(me, [6, 9]); return { x: q.x - s / 2, y: q.y - s / 2 }; };
    const tip = () => ({ x: side * it.spring, y: 1 + it.bounce });
    const cuckoo = { kind: 'cuckoo', owner: me, drawFront(now) {
      if (me.alpha <= 0) return;
      const m = middle(), ctx = env.ctx, one = q => {
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * (q.alpha ?? 1);
        const right = side * (q.dir ?? 1) > 0;
        blit(right ? q.px : LEFT.get(q.px), m.x + (q.x + (right ? 0 : 1)) * s, m.y + q.y * s, s, now, null);
        ctx.globalAlpha = a;
      };
      if (it.doors !== null) blit(DOORS[it.doors], m.x, m.y, s, now, me.look, me.tint);
      if (it.spring > 0.5) {
        const px = [], L = Math.round(it.spring);
        for (let c = 0; c < L; c++) px.push([side * c, [-1, 0, 1, 0][c % 4] + Math.round(it.bounce * (c / L) ** 2), c % 2 ? '#F0C24B' : '#B98A24']);
        blit(px, m.x, m.y, s, now, null);
        blit([[side * L, 0, WOOD], [side * L, 1, WOOD], [side * (L + 1), 1, WOOD], [side * (L - 1), 1, WOOD]], m.x, m.y + Math.round(it.bounce) * s, s, now, null);
      }
      if (it.tail !== null) blit([[0, 1, DARK], [it.tail, 2, DARK], [it.tail, 3, FEATHER], [it.tail + 1, 3, DARK]], m.x, m.y, s, now, null);
      if (it.bag) one(it.bag);
      if (it.bird) one(it.bird);
    } };
    // Its call: the bubble's tail points at the bird's head, not at Ticki's.
    const caller = { alpha: 1, get bbox() {
      const m = middle(), b = it.bird || tip(), x = m.x + (b.x + side + 0.5) * s;
      return { l: x - 3 * s, r: x + 3 * s, t: m.y + (b.y - 6) * s, b: m.y + b.y * s };
    } };
    const call = async ms => {
      const bubble = Object.assign(bubbleOf(caller, CALLS), { owner: me });
      props.add(bubble);
      try {
        await animate(140, g, t => { bubble.alpha = t; });
        await wait(ms, g);
        await animate(160, g, t => { bubble.alpha = 1 - t; });
      } finally { props.delete(bubble); }
    };
    const doors = async (to, ms = 70) => { const from = it.doors ?? 0; for (let k = from; ; k += Math.sign(to - from)) { it.doors = k; if (k === to) break; await wait(ms, g); } };
    // Boing: out to `len`, and it swings up and down for a while.
    const boing = async (len, ms = 700, swing = 2.4) => {
      const from = it.spring;
      await animate(ms, g, t => { it.spring = lerp(from, len, easeOut(Math.min(1, t * 4))); it.bounce = swing * Math.exp(-3.4 * t) * Math.sin(t * 26); });
      it.bounce = 0;
    };
    try {
      props.add(cuckoo);
      it.doors = 0;
      setHands(me, dial(me, 6, 30));                       // (its hands out of the way, behind the doors)
      await wait(130, g);
      await doors(2);
      pulse(me, 'squash');
      p.eyes = 'down';
      await boing(far);
      // Nobody.
      await wait(150, g);
      p.eyes = 'center'; await wait(650, g);
      p.eyes = 'down';
      await animate(130, g, t => { it.spring = far * (1 - t); });
      it.spring = 0;
      await doors(0, 50);
      await wait(300, g);
      await doors(2, 40);
      pulse(me, 'squash');
      await boing(far, 520, 3);
      p.eyes = 'wide';
      await wait(250, g);
      p.armL = p.armR = 'up';
      p.eyes = 'up';
      await wait(620, g);
      p.armL = p.armR = 'side';
      await animate(130, g, t => { it.spring = far * (1 - t); });
      it.spring = 0;
      // There it comes, out of breath.
      const m = middle(), from = { x: (clamp(m.x + side * 52 * s, 6 * s, env.W - 6 * s) - m.x) / s, y: (Math.max(9 * s, m.y - 30 * s) - m.y) / s };
      it.bird = { px: birds.up, x: from.x, y: from.y, dir: -1, alpha: 0 };
      it.bag = { px: BAG, x: 0, y: 0, alpha: 0 };
      const sill = { x: side * 4, y: 3 };
      let drops = 0;
      await animate(1700, g, t => {
        const k = easeOut(t), b = it.bird;
        b.x = lerp(from.x, sill.x, k); b.y = lerp(from.y, sill.y, k * k) + Math.sin(t * 19) * 2.4 * (1 - t);
        b.alpha = it.bag.alpha = clamp(t * 7, 0, 1);
        b.px = Math.floor(clockNow() / 75) % 2 ? birds.up : birds.down;
        it.bag.x = b.x - side; it.bag.y = b.y + 2.5 - 1.5 * k;
        p.eyes = t < 0.75 ? 'up' : side > 0 ? 'right' : 'left';
        if (clockNow() > drops) { drops = clockNow() + 130; fx.emit({ kind: 'square', x: m.x + (b.x + side * 2) * s, y: m.y + (b.y - 5) * s, vx: side * rand(3, 8) * s, vy: -6 * s, g: 30 * s, life: 420, size: 0.6, color: '#8FD0F2' }); }
      });
      p.eyes = 'down';
      Object.assign(it.bird, { px: birds.messy, x: sill.x, y: sill.y });
      Object.assign(it.bag, { x: 0, y: 3 });
      await animate(750, g, t => { it.bird.y = sill.y - (Math.floor(t * 8) % 2 ? 0.5 : 0); });                 // (it pants)
      // The bag first.
      await animate(260, g, t => { it.bag.y = 3 - 4 * 3 * t * (1 - t); it.bag.alpha = t > 0.7 ? 0 : 1; });
      it.bag = null;
      pulse(me, 'squash');
      await wait(180, g);
      await animate(170, g, t => { it.bird.x = lerp(sill.x, 0, t); it.bird.y = sill.y - 4 * 3 * t * (1 - t); });
      // And in, head first.
      it.bird = { px: REAR, x: 0, y: 3 };
      p.eyes = 'wide';
      for (const [dir, rest] of [[1, 110], [-1, 110], [1, 110], [-1, 260], [1, 80], [-1, 80], [1, 80], [-1, 80]]) { it.bird.x = dir * 0.5; it.bird.dir = dir; me.rot = dir * 0.025; await wait(rest, g); }
      me.rot = 0;
      it.bird = null;
      pulse(me, 'stretch');
      const c = middle();
      for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: c.x, y: c.y, vx: rand(-7, 7) * s, vy: -rand(3, 10) * s, g: 16 * s, life: 800, size: 1, color: i % 2 ? FEATHER : '#A9C9EC', wobble: true });
      await doors(0, 60);
      p.eyes = 'center';
      await wait(520, g);
      // Now properly.
      await doors(2, 60);
      it.bird = { px: birds.messy, x: 0, y: 1 };
      const ride = () => { if (it.bird) { const q = tip(); it.bird.x = q.x; it.bird.y = q.y; } };
      p.eyes = side > 0 ? 'right' : 'left';
      await animate(420, g, t => { it.spring = far * easeInOut(t); ride(); });
      await wait(240, g);
      it.bird.px = birds.down; await wait(110, g);
      it.bird.px = birds.sit; await wait(420, g);
      const words = call(1200);
      words.catch(() => {});
      for (let k = 0; k < 2; k++) {
        it.bird.px = birds.call;
        await animate(520, g, t => { it.bounce = 1.6 * Math.sin(t * Math.PI * 2) * (1 - t); ride(); });
        it.bounce = 0; ride();
        it.bird.px = birds.sit;
        await wait(190, g);
      }
      await words;
      p.eyes = 'closed';
      await animate(200, g, t => { it.spring = far * (1 - t); ride(); });
      it.spring = 0; it.bird = null;
      // Shut. On its tail.
      it.tail = 0;
      await doors(0, 40);
      pulse(me, 'squash');
      await wait(380, g);
      p.eyes = 'down';
      for (const d of [-1, 0, -1, 0, -1, 0]) { it.tail = d; await wait(110, g); }
      await wait(200, g);
      it.doors = 1; it.tail = null;
      await wait(120, g);
      it.doors = 0;
      await wait(420, g);
      p.eyes = 'center';
      it.doors = null;
      realTime(me);
      await wait(550, g);
    } finally {
      props.delete(cuckoo);
      realTime(me);
      if (isCurrent(g)) {
        me.rot = 0;
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      }
    }
  },
};
