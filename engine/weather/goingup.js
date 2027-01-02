// Companions go up into the snow. Most of them stand inside a window, where none lies, and see it lie on the edges above them. So one goes up there and plays in it, or two go to the same
// edge and have a snowball fight or build a snowman there. Whoever stands in it already has things of its own to do (moves.js); a friend can come to it.
//
// There is one such way at a time on the page, a little while after the last one, and nobody goes where the pointer is. When two may do something is the page's to say (index.js: `due`), and how
// readily anybody does goes by its own level, as with everything it does next (engine/acts.js). The numbers are `up` in snow.js, lengths in units.
//
// And somebody may want to see a fight or a snowman, by those they name (a Show me: `plays`). Then neither the pace counts nor the pointer, and it is that or nothing.
import { canMakeRoom } from '../records.js';
import { admit, during, env, isCurrent, rand, tick, wait, why } from '../core.js';
import { clockNow } from '../clock.js';
import { bodyAt, cast, fits, spotPoint, spotScale } from '../companion.js';
import { hooks } from '../hooks.js';
import { can } from '../catalog.js';
import { gatherings } from '../activity.js';
import { modeOf } from '../modes.js';
import { chooseSpot, findSpots, goNear, lookAround, standHere } from '../acts.js';
import { baseOf, travelTo, quietTrips } from '../travel.js';
import { busyIn, discoverLedges } from '../world.js';
import { eyesOn } from '../pointer-moves.js';
import { pointerAt } from '../pointer.js';
import { sameSurface } from '../abilities/company.js';
import { fightBegins } from '../abilities/snowballfight.js';
import { fightsWithin, snowFight } from './fight.js';
import { isHidden, whileAllSeen } from './hidden.js';
import { alone, bothHaveSnow, canCome, canLie, enough, friendFor, had, inIt, isAsked, onItsOwn, showsAt, snowFor, soloPlay, standsInIt } from './moves.js';

const FAR = 1e6;                                          // (farther than any page is wide: more than all else that makes a place worse)

// lies(): whether there is snow deep enough to play in anywhere. due(): what two could do now, { fight, man, first: whether it's the first fight in this snowfall }.
// places(ledge, builders, stays, how): where on an edge they could build a snowman (building.js, placesFor); builds(tokens, big): they build one where they are, beside that one of the person's own or (null) beside none of those; whether it came
// to that. isParent(big): whether that one still gets one beside it. buildsAsked(tokens, begins, waits): the same for
// those who were asked to, begins() as it begins; `waits`: more snow is still to come there, so nothing where a larger one only needs that. sites(ledge, x1, x2): whether a snowman is being built there, inFront(ledge, x1, x2): whether who stands there would hide one, across(me, friend): where those two stand, between them, or close behind one of them. thrower(): who throws a snowball at somebody just now, or null: they wait for that.
export function createGoingUp({ kind, lies, due, places, isParent, builds, buildsAsked, sites, inFront, across, thrower }) {
  const { up: own, playing } = kind;
  let out = null, over = -Infinity;                      // the run of whoever is on such a way now; since when nobody is
  let none = -Infinity;                                  // when there was no place for a snowman anywhere
  let choice = null;                                     // a play that somebody chose, from when they set out for it: { g: whose run, what }

  const nobody = () => !(out && isCurrent(out)) && clockNow() - over >= own.after * Math.min(gatherings().wait, own.slowest);
  async function onTheWay(g, does) {
    out = g;
    try { return await does(); } finally { if (out === g) { out = null; over = clockNow(); } }
  }

  // ---------- where ----------
  // Whether there is enough to play in on a place, to be seen there, too; or could be, for those who were asked to.
  const isSnowy = (ledge, x) => hooks.weather.depthAt(ledge, x) >= playing.deep && showsAt(ledge, x);
  // Every few units of an edge where that is so.
  function snowyOn(ledge, is = isSnowy) {
    const q = ledge.geom(), step = own.every * env.S, all = [];
    if (q) for (let x = q.x1 + step / 2; x < q.x2; x += step) if (is(ledge, x)) all.push(x);
    return all;
  }
  // The edges with some that it could stand on, each with those of them that nobody else is close to: [{ ledge, y, xs }]. (As findSpots has it. Looked at first: only a few places are tried.)
  function edgesFor(me) {
    const others = cast.filter(o => o !== me && o.anchor);
    return findSpots(me, { filter: ledge => snowyOn(ledge).length > 0 }).filter(({ spot }) => spot.rest !== 'lean').map(({ spot: { ledge }, y }) => (
      { ledge, y, xs: snowyOn(ledge).filter(x => !others.some(o => Math.hypot(o.x - x, o.y - y) < own.room * env.S)) }));
  }
  // The same for those who were asked to: every edge where it `is` so, and only from who won't step aside there is a distance to keep.
  function edgesAsked(me, all, is) {
    const others = cast.filter(o => !all.includes(o) && o.anchor && !canGo(o));
    return discoverLedges().filter(ledge => ledge.kind !== 'pill' && ledge.geom() && fits(me, ledge)).map(ledge => ({ ledge, y: ledge.geom().y,
      xs: snowyOn(ledge, is).filter(x => !others.some(o => Math.hypot(o.x - x, o.y - ledge.geom().y) < own.room * env.S)) })).filter(({ xs }) => xs.length);
  }
  const standsAt = (me, ledge, x) => standsInIt(me) && baseOf(me.anchor).id === ledge.id && Math.abs(me.x - x) < env.S;
  // Its spot there, or null where it can't stand just there, `apart` from everybody else.
  function spotAt(me, ledge, x, apart) {
    if (standsAt(me, ledge, x)) return me.anchor;
    const found = findSpots(me, { filter: one => one.id === ledge.id, near: { x, y: 0 }, apart }).find(({ spot }) => spot.ledge.id === ledge.id && spot.rest !== 'lean');
    return found && Math.abs(found.x - x) < env.S ? { ...found.spot, rest: 'stand' } : null;
  }
  // How far the pointer is from everything that stands on an edge between x1 and x2 (page pixels).
  function pointerFrom(x1, x2, y) {
    const p = pointerAt();
    return p ? Math.hypot(Math.max(x1 - p.x, 0, p.x - x2), Math.max(y - own.tall * env.S - p.y, 0, p.y - y)) : Infinity;
  }
  const wide = me => me.shape.bw / 2 * me.s;

  // The nearest places first, more or less; `near`: those about so far from a point that a ball can be thrown over to it, and not in its way. Those that are `clear` ({ ledge, x, y }) come before any other.
  function placeFor(me, near = null, clear = null) {
    const all = edgesFor(me).flatMap(({ ledge, y, xs }) => xs.map(x => ({ ledge, x, y })))
      .filter(({ x, y }) => pointerFrom(x - wide(me), x + wide(me), y) >= (near ? own.beside : own.keeps) * env.S)
      .map(one => ({ ...one, costs: near ? Math.abs(Math.hypot(one.x - near.x, one.y - near.y) - own.from * env.S) : Math.hypot(one.x - me.x, one.y - me.y) * rand(0.6, 1.4), worse: !!clear && !clear(one) }))
      .sort((a, b) => a.worse - b.worse || a.costs - b.costs);
    for (const { ledge, x } of all.slice(0, own.tries)) { const spot = spotAt(me, ledge, x); if (spot) return spot; }
    return null;
  }

  // Two on the same edge, far enough from each other and better not in front of a snowman: [its spot, the friend's], or null. `asked`: where, for two who were asked to (isSnowy, canLie or canCome).
  function placesFor([me, friend], asked = null) {
    const { S } = env, edgesOf = one => (asked ? edgesAsked(one, [me, friend], asked) : edgesFor(one)), theirs = edgesOf(friend), [least, likes, most] = own.apart.map(far => far * me.s), room = wide(me) + wide(friend), all = [];
    for (const { ledge, y, xs } of edgesOf(me)) {
      const its = theirs.find(edge => edge.ledge.id === ledge.id);
      if (!its) continue;
      const stays = one => (standsInIt(one) && baseOf(one.anchor).id === ledge.id ? [one.x] : []);
      const meFirst = me.x <= friend.x, [left, right] = meFirst ? [me, friend] : [friend, me], [as, bs] = meFirst ? [xs, its.xs] : [its.xs, xs];
      const others = othersOn(ledge, [me, friend]).filter(o => !asked || !canGo(o)).map(o => o.x);      // (nobody stands between them)
      // (Each has snow for a ball there, on the other one's side: bothHaveSnow asks for that. Or some could come.)
      const has = (one, side) => x => (asked && asked !== isSnowy) || snowFor(one, side, { ledge, x });
      const lefts = [...as, ...stays(left)].filter(has(left, 1)), rights = [...bs, ...stays(right)].filter(has(right, -1));
      for (const a of lefts) for (const b of rights) {
        const far = b - a;
        if (far < Math.max(least, room + least / 2) || far > most || (!asked && pointerFrom(a - wide(left), b + wide(right), y) < own.keeps * S) || others.some(x => x > a && x < b) || sites(ledge, a - fightsWithin(left), b + fightsWithin(right))) continue;
        // (Whoever asked for it waits for the one that has farther to go: they meet halfway.)
        const ways = [Math.hypot(a - left.x, y - left.y), Math.hypot(b - right.x, y - right.y)];
        all.push({ ledge, xs: meFirst ? [a, b] : [b, a], costs: ways[0] + ways[1] + (asked ? Math.max(...ways) : 0) + Math.abs(far - likes)
          + own.hides * S * (inFront(ledge, a - wide(left), a + wide(left)) + inFront(ledge, b - wide(right), b + wide(right))) });
      }
    }
    return bestOf(all, [me, friend], asked ? (one, ledge, x) => spotAt(one, ledge, x, 0) : spotAt, asked ? all.length : own.tries, asked);
  }
  // For a snowman: where there is room for one and for both beside it, and enough snow, better not close to the end of an edge. Whoever stands there and is free steps aside. (`asked`: see placesFor; one alone
  // can be, too, and it is where there is room for the largest one.) `big` of what this gives: the one of the person's own that it is to be beside, or null; `site`: from where to where it goes on, with some room (page pixels).
  function placesForMan(builders, asked = null) {
    const { S } = env, [me] = builders, edgesOf = one => (asked ? edgesAsked(one, builders, asked) : edgesFor(one)), others = builders.slice(1).map(edgesOf), all = [], stays = o => !canGo(o, asked ? null : me);
    const how = asked ? { asked: true, enough: 0 } : {}, smaller = asked ? FAR : own.other * S, round = kind.above.least / 2;
    for (const { ledge, y } of edgesOf(me)) {
      if (!others.every(edges => edges.some(edge => edge.ledge.id === ledge.id))) continue;
      const q = ledge.geom(), here = othersOn(ledge, builders), ups = builders.reduce((sum, one) => sum + Math.abs(y - one.y), 0);
      for (const { x, at, big, after, costs } of places(ledge, builders, stays, how)) {
        const from = Math.min(...at), to = Math.max(...at), wider = Math.max(...builders.map(wide));
        if ((!asked && pointerFrom(from - wider, to + wider, y) < own.keeps * S) || !at.every(x => (asked ?? isSnowy)(ledge, x))) continue;
        all.push({ ledge, xs: at, big, site: [Math.min(from, x) - round * S, Math.max(to, x) + round * S], costs: costs + ups + after * smaller + own.aside * S * here.filter(o => o.x > from - own.clears * S && o.x < to + own.clears * S).length
          + 4 * (Math.max(0, own.ends * S - (x - q.x1)) + Math.max(0, own.ends * S - (q.x2 - x))) });
      }
    }
    // (Whoever stands there now is one of them or steps aside; those who stay have been left out.)
    const spotOf = (one, ledge, x) => (standsAt(one, ledge, x) ? one.anchor : busyIn(bodyAt(one, x, ledge.geom().y, spotScale(one, { ledge }))) ? null : { ledge, dx: x - ledge.geom().x1, rest: 'stand' });
    return bestOf(all, builders, spotOf, asked ? all.length : own.tries, true);
  }
  const othersOn = (ledge, these) => cast.filter(o => !these.includes(o) && o.anchor && baseOf(o.anchor).id === ledge.id);
  // The first of them, by what they cost, where all of these can stand: each one's spot, or null.
  function bestOf(all, these, spotOf, tries, clears) {
    all.sort((a, b) => a.costs - b.costs);
    for (const { ledge, xs, big = null, site = null } of all.slice(0, tries)) {
      const spots = Object.assign([], { big, site });
      for (const [i, one] of these.entries()) { const spot = spotOf(one, ledge, xs[i]); if (!spot) break; spots.push(spot); }
      if (spots.length === these.length && (!clears || hasSpace(these, spots))) return spots;
    }
    return null;
  }

  // ---------- who ----------
  // Whether that one is free: then it can be asked, and steps aside when it stands in the way (hooks.makeRoom).
  // (For two who were asked to nobody else joins in with them, but who is free steps aside all the same: no `me`.)
  const canGo = (o, me = null) => hooks.joins?.(o, me) ?? false;
  // (For the snowman, which there is once in a snowfall, also those that have just done something in the snow: where many are, that's nearly everybody.)
  const joins = (o, me, man) => o !== me && can(o, 'weather', isAsked(me)) && !o.evil && (man || !had(o)) && canGo(o, me);
  const friendsOf = (me, man) => cast.filter(o => joins(o, me, man)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));

  // What two could do now. (Not a snowman when there was no place for one just now.)
  const forTwo = () => { const now = due(); return { ...now, man: now.man && clockNow() - none >= own.later }; };
  const noSite = () => { none = clockNow(); };
  // Ask about the play before looking for a site or borrowing a friend.
  // The trip itself is quieter. The turn can change on the way there.
  const permits = (me, id, friend) => why(me, { id, turn: true }, friend ? [friend] : []);
  const partners = (me, man) => friendsOf(me, man).filter(o => permits(me, man ? 'snowman' : 'snowFight', o));
  // What it could do next, for nextThings (engine/acts.js). `has`: what there is to do for it where it stands: { friend: something with a friend, man: a snowman }. It needs nobody to come up for that.
  function things(me, share, has = {}, draw) {
    if (me.evil || !nobody() || !lies()) return [];
    const now = forTwo(), rested = !had(me), man = now.man && !has.man;
    const sole = man && onItsOwn(me) && permits(me, 'snowman') && placesForMan([me]);
    const pair = man && partners(me, true).length > 0;
    const two = pair || (now.fight && rested && !has.friend && partners(me, false).length > 0);
    // A failed search (null) belongs to this draw, even when it picks a walk.
    // Just looking, or refusing the draw, leaves the next search due.
    if (sole === null && draw) draw.noSite = noSite;
    const solo = sole || (rested && !standsInIt(me) && permits(me, 'snowball'));
    return [...(solo ? [['weather', share * (sole ? own.eager : 1), goes, 2]] : []), ...(two ? [['weather', share * (pair || now.first ? own.eager : 1), withFriend, 2, 'up', undefined, true]] : [])];
  }

  // ---------- what they do ----------
  const goesTo = (g, spot) => (spot === g.me.anchor ? null : travelTo(spot, g));
  // Alone: up there, and one of the things it does in the snow; with nobody else on the page to build one with, this snowfall's snowman, where there is a place for it.
  async function goes(g) {
    const { me } = g, site = onItsOwn(me) && forTwo().man && permits(me, 'snowman') && placesForMan([me]);
    if (!site && !permits(me, 'snowball')) return;
    if (site === null) noSite();
    const spot = site?.[0] || (had(me) ? null : placeFor(me));
    if (!spot) { await lookAround(g); return; }
    await onTheWay(g, async () => {
      if (quietTrips(me)) {
        const trip = admit(me, site ? 'snowman' : 'snowball');
        if (!trip) return;
        await during(g, trip, () => goesTo(g, spot));
      } else await goesTo(g, spot);
      if (!standsInIt(me)) return;
      const decision = admit(me, site ? 'snowman' : 'snowball');
      if (!decision) return;
      if (site) {
        enough(me);
        if (await during(g, decision, () => buildsHere([g], site.big))) return;
      }
      await during(g, site ? 'snowball' : decision, site ? alone : soloPlay(me));
    });
  }
  // The snowman, by those who have come for it, as soon as it can be. (Somebody may still be on its way out of there, or have come meanwhile.) One beside one of the person's own only for as long as that is still one for it.
  async function buildsHere(gs, big) {
    for (let now = clockNow(), until = now + own.waits, asked = -Infinity; due().man && (!big || isParent(big, gs.length === 1)) && now < until; now = clockNow()) {
      if (await builds(gs, big)) return true;
      if (now - asked > own.waits / 3) { asked = now; if (clears(gs, baseOf(gs[0].me.anchor), gs.length > 1 ? undefined : roomFor([gs[0].me])) === false) return false; }
      if (gs.length > 1) for (const [i, g] of gs.entries()) eyesOn(g.me, gs[1 - i].me); else gs[0].me.pose.eyes = 'down';
      await Promise.all(gs.map(g => wait(own.looks, g)));
    }
    return false;
  }
  async function withFriend(g) {
    const { me } = g, { man, fight } = forTwo(), rested = !had(me);
    let tried = !modeOf(me);
    const asks = (its, man) => {
      let found = false;
      const friends = partners(me, man);
      if (!friends.length && modeOf(me)) return false;
      tried = true;
      for (const friend of friends.slice(0, own.asks)) {
        const spots = its([me, friend]);
        if (!spots) continue;
        found = true;
        const options = quietTrips(me) ? { what: { id: man ? 'snowman' : 'snowFight', turn: true } } : undefined;
        if (hooks.playWith?.(me, [friend], whileAllSeen(gs => onTheWay(gs[0], () => meet(gs, spots, man))), options)) return true;
      }
      if (!found && man) noSite();
      return false;
    };
    if (man && asks(placesForMan, true)) return;
    if (fight && rested && asks(placesFor, false)) return;
    if (!tried) return;
    await (standsInIt(me) || !rested ? lookAround(g) : during(g, 'up', goes));
  }
  // Whoever is in the way of the two on that edge, between those points and a little beyond, goes to the nearest place that isn't on it. (`anywhere`: or to any other one, where the floor below is behind the window, say.)
  function clears(gs, ledge, [a, b] = gs.map(({ me: { x, y } }) => ({ x, y })), anywhere = false) {
    const filter = one => one.id !== ledge.id;
    const elsewhere = g => { const { me } = g, spot = chooseSpot(me, { filter, near: { x: me.x, y: me.y } }) ?? (anywhere ? chooseSpot(me, { filter }) : null); return spot ? travelTo(spot, g) : goNear(g); };
    return hooks.makeRoom?.(footprint(gs.map(g => g.me), [a, b]), own.clears * env.S, elsewhere);
  }
  function hasSpace(all, spots) {
    if (!modeOf(all[0])) return true;
    const points = spots.map((spot, i) => spotPoint(all[i], spot));
    return points.every(Boolean) && canMakeRoom(footprint(all, roomFor(points)), own.clears * env.S);
  }
  function footprint(players, [a, b]) {
    const all = [...players], n = Math.ceil(Math.abs(b.x - a.x) / (own.clears * env.S));
    for (let k = 0; k <= n; k++) all.push({ x: a.x + (b.x - a.x) * k / Math.max(1, n), y: a.y });
    return all;
  }
  // Each to its place, the first one there looks where the other one is.
  function gather(gs, spots) {
    const there = gs.map(() => false);
    return Promise.all(gs.map(async (g, i) => {
      await goesTo(g, spots[i]);
      there[i] = true;
      while (!there.every(Boolean)) { eyesOn(g.me, gs[1 - i].me); await tick(g); }
    }));
  }
  const areThere = gs => { for (const { me } of gs) { standHere(me); me.pose.eyes = 'center'; } };
  // They come together there. Then what there is for two; and if that can't be any more, each does something by itself.
  async function meet(gs, spots, man) {
    const [me, friend] = gs.map(g => g.me);
    const places = spots.map(spot => spotPoint(me, spot));
    if (!places.every(Boolean)) return;                    // (what they were to go to is gone by now)
    if (man && clears(gs, baseOf(spots[0]), places) === false) return;
    await gather(gs, spots); areThere(gs);
    const both = standsInIt(me) && sameSurface(me, friend) && standsInIt(friend);
    const decision = both && admit(me, man ? 'snowman' : 'snowFight', [friend]);
    if (both && !decision) return;
    const solo = gs.map(({ me }) => !both && standsInIt(me) && admit(me, 'snowball'));
    const plays = gs.map(({ me }, i) => {
      if (!both) return solo[i] && soloPlay(me);
      enough(me, !man && due().fight ? kind.playing.rematch : undefined);
      return alone;
    });
    if (both && man && await during(gs[0], decision, () => buildsHere(gs, spots.big))) return;
    if (both && due().fight && inIt(me, friend) && bothHaveSnow(me, friend) && !across(me, friend)) {
      await during(gs[0], man ? 'snowFight' : decision, () => { fightBegins(); return snowFight(...gs); }, [friend]);
      return;
    }
    await Promise.all(gs.map((g, i) => {
      // The snow can go while they wait for room to build.
      if (!standsInIt(g.me)) return lookAround(g);
      const play = both ? 'snowball' : solo[i];
      return play && during(g, play, plays[i]);
    }));
  }

  // ---------- asked for by name ----------
  // `what`: a 'fight' with that friend (null: with whoever is free, the nearest first), or a 'snowman', with that friend or by this one alone. tells(reason) hears why nothing comes of it, tells(null) that it begins;
  // falls(me): it is there now, and it has to snow if it doesn't yet and none lies there. Whether they set out for it: from then on they are at it until it is over, one way or the other.
  async function plays(g, what, friend, { falls, tells }) {
    const { me } = g, man = what === 'snowman', other = friend ?? (man ? null : friendFor(me) ?? friendsOf(me, true)[0]), all = other ? [me, other] : [me];
    if (!man && !other) { tells('partner'); return false; }
    if (!whereTo(all, man)) { tells('room'); return false; }
    const script = async gs => {
      const its = choice = { g: gs[0], what, who: all };
      try { await onTheWay(gs[0], () => playsThat(gs, man, { falls, tells })); } finally { if (choice === its) choice = null; }
    };
    if (!other) { await script([g]); return true; }
    if (hooks.playWith?.(me, [other], script)) return true;
    tells('partner');
    return false;
  }
  // Where the snow is deep enough for it now, or else where some may lie, or only where that is nowhere at the bottom of the screen with snow switched off there. (For a snowman the first of these doesn't count: there may be room for a larger
  // one than what lies there is enough for.)
  const whereTo = (all, man) => { for (const is of man ? [canLie, canCome] : [isSnowy, canLie, canCome]) { const spots = (man ? placesForMan : placesFor)(all, is); if (spots) return spots; } return null; };
  const isAt = (me, spot) => { const p = spotPoint(me, spot); return !!p && !!me.anchor && baseOf(me.anchor).id === baseOf(spot).id && Math.abs(me.x - p.x) < 2 * env.S; };
  plays.roomForPair = (me, friend, what) => whereTo([me, friend], what === 'snowman');

  // They go there, whoever stands in the way steps aside, and as soon as it can be they do it. Where too little lies for that a lot comes down now, on each of the two or all over the site of a snowman (above.js), and they watch it until all of it is there.
  async function playsThat(gs, man, { falls, tells }) {
    const all = gs.map(g => g.me), [me, friend] = all, begins = () => { for (const one of all) enough(one); tells(null); };
    const makesRoom = () => { cleared = clockNow(); return clears(gs, baseOf(spots[0]), roomFor(spots.map((spot, i) => spotPoint(all[i], spot))), true); };
    let spots = null, until = 0, cleared = 0, brought = false, places = 0;
    while (hooks.weather?.on?.()) {
      // A window was put in front of one of them: that one comes out. Then, or where their place is gone, they look for one anew.
      const hidden = gs.filter(g => isHidden(g.me));
      if (hidden.length) { await Promise.all(hidden.map(g => hooks.intoSight?.(g))); spots = null; }
      if (!spots?.every((spot, i) => isAt(all[i], spot))) {
        spots = places++ < own.tries ? whereTo(all, man) : null;
        if (!spots) { tells(places > own.tries ? 'nothing' : 'room'); return; }
        if (makesRoom() === false) { tells('room'); return; }
        await gather(gs, spots); areThere(gs);
        until = clockNow() + playing.settles; brought = false;
      } else if (clockNow() - cleared > own.waits / 3 && makesRoom() === false) { tells('room'); return; }
      falls(me);
      // (One throw at a time on a page: they watch until that one is over, nobody begins another one meanwhile.)
      const comes = gs.some(g => hooks.weather.comes(g)), ready = !comes && !man && standsInIt(me) && inIt(me, friend) && bothHaveSnow(me, friend) && !across(me, friend), first = ready ? thrower() : null;
      if (man && !comes && await buildsAsked(gs, begins, !brought)) return;
      if (ready && !first) { begins(); fightBegins(); await snowFight(...gs); return; }
      if (first) until = Math.max(until, clockNow() + 2 * own.looks);
      if (clockNow() >= until) break;
      const bare = one => !standsInIt(one) || !snowFor(one, Math.sign((one === me ? friend : me).x - one.x));
      // (Asked for in every round: it goes on as it is, and comes anew where it is gone, as on a screen of another size.)
      if (man) hooks.weather.snowsOn(gs[0], spots.site); else for (const g of gs) if (bare(g.me)) hooks.weather.snowsOn(g);
      brought = true;
      for (const { me: one } of gs) if (first) eyesOn(one, first); else one.pose.eyes = 'up';
      await Promise.all(gs.map(g => wait(own.looks / 3, g)));
    }
    tells('nothing');
  }
  // From where to where they need it for that: between the two, or to either side of one alone.
  const roomFor = ([a, b]) => (b ? [a, b] : [-1, 1].map(side => ({ x: a.x + side * own.clears * env.S, y: a.y })));

  return {
    things, plays,
    // The play that somebody chose and that is on, or waits for its snow: 'fight', 'snowman' or null.
    chosen: () => (choice !== null && isCurrent(choice.g) ? choice.what : null),
    chosenBy: me => choice !== null && isCurrent(choice.g) && choice.who.includes(me),
    // For the first snowball (offers.js): a place in the snow from which this one can bring the pointer one, or null; and its way there: whether it stands in the snow then.
    placeBeside: (me, p, clear) => (nobody() && !me.evil && !standsInIt(me) ? placeFor(me, p, clear) : null),
    goesUp: (g, spot) => onTheWay(g, async () => { await goesTo(g, spot); return standsInIt(g.me); }),
    // Where they'd go now. (Only to look at.)
    placesFor, placesForMan, placeFor, pointOf: (me, spot) => spotPoint(me, spot),
  };
}
