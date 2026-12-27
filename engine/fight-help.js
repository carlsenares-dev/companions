// The optional part of a duel, for big attacks and companions who join in.
// A third companion in a duel has a run of its own.
import { friendsOf } from './friends.js';
import { showsWholeAt } from './cover.js';
import { env, clamp, lerp, easeOut, tick, wait, animate, isCurrent, stoppable, theirs, Cancelled } from './core.js';
import { clockNow } from './clock.js';
import { arrive, cast, setShape, pulse, spotPoint, spotScale, snapShape, resetPose, landsOn, standHere, scaleOf, ledgesFor } from './companion.js';
import { FLOOR, surfaceBelow, visibleOn, windowList } from './world.js';
import { fallDown, spotUnder } from './travel.js';
import { ability } from './abilities.js';
import { can } from './catalog.js';
import { happyHop } from './acts.js';
import { BANG } from './props.js';
import * as fx from './particles.js';

// Split each of 9999 equal intervals at the help threshold. Alternate winners between
// intervals and pair up every third counter. No draw is taken from the ordinary fight.
export function helpRoll(roll, wins) {
  const scaled = roll * 9999, i = Math.floor(scaled);
  return { help: scaled - i < [0, .15, .35, .6, .85][Math.min(4, wins)], small: i % 2 === 1, together: i % 3 === 0 };
}

// Only one design owns the move. Keep its token first even when its friend is fighting.
export function togetherOf(me, other) {
  const name = me.design.fight?.with?.[other.design.id], reverse = other.design.fight?.with?.[me.design.id];
  if ((!name && !reverse) || (name && reverse) || !friendsOf(me.design.id).includes(other.design.id)) return null;
  const move = ability(name || reverse)?.together;
  return typeof move?.play === 'function' && ['beside', 'across'].includes(move.stand) ? { ...move, owner: name ? me : other } : null;
}

function ultraAppearance(me) {
  const { gen, alpha, sink, tint, rot, rotAround, s, shape, target, view, face, moving, anchor } = me;
  return { gen, alpha, sink, tint, rot, rotAround, s, shape: { ...shape }, target: { ...target }, view, face, moving,
    anchor, form: me.pose.form, baseScale: scaleOf(me), lastTint: tint, lastSize: s };
}

function remember(records) {
  for (const [me, before] of records) if (me.gen === before.gen) {
    Object.assign(before, { lastTint: me.tint, lastSize: me.s });
    if (me.alpha >= .5) Object.assign(before, { x: me.x, feet: me.y - me.jump + me.bob });
  }
}

function recoverSpectator(me, before, cut = false) {
  const sameRun = me.gen === before.gen && !me.held;
  // run() settles movement, alpha, sink and shape, and resetPose clears rotation. Tint and an off-anchor size can carry into the next run.
  if (me.tint !== before.tint && (sameRun || me.tint === before.lastTint)) me.tint = before.tint;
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
  if (me.fall?.g.n === me.gen || (me.moving && ((me.dest && spotPoint(me, me.dest)) || me.along?.geom()))) return;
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
  foeOf, fighterOf, meetsOf, keeper, arcHeight, floats, lookAt, face, step, bound, mark, bang, litUp,
  plains, flick, kitOf, timesOf, settled, helping, perform, both, awe, dazed, unleash, clashMoves, bow,
  reactToLoss, readyToFinish, rangeOf, level, gapBetween, follow, strike, standIn, guard, tooLate, noticed, counterFlick,
}) {
  // An ability can zero its jump in its finally. Keep its drawn feet free of
  // the old anchor so the duel or the run that interrupted it can take it down.
  function keepUltraFeet(D) {
    for (const me of D.fighters) {
      if (me.held || me.atHome || !cast.includes(me) || me.alpha < .5 || me.fall) continue;
      const { x, feet, jump } = fighterOf(D, me);
      if ((me.anchor || jump > 2) && feet < me.y - 2) {
        Object.assign(me, { x, y: feet, jump: 0, bob: 0, anchor: null, moving: true });
      }
    }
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
      me.anchor?.rest !== 'hang' && can(me, 'fight.duel') && D.canHelp?.(me) !== false;
  }

  function askForHelp(D, target) {
    if (D.help || !D.runHelper || !D.live()) return false;
    const rescue = target?.design.id === 'aphrodite', f = D.favor;
    if (!rescue && (!f?.wins || f.checked)) return false;
    const god = rescue ? foeOf(D, target) : f.god, other = foeOf(D, god);
    const roll = rescue ? { help: true, small: true } : helpRoll(f.roll, f.wins);
    if (!rescue) f.checked = true;
    if (!roll.help) return false;
    const friends = rescue ? ['ares'] : friendsOf(other.design.id);
    const options = [];
    for (const me of cast) {
      const watching = D.watchRuns?.get(me), friend = friends.includes(me.design.id);
      if (!available(D, me) || (rescue ? !friend : me.design.fight?.god || (!friend && (f.wins < 3 || !watching)))) continue;
      const route = wayIn(D, me, god);
      if (route) options.push({ me, friend, distance: apart(me, other), room: route.room });
    }
    const h = options.sort((a, b) => b.friend - a.friend || a.distance - b.distance)[0];
    if (!h) return false;
    const { me } = h;
    if (rescue) { D.gods = null; D.favor = { god, checked: true }; h.rescue = true; }
    Object.assign(D.favor, { helper: me, winner: roll.small ? other : god });
    D.help = h;
    h.together = roll.together;
    h.move = roll.small && h.friend && togetherOf(other, me);
    if (h.move && !approach(D, h, other, god)) return true;
    book(D, h);
    return true;
  }

  function savesAphrodite(D, target) {
    return target.design.id === 'aphrodite' && (D.help?.rescue || askForHelp(D, target));
  }

  // When her two-god duel is decided by the clash, the attack that would have
  // beaten Aphrodite goes off first. Her rescue takes the place of the clash.
  function rescueClash(D, winner, loser) {
    if (!savesAphrodite(D, loser)) return null;
    return both(perform(D, winner, 'last strike', g => unleash(D, g), true), awe(D, fighterOf(D, loser).g))
      .then(() => D.live() && lastExchange(D));
  }

  function book(D, h) {
    const { me } = h;
    h.flies = floats(me);
    h.apart = D.fighters.map(o => keeper(o, me, {
      free: () => !!D.ultra?.friend && (D.ultra.on || D.ultra.separating),
      room: (who, way) => who === o ? 0 : who.anchor ? roomToward(me, way, D) : Infinity,
    }));
    // Reserve it now. The runtime first waits for watch's finally, and waits for
    // our last move's cleanup in turn before handing it to its next action.
    D.runHelper(me, async raw => {
      h.g = stoppable(raw, () => !D.live() || h.closed || me.sleeping || me.held || me.atHome);
      try { while (isCurrent(h.g)) await tick(raw); }
      finally {
        h.closed = true;
        try { await h.work; }
        finally { if (h.tint && me.tint === h.tint) me.tint = null; }
      }
    });
    h.booked = { me, n: me.gen };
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
    const route = h.move ? approach(D, h, foeOf(D, god), god) : wayIn(D, me, god);
    if (!route) { h.closed = true; return; }
    const { spot, leap, ms, side } = route;
    standHere(me);
    mark(me, BANG);
    pulse(me, 'stretch');
    face(me, spotPoint(me, spot));
    await wait(160, g);
    if (!spotPoint(me, spot)) { h.closed = true; return; }
    if (leap) await bound(g, spot, route.clearance);
    else {
      const start = me.anchor.dx;
      await animate(ms, g, t => {
        if (baseUnder(me)?.id !== spot.ledge.id) { h.closed = true; throw new Cancelled(); }
        step(D, me, lerp(start, spot.dx, t) - me.anchor.dx, h);
      });
      me.jump = 0;
      me.pose.legs = 'stand';
    }
    if (baseUnder(me)?.id !== baseUnder(god)?.id || (me.x - god.x) * side <= 0 || !inReach(me, god, ASIDE + 6)) {
      h.closed = true; return;
    }
    face(me, god);
    snapShape(me);
    if (!sideHit) return;
    await ability(me.design.fight?.ultra)?.shield?.(g);
    await sideBlow(D, g);
    if (!helping(D)) return;
    if (D.favor.winner === god) {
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

  // No stand-in, no hold and no damage. Even with two simultaneous blows only
  // the fighter's counter can take the last hit.
  async function sideBlow(D, g, together = 0) {
    const { me } = g, { god } = D.favor, h = D.help, dir = Math.sign(god.x - me.x) || 1;
    const blow = together ? flick : plains(me, false).find(m => m.id !== 'jump').blow;
    const S = {
      get x() { return god.x - dir * bodyHalf(god); }, get y() { return god.y - height(god) / 2; },
      set hit(value) {
        if (!value || this.connected || !isCurrent(g) || god.alpha < .5 || !inReach(me, god, together ? DASH : REACH)) return;
        this.connected = true;
        if (together) { h.secondAt = clockNow(); return; }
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
      await blow.strike(k, together || timesOf(me, { blow }, k.gap()).first);
    } finally {
      settled(k);
      if (isCurrent(g)) me.jump = 0;
    }
  }

  async function lastCounter(D, g) {
    const { me } = g, foe = foeOf(D, me), f = fighterOf(D, me), o = fighterOf(D, foe);
    const near = rangeOf(me) === 'near';
    const canClose = () => me.anchor && level(me, foe) && baseUnder(me)?.id === baseUnder(foe)?.id && gapBetween(me, foe) <= DASH * env.S;
    const joint = helping(D) && D.help.together;
    if (near && !canClose() && !D.help) await follow(D, g);
    const counter = async move => {
      const S = Object.assign(standIn(D, me, foe), { fate: 'hit', final: true, joint });
      await strike(D, g, { ...move, power: o.hp }, S, 'quick');
      return S.connected;
    };
    if (near && !joint && canClose()) {
      const blows = plains(me, false);
      const plain = blows.find(m => m.id !== f.lastMove) ?? blows[0];
      if (plain && await counter(plain)) return;
    }
    await counter(counterFlick);
  }

  async function lastExchange(D) {
    const { god, winner } = D.favor, loser = foeOf(D, winner), f = fighterOf(D, loser);
    await both(...D.fighters.map(theirs(me => readyToFinish(D, me))));
    if (!D.live()) return false;
    D.favor.lastHit = false;
    D.rest = false;
    if (D.help) return helpedExchange(D);
    const pair = winner === god && godTogether(D);
    if (pair) {
      if (await pair) return true;
      if (!D.live()) return false;
    }
    const takeIt = async () => {
      try {
        if (winner === god) await awe(D, f.g);
        else {
          f.high = Infinity;
          while (!D.rest && f.hp > 0) {
            if (noticed(D, loser)) {
              const S = f.answer;
              f.answer = null;
              await perform(D, loser, 'too late', g => tooLate(D, g, S), true);
            } else await guard(D, f.g, 80);
          }
        }
        await reactToLoss(D, f);
      } finally { if (!isCurrent(D.raw.get(loser))) loser.tint = null; }
    };
    const reply = async g => {
      if (winner === god) return unleash(D, g);
      await lastCounter(D, g);
      if (D.friendly && f.hp <= 0) {
        const by = clockNow() + 2600;
        while (!loser.pose.sit && clockNow() < by) await guard(D, g, 80);
        await guard(D, g, 160);
      }
    };
    await both(
      theirs(me => perform(D, me, winner === god ? 'last stand' : 'counter', reply, true))(winner).finally(() => { D.rest = true; }),
      theirs(takeIt)(loser),
    );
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
    await withHelper(D, g => comeToHelp(D, g));
    if (!D.live()) return false;
    if (winner === god) {
      face(god, other);
      const struck = async g => {
        await awe(D, g);
        if (D.ultra.struck.has(g.me)) await dazed(D, g, () => !D.ultra.on);
      };
      await both(perform(D, god, 'last stand', g => unleash(D, g), true), struck(small), withHelper(D, struck));
      if (!D.live()) return false;
      await withHelper(D, g => liftFriend(D, g, other));
      if (!D.live()) return false;
      resetPose(other);
      standHere(other);
      pulse(other, 'stretch');
      await both(happyHop(small, 1), withHelper(D, g => happyHop(g, 1)), happyHop(by, 1));
    } else {
      if (h.move) {
        const ended = await finishTogether(D, other, god);
        if (ended || !D.live()) return ended;
        h.together = false;
      }
      await perform(D, other, 'counter', g => lastCounter(D, g), true);
      if (!D.live() || fighterOf(D, god).hp > 0) return false;
      const how = meetsOf(god)?.clash;
      D.bowed = true;
      await both(how ? clashMoves(how).kneels(D, by, true) : bow(by, other),
        cheer(small, helping(D) ? h.me : god), withHelper(D, g => { h.cheered = true; return cheer(g, other); }));
    }
    D.settled = { winner, loser, assisted: true, ...(loser.evil && { ko: true }) };
    return D.live() && fighterOf(D, loser).hp <= 0;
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
  // marks on its two sides leave the most room for the rest of the cast.
  function layout(D, members, ledge, preferred) {
    const at = ledge.geom();
    if (!at) return null;
    const [left, middle, right] = members;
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
      const a = find(left, Math.min(preferred.get(left), x - gap(left, middle, ledge)), -1) ||
        find(left, x - gap(left, middle, ledge), -1);
      const c = find(right, Math.max(preferred.get(right), x + gap(right, middle, ledge)), 1) ||
        find(right, x + gap(right, middle, ledge), 1);
      if (a && c) return new Map([[left, a.spot], [middle, b.spot], [right, c.spot]]);
    }
    return null;
  }

  function marks(D, h, winner, loser, ledge, x) {
    const members = [winner, loser, h.me], preferred = new Map(members.map(me => [me, me === h.me ? x : me.x]));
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

  async function spread(D, order, places, ledge, tokens) {
    const staying = order.filter(me => tokens.has(me) && isCurrent(tokens.get(me))).sort((a, b) => a.x - b.x);
    if (staying.length < 2 || !ledge.geom()) return;
    const next = (staying.length === 3 && layout(D, staying, ledge, new Map(staying.map(me => [me, me.x])))) || places;
    const from = staying.map(me => [me.x, me.y]);
    await animate(240, fighterOf(D, D.fighters[0]).g, t => {
      staying.forEach((me, i) => {
        const spot = next.get(me), p = spotPoint(me, spot);
        if (!p || !isCurrent(tokens.get(me))) return;
        if (t === 1) arrive(me, spot);
        else Object.assign(me, { anchor: null, moving: true, x: lerp(from[i][0], p.x, easeOut(t)), y: lerp(from[i][1], p.y, easeOut(t)) });
      });
    });
  }

  async function finishTogether(D, winner, loser, prepared = false) {
    const h = D.help, f = fighterOf(D, loser), g = fighterOf(D, winner).g;
    if (!prepared && winner !== D.favor.god && !h.hit) return false;
    if (!prepared && h.move.stand === 'beside') await withHelper(D, gF => moveBeside(D, gF, winner, loser));
    const ledge = baseUnder(winner);
    if (!helping(D) || !ledge || baseUnder(h.me)?.id !== ledge.id || baseUnder(loser)?.id !== ledge.id) return false;
    const side = Math.sign(winner.x - loser.x);
    if (h.move.stand === 'across' ? (h.me.x - loser.x) * side >= 0 : (h.me.x - winner.x) * side <= 0) return false;
    const plan = marks(D, h, winner, loser, ledge, h.me.x);
    if (!plan) return false;

    face(winner, loser);
    face(h.me, loser);
    const tokens = new Map([[winner, g], [h.me, h.g], [loser, f.g]]);
    const net = new Map([...tokens.keys()].map(me => [me, { ...ultraAppearance(me), pose: { ...me.pose },
      look: me.look, skin: me.chosen.skin, outfit: me.outfit }]));
    const drawn = () => remember(net);
    drawn();
    const restore = (me, before, cut) => {
      const x = cut ? before.x : me.x, feet = cut ? before.feet : me.y - me.jump + me.bob;
      if (Math.hypot(x - me.x, feet - me.y) > 2 || me.anchor?.ledge.kind === 'top') {
        Object.assign(me, { x, y: feet, jump: 0, bob: 0, anchor: null, dest: null, along: null, moving: true });
      }
      const { pose, shape, target, view, face, tint, alpha, sink, rot, rotAround } = before;
      Object.assign(me, { pose, shape, target, view, face, tint, alpha, sink, rot, rotAround });
      if (me.chosen.skin === before.skin && me.outfit === before.outfit) me.look = before.look;
    };
    const release = me => {
      const before = net.get(me);
      if (before && me.gen === before.gen && !me.held && !me.atHome) restore(me, before, true);
    };
    const recover = async cut => {
      const U = D.ultra;
      U.separating = true;
      try {
        await both(...[...net].map(([me, before]) => {
          if (!cast.includes(me)) return;
          if (me.gen === before.gen && !me.held && !me.atHome) restore(me, before, cut);
          return recoverSpectator(me, before);
        }));
        if (!cut && D.live() && h.move.knockout && U.struck.has(loser)) await dazed(D, f.g, () => true);
        if (D.live()) await spread(D, plan.order, plan.places, ledge, tokens);
      } finally { U.separating = false; if (!helping(D)) U.friend = null; }
    };
    const play = (g, gF, targets, strike) => h.move.owner === winner ? h.move.play(g, gF, targets, strike) : h.move.play(gF, g, targets, strike);
    const attack = perform(D, winner, 'attacks together', act => unleash(D, act, { g: h.g, play, drawn, recover, release }), true);
    h.work = attack.catch(() => {}); // The fighter's run reports any error. The friend's run only waits for cleanup.
    await both(attack, awe(D, f.g));
    if (!D.live()) return false;
    const hit = D.ultra.struck.has(loser), god = loser.design.fight?.god || loser.design.fight?.godmode;
    if (!hit && winner !== D.favor.god) { D.ultra = null; return false; }
    const kneel = meetsOf(loser)?.clash;
    const react = async () => {
      if (!hit) return;
      if (h.move.knockout && D.friendly) {
        // The move already threw the loser down. Keep the ordinary knockout
        // stars through the cheers without throwing it a second time.
        const end = clockNow() + 780;
        await dazed(D, f.g, () => clockNow() >= end);
        if (prepared) { resetPose(loser); standHere(loser); }
        else { f.down = true; D.met = false; }
      } else if (god && !h.move.knockout) {
        D.bowed = true;
        await (kneel ? clashMoves(kneel).kneels(D, f.g, true) : bow(f.g, winner));
      } else {
        await reactToLoss(D, f);
        if (f.down) { f.down = false; resetPose(loser); standHere(loser); }
      }
    };
    D.rest = true;
    await both(react(), cheer(g, helping(D) ? h.me : loser), withHelper(D, gF => cheer(gF, winner)));
    if (!D.live()) return false;
    // The usual hit reaction can travel. Give all three their space again.
    D.ultra.separating = true;
    try { if (loser.alpha >= .5) await spread(D, plan.order, plan.places, ledge, tokens); }
    finally { D.ultra.separating = false; }
    const ko = h.move.knockout ? hit : !god && loser.evil;
    D.settled = { winner, loser, assisted: true, ...(ko && { ko: true }) };
    return true;
  }

  function godTogether(D) {
    const { god, wins, roll } = D.favor, loser = foeOf(D, god);
    if (!D.runHelper || D.alone || D.gods || !helpRoll(roll, wins).together) return null;
    const choices = cast.filter(me => me.design.fight?.god && available(D, me))
      .sort((a, b) => apart(a, god) - apart(b, god));
    for (const me of choices) {
      if ([me, god].some(o => o.design.id === 'aphrodite') && [me, god].some(o => o.design.id === 'ares')) continue;
      const move = togetherOf(god, me), h = { me, move, room: Infinity };
      if (!move || !approach(D, h, god, loser)) continue;
      return bringGodFriend(D, h, god, loser);
    }
    return null;
  }

  async function bringGodFriend(D, h, god, loser) {
    D.help = h;
    book(D, h);
    try {
      while (!h.g && isCurrent(h.booked)) await tick(fighterOf(D, god).g);
      await withHelper(D, g => comeToHelp(D, g, loser, false));
      return await finishTogether(D, god, loser);
    } finally { h.closed = true; D.help = null; }
  }

  async function togetherOnce(D, g, gF, gFoe) {
    const move = togetherOf(g.me, gF.me);
    if (!move || !D.live() || !isCurrent(gF)) return false;
    D.favor = { winner: g.me };
    D.help = { me: gF.me, g: gF, move, apart: [], room: Infinity };
    const ended = await finishTogether(D, g.me, gFoe.me, true);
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
      if (t > .6 && other.pose.sit) {
        resetPose(other);
        setShape(other, 'normal', 'front');
        lookAt(other, me);
        fx.heart((me.x + other.x) / 2, me.y - height(me), me.s);
      }
    });
    me.pose.armL = me.pose.armR = 'side';
  }

  return { askForHelp, savesAphrodite, rescueClash, lastExchange, togetherOnce, ultraAppearance, recoverSpectator, remember, keepUltraFeet,
    joint: (D, ms) => withHelper(D, g => sideBlow(D, g, ms)) };
}
