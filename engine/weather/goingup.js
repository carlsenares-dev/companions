// Companions go up into the snow. Most of them stand inside a window, where none lies, and see it lie on the edges above them. So one goes up there and plays in it, or two go to the same
// edge and have a snowball fight or build a snowman there. Whoever stands in it already has things of its own to do (moves.js); a friend can come to it.
//
// There is one such way at a time on the page, a little while after the last one, and nobody goes where the pointer is. When two may do something is the page's to say (index.js: `due`), and how
// readily anybody does goes by its own level, as with everything it does next (engine/acts.js). The numbers are `up` in snow.js, lengths in units.
import { env, isCurrent, rand, tick, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { bodyAt, cast, spotPoint, spotScale } from '../companion.js';
import { hooks } from '../hooks.js';
import { can } from '../catalog.js';
import { gatherings } from '../activity.js';
import { chooseSpot, findSpots, goNear, lookAround, standHere } from '../acts.js';
import { baseOf, travelTo } from '../travel.js';
import { busyIn } from '../world.js';
import { eyesOn, pointerAt } from '../pointer.js';
import { sameSurface } from '../abilities/company.js';
import { fightBegins } from '../abilities/snowballfight.js';
import { snowFight } from './fight.js';
import { alone, enough, had, inIt, standsInIt } from './moves.js';

// lies(): whether there is snow deep enough to play in anywhere. due(): what two could do now, { fight, man, first: whether it's the first fight in this snowfall }.
// places(ledge, two, stays): where on an edge they could build a snowman (building.js, placesFor); builds(tokens): they build one where they are; whether it came to that.
export function createGoingUp({ kind, lies, due, places, builds }) {
  const { up: own, playing } = kind;
  let out = null, over = -Infinity;                      // the run of whoever is on such a way now; since when nobody is
  let none = -Infinity;                                  // when there was no place for a snowman anywhere

  const nobody = () => !(out && isCurrent(out)) && clockNow() - over >= own.after * Math.min(gatherings().wait, own.slowest);
  async function onTheWay(g, does) {
    out = g;
    try { return await does(); } finally { if (out === g) { out = null; over = clockNow(); } }
  }

  // ---------- where ----------
  // Every few units of an edge where there is enough to play in.
  function snowyOn(ledge) {
    const q = ledge.geom(), step = own.every * env.S, all = [];
    if (q) for (let x = q.x1 + step / 2; x < q.x2; x += step) if (hooks.weather.depthAt(ledge, x) >= playing.deep) all.push(x);
    return all;
  }
  // The edges with some that it could stand on, each with those of them that nobody else is close to: [{ ledge, y, xs }]. (As findSpots has it. Looked at first: only a few places are tried.)
  function edgesFor(me) {
    const others = cast.filter(o => o !== me && o.anchor);
    return findSpots(me, { filter: ledge => snowyOn(ledge).length > 0 }).filter(({ spot }) => spot.rest !== 'lean').map(({ spot: { ledge }, y }) => (
      { ledge, y, xs: snowyOn(ledge).filter(x => !others.some(o => Math.hypot(o.x - x, o.y - y) < own.room * env.S)) }));
  }
  const standsAt = (me, ledge, x) => standsInIt(me) && baseOf(me.anchor).id === ledge.id && Math.abs(me.x - x) < env.S;
  // Its spot there, or null where it can't stand just there.
  function spotAt(me, ledge, x) {
    if (standsAt(me, ledge, x)) return me.anchor;
    const found = findSpots(me, { filter: one => one.id === ledge.id, near: { x, y: 0 } }).find(({ spot }) => spot.ledge.id === ledge.id && spot.rest !== 'lean');
    return found && Math.abs(found.x - x) < env.S ? { ...found.spot, rest: 'stand' } : null;
  }
  // How far the pointer is from everything that stands on an edge between x1 and x2 (page pixels).
  function pointerFrom(x1, x2, y) {
    const p = pointerAt();
    return p ? Math.hypot(Math.max(x1 - p.x, 0, p.x - x2), Math.max(y - own.tall * env.S - p.y, 0, p.y - y)) : Infinity;
  }
  const wide = me => me.shape.bw / 2 * me.s;

  // The nearest places first, more or less; `near`: those about so far from a point that a ball can be thrown over to it, and not in its way.
  function placeFor(me, near = null) {
    const all = edgesFor(me).flatMap(({ ledge, y, xs }) => xs.map(x => ({ ledge, x, y })))
      .filter(({ x, y }) => pointerFrom(x - wide(me), x + wide(me), y) >= (near ? own.beside : own.keeps) * env.S)
      .map(one => ({ ...one, costs: near ? Math.abs(Math.hypot(one.x - near.x, one.y - near.y) - own.from * env.S) : Math.hypot(one.x - me.x, one.y - me.y) * rand(0.6, 1.4) }))
      .sort((a, b) => a.costs - b.costs);
    for (const { ledge, x } of all.slice(0, own.tries)) { const spot = spotAt(me, ledge, x); if (spot) return spot; }
    return null;
  }

  // Two on the same edge, far enough from each other: [its spot, the friend's], or null.
  function placesFor(me, friend) {
    const { S } = env, theirs = edgesFor(friend), [least, likes, most] = own.apart.map(far => far * me.s), room = wide(me) + wide(friend), all = [];
    for (const { ledge, y, xs } of edgesFor(me)) {
      const its = theirs.find(edge => edge.ledge.id === ledge.id);
      if (!its) continue;
      const stays = one => (standsInIt(one) && baseOf(one.anchor).id === ledge.id ? [one.x] : []);
      const meFirst = me.x <= friend.x, [left, right] = meFirst ? [me, friend] : [friend, me], [as, bs] = meFirst ? [xs, its.xs] : [its.xs, xs];
      const others = othersOn(ledge, me, friend).map(o => o.x);      // (nobody stands between them)
      for (const a of [...as, ...stays(left)]) for (const b of [...bs, ...stays(right)]) {
        const far = b - a;
        if (far < Math.max(least, room + least / 2) || far > most || pointerFrom(a - wide(left), b + wide(right), y) < own.keeps * S || others.some(x => x > a && x < b)) continue;
        all.push({ ledge, xs: meFirst ? [a, b] : [b, a], costs: Math.hypot(a - left.x, y - left.y) + Math.hypot(b - right.x, y - right.y) + Math.abs(far - likes) });
      }
    }
    return bestOf(all, me, friend);
  }
  // For a snowman: where there is room for one and for both beside it, and enough snow, better not close to the end of an edge. Whoever stands there and is free steps aside.
  function placesForMan(me, friend) {
    const { S } = env, theirs = edgesFor(friend), all = [], stays = o => !canGo(o, me);
    for (const { ledge, y } of edgesFor(me)) {
      if (!theirs.some(edge => edge.ledge.id === ledge.id)) continue;
      const q = ledge.geom(), here = othersOn(ledge, me, friend), ups = Math.abs(y - me.y) + Math.abs(y - friend.y);
      for (const { x, at, small, costs } of places(ledge, [me, friend], stays)) {
        const from = Math.min(...at), to = Math.max(...at), wider = Math.max(wide(me), wide(friend));
        if (pointerFrom(from - wider, to + wider, y) < own.keeps * S || at.some(x => hooks.weather.depthAt(ledge, x) < playing.deep)) continue;
        all.push({ ledge, xs: at, costs: costs + ups + (small ? own.smaller * S : 0) + own.aside * S * here.filter(o => o.x > from - own.clears * S && o.x < to + own.clears * S).length
          + 4 * (Math.max(0, own.ends * S - (x - q.x1)) + Math.max(0, own.ends * S - (q.x2 - x))) });
      }
    }
    // (Whoever stands there now is one of the two or steps aside; those who stay have been left out.)
    const spotOf = (one, ledge, x) => (standsAt(one, ledge, x) ? one.anchor : busyIn(bodyAt(one, x, ledge.geom().y, spotScale(one, { ledge }))) ? null : { ledge, dx: x - ledge.geom().x1, rest: 'stand' });
    return bestOf(all, me, friend, spotOf);
  }
  const othersOn = (ledge, me, friend) => cast.filter(o => o !== me && o !== friend && o.anchor && baseOf(o.anchor).id === ledge.id);
  // The first of them, by what they cost, where both can stand.
  function bestOf(all, me, friend, spotOf = spotAt) {
    all.sort((a, b) => a.costs - b.costs);
    for (const { ledge, xs: [x1, x2] } of all.slice(0, own.tries)) {
      const mine = spotOf(me, ledge, x1), other = mine && spotOf(friend, ledge, x2);
      if (other) return [mine, other];
    }
    return null;
  }

  // ---------- who ----------
  // Whether that one is free: then it can be asked, and steps aside when it stands in the way (hooks.makeRoom).
  const canGo = (o, me) => hooks.joins?.(o, me) ?? false;
  // (For the snowman, which there is once in a snowfall, also those that have just done something in the snow: where many are, that's nearly everybody.)
  const joins = (o, me, man) => o !== me && can(o, 'weather') && !o.evil && (man || !had(o)) && canGo(o, me);
  const friendsOf = (me, man) => cast.filter(o => joins(o, me, man)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));

  // What two could do now. (Not a snowman when there was no place for one just now.)
  const forTwo = () => { const now = due(); return { ...now, man: now.man && clockNow() - none >= own.later }; };
  // What it could do next, for nextThings (engine/acts.js). `has`: what there is to do for it where it stands: { friend: something with a friend, man: a snowman }. It needs nobody to come up for that.
  function things(me, share, has = {}) {
    if (me.evil || !nobody() || !lies()) return [];
    const now = forTwo(), rested = !had(me), man = now.man && !has.man, two = (man || (now.fight && rested && !has.friend)) && friendsOf(me, man).length > 0;
    return [...(standsInIt(me) || !rested ? [] : [['weather', share, goes, 2]]), ...(two ? [['weather', share * (man || now.first ? own.eager : 1), withFriend, 2]] : [])];
  }

  // ---------- what they do ----------
  const goesTo = (g, spot) => (spot === g.me.anchor ? null : travelTo(spot, g));
  // Alone: up there, and one of the things it does in the snow.
  async function goes(g) {
    const { me } = g, spot = placeFor(me);
    if (!spot) { await lookAround(g); return; }
    await onTheWay(g, async () => {
      await goesTo(g, spot);
      if (!standsInIt(me)) return;
      enough(me);
      await alone(g);
    });
  }
  async function withFriend(g) {
    const { me } = g, { man, fight } = forTwo(), rested = !had(me);
    const asks = (its, man) => friendsOf(me, man).slice(0, own.asks).some(friend => { const spots = its(me, friend); return spots && hooks.playWith?.(me, [friend], gs => onTheWay(gs[0], () => meet(gs, spots, man))); });
    if (man && asks(placesForMan, true)) return;
    if (man) none = clockNow();
    if (fight && rested && asks(placesFor, false)) return;
    await (standsInIt(me) || !rested ? lookAround(g) : goes(g));
  }
  // Whoever is in the way of the two on that edge, between those points and a little beyond, goes to the nearest place that isn't on it.
  function clears(gs, ledge, [a, b] = gs.map(({ me: { x, y } }) => ({ x, y }))) {
    const elsewhere = g => { const { me } = g, spot = chooseSpot(me, { filter: one => one.id !== ledge.id, near: { x: me.x, y: me.y } }); return spot ? travelTo(spot, g) : goNear(g); };
    const all = gs.map(g => g.me), n = Math.ceil(Math.abs(b.x - a.x) / (own.clears * env.S));
    for (let k = 0; k <= n; k++) all.push({ x: a.x + (b.x - a.x) * k / Math.max(1, n), y: a.y });
    hooks.makeRoom?.(all, own.clears * env.S, elsewhere);
  }
  // Each to its place, the first one there looks where the other one is. Then what there is for two; and if that can't be any more, each does something by itself.
  async function meet(gs, spots, man) {
    const [me, friend] = gs.map(g => g.me), there = [false, false];
    if (man) clears(gs, baseOf(spots[0]), spots.map(spot => spotPoint(me, spot)));
    await Promise.all(gs.map(async (g, i) => {
      await goesTo(g, spots[i]);
      there[i] = true;
      while (!there[1 - i]) { eyesOn(g.me, gs[1 - i].me); await tick(g); }
    }));
    for (const one of [me, friend]) { standHere(one); one.pose.eyes = 'center'; }
    const both = standsInIt(me) && sameSurface(me, friend) && standsInIt(friend);
    for (const one of [me, friend]) if (standsInIt(one)) enough(one);
    if (both && man) {
      // (Somebody may still be on its way out of there, or have come meanwhile.)
      for (let now = clockNow(), until = now + own.waits, asked = -Infinity; due().man && now < until; now = clockNow()) {
        if (await builds(gs)) return;
        if (now - asked > own.waits / 3) { asked = now; clears(gs, baseOf(me.anchor)); }
        for (const [i, g] of gs.entries()) eyesOn(g.me, gs[1 - i].me);
        await Promise.all(gs.map(g => wait(own.looks, g)));
      }
    }
    if (both && due().fight && inIt(me, friend)) { fightBegins(); await snowFight(...gs); return; }
    await Promise.all(gs.map(g => (standsInIt(g.me) ? alone(g) : lookAround(g))));
  }

  return {
    things,
    // For the first snowball (offers.js): a place in the snow from which this one can bring the pointer one, or null; and its way there: whether it stands in the snow then.
    placeBeside: (me, p) => (nobody() && !me.evil && !standsInIt(me) ? placeFor(me, p) : null),
    goesUp: (g, spot) => onTheWay(g, async () => { await goesTo(g, spot); return standsInIt(g.me); }),
    // Where they'd go now. (Only to look at.)
    placesFor, placesForMan, placeFor, pointOf: (me, spot) => spotPoint(me, spot),
  };
}
