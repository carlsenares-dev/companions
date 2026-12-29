// Something in one pocket. Drink on the way in, eat on the way out.
import { clockNow } from '../clock.js';
import { animate, clamp, easeOut, env, lerp } from '../core.js';
import { handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { DRINKS, drawBottle, drawPear } from './playerbaseparts.js';
import { speedTrail } from './playerdrink.js';
import { veilOf } from './playerunseen.js';
import { gust, press } from './playersewing.js';

const KIND = { speed: 'quick', leap: 'high', unseen: 'unseen' };
const GOLD = ['#FFCB3D', '#FFF3B0', '#EE9F1E'];

export function makeDrinks(F, kit) {
  const { feet, pair, tell, bedAt, sword } = F;
  const pursues = q => ['leap', 'unseen'].includes(q.has.food) && F.stands(q.foe) && q.state === 'up' && sword.up(q.foe);
  kit.rush = () => kit.live ? null : pair.find(q => pursues(q) && (kit.due(q.has.food) || F.since() > 8400));
  const wants = q => !!q.foe.sipping && !q.foe.sipping.safe;
  function likes(q, k) {
    const name = q.has.food;
    if (!name || kit.live || kit.rider || k.now < q.sipAt || q.b.air) return 0;
    const asked = kit.due(name), room = !k.there || k.walled || k.far > 4 || k.higher < -1;
    if (name === 'fruit') {
      if (k.hits !== 1) return 0;
      if (asked) return Infinity;
      return timeToEat(k) ? 100 : 0;
    }
    if (!k.theirBed || k.guards || k.goal < 3.2 || !room && !asked) return 0;
    if (name === 'speed' && k.there) return 0;
    return k.raids || !k.there ? asked ? Infinity : 320 : 0;
  }

  // A stagger alone doesn't buy a second. Need a run across the lane,
  // a climb, a wall to cut through, or the other one still on its way back.
  const timeToEat = k => !k.there || k.walled || k.far > 6.5 || k.far > 4 && (k.higher < -1 || k.stunned);
  function shelters(q, k) {
    return q.has.food === 'fruit' && k.hits === 1 && !kit.due('fruit') && !kit.live && !kit.rider && !q.b.air
      && !(k.now < q.sipAt) && !timeToEat(k) && k.far > 3.4 && F.ground.feet(q.me) < 1 && !k.o.cutting ? 60 : 0;
  }
  async function hides(g, q) {
    const wall = kit.live = { kind: 'in hand', by: q };
    q.sipAt = clockNow() + 800;
    try { await F.raid.screens(g, q); }
    finally { if (kit.live === wall) kit.live = null; }
    if (F.raid.wallTo(q) && F.counts() && !F.decided() && q.f.hp === 1) await uses(g, q);
  }

  // Two bites, or three swallows. The cork goes first, then the neck of
  // the bottle stays at the mouth as the bottom tips up.
  async function uses(g, q) {
    const { me, b, foe: o, s } = q, name = q.has.food, fruit = name === 'fruit', kind = KIND[name];
    const colors = fruit ? GOLD : DRINKS[kind].colors, dir = Math.sign(o.me.x - me.x) || q.dir;
    const it = kit.live = q.sipping = { kind: name, by: q, safe: kit.due(name) };
    let up = 0, full = 1, angle = 0, bites = 0, finished = false;
    const draw = (x, y, u, a) => fruit ? drawPear(x, y, u, { angle: a, size: 1 - bites * 0.19 }) : drawBottle(me, x, y, u, kind, { angle: a, full, open: up > 0.6 });
    feet.face(me, o.me);
    if (it.safe) kit.stars(q);
    if (o.f.act && sword.up(o) && !feet.falls(o) && !o.cutting && !o.raiding) o.f.act.cut = true;
    tell(fruit ? 'bites' : 'drinks', q, { name });
    try {
      feet.grabs(q, { name, draws(who, hand, a, u) {
        const x = me.x + dir * (4 + (fruit ? 2 : 3.5 * Math.sin(angle))) * s;
        const y = me.y - me.jump - (10.5 + (fruit ? 0 : -3.5 * Math.cos(angle))) * s;
        draw(lerp(hand.x + dir * 2.8 * s, x, up), lerp(hand.y - 2 * s, y, up), 0.84 * u, -dir * angle);
      } });
      await animate(fruit ? 1000 : name === 'speed' ? 880 : 930, g, t => {
        const lift = easeOut(clamp((t - 0.14) / 0.23, 0, 1)), gulp = Math.sin(Math.PI * 3 * clamp((t - 0.36) / 0.64, 0, 1)) ** 2;
        up = lift * (fruit ? 0.68 + 0.32 * gulp : 1);
        angle = lift * (fruit ? 0.4 : 1.65 + 0.42 * gulp);
        full = 1 - clamp((t - 0.36) / 0.64, 0, 1);
        // Push off during the last swallow. From the far end of the lane
        // there is only half a second left to beat the returning light.
        b.go = name === 'speed' ? -o.dir * (t < 0.3 ? -18 : 82 * clamp((t - 0.60) / 0.17, 0, 1))
          : dir * (t < 0.42 ? -24 : t > 0.78 && !fruit ? 32 : 0);
        b.lean = dir * (0.13 - lift * (fruit ? 0.08 : 0.24) - 0.09 * gulp);
        press(me, Math.round(2 * (1 - lift) + gulp));
        me.pose.eyes = gulp > 0.5 ? 'closed' : 'wide';
        feet.aims(q, 0.6 + 1.35 * up, -angle);
        if (fruit && t > 0.45 + 0.27 * bites && bites < 2) {
          bites++;
          for (let i = 0; i < 9; i++) fx.emit({ kind: 'square', x: me.x + dir * 5 * s, y: me.y - 10 * s,
            vx: dir * (i * 3 - 6) * s, vy: -(i % 4) * 5 * s, g: 100 * s, color: GOLD[i % 3], life: 470, size: 1.45, shrink: true, fade: 1 });
        }
      });
      if (kit.live !== it || !F.counts() || q.state !== 'up' || F.decided()) return;
      finished = true;
      kit.cool(q);
      q.sipping = q.has.food = null;
      fx.burst(me.x, me.y - 8 * s, s, colors, 12, 14, 0, 380);
      feet.grabs(q, null);
      if (fruit) {
        q.f.hp = Math.min(F.RULES.hits, q.f.hp + 1);
        tell('ate', q, { hits: q.f.hp });
        kit.done(name);
        feet.jumps(q, { blocks: 0.45, vx: -dir * 40 });
      } else {
        tell('drank', q, { name });
        await goes(g, it, colors);
      }
    } finally {
      if (!finished && kit.live === it && F.D.live()) {
        const hand = handPoint(me, 'R'), born = clockNow();
        tell('dropped', q, { name });
        kit.shows('spilt', hand.x, hand.y, (now, p) => {
          const t = (now - born) / 460;
          if (t >= 1) return false;
          draw(p.x + dir * t * 9 * s, p.y + (18 * t * t - 10 * t) * s, s * (1 - t * t), dir * t * 6);
          return true;
        });
      }
      q.has.food = kit.due(name) ? name : null;
      q.sipAt = clockNow() + 400;
      q.sipping = null;
      if (kit.star === q) kit.star = null;
      if (kit.live === it) kit.live = null;
      clear(q);
      feet.grabs(q, 'sword');
      b.lean = b.go = 0;
      press(me, 0);
      me.pose.eyes = 'center';
    }
  }

  function clear(q) {
    if (q.trail) { q.trail = null; q.b.quick = q.fire ? 1.25 : 1; }
    if (q.print) { q.print = null; q.me.veil = null; q.held.shown = true; }
  }
  async function goes(g, it, colors) {
    const { by: q, kind } = it, { me, foe: o, b, s } = q, d = o.dir;
    const goal = () => bedAt(o) + d * (F.half + 7) * o.s;
    if (kind === 'leap') {
      b.go = 0;
      await animate(125, g, t => { press(me, Math.round(3 * t)); b.lean = -d * 0.2 * t; feet.aims(q, -t, 0); });
      press(me, 0);
      if (!kit.flings(q, bedAt(o) + d * 4.5 * o.s, 12)) return;
      gust(me, me.x, me.y, 0.7);
      if (!await kit.rides(g, q, undefined, colors) || !kit.isOn(q)) return;
      if (F.war?.by === q) F.war.c = d > 0 ? 1 : 0;
    } else {
      press(me, 0);
      b.lean = 0;
      if (kind === 'speed') {
        q.trail = speedTrail(me, colors);
        b.quick = 1.95;
        feet.grabs(q, 'sword');
      } else {
        me.veil = veilOf(me, colors);
        q.held.shown = false;
        print(q);
        if (sword.up(o) && !feet.falls(o) && o.f.act) o.f.act.cut = true;
      }
      await feet.runs(g, q, goal, { ms: 1350, climbs: false, until: () => !!q.print && (me.x - o.me.x) * d < 23 * s });
      if (q.print && (me.x - o.me.x) * d > 0) {
        b.go = -d * 82;
        feet.jumps(q, { blocks: 2.8, vx: b.go });
        await feet.lands(g, q);
      }
      if (q.print) await feet.runs(g, q, goal, { ms: 750, climbs: false });
    }
    kit.done(kind);
    tell('arrived', q, { name: kind });
    // The first tool comes out as the feet touch down.
    if (F.war?.by === q && F.stands(o)) {
      if (kind !== 'leap') F.war.c = null;
      clear(q);
      if (kit.star === q) kit.star = null;
      kit.live = null;
      await F.raid.raids(g, q);
    }
  }

  function print(q) {
    const { me, s } = q, born = clockNow();
    const p = q.print = kit.shows('print', me.x, me.y, (now, at) => {
      const t = (now - born) / 700, { ctx } = env;
      if (t >= 1) return false;
      ctx.save();
      ctx.globalAlpha *= 1 - t * t;
      for (const side of [-1, 1]) {
        ctx.fillStyle = side < 0 ? '#7463DB' : '#A493FF';
        ctx.fillRect(at.x + side * 2 * s, at.y - (side + 2) * s / 2, 2.5 * s, 1.4 * s);
      }
      ctx.restore();
      return true;
    });
    p.born = born;
  }
  async function searches(g, q) {
    const { me, foe } = q, p = foe.print;
    me.pose.eyes = 'down';
    try {
      await feet.runs(g, q, () => p.x, { near: 10, ms: 450, until: () => !foe.print });
      if (!foe.print || Math.abs(me.x - p.x) > 16 * env.S) return;
      const way = Math.sign(p.x - me.x) || q.dir;
      feet.face(me, p);
      q.b.go = way * 22;
      tell('at prints', q);
      await sword.stroke(g, q, 'down', { way: () => way });
    } finally { q.b.go = 0; me.pose.eyes = 'center'; }
  }
  return {
    wants,
    rows: [
      ['cuts at the prints', q => q.foe.print ? Infinity : 0, searches],
      ['takes a mouthful', likes, uses],
      // Right at the foot of the cover there is no run to make.
      // Spring back from the knock-out to take the bottle out.
      ['makes room for the run', (q, k) => kit.due('speed') && q.has.food === 'speed' && !k.there && k.raids && k.goal < 3.2 && !kit.live ? Infinity : 0,
        (g, q) => feet.runs(g, q, () => bedAt(q.foe) + q.foe.dir * 54 * q.s, { back: true, ms: 340 })],
      ['puts up wool to eat', shelters, hides],
    ],
    frame(now) {
      for (const q of pair) {
        if (q.state !== 'up') clear(q);
        q.trail?.();
        if (q.print && !q.b.air && now - q.print.born >= 90) print(q);
      }
    },
    calm() { for (const q of pair) clear(q); },
  };
}
