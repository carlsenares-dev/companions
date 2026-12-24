// The night shift (Heinzel): his way of sleeping while you're away, which isn't one. He goes under his cap,
// z's come up out of it. After a moment it lifts, two eyes look left and right: nobody there. And up he
// comes with his hammer and builds Cologne Cathedral, stone by stone from the ground up, both spires, a
// little faster than the first time (that took 632 years). When it's done and you're still away he lights
// its windows, and then he does sleep, his cap down over his eyes. The moment you're back he's gone. There
// stands a cathedral, as far as he got, and a cap. It stays a while, then it's gone as well.
//
// Where there's no room for a cathedral he sleeps under his cap, and looks out now and then.

import { clockNow } from '../clock.js';
import { env, wait, rand, clamp, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { roomBeside } from './roombeside.js';
import { holdAt } from './weapons.js';
import { goUnder, sunkBy, under, vanish, pickUp, peek, comeUp, HAMMER, UNDER, EYES } from './capgone.js';

// The cathedral from the west: l lit stone, s stone, d stone in shade, k dark openings, w its windows.
const TOWER = ['...l...', '...s...', '...s...', '..lsd..', '..l.d..', '..lsd..', '.l.s.d.', '.lssd..', '.l.s.d.', '.lsssd.', 'l.sss.d', 'llsssdd', 'llkskdd', 'l.ksk.d', 'l.ksk.d', 'l.ksk.d',
  'llsssdd', 'lsksksd', 'lswswsd', 'lswswsd', 'lswswsd', 'lsssssd', 'lswswsd', 'lswswsd', 'lswswsd', 'lsssssd', 'llsssdd', 'lskkksd', 'lskkksd', 'lskkksd', 'lskkksd'];
const MIDDLE = [...Array(12).fill('.....'), '..l..', '..s..', '.lsd.', '.lsd.', 'lsssd', 'lswsd', 'swwws', 'swwws', 'swwws', 'sswss', 'lsssd', '.lsd.', 'lsssd', 'lssds', 'sskss', 'skkks', 'skkks', 'skkks', 'skkks'];
const COLORS = { l: '#C3C7D2', s: '#9AA0B1', d: '#727A8E', k: '#3D4356', w: '#5A6785' };
const ROWS = TOWER.length, WIDE = 19;
const STONES = sprite(TOWER.map((row, r) => row + MIDDLE[r] + row).join('\n'), COLORS, -9, -ROWS);
const LIT = new Set(STONES.filter(q => q[2] === COLORS.w).map(q => q.join()));
const GLOW = ['#FFD873', '#F9B94A'];
const ORDER = [...STONES].sort((a, b) => b[1] - a[1] || a[0] - b[0]);          // laid from the ground up, left to right

const DOZE = 3600, LOOK = 1700, UP = 5900;             // ms: z's under his cap, the look out from under it, and when he sets to work
const BLOW = 430;                                      // ms a blow of his hammer
const BUILT = 46000;                                   // ms the whole of it takes him
const PROUD = 9000;                                    // ms he looks at it before he sleeps
const RAISED = [Math.PI * 0.42, Math.PI * 0.3], STRUCK = [Math.PI * 0.42, Math.PI * 0.7];
const SPARKS = ['#FFF6C8', '#FFD23F', '#FFFFFF'];
const nights = new WeakMap();                          // companion -> { t0, side, dom, blow, looked, z }

// It, beside him: `laid` 0..1 how much of it stands, `lit` 0..1 its windows, `alpha`.
function cathedral(me, side) {
  const dom = { kind: 'cathedral', redraw: () => me.sleeping && dom.lit === 1 && 'calm', owner: me, side, laid: 0, lit: 0, alpha: 1, x: () => me.x + side * (me.shapes.normal.bw / 2 + 5 + WIDE / 2) * me.s, draw(now) {
    const n = Math.floor(dom.laid * ORDER.length), ctx = env.ctx, s = me.s, X = Math.round(dom.x()), Y = Math.round(me.y), a = ctx.globalAlpha;
    ctx.globalAlpha = a * dom.alpha;
    for (let i = 0; i < n; i++) {
      const q = ORDER[i], on = dom.lit > 0 && LIT.has(q.join()) && ((q[0] * 7 + q[1] * 3 + 200) % 10) / 10 < dom.lit;
      ctx.fillStyle = on ? GLOW[Math.floor(now / 700 + q[0]) % 5 ? 0 : 1] : q[2];
      ctx.fillRect(X + q[0] * s, Y + q[1] * s, s, s);
    }
    ctx.globalAlpha = a;
  } };
  props.add(dom);
  return dom;
}

// The next moment of his night. It's asked every frame while he sleeps, so everything follows from the time.
function work(me, night, now) {
  const p = me.pose, s = me.s, t = now - night.t0, dom = night.dom, at = t - UP, dir = night.side;
  if (t < DOZE) { night.z = true; return; }
  if (t < DOZE + LOOK) {                               // the cap lifts, and he looks out
    night.z = false;
    sunkBy(me, Math.round(lerp(UNDER, EYES, clamp((t - DOZE) / 160, 0, 1))));
    p.eyes = t < DOZE + 300 ? 'center' : t < DOZE + 900 ? 'left' : 'right';
    return;
  }
  if (!dom) {                                          // no room to build: down again, and out again later
    p.eyes = 'closed'; sunkBy(me, UNDER); night.z = true;
    if (t > DOZE + LOOK + 9000) night.t0 = now - DOZE + 1500;
    return;
  }
  if (t < UP) { sunkBy(me, Math.round(lerp(EYES, 0, clamp((t - DOZE - LOOK) / 200, 0, 1)))); p.eyes = 'center'; return; }
  me.sink = 0;
  if (at < BUILT) {
    // Blow after blow; every so often he looks round.
    const blow = Math.floor(at / BLOW), u = (at % BLOW) / BLOW, round = Math.floor(at / 7000), looking = at % 7000 > 6100;
    p.grip = 'hammer';
    if (looking) {
      if (night.looked !== round) { night.looked = round; turn(me, -dir); }
      p.eyes = 'wide'; holdAt(me, ...RAISED);
      return;
    }
    if (me.face !== dir || me.view !== 'side') turn(me, dir);
    p.eyes = 'center';
    const k = u < 0.25 ? (u / 0.25) ** 2 : 1 - (u - 0.25) / 0.75;
    holdAt(me, lerp(RAISED[0], STRUCK[0], k), lerp(RAISED[1], STRUCK[1], k));
    if (u >= 0.25 && night.blow !== blow) {
      night.blow = blow;
      dom.laid = clamp((at + BLOW) / BUILT, 0, 1);
      const q = ORDER[Math.max(0, Math.floor(dom.laid * ORDER.length) - 1)], X = dom.x() + q[0] * s, Y = me.y + q[1] * s;
      fx.burst(X, Y, s, ['#FFFFFF', '#D9DCE4', '#B4B9C6'], 5, 6, 10, 320);
      for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: me.x + dir * 11 * s, y: me.y - 3 * s, vx: rand(-8, 8) * s, vy: -rand(4, 10) * s, g: 45 * s, life: rand(180, 320), size: 0.5, color: SPARKS[i], fade: 1 });
    }
    return;
  }
  dom.laid = 1;
  const after = at - BUILT;
  if (after < PROUD) {                                 // done. The lights go on, and he's proud of it
    if (p.grip) { p.grip = null; p.wrist = 0; p.armR = 'side'; turn(me, 0); fx.star(dom.x() - 6 * s, me.y - (ROWS + 1) * s, 700); fx.star(dom.x() + 6 * s, me.y - (ROWS + 1) * s, 900); }
    dom.lit = clamp(after / 3500, 0, 1);
    p.variant = 'smile'; p.eyes = dir > 0 ? 'right' : 'left';
    p.armR = after > 1200 && after < 2600 ? 'head' : 'side';
    return;
  }
  // And now he does sleep.
  if (!night.asleep) { night.asleep = true; settle(me); }
  p.variant = 'capdown';
  night.z = true;
}

// Sitting on the ground, his legs under him.
function settle(me) {
  Object.assign(me.pose, { legs: 'none', armL: 'side', armR: 'side' });
  me.shape = { ...me.shapes.normal, leg: 0 };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

export default {
  label: 'Works the night shift',
  sleep: {
    async fallAsleep(g) {
      const me = g.me;
      standHere(me);
      setShape(me, 'normal', 'front');
      await wait(260, g);
      me.pose.eyes = 'closed';
      await goUnder(g);
      const room = me.y - (ROWS + 3) * me.s > 0 ? roomBeside(me, WIDE, { gap: 5 }) : null;
      nights.set(me, { t0: clockNow(), side: room?.side ?? 1, dom: room && cathedral(me, room.side), blow: -1, looked: -1, z: true, asleep: false });
    },
    sleeping(me, now) { const night = nights.get(me); if (night) work(me, night, now); },
    zeds(me) {
      const night = nights.get(me);
      return night?.z ? { x: me.x + 3 * me.s, y: me.y - (me.sink ? 8 : 15) * me.s } : false;
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, night = nights.get(me), dom = night?.dom, up = night && !me.sink;
      nights.delete(me);
      try {
        if (up) {
          // Somebody's there!
          const lost = await vanish(g, { tool: p.grip ? HAMMER : null, side: night.side });
          await wait(1500, g);
          await peek(g, [night.side > 0 ? 'right' : 'left', 'center'], 600);
          await pickUp(g, lost);
        } else {
          under(me);
          await wait(300, g);
          await peek(g);
        }
        await comeUp(g);
        if (dom?.laid) {
          // He doesn't know anything about a cathedral.
          p.eyes = 'up';
          await wait(900, g);
          const s = me.s;
          for (let i = 0; i < 26; i++) {
            const q = ORDER[Math.floor(rand(0, Math.max(1, dom.laid * ORDER.length)))];
            fx.emit({ kind: 'square', x: dom.x() + q[0] * s, y: me.y + q[1] * s, vx: rand(-4, 4) * s, vy: -rand(2, 9) * s, life: rand(500, 900), size: rand(0.5, 0.9), color: q[2], fade: 1 });
          }
          props.delete(dom);
          await wait(500, g);
        }
      } finally { if (dom) props.delete(dom); }
      p.eyes = 'center';
    },
    cutShort(me) { nights.delete(me); },
  },
};
