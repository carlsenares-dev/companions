// Unseen for a while, for the player skins: one of the drinks (playerdrink.js). The other one of a duel can't see it any more. It isn't
// invisible for you: where it is, a thin line of light runs round nothing, and it takes clicks as ever. This is the one time a companion
// has an outline.
//
// The other one goes by what it saw last (a ghost, D.sees in engine/fights.js: the place, the size and the pose of then, and it stays
// there): it looks for it there, walks up to there and strikes at there, also with a blow that was on its way already. One that happens to go
// where it really is hits it all the same.
// Meanwhile it goes over the other one's head on tiptoe and gives it one from behind, with its bare hands. With the first hit, its own or one
// it takes, both see each other again; so do they before a big attack, once the time is up, and when the duel is cut short.
//
// Not an ability itself.

import { clockNow } from '../clock.js';
import { env, animate, clamp, isCurrent, rand } from '../core.js';
import { setShape } from '../companion.js';
import { canSee } from '../clickable.js';
import { sprite } from '../pixels.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { gust, high, press } from './playersewing.js';
import { SETS } from './playerarmorsets.js';
import { beside, clearOver, overHead } from './playerleap.js';

// Armor can be seen whatever is in it.
export const armored = me => SETS.some(set => set.id === (me.over?.key ?? me.outfit.body));

const OVER = 7, ASIDE = 24, DASH = 26, LATE = 1400, PATIENT = 2700, BREATH = [120, 320];   // (so far over the other one's head, so far from where it was seen last and from how far a blow goes there by itself, pixels at screen size; how long a blow may go on past the end; how long it waits for the other one to strike at nothing, and then so long)
const HUH = sprite(`
.VV.
V..V
...V
..V.
..V.
....
..V.
`, { V: '#8C78F0' }, -2, -4);

// ---------- what you see of it ----------
// The line round it: every square that isn't its own and lies right beside one that is. A brighter stretch runs along it.
const NEXT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function veilOf(me, [color, light]) {
  let of = null, line = [];
  return (rig, now) => {
    if (rig !== of) {
      of = rig; line = [];
      const sees = canSee(me.look, now), own = new Set(rig.px.filter(sees).map(([c, r]) => c + ',' + r)), done = new Set();
      for (const at of own) for (const [dc, dr] of NEXT) {
        const [c, r] = at.split(',').map(Number), to = c + dc + ',' + (r + dr);
        if (!own.has(to) && !done.has(to)) { done.add(to); line.push([c + dc, r + dr]); }
      }
    }
    const run = now / 90;
    return [{ px: line.map(([c, r]) => { const k = (((c - r) * 0.5 + run) % 14 + 14) % 14; return [c, r, k < 2 ? '#FFFFFF' : k < 4 ? light : color]; }) }];
  };
}

// ---------- what the other one goes by ----------
const LAST = ['x', 'y', 'jump', 'bob', 'rot', 's', 'alpha', 'bbox', 'rig', 'view', 'face', 'shape', 'target', 'anchor', 'pose', 'moving', 'tint', 'sink'];
// From its first sip on the other one has this in the place of it. That is just itself, until it goes out of sight (gone): from then on, and as
// long as still() says so, it is what it was then. So an attack begun during the sip goes there as well. found: whether it really is about where
// it was seen.
export function ghostOf(me) {
  let was = null, still = () => false, found = null;
  const ghost = new Proxy(me, {
    get: (it, k) => (still() ? (k === 'found' ? found(was) : k in was ? was[k] : it[k]) : it[k]),
    set: (it, k, v) => { if (still() && k in was) was[k] = v; else it[k] = v; return true; },
  });
  return { ghost, gone(...how) {
    was = Object.fromEntries(LAST.map(k => [k, me[k]]));
    Object.assign(was, { shape: { ...me.shape }, target: { ...me.target }, pose: { ...me.pose }, anchor: me.anchor && { ...me.anchor }, y: me.y, jump: 0, bob: 0, rot: 0, alpha: 1, tint: null });
    [still, found] = how;
  } };
}

// ---------- the while ----------
export function unseen({ D, me, f, foe, o, tell, colors, until, last: { ghost, gone } }) {
  const { step, face, mark, roomToward, rangeOf } = D.support, U = env.S, born = clockNow(), kit = f.kit, { fits, may, guards } = kit;
  let on = true, last = null, ready = Infinity, looked = 0, tries = 0, mine = null, struck = null;
  const still = () => on || (!!last && !last.done);                      // (an attack that was on its way there still goes there)
  gone(still, was => Math.abs(me.x - was.x) < me.shape.bw * me.s * 0.8 && Math.abs(me.y - was.y) < 4 * U && me.jump < 6 * U);
  Object.assign(kit, { fits: () => false, may: () => false, guards: () => false });
  // (Nor does it answer what is under way with its cushions held up, or with a leap over the other one out of the top of the screen: then back.)
  const room = (a, way) => roomToward(a, way, D);
  const answers = T => { if (T && !f.dodging && (T.way === 'block' || (T.way === 'over' && !clearOver(me, foe, room, OVER)))) T.way = 'back'; };
  answers(o.attack);
  me.veil = veilOf(me, colors);
  fx.puff(me.x, me.y - high(me) / 2, me.s, colors[1]);
  // (The other one may be out of sight itself.)
  const it = () => D.sees(me) ?? foe, toward = () => Math.sign(it().x - me.x) || 1;
  const same = a => !!a && !!me.anchor && baseOf(a).id === baseOf(me.anchor).id;
  const gap = a => (Math.abs(a.x - me.x) - beside(me, a, 0)) / U, behind = () => Math.sign(me.x - it().x) !== Math.sign(ghost.x - it().x);

  // Over its head on tiptoe, and after it from there. Where it can't get over (no room behind that one, or a low sky) it gets away from where it was
  // seen last, and comes back once that one has struck there.
  async function sneaks(g) {
    const t0 = clockNow();
    let now = t0;
    me.rotAround = 'feet';
    while (now - t0 < 2500) {
      await animate(16, g, () => {});
      const dt = Math.min(0.05, (clockNow() - now) / 1000), foe = it(), far = gap(foe), dir = toward();
      let hides = false;
      now = clockNow();
      face(me, foe);
      me.pose.eyes = dir > 0 ? 'right' : 'left';
      if (foe.alpha < 0.5 || !same(foe.anchor)) return;
      if (!behind() && !o.heldBy && foe.jump < 6 * U && clearOver(me, foe, room, OVER)) {
        if (far < 16) { await overHead(g, foe, { up: OVER, turns: 0, ms: 560, quiet: true }); continue; }
      } else {
        // (Not before the other one has made a fool of itself. That can take a while; and then it takes a breath.)
        const done = now - born > PATIENT || struck?.done;
        ready = done ? Math.min(ready, now + rand(...BREATH)) : Infinity;
        if (due()) return;
        hides = !done && !behind();
      }
      const err = hides ? Math.abs(me.x - ghost.x) / U - ASIDE : far - 11, goes = Math.abs(err) > 1.5;
      if (goes) step(D, me, dir * clamp(err * 7, -76, 82) * f.quick * U * dt); else me.pose.legs = 'stand';
      // On tiptoe, up and down a little with every step; and right behind it, its hands to its mouth, it can't help laughing.
      const laughs = !goes && behind();
      Object.assign(me.pose, laughs ? { armL: 1.15, armR: 1.15, armsFront: true, eyes: 'closed' } : { armL: 'side', armR: 'side', armsFront: false });
      press(me, laughs && Math.floor(now / 95) % 2 ? 1 : 0);
      me.bob = goes ? -Math.round(Math.abs(Math.sin(now / 90)) * me.s * 0.6) : 0;
    }
  }
  // Whether it can give it one now, as it is asked in engine/fights.js (mayAttack).
  function due() {
    const now = clockNow(), a = it();
    return now > ready && !!me.anchor && !!a.anchor && a.alpha >= 0.5 && !o.attack && !o.hurt && !o.heldBy && !o.dodging && a.jump < 4 * a.s && Math.abs(a.y - me.y) < 3 * U && gap(a) < DASH - 4;
  }
  // The other one: where is it? A look to one side and to the other; then up to where it was, and at that place it strikes, whether that makes
  // any sense or not. Later it looks everywhere, and scratches its head.
  async function searches(g) {
    const who = g.me, p = who.pose, first = !looked, way = Math.sign(ghost.x - who.x) || 1;
    who.rotAround = 'feet';
    if (first) { p.eyes = 'wide'; mark(who, HUH); await animate(240, g, t => { who.rot = -way * 0.09 * Math.sin(Math.PI * t); }); who.rot = 0; }
    for (const [i, side] of (first ? [-way, way] : [-way, way, -way]).entries()) {
      setShape(who, 'side', 'side', side);
      Object.assign(p, { eyes: side > 0 ? 'right' : 'left', armL: 1.5, armR: 1.5 });
      await animate(first ? 170 : 260, g, t => { who.rot = side * 0.1 * Math.sin(Math.PI * t); });
      if (i === 1 && !first) { mark(who, HUH); p.eyes = 'up'; await animate(220, g, () => {}); }
    }
    Object.assign(p, { armL: 'side', armR: 'side' });
    let was = clockNow();
    for (const t0 = was; clockNow() - t0 < 900 && !close(DASH - 4);) {
      await animate(16, g, () => {});
      const now = clockNow(), dt = Math.min(0.05, (now - was) / 1000), to = Math.sign(ghost.x - who.x) || 1;
      was = now;
      face(who, ghost);
      if (Math.abs(step(D, who, to * 58 * o.quick * U * dt)) < 0.1) break;
      who.rot = to * 0.07;
    }
    who.rot = 0; p.legs = 'stand';
    face(who, ghost);
    looked++;
    o.next = Math.min(o.next, clockNow()); D.calm = Math.min(D.calm, clockNow());
  }
  // Whether the other one is that close to where it saw it last. (One that shoots needn't be.)
  const close = far => rangeOf(foe) === 'far' || (Math.abs(ghost.x - foe.x) - beside(foe, ghost, 0)) / U < far;
  const spell = {
    over: false,
    // Whom the other one sees in its place. (Not once it has been struck by it: then it knows.)
    ghost: () => (on && !(f.attack && o.seen === f.attack) ? ghost : undefined),
    frame(now) {
      if (!on) return;
      const S = f.attack, T = o.attack;
      // The first one that lands, either way, and it is there again; nor does it stay out of sight when it is thrown about.
      if (T && T !== struck) struck = T;
      answers(T);
      if (S?.connected || struck?.connected || f.hurt || f.heldBy || f.clash || o.clash || D.peace || D.decided || armored(me)) return spell.ends();
      if (now > until && (!S || now > until + LATE)) return spell.ends();
      o.calm = !!S;
      if (S) { S.baits = false; mine = S; }                             // (the other one can't see this one coming, nor what it only pretends)
      else if (mine) {
        // (Past it: the other one has heard where that came from.)
        if (mine.missed) { Object.assign(ghost, { x: me.x, y: me.y, anchor: me.anchor && { ...me.anchor } }); ready = Infinity; }
        mine = null;
      }
      // What goes past where it is now needs no answer.
      if (T && !ghost.found) f.seen = T;
    },
    turn() {
      if (!on || f.answer || !me.anchor || !foe.anchor || foe.alpha < 0.5 || !same(it().anchor)) return null;
      if (!due()) return ['sneaks', sneaks];
      f.next = Math.min(f.next, clockNow()); D.calm = Math.min(D.calm, clockNow()); o.calm = true;
      return null;
    },
    // It looks for it, and then it strikes at where it saw it last, once after each look round.
    asks() {
      if (!on || foe.alpha < 0.5 || !foe.anchor || o.answer) return null;
      if (close(DASH) && looked > tries && !f.attack && !f.dodging && clockNow() >= D.calm) { tries = looked; return null; }
      return ['searches', searches];
    },
    ends() {
      if (!on) return;
      on = false; last = struck; spell.over = true;
      me.veil = null; o.calm = false;
      Object.assign(kit, { fits, may, guards });
      if (me.alpha >= 0.5 && isCurrent(D.raw.get(me))) { fx.burst(me.x, me.y - high(me) / 2, me.s, colors, 16, 13, 0, 380); gust(me, me.x, me.y, 0.5); }
      tell.seen = clockNow() - born;
    },
  };
  return spell;
}
