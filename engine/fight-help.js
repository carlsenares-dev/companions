// A third companion in a duel has a run of its own. Only duels where a rescue
// is possible need this part. The ordinary moves come from the duel itself.
import { friendsOf } from './friends.js';
import { showsWholeAt } from './cover.js';
import { env, clamp, lerp, easeOut, tick, wait, animate, isCurrent, stoppable, Cancelled } from './core.js';
import { clockNow } from './clock.js';
import { cast, setShape, pulse, spotPoint, spotScale, snapShape, resetPose, landsOn, standHere } from './companion.js';
import { visibleOn, windowList } from './world.js';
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

export default function helpers({
  ASIDE, DASH, REACH, GOLD, SPARK, groundOf, baseUnder, span, half, bodyHalf, height, apart, inReach, crowded, roomToward,
  foeOf, fighterOf, meetsOf, keeper, arcHeight, floats, lookAt, face, step, bound, mark, bang, litUp,
  plains, flick, kitOf, timesOf, settled, helping, perform, both, awe, dazed, unleash, lastCounter, clashMoves, bow,
}) {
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
    const far = Math.hypot(me.x - x, me.y - y), ms = Math.max(260, far / S * 7);
    if (x < sp.lo || x > sp.hi || x < wide || x > env.W - wide ||
        !visibleOn(ledge, x, y, s) || !showsWholeAt(me, spot)) return null;
    let clearance = 0;
    for (const o of cast) {
      if (o === me || o.alpha < .5 || Math.abs(o.y - y) >= Math.max(height(me), height(o))) continue;
      const room = half(o) + wide;
      if (o !== god && Math.abs(o.x - x) < room + (D.fighters.includes(o) ? ASIDE : 2) * S) return null;
      if ((o.x - me.x) * (o.x - x) < 0) {
        // On the same surface the low ends of the arc, where it first and last
        // passes over a body, need room too.
        const edge = Math.min(Math.abs(o.x - me.x), Math.abs(o.x - x)) - room;
        const t = clamp(edge / Math.abs(x - me.x), .1, .5);
        clearance = Math.max(clearance, (height(o) + y - o.y + 2 * S) / (4 * t * (1 - t)));
      }
    }
    const leap = baseUnder(me).id !== ledge.id || clearance > 0;
    // Ask only within running distance. If the fighters have shifted since
    // the call, a leap over them can still reach the new spot in time
    // (bound takes at most 1050 ms, including takeoff and landing).
    if (ms > 1500 && !(D.help && leap)) return null;
    const high = leap ? arcHeight(y - me.y, Math.max(clearance, clamp(far * .16, 10 * S, 24 * S))) : 0;
    const windows = windowList();
    for (let t = .05; t < 1; t += .05) {
      const feet = lerp(me.y, y, t) - 4 * high * t * (1 - t);
      if (feet < height(me) || !visibleOn(ledge, lerp(me.x, x, t), feet, s, windows)) return null;
    }
    const reach = Math.sqrt(Math.max(0, (1500 * S / 7) ** 2 - (me.y - y) ** 2));
    const limit = side > 0 ? Math.min(sp.hi, me.x + reach) : Math.max(sp.lo, me.x - reach);
    return { spot, leap, ms, side, clearance, room: Math.max(0, side * (limit - x) - S) };
  }

  function askForHelp(D, target) {
    if (D.help || !D.runHelper || !D.live()) return false;
    const rescue = target?.design.id === 'aphrodite', f = D.favor;
    if (!rescue && (!f || f.checked)) return false;
    const god = rescue ? foeOf(D, target) : f.god, other = foeOf(D, god);
    const roll = rescue ? { help: true, small: true } : helpRoll(f.roll, f.wins);
    if (!rescue) f.checked = true;
    if (!roll.help) return false;
    const friends = rescue ? ['ares'] : friendsOf(other.design.id);
    const options = [];
    for (const me of cast) {
      const watching = D.watchRuns?.get(me), friend = friends.includes(me.design.id);
      if (D.fighters.includes(me) || (rescue ? !friend : me.design.fight?.god || (!friend && (f.wins < 3 || !watching)))) continue;
      if (!(watching ? isCurrent(watching) : me.idle) || me.moving || me.evil || me.held || me.sleeping || me.atHome ||
          me.dancing || me.riding || me.alpha < .5 || me.anchor?.rest === 'hang' || !can(me, 'fight.duel') || D.canHelp?.(me) === false) continue;
      const route = wayIn(D, me, god);
      if (route) options.push({ me, friend, distance: apart(me, other), room: route.room });
    }
    const h = options.sort((a, b) => b.friend - a.friend || a.distance - b.distance)[0];
    if (!h) return false;
    const { me } = h;
    if (rescue) { D.gods = null; D.favor = { god, checked: true }; }
    Object.assign(D.favor, { helper: me, winner: roll.small ? other : god });
    D.help = h;
    h.together = roll.together;
    h.flies = floats(me);
    h.apart = D.fighters.map(o => keeper(o, me, { room: (who, way) => who === o ? 0 : who.anchor ? roomToward(me, way, D) : Infinity }));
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
    return true;
  }

  // The helper can go away at any frame without cancelling the two fighters.
  async function withHelper(D, move) {
    if (!helping(D)) return;
    const h = D.help;
    h.work = move(h.g).catch(e => { if (!(e instanceof Cancelled)) throw e; });
    await h.work;
  }

  // The last exchange starts only once the old runs (including watch) have let go.
  async function comeToHelp(D, g) {
    const h = D.help, { me } = g, { god } = D.favor;
    const route = wayIn(D, me, god);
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

  async function helpedExchange(D) {
    const { god, winner } = D.favor, other = foeOf(D, god), loser = foeOf(D, winner), h = D.help;
    const by = fighterOf(D, god).g, small = fighterOf(D, other).g;
    // Ares may have come at the very impact of a big attack on Aphrodite.
    if (D.ultra) D.ultra = null;
    face(god, other);
    face(other, god);
    while (!h.g && isCurrent(h.booked)) await tick(by);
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
      await perform(D, other, 'counter', g => lastCounter(D, g), true);
      if (!D.live() || fighterOf(D, god).hp > 0) return false;
      const cheer = async (g, friend) => {
        const me = g.me;
        face(me, friend);
        Object.assign(me.pose, { armL: 'up', armR: 'up' });
        fx.burst(me.x, me.y - height(me), me.s, GOLD, 15, 11, 24, 680);
        await happyHop(g, 2);
        resetPose(me);
      };
      const how = meetsOf(god)?.clash;
      D.bowed = true;
      await both(how ? clashMoves(how).kneels(D, by, true) : bow(by, other),
        cheer(small, helping(D) ? h.me : god), withHelper(D, g => { h.cheered = true; return cheer(g, other); }));
    }
    D.settled = { winner, loser, assisted: true, ...(loser.evil && { ko: true }) };
    return D.live() && fighterOf(D, loser).hp <= 0;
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

  return { askForHelp, helpedExchange, joint: (D, ms) => withHelper(D, g => sideBlow(D, g, ms)) };
}
