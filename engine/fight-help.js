// The optional part of a duel, for big attacks, companions who join in, and what two rivals have with each other.
// Whoever joins in has a run of its own.
import { friendsOf } from './friends.js';
import { showsWholeAt } from './cover.js';
import { env, clamp, lerp, easeOut, tick, wait, animate, hash, isCurrent, putSince, stoppable, frame, nextFrame, theirs, Cancelled } from './core.js';
import { clockNow } from './clock.js';
import { arrive, cast, setShape, pulse, spotPoint, spotScale, snapShape, resetPose, landsOn, standHere, scaleOf, ledgesFor } from './companion.js';
import { FLOOR, surfaceBelow, visibleOn, windowList } from './world.js';
import { fallDown, spotUnder } from './travel.js';
import { ability, readyUltras } from './abilities.js';
import { can } from './catalog.js';
import { happyHop } from './acts.js';
import { BANG } from './props.js';
import { clearProps } from './stage.js';
import godsFinish from './gods-finish.js';
import { lastSeen } from './abilities/miss.js';
import { joins } from './abilities/playerplaces.js';
import { ENDS, isGod, mayHelp } from './who-wins.js';
import * as fx from './particles.js';

// Only one design owns the move. Keep its token first even when its friend is fighting.
export function togetherOf(me, other) {
  const name = me.design.fight?.with?.[other.design.id], reverse = other.design.fight?.with?.[me.design.id];
  if ((!name && !reverse) || (name && reverse) || !friendsOf(me.design.id).includes(other.design.id)) return null;
  const move = ability(name || reverse)?.together;
  return typeof move?.play === 'function' && ['beside', 'across'].includes(move.stand) ? { ...move, owner: name ? me : other } : null;
}
// What these two have with each other and with nobody else, where one of them names it (`rivals` in its "fight").
export function rivalryOf(me, other) {
  const name = me.design.fight?.rivals?.[other.design.id], reverse = other.design.fight?.rivals?.[me.design.id];
  const scene = !(name && reverse) && ability(name || reverse)?.rivalry;
  return typeof scene?.play === 'function' && scene.ms > 0 ? { ...scene, owner: name ? me : other } : null;
}

// Plays a scene that somebody has written, true once it has ended by itself. One that waits for something that never comes is left behind when its run `g`
// is over, or after `most` ms: whoever is in it is needed again. (With what the run's end has still to do in this frame first: it clears away what is its own.)
async function playedOut(play, g, most = Infinity) {
  const until = clockNow() + most;
  let done = false;
  const late = async () => {
    while (!done && isCurrent(g) && clockNow() < until) await nextFrame(g);
    if (!done) await nextFrame(g);
    for (let i = 0; i < 60 && !done; i++) await null;
    return false;
  };
  try { return await Promise.race([play().then(() => true), late()]); } finally { done = true; }
}

function ultraAppearance(me) {
  const { gen, alpha, sink, tint, rot, rotAround, s, shape, target, view, face, moving, anchor } = me;
  return { gen, alpha, sink, tint, rot, rotAround, s, shape: { ...shape }, target: { ...target }, view, face, moving,
    anchor, form: me.pose.form, baseScale: scaleOf(me), lastSize: s };
}

function remember(records) {
  for (const [me, before] of records) if (me.gen === before.gen) {
    before.lastSize = me.s;
    if (me.alpha >= .5) Object.assign(before, { x: me.x, feet: me.y - me.jump + me.bob });
  }
}

// The attack has let it fall by itself: it isn't left to its own life before it is down.
async function down(me, gen) { while (me.gen === gen && me.fall) await new Promise(r => frame(r)); }

function recoverSpectator(me, before, cut = false) {
  const sameRun = me.gen === before.gen && !me.held;
  // run() settles movement, alpha, sink and shape, and resetPose clears rotation. An off-anchor size can carry into the next run.
  if (sameRun) me.tint = before.tint;
  const baseScale = scaleOf(me), ownSize = me.anchor ? spotScale(me, me.anchor) : baseScale;
  const savedSize = baseScale === before.baseScale && (!me.anchor || me.anchor === before.anchor) ? before.s : ownSize;
  if (me.s !== savedSize && (sameRun || (me.s === before.lastSize && me.s !== ownSize))) me.s = savedSize;
  if (!sameRun || me.atHome || me.riding) return;
  for (const field of ['alpha', 'sink', 'rot', 'rotAround']) if (me[field] !== before[field]) me[field] = before[field];
  if (me.pose.form !== before.form) me.pose.form = before.form;
  const different = (a, b) => ['bw', 'bh', 'leg', 'view', 'face'].some(field => a[field] !== b[field]);
  if (different(me.target, before.target)) me.target = before.target;
  if (different(me.shape, before.shape) && ['bw', 'bh', 'leg'].some(field => me.shape[field] !== me.target[field])) {
    me.shape = before.shape;
  }
  if (me.view !== before.view && me.view !== me.target.view) me.view = before.view;
  if (me.face !== before.face && me.face !== me.target.face) me.face = before.face;
  if (me.fall?.g.n === me.gen) return down(me, me.gen);
  if (me.moving && ((me.dest && spotPoint(me, me.dest)) || me.along?.geom())) return;
  if (cut && before.feet < me.y - 2) {
    Object.assign(me, { x: before.x, y: before.feet, jump: 0, bob: 0, anchor: null });
  }

  const at = me.anchor && spotPoint(me, me.anchor);
  const floor = FLOOR.geom(), y = me.y - me.jump;
  if (y <= floor.y + 2 && at && Math.hypot(me.x - at.x, me.y - at.y) <= 2) {
    if (me.moving !== before.moving) me.moving = before.moving;
    return;
  }
  Object.assign(me, { anchor: null, y, jump: 0, bob: 0 });
  const below = surfaceBelow(me.x, y - 1, ledgesFor(me), undefined, l => landsOn(me, l));
  if (y >= below.g.y - 2) arrive(me, spotUnder(me, below));
  else return fallDown({ me, n: before.gen }, { dropped: true });
}

export default function helpers({
  ASIDE, DASH, REACH, GOLD, SPARK, groundOf, baseUnder, span, half, bodyHalf, height, apart, inReach, crowded, roomToward,
  foeOf, fighterOf, inHand, onFeet, keeper, arcHeight, floats, lookAt, face, step, bound, mark, bang, litUp,
  plains, flick, movesOn, pickMove, kitOf, timesOf, settled, helping, perform, both, dazed, unleash, drop, popBack,
  stays, reactToLoss, recoverForReply, landForReply, bigToCome, rangeOf, level, gapBetween, follow, strike, standIn, guard, tooLate, noticed, untilItGoes, ownEnd, endLoss,
}) {
  // The other while one goes off: eyes wide, its arms up, it backs away step by step, trembling.
  async function awe(D, g) {
    const me = g.me, gen = me.gen, U = D.ultra, away = Math.sign(me.x - U.by.x) || 1, x0 = me.x, t0 = clockNow();
    const held = () => U.claimed.has(me);
    if (!held()) {
      resetPose(me);
      setShape(me, 'normal', 'front');
      me.rotAround = 'feet';
      me.jump = 0;
    }
    try {
      while (U.on && !U.struck.has(me)) {
        await tick(g);
        if (held()) continue;
        if (U.friend && !U.on) break;
        const t = clockNow() - t0, back = away * 9 * env.S * easeOut(Math.min(1, t / 2600));
        Object.assign(me.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
        step(D, me, x0 + back - me.x, me === D.help?.me ? D.help : fighterOf(D, me));
        me.rot = away * 0.05 + (Math.floor(t / 45) % 2 ? 0.02 : -0.02);
      }
    } finally { if (!held() && (me.gen === gen || !U.friendRun)) me.rot = 0; }
  }
  const { triesFirst, lies } = godsFinish({ foeOf, fighterOf, span, crowded, face, drop, both, perform, awe, unleash, guard, mark, popBack, dazed });

  // The others a big attack is aimed at. Whoever watches ends its own move first, where it is (watch): they have a moment for that, all of them
  // together. With nobody in the middle of one the attack begins at once.
  async function takeAim(D, g, U, stopped) {
    const { runs, spectators, targets } = U, helper = D.help?.me, until = clockNow() + 500;
    for (const [o, run] of runs) {
      run.reserved = U;
      if (run.move) run.move.stop = { x: o.x, y: o.y - o.jump + o.bob, alpha: o.alpha, rot: Math.atan2(Math.sin(o.rot), Math.cos(o.rot)), rotAround: o.rotAround };
    }
    while ([...runs.values()].some(run => run.move) && clockNow() < until) await tick(g);
    if (stopped()) return;
    for (const [o, run] of runs) {
      // (One that is still falling, hangs under something or has gone is left out this time, and goes on watching.)
      if (!isCurrent(run) || run.move || !cast.includes(o) || o.held || (o !== helper &&
          (D.watchRuns.get(o) !== run || o.alpha < 1 || o.moving || !o.anchor || o.anchor.rest === 'hang' || !spotPoint(o, o.anchor)))) {
        runs.delete(o);
        run.reserved = null;
        continue;
      }
      if (o !== helper) standHere(o);
      spectators.set(o, ultraAppearance(o));
      targets.push(o);
    }
    // Whoever goes down with others around it isn't thrown over them. (While the attack still has somebody it may; and whoever does something else
    // by now stays where that puts it.)
    const seen = new Map(targets.map(me => [me, lastSeen(me)]));
    U.keeps = targets.slice(1).map(o => keeper(targets[0], o, { free: () => [targets[0], o].some(me => !U.struck.has(me) || !me.anchor || !seen.get(me)().here),
      room: (me, way) => (baseUnder(me) ? roomToward(me, way, D) : Infinity) }));
  }
  // In every frame of it, right before it is drawn.
  function follows(U, pair, now) {
    for (const keep of U.keeps ?? []) keep(now);
    remember(U.spectators);
    pair?.drawn();
  }
  // A move of its own ends where it was seen: on its feet from there, upright and all there again.
  async function comesToRest(D, g, { x, y, alpha, rot, rotAround }) {
    const { me } = g, turned = t => Object.assign(me, { alpha: lerp(alpha, 1, t), rot: rot * (1 - t), rotAround: t < 1 ? rotAround : 'feet' });
    clearProps(me);
    resetPose(me);
    Object.assign(me, { x, y, jump: 0, bob: 0, sink: 0, chute: 0, along: null, hurry: false });
    const down = drop(D, g), odd = rot || alpha < 1;
    if (odd) turned(0);
    await both(down, odd && animate(200, g, turned));
    snapShape(me);
  }
  // Once it's over: the two who did it together, and those it was aimed at and hasn't struck.
  async function recover(D, U, pair, cut) {
    const left = [...U.spectators].filter(([o]) => !U.struck.has(o) && cast.includes(o));
    U.spectators.clear();
    try { await both(pair?.recover(cut), ...left.map(([o, before]) => recoverSpectator(o, before, cut))); }
    catch (e) { if (!(e instanceof Cancelled)) throw e; }
    finally {
      U.release = null;
      U.released = true;
      // (They have come down from where they were seen: D.release has nothing to do for them any more, nor for one that got something else to do
      // while the others were still coming down.)
      for (const f of D.f.values()) if (pair || (!cut && !isCurrent(D.raw.get(f.me)))) f.feet = Infinity;
    }
  }

  // ---------- rivals ----------
  // In about half of the duels of two who have something with each other (rivalryOf) it comes once, in the middle: it is a part of the duel like those
  // of the player skins (abilities/playerplaces.js), which the two are asked for before anything else they could do. Both have to be free and far enough
  // apart. The scene has both of them then (heldBy), so nothing keeps them apart or cuts one of them off, and it is over for both as soon as the duel is.
  const RIVALS = { share: 0.5, after: 2500, unhurt: 6000, left: 3000, apart: 12, waits: 900, again: 1500, over: 3000 };
  const IDLE = ['measures', 'waits', 'flinches'];     // (what can be left off for it at any moment)
  // (asked: it comes, or doesn't, whatever would be drawn.)
  function rivalry(D, asked = D.rivals) {
    const scene = rivalryOf(...D.fighters);
    // (From a number that is drawn anyway, so that the dice of the duel fall as they would without it.)
    if (!scene || !(asked ?? hash(Math.floor(fighterOf(D, D.fighters[0]).sway * 2 ** 28), 5, 23) < RIVALS.share)) return null;
    const R = { scene, acts: new Map(), called: false, on: false, over: false, cost: false, next: 0, kept: null };
    const callOff = () => { if (!R.on) Object.assign(R, { called: false, next: clockNow() + RIVALS.again }).acts.clear(); };
    const meets = ['meets its rival', g => meet(D, g, R, callOff), true];
    joins(D, 'rivals', {
      must: me => (R.called && !R.over && !R.acts.has(me) ? meets : null),
      turn(me) {
        if (R.called || R.over || !rivalsReady(D, me, R)) return null;
        const { act } = fighterOf(D, otherOf(D, me));
        R.called = true;
        if (act) act.cut = true;
        return meets;
      },
      frame() { if (R.on) R.kept.drawn(); },
      undo(attack) { if (attack) callOff(); else if (R.on) { R.on = false; R.kept.looks(); } },
    });
    return { R, meets: g => meet(D, g, R, callOff) };
  }
  const otherOf = (D, me) => D.fighters[D.fighters[0] === me ? 1 : 0];

  // Room for it: both on the same surface, and as far apart as it says.
  function rivalsRoom(D, scene) {
    const me = scene.owner, foe = otherOf(D, me);
    return !!me.anchor && !!foe.anchor && level(me, foe) && baseUnder(me)?.id === baseUnder(foe)?.id && gapBetween(me, foe) >= (scene.apart ?? RIVALS.apart) * env.S
      && theirs(() => scene.room?.(me, foe) ?? true)(me);
  }

  function rivalsReady(D, me, { scene, next }) {
    const foe = otherOf(D, me), o = fighterOf(D, foe), now = clockNow(), since = now - D.start;
    if (now < next || since < (D.hits ? RIVALS.after : RIVALS.unhurt) || now + scene.ms + RIVALS.left > D.endAt) return false;
    if (D.ultra || D.help || D.goes || D.beds || D.peace || D.favor?.waits || foeOf(D, me) !== foe || foeOf(D, foe) !== me) return false;
    if (o.act && !IDLE.includes(o.doing)) return false;
    const free = q => { const f = fighterOf(D, q); return q.anchor && !q.moving && q.alpha >= 0.5 && !(f.heldBy || f.back || f.hurt || f.clash || f.attack || f.dodging); };
    return free(me) && free(foe) && rivalsRoom(D, scene);
  }

  // The first of the two waits for the other one, and plays it for both. Something else can come to that one first: another time, then.
  async function meet(D, g, R, callOff) {
    const { me } = g, foe = otherOf(D, me), first = !R.acts.size, by = clockNow() + RIVALS.waits;
    R.acts.set(me, g);
    while (first ? R.acts.size < 2 : R.called && (!R.over || R.on)) {
      await tick(g);
      if (first && (!R.called || clockNow() > by)) { callOff(); return; }
      if (!R.on) face(me, foe);
    }
    if (!first) return;
    // (The other one may have come closer meanwhile.)
    if (rivalsRoom(D, R.scene)) await theirs(() => playRivalry(D, R))(R.scene.owner);
    else callOff();
  }

  async function playRivalry(D, R) {
    const { scene } = R, began = clockNow(), order = [scene.owner, otherOf(D, scene.owner)], fs = D.fighters.map(me => fighterOf(D, me));
    const own = order.map(me => Object.assign(stoppable(R.acts.get(me), () => R.over || clockNow() > began + scene.ms + RIVALS.over), { duel: true, rivalry: true, tempo: 1 }));
    R.kept = keepsake(D.raw);
    R.kept.drawn();
    R.on = true;
    for (const f of fs) f.heldBy = R;
    let cut = true;
    try {
      await both(...own.map(async g => {
        const { me } = g, { jump, rot } = me;
        if (jump > 1 || Math.abs(rot) > 0.01) await animate(130, g, t => Object.assign(me, { jump: jump * (1 - t * t), rot: rot * (1 - t) }));
        Object.assign(me, { jump: 0, bob: 0, rot: 0, rotAround: 'feet' });
        resetPose(me);
        face(me, otherOf(D, me));
      }));
      cut = !await playedOut(async () => scene.play(...own, (who, at) => rivalHit(D, R, who, at)), own[0]);
    } catch (e) {
      // (It has taken much longer than it says: broken off, and the duel goes on.)
      if (!(e instanceof Cancelled) || !D.live()) throw e;
    } finally {
      R.over = true;
      try { if (D.live()) await rivalsPart(D, R, cut); else R.kept.looks(); } finally {
        R.on = false;
        for (const f of fs) f.heldBy = null;
      }
      // (The duel gets back the time it took.)
      const now = clockNow(), took = now - began;
      D.start += took; D.endAt += took; D.short = null;
      D.calm = now + 600;
      for (const f of fs) f.next += took;
    }
  }

  // A blow in such a scene, whoever of the two it is for. It is the duel's as any other one is (landed in fights.js), but costs one hit at the most, and never
  // the last one: then it only looks like it. True when it has cost one.
  function rivalHit(D, R, who, at) {
    const f = fighterOf(D, who), costs = !R.cost && f.hp > 1;
    if (!R.on || R.over || !D.live() || who.alpha < 0.5) return false;
    const S = Object.assign(standIn(D, otherOf(D, who), who), { close: false, power: 1, at, counted: !costs });
    S.hit = 1;
    if (costs) R.cost = true;
    else { who.tint = litUp(who, 260); bang((at ?? S).x, (at ?? S).y, who.s); }
    return costs;
  }

  // Both are themselves again, on their feet from where they were seen, and out of each other.
  async function rivalsPart(D, R, cut) {
    const places = R.kept.places(cut);
    R.kept.looks();
    await both(...D.fighters.map(me => comesToRest(D, R.acts.get(me), places.get(me))));
    const was = me => places.get(me).from, [a, b] = [...D.fighters].sort((p, q) => p.x - q.x || was(p) - was(q)), miss = RIVALS.apart / 2 * env.S - gapBetween(a, b);
    if (miss > 0 && level(a, b)) {
      const left = roomToward(a, -1, D), right = roomToward(b, 1, D), goes = clamp(miss / 2, miss - right, left);
      let done = 0;
      await animate(220, R.acts.get(a), t => {
        const k = easeOut(t);
        step(D, a, -goes * (k - done)); step(D, b, (miss - goes) * (k - done));
        done = k;
      });
    }
    for (const me of [a, b]) { if (me.anchor) me.jump = 0; me.pose.legs = 'stand'; face(me, otherOf(D, me)); }
  }

  // What a few of them are like, each with its run, before something has them in hand that can change anything about them; and with each frame (drawn)
  // where they are seen.
  function keepsake(tokens) {
    const net = new Map([...tokens.keys()].map(me => [me, { ...ultraAppearance(me), pose: { ...me.pose },
      look: me.look, skin: me.chosen.skin, outfit: me.outfit, veil: me.veil, from: me.x }]));
    const ownLook = (me, before) => { if (me.chosen.skin === before.skin && me.outfit === before.outfit) me.look = before.look; };
    return {
      net, drawn: () => remember(net),
      restore(me, before, cut) {
        me.pose.form = before.form;
        me.veil = before.veil;
        // (Also when something else has begun for it: that waits for this. But not where a person has put it since.)
        if (me.held || me.atHome || me.fall || putSince(tokens.get(me))) return;
        const x = cut ? before.x : me.x, feet = cut ? before.feet : me.y - me.jump + me.bob;
        if (Math.hypot(x - me.x, feet - me.y) > 2 || me.anchor?.ledge.kind === 'top') {
          Object.assign(me, { x, y: feet, jump: 0, bob: 0, anchor: null, dest: null, along: null, moving: true });
        }
        if (me.gen !== before.gen) return;
        const { pose, shape, target, view, face, alpha, sink, rot, rotAround } = before;
        Object.assign(me, { pose, shape, target, view, face, alpha, sink, rot, rotAround });
        ownLook(me, before);
      },
      // What nobody else puts back: its colors, its form and its size, and nothing of what it had out is left.
      looks() {
        for (const [me, before] of net) {
          clearProps(me);
          Object.assign(me, { tint: null, veil: before.veil, lies: null, s: me.anchor ? spotScale(me, me.anchor) : before.s });
          me.pose.form = before.form;
          ownLook(me, before);
        }
      },
      // Where each of them is now, or where it was last seen, and how.
      places: cut => new Map([...net].map(([me, { x, feet, from }]) => [me, { x: cut ? x : me.x, y: cut ? feet : me.y - me.jump + me.bob, from, alpha: me.alpha, rot: Math.atan2(Math.sin(me.rot), Math.cos(me.rot)), rotAround: me.rotAround }])),
    };
  }

  // A place behind the opponent. Leave the approach clear for the blow too.
  // A moving window or a throw can change the answer before the fighters recover.
  function wayIn(D, me, god, side = Math.sign(god.x - foeOf(D, god).x)) {
    // At the top of a leap they can have the same x. They may separate
    // either way, so only promise help if there's a way in from both sides.
    if (!side) {
      const left = wayIn(D, me, god, -1), right = left && wayIn(D, me, god, 1);
      if (!right) return null;
      return { ...(god.face > 0 ? left : right), room: Math.min(left.room, right.room) };
    }
    const ledge = groundOf(god), sp = span(me, ledge, D);
    if (!sp || !landsOn(me, ledge) || !me.anchor || !spotPoint(me, me.anchor)) return null;
    const S = env.S;
    const s = spotScale(me, { ledge }), wide = half(me) * s / me.s;
    const x = god.x + side * (half(god) + wide + ASIDE * S), y = sp.g.y;
    const spot = { ledge, dx: x - sp.g.x1, rest: 'stand' };
    if (x < sp.lo || x > sp.hi || x < wide || x > env.W - wide ||
        !visibleOn(ledge, x, y, s) || !showsWholeAt(me, spot)) return null;
    const route = pathTo(D, me, { spot, x, y, s, wide }, god);
    if (!route) return null;
    const reach = Math.sqrt(Math.max(0, (1500 * S / 7) ** 2 - (me.y - y) ** 2));
    const limit = side > 0 ? Math.min(sp.hi, me.x + reach) : Math.max(sp.lo, me.x - reach);
    return { ...route, side, room: Math.max(0, side * (limit - x) - S) };
  }

  function pathTo(D, me, { spot, x, y, s, wide }, beside, from = me) {
    const { ledge } = spot, S = env.S;
    const far = Math.hypot(from.x - x, from.y - y), ms = Math.max(260, far / S * 7);
    let clearance = 0;
    for (const o of cast) {
      if (o === me || o.alpha < .5 || Math.abs(o.y - y) >= Math.max(height(me), height(o))) continue;
      const room = half(o) + wide;
      if (o !== beside && Math.abs(o.x - x) < room + (D.fighters.includes(o) ? ASIDE : 2) * S) return null;
      if ((o.x - from.x) * (o.x - x) < 0) {
        // On the same surface the low ends of the arc, where it first and last
        // passes over a body, need room too.
        const edge = Math.min(Math.abs(o.x - from.x), Math.abs(o.x - x)) - room;
        const t = clamp(edge / Math.abs(x - from.x), .1, .5);
        clearance = Math.max(clearance, (height(o) + y - o.y + 2 * S) / (4 * t * (1 - t)));
      }
    }
    const leap = baseUnder(from)?.id !== ledge.id || clearance > 0;
    // Ask only within running distance. If the fighters have shifted since
    // the call, a leap over them can still reach the new spot in time
    // (bound takes at most 1050 ms, including takeoff and landing).
    if (ms > 1500 && !(D.help && leap)) return null;
    const high = leap ? arcHeight(y - from.y, Math.max(clearance, clamp(far * .16, 10 * S, 24 * S))) : 0;
    const windows = windowList();
    for (let t = .05; t < 1; t += .05) {
      const feet = lerp(from.y, y, t) - 4 * high * t * (1 - t);
      if (feet < height(me) || !visibleOn(ledge, lerp(from.x, x, t), feet, s, windows)) return null;
    }
    return { spot, leap, ms, clearance };
  }

  function available(D, me) {
    const watching = D.watchRuns?.get(me);
    return !D.fighters.includes(me) && (watching ? isCurrent(watching) && !D.watchHits?.has(watching) : me.idle) &&
      !me.moving && !me.evil && !me.held && !me.sleeping && !me.atHome && !me.dancing && !me.riding && me.alpha >= .5 &&
      me.anchor?.rest !== 'hang' && can(me, 'fight.duel') && (!D.canHelp || D.canHelp(me));
  }

  // Somebody comes into it at the blow that would decide it, or with the time up: Ares for Aphrodite when that blow is for her (target), else the first
  // of what was settled at the bow that can really be played now (ENDS in who-wins.js). False when nobody does. Where there is only no way in for it at
  // this moment it can still come (D.favor.waits), and nothing behind it in that order is taken for it, until they are asked for the last time (last).
  function askForHelp(D, target, last = false) {
    const rescue = target?.design.id === 'aphrodite', f = D.favor;
    // (Ares goes before any other friend, also one who is on its way.)
    if (!D.runHelper || !D.live() || (D.help && (!rescue || D.help.rescue))) return false;
    if (!rescue && (!f?.god || f.checked)) return false;
    const god = rescue ? foeOf(D, target) : f.god, other = foeOf(D, god);
    const friends = rescue ? ['ares'] : friendsOf(other.design.id);
    let waits = false;
    const nearest = (wanted, fits = () => true) => {
      const options = [];
      for (const me of cast) {
        const friend = friends.includes(me.design.id), decision = available(D, me);
        if (!decision || !wanted(me, friend)) continue;
        const route = wayIn(D, me, god);
        if (route) options.push({ me, decision, friend, distance: apart(me, other), room: route.room });
        else waits = true;
      }
      const one = options.sort((a, b) => b.friend - a.friend || a.distance - b.distance).find(fits);
      waits ||= !one && options.length > 0;
      return one;
    };
    // (With a way in for the friend, and room for the two of them together. Without that it helps as any friend does.)
    const withMove = h => { h.move = togetherOf(other, h.me); return !!h.move && !!approach(D, h, other, god); };
    // What there is of each: null when it can't be played now, and false when it is to be that, and doesn't strike: then nobody comes.
    const can = {
      // (Not at Aphrodite while Ares can come to her.)
      pair() {
        const h = f.pair && !saves(D, god) && nearest((me, friend) => friend && togetherOf(other, me), withMove);
        return h ? f.pair === 'hits' && h : null;
      },
      help: () => (f.help && nearest((me, friend) => mayHelp(me, { friend, watches: !!D.watchRuns?.get(me), wins: f.wins }))) || null,
    };
    let h = null;
    if (rescue) h = nearest((me, friend) => friend);
    else for (const end of ENDS) if ((h = can[end]()) !== null || (waits && !last)) break;
    if (!rescue) Object.assign(f, { checked: last || h !== null, waits: !last && h === null && waits });
    if (!h) return false;
    if (rescue) {
      if (D.help) D.help.closed = true;
      D.gods = null; D.favor = { god, winner: other, checked: true }; h.rescue = true;
      if (!withMove(h)) h.move = null;
    }
    D.help = h;
    book(D, h);
    bookOthers(D, h, other, god);
    return true;
  }

  // Whether Ares will come between Aphrodite and the last blow (askForHelp).
  const saves = (D, target) => target.design.id === 'aphrodite' && !!D.runHelper && cast.some(me => me.design.id === 'ares' && available(D, me) && wayIn(D, me, foeOf(D, target)));

  // He does, right before it lands: it isn't over then, and she has one hit left. (Whether he can is settled as two gods begin to end it: exchange.)
  function savesAphrodite(D, target) {
    if (target.design.id !== 'aphrodite' || !(D.help?.rescue || (D.gods?.saved !== false && askForHelp(D, target)))) return false;
    D.favor.lastHit = true;
    fighterOf(D, target).hp = 1;
    return true;
  }

  function book(D, h) {
    const { me } = h;
    h.flies = floats(me);
    h.apart = D.fighters.map(o => keepsOff(D, o, h));
    // Reserve it now. The runtime first waits for watch's finally, and waits for
    // our last move's cleanup in turn before handing it to its next action.
    D.runHelper(me, async raw => {
      h.g = stoppable(raw, () => !D.live() || h.closed || h.of?.closed || me.sleeping || me.held || me.atHome);
      untilItGoes(raw);
      try {
        for (let last = clockNow(); isCurrent(h.g);) {
          await tick(raw);
          const now = clockNow(), ms = Math.min(50, now - last);
          last = now;
          // Until it's called it keeps out of the way of the two, a few steps along.
          if (h.called || !me.anchor || me.moving) continue;
          const close = D.fighters.find(o => o.alpha >= .5 && level(o, me) && Math.abs(o.x - me.x) < half(o) + half(me) + ASIDE * env.S);
          if (close) standHere(me);
          if (close || h.walked) step(D, me, close ? (Math.sign(me.x - close.x) || 1) * .07 * env.S * ms : 0, h);
        }
      } finally {
        h.closed = true;
        await h.work;
      }
    }, h.decision);
    h.booked = { me, n: me.gen, began: me.gen };
  }

  // It keeps off this one, who doesn't give way for it. (Whoever came along and has gone is nobody's business any more.)
  const keepsOff = (D, o, { me, of }) => keeper(o, me, {
    free: () => inHand(D, o, me) || !!of?.also.some(one => one.me === me && one.g && !isCurrent(one.g)),
    room: (who, way) => who === o ? 0 : who.anchor ? roomToward(me, way, D) : Infinity,
  });

  // ---------- an attack of more than two ----------
  // An attack of two can name others who come along (`also`): two more at the most, those who are free and friends with one of the two, and have a
  // place beside them. They are asked as the friend is, have a run of their own like it, and are let go with it. Whoever can't come is left out, and so
  // is one that leaves in the middle of it: the attack goes on without it.
  // LONGEST: no attack of two takes that long, only one that never ends.
  const OTHERS = 2, LATE = 900, NEAR = 1500, LONGEST = 20000;       // (so many; ms until they have to be there; ms of running they are asked from)
  function bookOthers(D, h, winner, loser) {
    h.also = [];
    const inIt = [winner, loser, h.me], friends = [winner, h.me].flatMap(me => friendsOf(me.design.id));
    for (const id of [h.move?.also ?? []].flat()) {
      if (h.also.length === OTHERS) break;
      if (!friends.includes(id) || inIt.some(me => me.design.id === id)) continue;
      const [one] = cast.filter(me => me.design.id === id && isGod(me) === isGod(winner))
        .map(me => ({ me, of: h, decision: available(D, me) })).filter(o => o.decision && placeBeside(D, o.me, h, winner, loser)?.ms <= NEAR)
        .sort((a, b) => apart(a.me, winner) - apart(b.me, winner));
      if (!one) continue;
      book(D, one);
      // (D.help.apart is looked at in every frame.)
      h.apart.push(...one.apart, ...[h, ...h.also].map(o => keepsOff(D, o.me, one)));
      h.also.push(one);
    }
  }

  // Where one of them waits: on the winner's side, past everybody who is there or is to be there, or on the other side, if that is too far. And how
  // it gets there.
  function placeBeside(D, me, h, winner, loser) {
    const ledge = groundOf(loser), side = Math.sign(winner.x - loser.x) || 1;
    let far = null;
    if (groundOf(winner)?.id !== ledge.id || !me.anchor) return null;
    // (The friend comes down beside the other one first, and may go over to the winner's side then.)
    const there = [[winner, winner.x], [loser, loser.x], [h.me, loser.x - side * gap(loser, h.me, ledge)], ...(h.move.stand === 'beside' ? [[h.me, winner.x + side * gap(winner, h.me, ledge)]] : []),
      ...h.also.filter(o => o.me !== me && o.place).map(o => [o.me, spotPoint(o.me, o.place)?.x ?? o.me.x])];
    for (const way of [side, -side]) {
      const [last, x] = there.reduce((a, b) => (way * (b[1] - a[1]) > 0 ? b : a));
      for (let k = 0; k < 16; k++) {
        const found = spotAt(me, ledge, x + way * (gap(last, me, ledge) + 6 * k * env.S), D, [me]), route = found && pathTo(D, me, found);
        if (route?.ms <= NEAR) return route;
        if (route) { far ??= route; break; }
      }
    }
    return far;
  }

  // They set off when the friend does, so that nobody has to wait for them.
  function callOthers(D, winner, loser) {
    for (const one of D.help.also) (one.work = (async () => {
      while (!one.g && isCurrent(one.booked)) await new Promise(r => frame(r));
      if (!one.g || !isCurrent(one.g)) return;
      one.called = true;
      const route = placeBeside(D, one.me, D.help, winner, loser);
      one.place = route?.spot;
      one.there = !!route && await goes(D, one.g, one, route);
      if (one.there) face(one.me, loser);
    })().catch(e => { if (!(e instanceof Cancelled)) throw e; })).catch(() => {});       // (an error waits for its own run)
  }
  const goesHome = one => { one.closed = true; };
  // Who is there by now. Whoever isn't, or has gone again, goes back to its own life.
  async function othersThere(D, g, ledge) {
    const { also } = D.help, by = clockNow() + LATE, here = one => one.there && isCurrent(one.g) && baseUnder(one.me)?.id === ledge.id;
    while (also.some(one => one.called && one.there === undefined && isCurrent(one.g)) && clockNow() < by) await tick(g);
    also.filter(one => !here(one)).forEach(goesHome);
    return also.filter(here);
  }

  // The helper can go away at any frame without cancelling the two fighters.
  async function withHelper(D, move) {
    if (!helping(D)) return;
    const h = D.help;
    h.work = move(h.g).catch(e => { if (!(e instanceof Cancelled)) throw e; });
    await h.work;
  }

  // The last exchange starts only once the old runs (including watch) have let go.
  async function comeToHelp(D, g, opponent = D.favor.god, sideHit = true) {
    const h = D.help, { me } = g, god = opponent;
    h.called = true;
    let route = h.move && approach(D, h, foeOf(D, god), god);
    if (!route && sideHit) { h.move = null; route = wayIn(D, me, god); }
    if (!route) { h.closed = true; return; }
    const { side } = route;
    if (!await goes(D, g, h, route)) return;
    if (baseUnder(me)?.id !== baseUnder(god)?.id || (me.x - god.x) * side <= 0 || !inReach(me, god, ASIDE + 6)) {
      h.closed = true; return;
    }
    face(me, god);
    snapShape(me);
    if (!sideHit) return;
    await ability(readyUltras(me.design)[0])?.shield?.(g);
    await sideBlow(D, g);
    if (!helping(D)) return;
    if (D.favor.winner === god && !h.move) {
      // He shakes off the blow. The helper takes one step back, still on its feet.
      const x = me.x;
      pulse(god, 'stretch');
      await animate(230, g, t => {
        step(D, me, x + side * easeOut(t) * 9 * env.S - me.x, h);
        me.jump = 10 * me.s * t * (1 - t);
      });
      me.pose.legs = 'stand';
    }
  }

  // Off it goes to that place, in one leap or running. Whether it got there: with the window gone on the way it is let go.
  async function goes(D, g, h, { spot, leap, ms, clearance }) {
    const { me } = g;
    standHere(me);
    mark(me, BANG);
    pulse(me, 'stretch');
    face(me, spotPoint(me, spot));
    await wait(160, g);
    if (!spotPoint(me, spot)) { h.closed = true; return false; }
    if (leap) { await bound(g, spot, clearance); return true; }
    const start = me.anchor.dx;
    await animate(ms, g, t => {
      if (baseUnder(me)?.id !== spot.ledge.id) { h.closed = true; throw new Cancelled(); }
      step(D, me, lerp(start, spot.dx, t) - me.anchor.dx, h);
    });
    me.jump = 0;
    me.pose.legs = 'stand';
    return true;
  }

  // No stand-in, no hold and no damage.
  async function sideBlow(D, g) {
    const { me } = g, { god } = D.favor, h = D.help, dir = Math.sign(god.x - me.x) || 1;
    const { blow } = plains(me, false).find(m => m.id !== 'jump');
    const S = {
      get x() { return god.x - dir * bodyHalf(god); }, get y() { return god.y - height(god) / 2; },
      set hit(value) {
        if (!value || this.connected || !isCurrent(g) || god.alpha < .5 || !inReach(me, god, REACH)) return;
        this.connected = true;
        h.hit = true;
        god.tint = litUp(god, 300);
        pulse(god, 'squash');
        face(god, me);
        god.pose.eyes = 'wide';
        bang(this.x, this.y, god.s);
        fx.burst(this.x, this.y, god.s, SPARK, 14, 14, 0, 340);
      },
    };
    const k = kitOf(D, g, S, dir, god, h);
    try {
      await blow.ready(k, blow.wind / 2);
      await blow.strike(k, timesOf(me, { blow }, k.gap()).first);
    } finally {
      settled(k);
      if (isCurrent(g)) me.jump = 0;
    }
  }

  // The ordinary blow that ends it: from close by where it can, else something thrown from where it is. One that went past comes again.
  const TRIES = 3;
  // (own: with a shot of its own, and only that.)
  async function lastCounter(D, g, own) {
    const { me } = g, foe = foeOf(D, me), f = fighterOf(D, me), o = fighterOf(D, foe);
    const near = rangeOf(me) === 'near';
    const canClose = () => me.anchor && level(me, foe) && baseUnder(me)?.id === baseUnder(foe)?.id && gapBetween(me, foe) <= DASH * env.S;
    const counter = async move => {
      const S = Object.assign(standIn(D, me, foe), { fate: 'hit', final: true });
      await strike(D, g, { ...move, power: o.hp }, S, 'quick');
      return S.connected;
    };
    if (own) { await counter(pickMove(D, me, foe)); return; }
    for (let tries = 0; tries < TRIES && o.hp > 0 && D.live() && !D.peace; tries++) {
      if (near && !canClose() && !D.help) await follow(D, g);
      if (near && canClose()) {
        const blows = plains(me, false);
        const plain = blows.find(m => m.id !== f.lastMove) ?? blows[0];
        if (plain && await counter(plain)) return;
      }
      if (await counter({ id: flick.id, blow: flick })) return;
    }
  }
  // The last blow of a fight, and what comes right after it (then). One with many shots of its own doesn't flick a ball instead (pickMove). But one of
  // those can be broken off like any attack, and the rest of that act with it: a plain one comes after it then, which always gets there.
  async function lastBlow(D, me, then = () => {}) {
    const f = fighterOf(D, me), o = fighterOf(D, foeOf(D, me)), shoots = rangeOf(me) === 'far' && !f.kit && movesOn(me, f)?.length > 3;
    for (const own of shoots ? [true, false] : [false]) {
      if (D.live() && !D.peace && o.hp > 0) await perform(D, me, 'counter', async g => { await lastCounter(D, g, own); await then(g); }, true);
    }
  }

  // Ares can come to Aphrodite's side in the middle of it: then it goes on, with him.
  async function lastExchange(D) {
    const { help } = D, done = await exchange(D);
    return done || !D.live() || !D.help || D.help === help ? done : lastExchange(D);
  }

  async function readyToFinish(D, me) {
    await recoverForReply(D, me);
    if (!D.live()) return;
    await landForReply(D, fighterOf(D, me).g);
    Object.assign(me, { rot: 0, bob: 0 });
  }
  // Both are to be on their feet, wherever a blow or an attack of two that hasn't struck has left them: false when it is over by then.
  async function standAgain(D) {
    await both(...D.fighters.map(theirs(me => readyToFinish(D, me))));
    return D.live() && !D.peace;
  }
  // The last blow comes at it: it sees it, and doesn't get away any more.
  async function takesBlow(D, f) {
    f.high = Infinity;
    while (!D.rest && f.hp > 0) {
      if (noticed(D, f.me)) {
        const S = f.answer;
        f.answer = null;
        await perform(D, f.me, 'too late', g => tooLate(D, g, S), true);
      } else await guard(D, f.g, 80);
    }
  }
  // True when somebody was struck in it. (Peace can come in between, from an arrow that was under way: then it is over.)
  async function exchange(D) {
    const { god, winner } = D.favor, loser = foeOf(D, winner), f = fighterOf(D, loser);
    if (!await standAgain(D)) return false;
    // (Both are on their feet: now or never.)
    if (!D.help && D.favor.god && !D.gods) askForHelp(D, null, true);
    Object.assign(D.favor, { lastHit: false, ends: !D.gods });      // (ends: nothing but the winner's own blow counts any more)
    D.rest = false;
    if (D.help) return helpedExchange(D);
    const pair = winner === god && bigToCome(D) && godTogether(D);
    if (pair) {
      if (await pair) return true;
      if (!D.live()) return false;
      // (They had begun, and the other god has gone before it struck: that was its big attack, and it ends it with a blow.)
      if (D.ultra) {
        D.ultra = null;
        D.favor.big = false;
        if (!await standAgain(D)) return false;
      }
    }
    const big = winner === god && (!!D.gods || bigToCome(D));
    const gods = !!D.gods;
    if (gods) await triesFirst(D, D.gods.saved ??= saves(D, loser));
    if (!D.live()) return false;
    const takeIt = async () => {
      await (big ? awe(D, f.g) : takesBlow(D, f));
      await reactToLoss(D, f);
    };
    const goesDown = async g => {
      if (!D.friendly || f.hp > 0) return;
      const by = clockNow() + 2600;
      while (!loser.pose.sit && !f.ownLoss && clockNow() < by) await guard(D, g, 80);
      await guard(D, g, 160);
    };
    await both(
      theirs(me => (big ? perform(D, me, 'last stand', g => unleash(D, g), true) : lastBlow(D, me, goesDown)))(winner).finally(() => { D.rest = true; }),
      theirs(takeIt)(loser),
    );
    if (gods && !D.help) await lies(D, loser);
    return f.hp <= 0;
  }

  async function helpedExchange(D) {
    const { god, winner } = D.favor, other = foeOf(D, god), loser = foeOf(D, winner), h = D.help;
    const by = fighterOf(D, god).g, small = fighterOf(D, other).g;
    // Ares may have come at the very impact of a big attack on Aphrodite.
    if (D.ultra) D.ultra = null;
    face(god, other);
    face(other, god);
    while (!h.g && h.booked && isCurrent(h.booked)) await tick(by);
    callOthers(D, other, god);
    await withHelper(D, g => comeToHelp(D, g));
    if (!D.live() || D.peace) return false;
    // (The two don't try it on Aphrodite while Ares can come to her.)
    if (h.move && !saves(D, god)) {
      const ended = await finishTogether(D, other, god);
      if (ended || !D.live()) return ended;
      D.ultra = null;
      if (winner === god && !await standAgain(D)) return false;       // (and then the god ends it)
    }
    h.move = null;
    h.also.forEach(goesHome);
    if (winner === god) {
      const f = fighterOf(D, other), big = bigToCome(D);
      face(god, other);
      const struck = async g => {
        const U = D.ultra, me = g.me;
        await awe(D, g);
        if (!U.struck.has(me)) return;
        if (me.evil) return reactToLoss(D, fighterOf(D, me));
        // A carrier can still be drawing the hit. Once it lets go, land
        // both bodies before the helper plans its leap to the other one.
        while (U.on && D.f.get(me)?.heldBy) await tick(g);
        if (!me.anchor || me.jump || !spotPoint(me, me.anchor)) {
          onFeet(me);
          await drop(D, g);
        }
        await dazed(D, g, () => !U.on);
      };
      // (Called off, the friend's own run goes on only once it's down again, too.)
      const friends = async g => {
        const U = D.ultra;
        try { await struck(g); } finally { while (!U.released && isCurrent(h.booked)) await new Promise(r => frame(r)); }
      };
      // (By an ordinary blow: the friend looks on, out of the way, and it goes down as in any other duel.)
      const looksOn = async g => { face(g.me, other); g.me.pose.eyes = 'wide'; while (!D.rest) await tick(g); };
      const ends = blow => blow.finally(() => { D.rest = true; });
      if (big) await both(ends(perform(D, god, 'last stand', g => unleash(D, g), true)), struck(small), withHelper(D, friends));
      else await both(ends(lastBlow(D, god)), takesBlow(D, f).then(() => reactToLoss(D, f)), withHelper(D, looksOn));
      if (!D.live() || f.hp > 0) return false;
      // It sits there until its friend has it up, or by itself where that one has gone. (An evil one isn't there any more, or goes down after this.)
      const lies = other.alpha >= .5 && !other.evil;
      await both(withHelper(D, g => liftFriend(D, g, other)), lies && dazed(D, small, () => h.lifted || !helping(D)));
      if (!D.live()) return false;
      if (lies) {
        endLoss(f);
        f.down = false;
        other.tint = null;
        resetPose(other);
        standHere(other);
        pulse(other, 'stretch');
      }
      await both(lies && happyHop(small, 1), withHelper(D, g => happyHop(g, 1)), wins(D, by, () => happyHop(by, 1)));
    } else {
      await lastBlow(D, other);
      if (!D.live() || fighterOf(D, god).hp > 0) return false;
      await knockout(D, fighterOf(D, god), wins(D, small, () => cheer(small, helping(D) ? h.me : god)), withHelper(D, g => { h.cheered = true; return cheer(g, other); }));
    }
    D.settled = { winner, loser, assisted: true, ...(loser.evil && { ko: true }) };
    return D.live() && fighterOf(D, loser).hp <= 0;
  }

  // Beaten by two: knocked out as in any other duel, while these two are glad; there it sits until the winner helps it up (ending).
  async function knockout(D, f, ...glad) {
    await both(reactToLoss(D, f), both(...glad).finally(() => { D.rest = true; }));
    if (D.friendly || D.gods) await lies(D, f.me);
  }

  // The winner is glad in its own way, if somebody drew one, and else as they all are.
  async function wins(D, g, plain) {
    const own = ownEnd(g, foeOf(D, g.me), 'win');
    if (!own || !await own) await plain();
  }

  async function cheer(g, friend) {
    const me = g.me;
    face(me, friend);
    Object.assign(me.pose, { armL: 'up', armR: 'up' });
    fx.burst(me.x, me.y - height(me), me.s, GOLD, 15, 11, 24, 680);
    await happyHop(g, 2);
    resetPose(me);
  }

  const widthAt = (me, ledge) => Math.max(half(me) / me.s, me.shapes.normal.bw / 2 + 1,
    me.shapes.side.bw / 2 + 1) * spotScale(me, { ledge });
  const gap = (a, b, ledge) => widthAt(a, ledge) + widthAt(b, ledge) + ASIDE * env.S;
  const spotAt = (me, ledge, x, D, members) => {
    const sp = span(me, ledge, D);
    if (!sp || !landsOn(me, ledge)) return null;
    const { y, x1, x2 } = sp.g, wide = widthAt(me, ledge), s = spotScale(me, { ledge });
    const spot = { ledge, dx: x - x1, rest: 'stand' };
    if (x < Math.max(sp.lo, x1 + wide, wide) || x > Math.min(sp.hi, x2 - wide, env.W - wide) ||
        !visibleOn(ledge, x, y, s) || !showsWholeAt(me, spot)) return null;
    if (cast.some(o => !members.includes(o) && o.alpha >= .5 && Math.abs(y - o.y) < Math.max(height(me), height(o)) &&
        Math.abs(o.x - x) < half(o) + wide + 2 * env.S)) return null;
    return { spot, x, y, s, wide };
  };

  // Keep the order they came in. For each middle mark, the nearest usable
  // marks on its two sides, one after the other outwards, leave the most room for the rest of the cast.
  function layout(D, members, ledge, preferred) {
    const at = ledge.geom();
    if (!at) return null;
    const mid = members.length >> 1, middle = members[mid];
    const places = (x, dir) => {
      const positions = [clamp(x, at.x1, at.x2)];
      for (let dx = env.S; dx <= at.x2 - at.x1; dx += env.S) {
        if (dir <= 0 && x - dx >= at.x1) positions.push(x - dx);
        if (dir >= 0 && x + dx <= at.x2) positions.push(x + dx);
      }
      return positions;
    };
    const find = (me, x, dir) => {
      if (x < at.x1 && dir < 0 || x > at.x2 && dir > 0) return null;
      for (const p of places(x, dir)) {
        const found = spotAt(me, ledge, p, D, members);
        if (found) return found;
      }
      return null;
    };
    for (const x of places(preferred.get(middle), 0)) {
      const b = spotAt(middle, ledge, x, D, members);
      if (!b) continue;
      const marked = new Map([[middle, b.spot]]), side = (list, dir) => {
        let last = middle, from = x;
        return list.every(me => {
          const next = from + dir * gap(me, last, ledge), own = preferred.get(me);
          const found = find(me, dir < 0 ? Math.min(own, next) : Math.max(own, next), dir) || find(me, next, dir);
          if (found) { marked.set(me, found.spot); last = me; from = found.x; }
          return found;
        });
      };
      if (side(members.slice(0, mid).reverse(), -1) && side(members.slice(mid + 1), 1)) return marked;
    }
    return null;
  }

  function marks(D, h, winner, loser, ledge, x, others = []) {
    const members = [winner, loser, h.me, ...others.map(one => one.me)], preferred = new Map(members.map(me => [me, me === h.me ? x : me.x]));
    const order = members.sort((a, b) => preferred.get(a) - preferred.get(b));
    const places = layout(D, order, ledge, preferred);
    return places && { order, places };
  }

  function besideMark(D, h, winner, loser, ledge) {
    const x = winner.x + (Math.sign(winner.x - loser.x) || 1) * gap(winner, h.me, ledge);
    return spotAt(h.me, ledge, x, D, [h.me]);
  }

  function approach(D, h, winner, loser) {
    const route = wayIn(D, h.me, loser), ledge = route?.spot.ledge;
    if (!route || groundOf(winner)?.id !== ledge.id) return null;
    const first = spotPoint(h.me, route.spot);
    const next = h.move.stand === 'beside' ? besideMark(D, h, winner, loser, ledge) : first;
    if (!next || !marks(D, h, winner, loser, ledge, next.x)) return null;
    if (next !== first && !pathTo(D, h.me, next, null, { ...first, anchor: route.spot })) return null;
    return route;
  }

  async function moveBeside(D, g, winner, loser) {
    const h = D.help, ledge = baseUnder(winner);
    const next = ledge && besideMark(D, h, winner, loser, ledge);
    const route = next && pathTo(D, h.me, next);
    if (!route || !marks(D, h, winner, loser, ledge, next.x)) { h.closed = true; return; }
    await bound(g, route.spot, route.clearance);
  }

  // Room between those who are still there, on the surface it took place on.
  // Each slide follows its own run so the others finish if one leaves.
  async function spread(D, order, places, ledge, tokens) {
    const staying = order.filter(me => isCurrent(tokens.get(me)) && baseUnder(me)?.id === ledge.id).sort((a, b) => a.x - b.x);
    if (staying.length < 2 || !ledge.geom()) return;
    let next = staying.length > 2 && layout(D, staying, ledge, new Map(staying.map(me => [me, me.x])));
    if (staying.length === 2) {
      const [a, b] = staying, room = gap(a, b, ledge);
      if (b.x - a.x >= room) return;
      const at = (me, x) => { const to = spotAt(me, ledge, x, D, order); return to && new Map([[me, to.spot]]); };
      next = at(b, a.x + room) || at(a, b.x - room);
    }
    next ||= places;
    await both(...staying.map(async me => {
      const spot = next.get(me), g = tokens.get(me), { x, y } = me;
      if (!spot) return;
      try {
        await animate(240, g, t => {
          const p = spotPoint(me, spot);
          if (!p) return;
          if (t === 1) {
            // (Knocked out, it goes on sitting there.)
            const { target } = me, f = D.f.get(me), sits = (f?.down || f?.thrown) && { ...me.pose };
            arrive(me, spot);
            if (sits) Object.assign(Object.assign(me, { target }).pose, sits);
          } else Object.assign(me, { anchor: null, moving: true, x: lerp(x, p.x, easeOut(t)), y: lerp(y, p.y, easeOut(t)) });
        });
        if (!me.anchor) await fallDown(g, { dropped: true });       // (its window has gone from under it)
      } catch (e) { if (!(e instanceof Cancelled)) throw e; }
    }));
  }

  async function finishTogether(D, winner, loser, prepared = false) {
    const h = D.help, f = fighterOf(D, loser), g = fighterOf(D, winner).g;
    if (!prepared && winner !== D.favor.god && !h.hit) return false;
    if (!prepared && h.move.stand === 'beside') await withHelper(D, gF => moveBeside(D, gF, winner, loser));
    const ledge = baseUnder(winner);
    if (!helping(D) || !ledge || baseUnder(h.me)?.id !== ledge.id || baseUnder(loser)?.id !== ledge.id) return false;
    const side = Math.sign(winner.x - loser.x);
    if (h.move.stand === 'across' ? (h.me.x - loser.x) * side >= 0 : (h.me.x - winner.x) * side <= 0) return false;
    const others = h.also.length ? await othersThere(D, g, ledge) : [];
    let plan = marks(D, h, winner, loser, ledge, h.me.x, others);
    // (Room for the three of them comes first.)
    while (!plan && others.length) { goesHome(others.pop()); plan = marks(D, h, winner, loser, ledge, h.me.x, others); }
    if (!plan) return false;

    face(winner, loser);
    face(h.me, loser);
    for (const { me } of others) face(me, loser);
    const tokens = new Map([...D.raw, ...[h, ...others].map(o => [o.me, o.booked ?? o.g])]);
    const { net, drawn, restore } = keepsake(tokens);
    drawn();
    const release = me => {
      const before = net.get(me);
      if (before) restore(me, before, true);
    };
    // Back to itself, down from where it was seen. One that the attack has thrown down itself (`thrown`) keeps its eyes shut, and sits there from then
    // on, unless it's one that pops.
    const comesBack = async (me, before, cut) => {
      const thrown = me === loser && f.thrown;
      restore(me, before, cut);
      if (thrown && me.gen === before.gen) me.pose.eyes = 'closed';
      await recoverSpectator(me, before);
      if (!thrown || !isCurrent(f.g) || me.held) return;
      resetPose(me);
      me.pose.eyes = 'closed';
      if (stays(D, me)) { f.down = true; await dazed(D, f.g, () => true); }
    };
    const recover = async cut => {
      const U = D.ultra;
      U.separating = true;
      U.release = null;
      f.thrown = h.move.thrown && U.struck.has(loser);
      try {
        try {
          await both(...[...net].map(([me, before]) => cast.includes(me) && comesBack(me, before, cut)));
        } catch (e) { if (!(e instanceof Cancelled)) throw e; }
        await spread(D, plan.order, plan.places, ledge, tokens);
      } finally { U.separating = false; if (!helping(D)) U.friend = null; }
    };
    // Both have a token that ends as soon as either of them has gone. The one whose attack it is comes first.
    const play = (g, targets, strike, stopped) => {
      const [mine, other, ...more] = [g, h.g, ...others.map(one => one.g)].map(own => Object.assign(stoppable(own, stopped), { duel: true, together: true }));
      if (more.length) D.ultra.also = others.map(one => one.me);
      const two = h.move.owner === winner ? [mine, other] : [other, mine];
      return playedOut(async () => h.move.play(...two, targets, strike, more), mine, LONGEST);
    };
    const attack = perform(D, winner, 'attacks together', act => unleash(D, act, { g: h.g, play, drawn, recover, release }), true);
    h.work = attack.catch(() => {}); // The fighter's run reports any error. The friend's run only waits for cleanup.
    // Of those who came along each can leave, and is itself again at once then. The others go on.
    for (const one of others) one.work = (async () => {
      const U = D.ultra, { me } = one, before = net.get(me);
      while (U.on && isCurrent(one.g)) await nextFrame(one.g);
      if (U.on && D.live() && helping(D)) {
        net.delete(me);
        U.also = U.also?.filter(o => o !== me);
        await comesBack(me, before, true).catch(e => { if (!(e instanceof Cancelled)) throw e; });
      } else await h.work;
    })();
    await both(attack, awe(D, f.g));
    if (!D.live()) return false;
    if (!D.ultra.struck.has(loser)) return false;
    await knockout(D, f, wins(D, g, () => cheer(g, helping(D) ? h.me : loser)), withHelper(D, gF => cheer(gF, winner)),
      ...others.map(one => isCurrent(one.g) && (one.work = cheer(one.g, winner).catch(e => { if (!(e instanceof Cancelled)) throw e; }))));
    if (!D.live()) return false;
    // The usual hit reaction can travel. Give all three their space again.
    D.ultra.separating = true;
    try { if (loser.alpha >= .5) await spread(D, plan.order, plan.places, ledge, tokens); }
    finally { D.ultra.separating = false; }
    D.settled = { winner, loser, assisted: true, ...(loser.evil && { ko: true }) };
    return true;
  }

  function godTogether(D) {
    const { god, together } = D.favor, loser = foeOf(D, god);
    if (!D.runHelper || D.alone || D.gods || !together) return null;
    const choices = cast.filter(isGod).map(me => ({ me, decision: available(D, me) }))
      .filter(o => o.decision).sort((a, b) => apart(a.me, god) - apart(b.me, god));
    for (const { me, decision } of choices) {
      if ([me, god].some(o => o.design.id === 'aphrodite') && [me, god].some(o => o.design.id === 'ares')) continue;
      const move = togetherOf(god, me), h = { me, decision, move, room: Infinity };
      if (!move || !approach(D, h, god, loser)) continue;
      return bringGodFriend(D, h, god, loser);
    }
    return null;
  }

  async function bringGodFriend(D, h, god, loser) {
    D.help = h;
    book(D, h);
    bookOthers(D, h, god, loser);
    try {
      while (!h.g && isCurrent(h.booked)) await tick(fighterOf(D, god).g);
      callOthers(D, god, loser);
      await withHelper(D, g => comeToHelp(D, g, loser, false));
      return await finishTogether(D, god, loser);
    } finally { h.closed = true; D.help = null; }
  }

  // (also: the runs of those who come along. Without a friend it is what two rivals have with each other: whether it was played.)
  async function togetherOnce(D, g, gF, gFoe, also = []) {
    if (!gF) {
      const rivals = rivalry(D, true);
      if (rivals) { rivals.R.called = true; await both(...D.fighters.map(me => perform(D, me, 'meets its rival', rivals.meets, true))); }
      return !!rivals?.R.over;
    }
    const move = togetherOf(g.me, gF.me);
    if (!move || !D.live() || !isCurrent(gF)) return false;
    D.favor = { winner: g.me };
    D.help = { me: gF.me, g: gF, move, apart: [], room: Infinity, also: also.map(own => ({ me: own.me, g: own, there: true })) };
    const ended = await finishTogether(D, g.me, gFoe.me, true);
    // A strip ends before helpedUp would clear the knockout tint.
    if (ended && isCurrent(gFoe)) gFoe.me.tint = null;
    D.result = ended && D.settled;
    return ended;
  }

  // First up, the helper goes to its friend's free side and offers a hand.
  async function liftFriend(D, g, other) {
    const { me } = g, base = baseUnder(other), sp = span(me, base, D);
    resetPose(me);
    setShape(me, 'normal', 'front');
    me.tint = null;
    pulse(me, 'stretch');
    if (other.alpha < .5 || other.evil) return;
    const want = half(me) + half(other) + 4 * env.S, side = Math.sign(other.x - D.favor.god.x) || 1;
    const x = [-side, side].map(d => other.x + want * d).find(x => sp && x >= sp.lo && x <= sp.hi &&
      !crowded(me, x, sp.g.y) && visibleOn(base, x, sp.g.y, me.s));
    if (x !== undefined) await bound(g, { ledge: base, dx: x - sp.g.x1, rest: 'stand' }, height(D.favor.god) + 18 * env.S);
    D.help.up = true;
    face(me, other);
    lookAt(other, me);
    me.pose[other.x > me.x ? 'armR' : 'armL'] = 'forward';
    await animate(580, g, t => {
      me.rot = Math.sign(other.x - me.x) * .32 * Math.sin(t * Math.PI);
      if (t > .6 && !D.help.lifted) {
        D.help.lifted = true;
        endLoss(fighterOf(D, other));
        resetPose(other);
        setShape(other, 'normal', 'front');
        lookAt(other, me);
        fx.heart((me.x + other.x) / 2, me.y - height(me), me.s);
      }
    });
    me.pose.armL = me.pose.armR = 'side';
  }

  return { awe, askForHelp, savesAphrodite, lastExchange, togetherOnce, rivalry, takeAim, follows, comesToRest, recover,
    step, face, mark, bang, litUp, roomToward, rangeOf, standIn };
}
