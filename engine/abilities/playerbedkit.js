// What the two of a duel with beds have with them besides the sword and their blocks (playerbedfight.js): dynamite (playerbeddynamite.js) and fire balls
// (playerbedfire.js). Here: who has how much of what, that only one of these things is about at a time (kit.live), and what they have in common: how
// something of theirs is drawn, a blow that comes from a thing, and the big arc of somebody that one of them flings up. Not an ability itself.
//
// Each of them is a part, made by (F, kit): { rows, frame(now, dt), wars(W), calm() }. rows: for the table of moves (playerbedmoves.js). frame: in every frame, when
// everybody is where they are in it. wars: somebody has just set out for a bed. calm: all is decided. Whoever adds one adds it to PARTS, and to what
// each of the two has (q.has).

import { clockNow } from '../clock.js';
import { env, rand, tick, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { makeDynamite } from './playerbeddynamite.js';
import { makeShots } from './playerbedshots.js';
import { makeEdge } from './playerbededge.js';
import { makeDrinks } from './playerbeddrink.js';
import { makeFire } from './playerbedfire.js';
import { FIRE, drawBlast } from './playerbaseparts.js';
import { FALLS } from './playerbedfeet.js';
import { BLOCK } from './playercover.js';
import { pound, press } from './playersewing.js';

const FOOD = ['speed', 'leap', 'unseen', 'fruit'];
const PARTS = [makeDynamite, makeFire, makeDrinks, makeShots, makeEdge];
const SMOKE = ['#6E6470', '#A79FA8', '#D8D2D6'], BURSTS = 480;     // ms that something bursts

export function makeKit(F) {
  const { D, base, ground, feet, pair, stands, sword, tell, drawn, kinds, RULES } = F, { standIn } = D.support, asks = RULES.brings && [...RULES.brings], mine = new Set();
  const asked = what => !!asks?.includes(what), shown = new Set(), due = what => asked(what) && !shown.has(what);

  // ---------- who has what ----------
  // From the duel's own numbers, or what somebody wants to see: then that, for certain, and nothing else.
  for (const q of pair) Object.assign(q, { has: { dynamite: 0, fireball: 0 }, fire: null, answers: null, swats: null, leapAt: 0, putAt: 0 });
  const [both, only, balls] = RULES.has, at = drawn(31), some = { dynamite: asks ? asked('dynamite') || asked('blastjump') : at < both + only, fireball: asks ? asked('fireball') || asked('jump') : at < both || at >= both + only && at < both + only + balls };
  if (some.dynamite) {
    // (At a cover with glass round it it is of no use: whoever is to go for that one doesn't take any along.
    // Unless somebody wants to see just that, and there is no other.)
    const able = pair.filter((q, i) => kinds[1 - i] !== 'glass'), can = able.length || !asks ? able : pair, first = can[Math.floor(drawn(32) * can.length)], more = drawn(33);
    if (first) first.has.dynamite = 1;
    if ((asks || more < 0.5) && can.length > 1) first.foe.has.dynamite = 1; else if (first && more > 0.6) first.has.dynamite = 2;
  }
  if (some.fireball) for (let k = 0, i = Math.floor(drawn(35) * 2), n = asks ? 2 * (asked('fireball') + asked('jump')) : 1 + Math.floor(3 * drawn(34)); k < n; k++) pair[(i + k) % 2].has.fireball++;

  // One pocket each for something to eat or drink. Deal from opposite ends of
  // the same draw so a pair with both explosives gets at least one other thing.
  const roll = drawn(37), short = !some.fireball || !some.dynamite;
  const eats = RULES.supplies > 0 && (short || roll < RULES.supplies), shoots = RULES.shots > 0 && (short || roll >= 1 - RULES.shots);
  const first = drawn(38) < 0.5 ? pair[0] : pair[1], i = Math.floor(drawn(39) * FOOD.length);
  const food = asks ? FOOD.filter(asked) : eats ? [FOOD[i]] : [];
  if (!asks && eats && (drawn(28) < 0.22 || !some.fireball && !some.dynamite)) food.push(FOOD[(i + 1 + Math.floor(3 * drawn(29))) % FOOD.length]);
  const shots = asks ? ['bow', 'rod'].filter(asked) : shoots ? [drawn(26) < 0.5 ? 'bow' : 'rod'] : [];
  for (const [j, q] of [first, first.foe].entries()) {
    q.has.food = food[j] ?? null;
    q.has.bow = shots[1 - j] === 'bow' ? 2 + Number(drawn(27) < 0.5) : 0;
    q.has.rod = Number(shots[1 - j] === 'rod');
    if (q.has.bow === 3 && !asks) { q.reserve = true; q.has.bow--; }
  }

  const wanted = q => q.has.dynamite > 0 && (due('dynamite') || due('blastjump')) || q.has.fireball > 0 && (due('jump') || due('fireball') && F.early());
  const kit = {
    // The one thing that is about: { kind, by ... }, null: none.
    live: null,
    // Whether one of them is to jump with a fire ball, and whether it has.
    jump: some.fireball && (asks ? asked('jump') : drawn(36) < RULES.leaps), leapt: false,
    // Who is on its way up there: the other one looks after it.
    rider: null,
    // The light chooses a side of the roof before the fuse is out.
    // Leave the near side free from the run-up through the flight.
    blastRider: null,
    // Who is about to do what somebody has asked to see: the other one keeps off until that's done.
    star: null,
    stars(q) { const { f, cutting } = q.foe; kit.star = q; if (f.act && sword.up(q.foe) && !cutting && !feet.falls(q.foe)) f.act.cut = true; },
    // Whether a cord burns at that one's cover: no time to do anything there.
    hot: q => kit.live?.kind === 'dynamite' && kit.live.on === q,
    // What somebody wants to see: that is all there is of these things then (only), and until it has been seen (due, shows) it goes before everything else, again when it
    // didn't work.
    asked, due, only: !!asks, done: what => { shown.add(what); },
    // Take the first open lane for a requested raid. With somebody
    // already on the way home, leave the lane to the one still up.
    opening() {
      if (!asks?.length || kit.live || kit.rider || pair.some(q => q.state !== 'up')) return;
      const can = pair.filter(q => wanted(q) && stands(q.foe) && !feet.falls(q));
      return can.length === 2 ? can[drawn(32) < 0.5 ? 0 : 1] : can[0];
    },
    prepares(q) {
      return (due('speed') && q.has.food === 'speed' || due('fruit') && q.foe.has.food === 'fruit' && q.foe.f.hp > 1)
        && !kit.live && !kit.rider && !q.foe.sipping;
    },
    // The carrier gets first refusal while there is still time to try again.
    eager(q) { return F.since() > F.RULES.last / 2 ? 0 : wanted(q) ? 1000 : wanted(q.foe) ? -1000 : 0; },
    // Whether it wants to be at the other one now more than anything else, for something to do with one of these.
    wants: q => parts.some(part => part.wants?.(q)),

    // ---------- what there is to see of it ----------
    // Something that stays where it is on what they stand on, wherever that goes: its place on the screen is (it.x, it.y), and it.dx and it.up say how far from its beginning and how
    // high over it that is (screen pixels). draw(now, it), until that says false.
    shows(kind, x, y, draw) {
      const o = base.geom(), it = { kind, owner: null, me: pair[0].me, ledge: base, dx: x - (o?.x1 ?? 0), up: (o?.y ?? y) - y, x, y, drawFront(now) {
        const q = base.geom();
        if (!q) { kit.drops(it); return; }
        Object.assign(it, { x: q.x1 + it.dx, y: q.y - it.up });
        if (draw(now, it) === false) kit.drops(it);
      } };
      mine.add(it); props.add(it);
      return it;
    },
    drops(it) { mine.delete(it); props.delete(it); },
    // It bursts there. big: how far that goes, its pixels.
    bursts(x, y, s, big) {
      const born = clockNow(), seed = Math.floor(rand(1, 90));
      kit.shows('blast', x, y, (now, it) => { const t = (now - born) / BURSTS; if (t >= 1) return false; drawBlast(it.x, it.y, s, { t, big, seed }); return true; });
      for (let i = 0; i < big; i++) { const a = -rand(0.05, 0.95) * Math.PI, v = rand(0.6, 2) * big * s; fx.emit({ kind: 'square', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 60 * s, life: rand(380, 760), size: rand(0.8, 1.5), color: i % 3 ? SMOKE[i % 2] : FIRE[1 + i % 3], shrink: true, fade: 1 }); }
    },
    // Smoke that stays there for a while and rises.
    smokes(x, y, s, wide, n) { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-wide, wide) * s, y: y - rand(0, 0.7 * wide) * s, vx: rand(-3, 3) * s, vy: -rand(2, 8) * s, life: rand(420, 1000), size: rand(1.8, 3.4), color: SMOKE[i % 3], shrink: true, fade: 0.75 }); },

    // ---------- a blow that comes from a thing ----------
    // It costs whoever it hits n of its hits and throws it (across and up, its pixels at screen size a second; turns: over and over, that way). how: which end it would be
    // (ENDS in playerbedfight.js): where that one isn't free it leaves it one, and so it does where the other one isn't there to win, but for something of its
    // own (own). last: false, never the last one. at: where it hits it, on the screen. still: ms until it goes. True: it has hit.
    hurts(q, n, at, how, [vx, vy], { last = true, own = false, turns = 0, still = 30 } = {}) {
      const { f, me } = q, by = q.foe, was = f.hp, now = clockNow();
      if (now < F.breath && now > F.breath - RULES.breath || !F.counts() || q.state !== 'up' || now < q.safeUntil || f.dodging || me.alpha < 0.5) return false;
      if (!stands(q) && n >= was && (!last || !own && by.state !== 'up' || !F.left().includes(how))) n = was - 1;
      if (n > 0) {
        const S = standIn(D, by.me, me);
        S.close = false; S.power = n; S.at = at; S.hit = 1; S.done = true;
        if (!S.connected) return false;
        if (q.state === 'down') F.ends(how, by);
        if (f.hp > 0) f.hurt = null;
      } else if (f.act) f.act.cut = true;
      tell('hurt', q, { how, n, left: f.hp });
      if (how !== 'burnt') F.thrownOut(q);
      Object.assign(q, { row: 0, hitAt: now, next: Math.max(q.next, now + rand(300, 900)) });
      if (q.state !== 'down') {
        feet.thrown(q, vx, vy, still, turns);
        if (how === 'blast' || how === 'ball') kit.spills(q);
      }
      return true;
    },

    // ---------- flung up ----------
    // Off it goes to x on screen, in an arc so many of its pixels higher than the higher one of the two places. False: there is no way there.
    flings(q, x, over) {
      const how = ground.leap(q.me, x, { over });
      if (how) { feet.flings(q, how); kit.goal = { x, high: ground.top(x).high }; }
      return !!how;
    },
    // Whether it is up on the other one's cover.
    isOn: ({ me, foe }) => ground.feet(me) > 0.9 * BLOCK * foe.s && Math.abs(me.x - F.bedAt(foe)) < F.half * foe.s,
    // On its way there, and down on its feet (down: what comes with that), low, and up again. True: it is there.
    async rides(g, q, down = () => {}, colors = null) {
      const { me, b } = q, way = Math.sign(b.vx) || 1, s = me.s, o = q.foe.me;
      const { goal } = kit, fast = 1.5 * Math.abs(b.vx), G = FALLS * env.S;
      let puffs = 0;
      kit.rider = q;
      feet.grabs(q, 'sword');
      feet.face(me, { x: me.x + 99 * way });
      try {
        // (A flight takes a second at the most. Whoever comes to nothing with it does something else, in the air too.)
        for (const t0 = clockNow(); b.air && b.flung && clockNow() - t0 < 2200;) {
          // (Held up on its way by the other one's body, it is quicker from there: it still comes down where it wanted to. Not once it slides off that one's head.)
          const up = b.vy > 0, v = b.vy * env.S, root = v * v + 2 * G * (ground.feet(me) - goal.high), secs = root > 0 ? (v + Math.sqrt(root)) / G : 0, need = way * (goal.x - me.x) / env.S / secs;
          if (secs > 0.1 && !b.slips && b.vx * way < need) b.vx = way * Math.min(need, fast);
          me.pose.eyes = up ? 'wide' : 'down'; me.pose.armL = 'up';
          feet.aims(q, up ? 2.6 : 1.7, up ? 0.2 : 1.1);
          b.lean = way * (up ? -0.2 : 0.14);
          if (b.vy > -40 && clockNow() > puffs) { puffs = clockNow() + 30; fx.emit({ kind: 'square', x: me.x - way * rand(0, 4) * s, y: me.y - me.jump + rand(-1, 2) * s, vx: -way * rand(2, 8) * s, vy: rand(2, 12) * s, life: rand(300, 620), size: rand(1.4, 2.8), color: colors ? colors[Math.floor(rand(0, 2))] : Math.random() < 0.35 ? FIRE[2] : SMOKE[Math.floor(rand(0, 3))], shrink: true, fade: 0.9 }); }
          await tick(g);
        }
        if (b.air || !me.anchor) return false;
        b.lean = 0;
        down();
        press(me, 3);
        pound(me.x, me.y - me.jump, s, 0.7);
        await wait(90, g);
        return true;
      } finally {
        kit.rider = null;
        b.lean = 0; b.flung = false;
        Object.assign(me.pose, { eyes: 'center', armL: 'side' });
        if (o.pose.eyes === 'up') o.pose.eyes = 'center';
        setShape(me, me.view === 'side' ? 'side' : 'normal', me.view, me.face);
      }
    },

    // ---------- the fight ----------
    wars(W) { for (const part of parts) part.wars?.(W); },
    frame(now, dt) {
      if (F.decided()) { if (kit.live || pair.some(q => q.fire)) kit.calm(); return; }
      for (const part of parts) part.frame(now, dt);
      if (kit.star) { const o = kit.star.foe; o.ready = Math.max(o.ready, now + 250); }
      const q = kit.rider?.foe;
      if (q && q.state === 'up' && q.b.on && !q.cutting && now > F.breath) q.me.pose.eyes = 'up';
    },
    // Nothing goes off any more: what was about to is a bit of smoke.
    calm() { for (const part of parts) part.calm(); kit.live = null; },
    ends() { kit.calm(); for (const it of [...mine]) kit.drops(it); },
  };
  const parts = PARTS.map(make => make(F, kit));
  kit.rows = parts.flatMap(part => part.rows);
  return kit;
}
