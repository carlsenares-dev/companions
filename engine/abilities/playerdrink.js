// A drink in a duel, for the player skins: a cup sewn of cloth, with a cushion for a lid and a cord for a straw. It takes a sip, and the
// other one tries to use that moment: with a blow on its way it drops the cup, and nothing was drunk. What is in it says its color:
//
//   quick    for a while its steps, its blows and its answers take three quarters of the time, and a thin trail runs behind its feet
//   high     for a while it jumps twice as high, wherever there is room for that, and now and then right over the other one
//   unseen   for a while the other one can't see it (playerunseen.js)
//
// Not an ability itself: playerextras.js says who has one, engine/fights.js when it may.

import { clockNow } from '../clock.js';
import { env, animate, clamp, lerp, putSince, rand, easeOut } from '../core.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import { surfaceBelow } from '../world.js';
import { handPoint, resetPose, setShape } from '../companion.js';
import * as fx from '../particles.js';
import { DUST, LIT, SHADE, comesOut, gust, high, hold, inHand, paint, pointing, press, threadOf, turned } from './playersewing.js';
import { clearOver, overHead } from './playerleap.js';
import { armored, ghostOf, unseen } from './playerunseen.js';

export const DRINKS = ['quick', 'high', 'unseen'];
export const SIP = 600, LASTS = { quick: 6000, high: 8000, unseen: 5000 };        // ms
const PACE = 3 / 4, LEAP = 2, SKY = 46;                                           // (SKY: so much over its head it needs to jump that high, pixels at screen size)
// The color of each, a lighter and a darker one.
const COLORS = { quick: ['#FFA928', '#FFE08A', '#D9790F'], high: ['#4FCB7C', '#C6F6D2', '#2A9854'], unseen: ['#A493FF', '#E4DEFF', '#7463DB'] };
const CLOTH = ['#FFF8EC', '#E8DCC8'];

// ---------- the cup ----------
const WIDTHS = [6, 6, 6, 5, 5, 4];
// Around (x, y), so many screen pixels to one of its own. full: so much is still in it. to: the mouth the straw goes up to (else it only bends
// over a little), and what goes up in it (runs).
function drawCup(me, x, y, angle, u, [color, light, dark], { full = 1, to = null, runs = 0 } = {}) {
  // The straw: a cord, of two colors twisted.
  const cos = Math.cos(angle), sin = Math.sin(angle), at = (h, v) => ({ x: x + (h * cos - v * sin) * u, y: y + (h * sin + v * cos) * u });
  const out = at(0, -3.4), end = to ?? at(-3, -6.6), bend = to ? { x: out.x + (at(0, -6).x - out.x) * 0.6, y: end.y } : at(0, -6), cord = threadOf(me), { ctx } = env;
  let n = 0;
  for (const [p, q] of [[out, bend], [bend, end]]) for (let i = 0, m = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / (0.8 * u))); i < m; i++, n++) {
    ctx.fillStyle = runs && (n - Math.floor(runs)) % 4 === 0 ? color : cord[n >> 1 & 1];
    ctx.fillRect(lerp(p.x, q.x, i / m) - 0.6 * u, lerp(p.y, q.y, i / m) - 0.6 * u, 1.2 * u, 1.2 * u);
  }
  paint(x, y, angle, u, box => {
    // The cup, and what is in it: it shows through a broad window all round.
    WIDTHS.forEach((w, r) => {
      const v = -2.4 + r, glass = r > 0 && r < 5;
      box(-w / 2, v, w, 1.05, CLOTH[0]);
      box(w / 2 - 1.2, v, 1.2, 1.05, CLOTH[1]);
      if (glass && r > 5 - 4.4 * full) { box(-w / 2 + 0.6, v, w - 1.2, 1.05, color); box(w / 2 - 1.7, v, 1.1, 1.05, dark); box(-w / 2 + 0.6, v, 0.8, 1.05, light); }
      if (r === 0 || r === 5) for (let i = 0; i < 2; i++) box(-w / 2 + 0.8 + 2.4 * i, v + 0.35, 1.2, 0.4, dark);
    });
    // The lid: a round cushion with a knot.
    box(-2.8, -4.1, 5.6, 1.1, color); box(-3.5, -3.4, 7, 1.3, color);
    box(-2.7, -3.9, 3.2, 0.6, LIT); box(-3.5, -2.6, 7, 0.5, SHADE);
  });
}
// Out of its hand, by itself: it turns over, falls, spills what is in it (spills), and is gone. It belongs to nobody.
function dropped(me, { x, y }, angle, colors, { vx, vy, spin, spills }) {
  const s = me.s, born = clockNow(), ground = surfaceBelow(x, Math.min(y, me.y - 3 * s))?.g.y ?? me.y, look = { ...me };
  const cup = { kind: 'cup', owner: null, me, x, y, rot: angle, vx: vx * s, vy: vy * s, drawFront(now) {
    const dt = Math.min(0.05, (now - cup.last) / 1000);
    cup.last = now;
    if (!cup.lies) {
      cup.vy += 210 * s * dt; cup.x += cup.vx * dt; cup.y += cup.vy * dt; cup.rot += spin * dt;
      if (cup.vy > 0 && cup.y > ground - 2.5 * s) {
        cup.y = ground - 2.5 * s; cup.vx *= 0.4;
        fx.burst(cup.x, ground, s, spills ? colors : DUST, spills ? 10 : 4, spills ? 11 : 5, 40, 420);
        if (cup.vy > 40 * s) cup.vy *= -0.35; else cup.lies = now;
      }
    }
    const gone = cup.lies ? (now - cup.lies - 350) / 180 : now - born > 4000 ? 1 : 0;
    if (gone >= 1) { fx.star(cup.x, cup.y, 280); props.delete(cup); return; }
    drawCup(look, cup.x, cup.y, cup.rot, s * (gone > 0 ? 1 - gone : 1), colors, { full: spills && !cup.lies ? 0.8 : 0 });
  }, last: born };
  props.add(cup, me);
}

// ---------- the sip ----------
export function drink({ D, me, f, foe, o, tell, late }, kind) {
  const colors = COLORS[kind];
  let state = 'waits', does = null, last = null;                         // (last: what the other one has in its place, for as long as it can't see it)
  // Side-on to the other one, the cup in front of it, a long pull at the straw, and the empty cup goes over its shoulder.
  async function sips(g) {
    const s = me.s, p = me.pose, dir = Math.sign(foe.x - me.x) || 1, held = inHand(g, (hand, angle, u) => drawCup(me, hand.x + dir * 3.2 * u, hand.y + 0.9 * u, angle, u, colors, look));
    const look = { full: 1, to: null, runs: 0 };
    // (Its mouth, wherever it leans.)
    const mouth = () => { const h = dir * (me.shape.bw / 2 + 0.3) * s, v = -high(me) * 0.6, c = Math.cos(me.rot), q = Math.sin(me.rot); return { x: me.x + h * c - v * q, y: me.y - me.jump + h * q + v * c }; };
    const its = kind === 'unseen' ? ghostOf(me) : null;
    let drunk = false, next = 0.3;
    state = 'sips'; last = its;
    if (its) D.f.set(its.ghost, f);
    // (Nobody waits for it to have drunk.)
    D.calm = Math.min(D.calm, clockNow()); o.next = Math.min(o.next, clockNow());
    turned({ me, dir, go() {} });
    me.rotAround = 'feet';
    try {
      comesOut(g, held, 130).catch(() => {});
      await animate(SIP, g, t => {
        const up = easeOut(clamp(t / 0.24, 0, 1)), pull = t > 0.24 && t < 0.9;
        hold(me, held, lerp(0.3, 1.02, up), lerp(0.7, 0.06, up));
        Object.assign(look, { full: 1 - clamp((t - 0.24) / 0.62, 0, 1), to: t > 0.14 ? mouth() : null, runs: pull ? 40 * t : 0 });
        p.eyes = pull ? 'closed' : dir > 0 ? 'right' : 'left';
        me.rot = -dir * 0.07 * up;
        press(me, pull && Math.floor(t * 22) % 2 ? 1 : 0);
        if (t > next) {
          next += 0.13;
          for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: held.x + rand(-3, 3) * s, y: me.y - me.jump - high(me) * 0.7, vx: rand(-5, 5) * s, vy: -rand(8, 18) * s, life: 420, size: rand(0.6, 1.1), color: colors[i], shrink: true, fade: 1 });
        }
      });
      drunk = true;
    } finally {
      // (Cut short: down it falls, and all that was in it is on the ground. Not where somebody has put it since, nor when it is off the screen.)
      const hand = handPoint(me, 'R'), angle = pointing(me, held.tilt);
      props.delete(held);
      if (!D.cancelled && me.alpha >= 0.5 && !putSince(g)) dropped(me, hand, angle, colors, drunk ? { vx: -dir * 26, vy: -62, spin: -dir * 11 } : { vx: dir * 6, vy: -14, spin: dir * 7, spills: true });
      me.rot = 0;
      if (!drunk) { state = 'over'; tell.spilt = true; }
    }
    resetPose(me); setShape(me, 'normal', 'front');
    fx.burst(me.x, me.y - high(me) * 0.55, s, colors, 20, 17, 0, 420);
    state = 'over'; tell.used = true;
    does = DOES[kind]({ D, me, f, foe, o, tell, colors, last: its, until: clockNow() + LASTS[kind] });
  }
  // The other one: over to it, quickly, as long as it has its nose in the cup.
  async function rushes(g) {
    const it = g.me, { step, face } = D.support, S = env.S;
    let last = clockNow();
    it.pose.eyes = 'wide';
    while (state === 'sips' && gap() > 24) {
      await animate(16, g, () => {});
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), way = Math.sign(me.x - it.x) || 1;
      last = now;
      face(it, me);
      if (Math.abs(step(D, it, way * 62 * o.quick * S * dt)) < 0.1) return;
      it.rot = way * 0.12;
    }
    it.rot = 0;
  }
  const gap = () => Math.abs(foe.x - me.x) / env.S - (foe.shape.bw * foe.s + me.shape.bw * me.s) / 2 / env.S;
  const near = () => !!foe.anchor && !!me.anchor && baseOf(foe.anchor).id === baseOf(me.anchor).id;
  return {
    frame(now) { does?.frame(now); if (does?.over) does = null; },
    turn() {
      if (does) return does.turn?.() ?? null;
      if (state !== 'waits' || !D.support || D.ultra || D.favor?.lastHit || f.answer || o.attack || o.heldBy || !me.anchor || foe.alpha < 0.5) return null;
      if (late && f.hp >= o.hp) return null;
      if (kind === 'unseen' && armored(me)) { state = 'over'; return null; }
      return ['drinks', sips];
    },
    asks() {
      if (does) return does.asks?.() ?? null;
      return state === 'sips' && !o.answer && foe.anchor && D.support && near() && gap() > 26 ? ['goes for it', rushes] : null;
    },
    ghost: () => (does ? does.ghost?.() : state === 'sips' ? last?.ghost : undefined),
    undo(attack) {
      does?.ends(); does = last = null;
      if (!attack) state = 'over';
      else if (f.act) f.act.tempo = 1;                                  // (a big attack goes at its own pace)
    },
  };
}

// ---------- what it does ----------
// Each is there for so long: frame(now), ends(), over once it has ended, and for some turn() and asks() as for any extra.
const DOES = { quick, high: leaps, unseen };

// A third quicker. (What it is in the middle of goes on as it began: a move asks for its pace once. And somebody whose blow is on its way
// counts on the quicker answer, so that long it stays.)
export function speedTrail(me, colors) {
  let last = { x: me.x, y: me.y - me.jump }, n = 0;
  return () => {
    const s = me.s, x = me.x, y = me.y - me.jump, dx = x - last.x, far = Math.abs(dx);
    if (me.alpha >= 0.5 && far > 0.12 * s && far < 12 * s) for (let k = 0, m = Math.ceil(far / (0.8 * s)); k < m; k++) {
      const t = k / m, low = 0.6 + 1.5 * (n++ % 2);
      fx.emit({ kind: 'square', x: lerp(last.x, x, t) - Math.sign(dx) * 2.5 * s, y: lerp(last.y, y, t) - low * s, life: 460, size: 0.75, color: colors[n % 3 ? 0 : 1], shrink: true, fade: 0.9 });
    }
    last = { x, y };
  };
}

function quick({ me, f, o, colors, until }) {
  const trail = speedTrail(me, colors);
  f.pace = PACE; f.quick /= PACE;
  const it = { over: false,
    frame(now) {
      if (now > until && !o.attack) return it.ends();
      trail();
    },
    ends() { if (it.over) return; it.over = true; f.pace = 1; f.quick *= PACE; } };
  return it;
}

// Twice as high. Now and then it goes right over the other one, turning over up there, and is behind it.
function leaps({ D, me, f, foe, o, colors, until }) {
  const { kit } = f, { moves } = kit;
  let next = clockNow() + 200, was = 0;
  // (What comes down from up there is what it feels like now.)
  kit.moves = moves.map(m => (m.id === 'mace' ? { ...m, duel: 3 * m.duel } : m));
  const other = () => D.sees(me) ?? foe, room = (a, way) => D.support.roomToward(a, way, D);
  async function over(g) {
    if (!await overHead(g, other(), { turns: 2 })) return;
    D.support.face(me, other());
    f.next = Math.min(f.next, clockNow() + 80);
  }
  const it = { over: false,
    frame(now) {
      if (now > until) return it.ends();
      const s = me.s;
      me.leap = (me.y - high(me)) / env.S > SKY ? LEAP : 1;
      // (Off the ground: a ring of air under its feet, and a trail up.)
      if (me.jump > 2 * s && was <= 2 * s) gust(me, me.x, me.y, 0.7);
      if (me.jump > 3 * s && me.jump !== was && me.alpha >= 0.5) for (const side of [-1, 1]) fx.emit({ kind: 'square', x: me.x + side * rand(1, 3) * s, y: me.y - me.jump, vy: 5 * s, life: 340, size: 0.9, color: colors[side > 0 ? 0 : 1], shrink: true, fade: 0.9 });
      was = me.jump;
    },
    turn() {
      const now = clockNow(), a = other();
      if (now < next || me.leap !== LEAP || f.answer || o.attack || o.hurt || o.heldBy || D.ultra || a.alpha < 0.5 || Math.abs(a.x - me.x) > 60 * env.S || !clearOver(me, a, room)) return null;
      next = now + 2400;
      return ['leaps over it', over];
    },
    ends() { if (it.over) return; it.over = true; delete me.leap; kit.moves = moves; } };
  return it;
}
