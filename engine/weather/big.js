// The big ones. Whoever has hit several of them with snowballs gets them all back: everybody who can comes to one edge, in teams of two to four. They put their heads together, each team rolls big snowballs and puts up a little
// catapult of twigs (catapult.js), and then one after the other flies out of the screen, now from this catapult and now from that, and bursts on the glass (cover.js), until a good part of the page is covered. It slides off by
// itself, or the person wipes it away with their pointer, all of them cheer, and all is as it was.
//
// For some seconds this lies over what the person has on their screen. So it only comes where all of this is true, and is asked again in every frame, until the last of it is gone (may):
// - they want it (`wanted`: the choice "Snow thrown at you" is on All), in a mode of the screen in which big things happen, without less motion;
// - the host says that nobody else can be watching the screen just now (`bigSnow.alone()`: true; false, null for "can't tell", or no such host: never);
// - they haven't worked for a while: a key, the wheel, a click or a drag ends all of it, at any moment, also what lies there already;
// - no window lies over the page, and all who take part, their catapults and the stretches of the edge these are on can be seen, all of it, all the time until the last ball has landed: nobody is to wonder where the snow comes from.
// Whichever of them is taken away, or has something else to do, ends it for all.
// Once in a snowfall (where it always snows, in an hour), and only from an edge on which there is snow to play in. What the host hears of it: `bigSnow.covers('building')` as they begin, 'glass' from just before the first one flies (from then on nothing of ours takes a click), and false when all is over.
//
// The numbers are `big` in snow-big.js. A person's hits count for `within`; those thrown by other companions don't.
import { Cancelled, animate, clamp, doing, easeInOut, easeOut, env, lerp, rand, tick, wait } from '../core.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { props } from '../stage.js';
import { baseOf, idleIsHeld, landsOn, pulse, setShape, spanOf, spotScale, standHere } from '../companion.js';
import { can } from '../catalog.js';
import { keepsStill } from '../activity.js';
import { lessFlashing } from '../less-flashing.js';
import { modeOf, screenMode } from '../modes.js';
import { pointerAt } from '../pointer.js';
import { eyesOn } from '../pointer-moves.js';
import * as fx from '../particles.js';
import * as world from '../world.js';
import { travelTo } from '../travel.js';
import { goNear, spots } from '../acts.js';
import { asOne } from '../abilities/company.js';
import { asLongAs, everyFrame, placeOn } from '../abilities/footing.js';
import { SNOW } from '../abilities/snowball.js';
import { handless } from '../abilities/snowballfight.js';
import { EMPTY } from '../abilities/weapons.js';
import { BACK, FRONT, LIES, PIECES, STANDS, TALL, catapultProp, inSpoon } from './catapult.js';
import { createCover, placesFor, shareOf } from './cover.js';
import { inFrontOf, reachInto, whileAllSeen } from './hidden.js';
import { showsAt, uprightOn } from './moves.js';
import { BIG_SNOW } from './snow-big.js';
import { covered } from './teasing.js';

const LOUD = new Set([null, undefined, 'lively', 'wild']);
const ahead = dir => (dir > 0 ? 'right' : 'left');
// Of so many balls, how many lie at the bottom of their pile; and how many a team gets, the `i`th of `teams`.
const rowOf = n => (n > 3 ? 3 : Math.min(n, 2));
const ballsOf = (n, teams, i) => Math.ceil((n - i) / teams);
// How many there is something to do for in a team with so many balls: one makes them, one builds, one helps that one, and where there are several balls one more makes some.
const mostFor = balls => (balls > 1 ? 4 : 3);

// resting(): how long the person hasn't worked. counted(): the snowfall it is counted in, or null. wanted(): they want the big ones, and there is snow. free(): nobody does anything else with a snowball just now, and the person has none in their hand. less(): less motion.
// inFront(ledge, x1, x2): whether something of the snow's stands there. apart(me): that one has something of its own to do in the snow.
export function createBig({ kind = BIG_SNOW, cast, bigSnow = null, resting, wanted, free, counted = () => null, less = () => false, inFront = () => false, apart = () => false }) {
  const own = kind.big, { most } = kind.cover, cover = createCover({ kind, lessFlashing });
  let hits = [];                                           // of the person's: { me, at }
  let tried = null;                                        // the snowfall that had its one
  let waits = null;                                        // since when it is only waited for whoever has no time just now
  let alones = -Infinity;                                  // until then nobody is called away from something
  const looked = new WeakMap();                            // a companion -> when it last looked for somebody to do it with
  let scene = null, told = false;                          // what goes on, and what the host was told of it
  let said = null;                                         // what the host said in this frame: asked once in each (step), since a no is only said once
  let from = null;                                         // where what lies on the glass came from: a site, also after the scene is over
  let steps = 0, sight = {};                               // the frame, and whether all of a site could be seen in it
  const seen = { scenes: 0, thrown: 0 };

  // ---------- when ----------
  const may = () => !!bigSnow && wanted() && LOUD.has(screenMode.mode) && !less() && !idleIsHeld() && !covered() && resting() >= own.rests && said === true;
  const lately = ({ me, at }) => clockNow() - at < own.within && cast().includes(me);
  function struck(me) { hits = [...hits.filter(lately), { me, at: clockNow() }]; }
  // Who gets back at them: those that were hit, once they are enough, until this snowfall has had its one; or null.
  function victims(turn) {
    if (!bigSnow || busy() || turn === null || tried === turn || hits.length < own.hits) return null;
    hits = hits.filter(lately);
    const those = new Set(hits.map(h => h.me));
    return hits.length >= own.hits && those.size >= clamp(cast().length, 2, own.different) ? those : null;
  }
  // Asked by one that rests: its script, or null. Everybody is asked along, hit or not.
  function notice(me, turn, plays = () => true, accept = () => true) {
    const at = clockNow();
    if (!victims(turn)?.has(me)) return null;
    if (at - looked.get(me) < own.looksFor || !willing(me) || apart(me) || !isUp(me) || !(hooks.joins?.(me, null) ?? true) || !free()) return null;
    looked.set(me, at);
    if (!may()) return null;
    const site = siteFor(me, cast().filter(o => o !== me && helps(me, o)));
    if (!site) return null;
    // (Somebody is on the way somewhere, or in the middle of something: that is over in a moment.)
    if (at - (waits ??= at) < own.gathers && cast().some(o => o !== me && willing(o) && !o.atHome && !helps(me, o))) return null;
    const others = site.members.filter(o => o !== me);
    if (!accept(...others)) return null;
    const bigOnes = async g => {
      if (!others.every(o => helps(g.me, o))) return;
      const begun = (others.every(o => o.idle) ? hooks.playWith : hooks.takeAlong)?.(g.me, others, asOne(gs => begins(gs, site, turn)));
      if (!begun) alones = clockNow() + own.gathers;
    };
    return bigOnes;
  }
  // Who wants to, whatever it does just now; and who can come at once: whoever has nothing to do, or does something by itself that nobody asked it for.
  const willing = me => can(me, 'weather') && !me.evil && !me.sleeping && !keepsStill(me) && LOUD.has(modeOf(me));
  const isUp = me => uprightOn(me) || me.anchor?.rest === 'lean';
  // (What one does, and all that is a part of: a look around in the middle of a game with somebody else.)
  const doings = o => { const list = []; for (let r = doing(o); r; r = r.outer) list.push(r); return list; };
  function helps(me, o) {
    if (!willing(o) || apart(o) || !isUp(o) || o.alpha <= 0.5 || o.moving || o.held || o.atHome || o.dancing) return false;
    if (o.idle) return hooks.joins?.(o, me) ?? true;
    const its = doings(o);
    return clockNow() > alones && !!hooks.takeAlong && its.length > 0 && its.every(r => !r.asked && r.runs.size === 1);
  }

  // ---------- where ----------
  const half = (me, s = me.s) => Math.max(...spanOf(me).map(Math.abs), me.shapes.normal.bw / 2) * s, sizeOn = (me, ledge) => half(me, spotScale(me, { ledge }));
  const tallOf = me => (me.shape.bh + me.shape.leg) * me.s;
  // Where as many of them as possible have room, `me` among them, with as many catapults as possible: { ledge, off, teams, members, aims, turns }, or null. Every one of its teams is as team() says it; `turns`: which of them throws at each of the aims.
  // (Where those who are left out stand in the way everywhere, they step aside: makesRoom.)
  const siteFor = (me, others) => bestFor(me, others, true) ?? bestFor(me, others, false);
  function bestFor(me, others, around) {
    let best = null;
    const lands = (o, ledge) => baseOf(o.anchor).id === ledge.id || landsOn(o, ledge), far = (o, q) => Math.hypot(clamp(o.x, q.x1, q.x2) - me.x, o.y - q.y);
    for (const ledge of new Map([me, ...others].map(o => baseOf(o.anchor)).map(l => [l.id, l])).values()) {
      const q = ledge.geom();
      if (!q || q.y - own.high * env.S < (world.ceiling() ?? 0) || !lands(me, ledge)) continue;
      const who = [me, ...others.filter(o => lands(o, ledge)).sort((a, b) => far(a, q) - far(b, q))], clear = clearOn(ledge, q, who);
      search: for (let n = Math.min(who.length, 4 * most); n >= Math.max(2, best?.members.length ?? 0); n--) for (let teams = Math.min(n >> 1, most); teams >= 1; teams--) {
        if (best && n === best.members.length && teams <= best.teams.length) break;
        const list = placed(ledge, q, who.slice(0, n), around ? who.slice(n) : [], teams, clear);
        if (!list) continue;
        const site = { ledge, off: q.x1, teams: list, members: list.flatMap(team => team.members) };
        site.aims = aims(site);
        // (No catapult without a ball.)
        if (site.aims.length < teams) continue;
        site.turns = turnsOf(site);
        best = site;
        break search;
      }
    }
    return best;
  }
  // clear(x1, x2): whether nothing is in front of that stretch of the edge, or stands on it, other than those of `who`.
  function clearOn(ledge, q, who) {
    const { S } = env, l = Math.max(q.x1, 0), r = Math.min(q.x2, env.W), wide = own.step * S, n = Math.ceil((r - l) / wide), t = q.y - own.high * S, ids = inFrontOf(ledge), wins = world.windowList(), bad = [0];
    const there = cast().filter(o => !who.includes(o) && standsOn(o, q));
    for (let k = 0; k < n; k++) {
      const x1 = l + k * wide, x2 = Math.min(r, x1 + wide);
      const taken = there.some(o => over(o, x1, x2)) || inFront(ledge, x1, x2) || reachInto(ids, { l: x1, t, r: x2, b: q.y }) || [q.y - S, (q.y + t) / 2, t + S].some(y => !world.showsAt(ledge, (x1 + x2) / 2, y, wins));
      bad.push(bad[k] + taken);
    }
    return { l, r, clear: (x1, x2) => x1 >= l && x2 <= r && bad[Math.min(n, Math.ceil((x2 - l) / wide))] === bad[Math.floor((x1 - l) / wide)] };
  }
  const standsOn = (o, q) => o.alpha > 0 && !!o.bbox && Math.abs(o.y - q.y) < own.high * env.S, over = ({ bbox }, x1, x2) => bbox.r > x1 && bbox.l < x2;
  // So many teams of them, from the left to the right as they stand, each near where its own ones are, or, where that leaves too little room for the others, as far to the left as it goes; or null.
  function placed(ledge, q, who, left, teams, { l, r, clear }) {
    const many = Array(teams).fill(2), sorted = [...who].sort((a, b) => a.x - b.x), others = left.filter(o => standsOn(o, q));
    if (who.length > many.reduce((sum, _, i) => sum + mostFor(ballsOf(most, teams, i)), 0)) return null;
    for (let rest = who.length - 2 * teams, i = 0; rest > 0; i = (i + 1) % teams) if (many[i] < mostFor(ballsOf(most, teams, i))) { many[i]++; rest--; }
    const groups = many.map(n => sorted.splice(0, n)).map((group, i) => ({ group, balls: ballsOf(most, teams, i), x: group.reduce((sum, o) => sum + o.x, 0) / group.length })).map(it => ({ ...it, ways: [1, -1].map(dir => team(ledge, it.group, it.balls, dir)) }));
    const long = groups.map(({ ways }) => ways[0].long), { S } = env, step = own.step * S;
    nearly: for (const near of [true, false]) {
      const list = [];
      for (let [i, from, rest] = [0, l, long.reduce((a, b) => a + b, 0)]; i < teams; i++) {
        rest -= long[i];
        const to = r - rest - long[i];
        if (to < from) return null;
        const wish = near ? clamp(groups[i].x - long[i] / 2, from, to) : from;
        let found = null;
        for (let k = 0; !found && k * step <= (near ? 2 : 1) * (to - from) + step; k++) {
          const x = wish + (near ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) : k) * step;
          if (x < from || x > to || !clear(x, x + long[i]) || others.some(o => over(o, x, x + long[i]))) continue;
          found = groups[i].ways.map(way => way.at(x)).sort((a, b) => a.walks - b.walks).find(fine) ?? null;
        }
        if (!found) continue nearly;
        list.push(found);
        from = found.x2;
      }
      return list;
    }
    return null;
  }
  const fine = site => ['loads', 'makes', 'builds', 'holds'].every(name => !site[name] || (showsAt(site.ledge, site.x[name]) && (name === 'builds' || name === 'holds' || (hooks.weather?.depthAt?.(site.ledge, site.x[name]) ?? 0) >= kind.playing.deep))) && inSight(site);
  // A team, its catapult's spoon to the left (`dir` 1) or the right (-1). Who does what, as they stand, from that side on: one more that `makes` balls, whoever `loads` (and makes them, too), whoever `builds`, one that `holds` the pieces up for that.
  // at(x): all of it from x on: { ledge, off, dir, x1, x2, members, each of these by what it does, x: where each is to stand, and the `middle` of the catapult and of the `pile` of balls, walks: how far they have to go for that }.
  function team(ledge, group, balls, dir) {
    const { S } = env, gap = own.gap * S, across = own.across * S, { length } = group, two = balls > 1 && length > 2;
    const names = [...(two ? ['makes'] : []), 'loads', 'builds', ...(length > (two ? 3 : 2) ? ['holds'] : [])], does = Object.fromEntries((dir > 0 ? names : [...names].reverse()).map((name, i) => [name, group[i]]));
    // (Snow is for those who have hands, as far as there are some.)
    for (const name of ['loads', 'makes']) if (does[name] && handless(does[name])) { const other = ['builds', 'holds'].find(o => does[o] && !handless(does[o])); if (other) [does[name], does[other]] = [does[other], does[name]]; }
    const places = {};
    let long = gap;
    const stands = name => { const size = sizeOn(does[name], ledge); places[name] = long + size; long += 2 * size; };
    if (does.makes) { stands('makes'); long += own.apart * across; }
    stands('loads');
    places.pile = long + gap + rowOf(balls) * across / 2; long += 2 * gap + rowOf(balls) * across;
    places.middle = long + BACK * S; long += (BACK + FRONT) * S + gap;
    stands('builds'); long += gap;
    if (does.holds) { stands('holds'); long += gap; }
    const at = x1 => {
      const x = Object.fromEntries(Object.entries(places).map(([name, far]) => [name, dir > 0 ? x1 + far : x1 + long - far]));
      return { ledge, off: ledge.geom().x1, dir, x1, x2: x1 + long, members: group, ...does, x, walks: Object.entries(does).reduce((sum, [name, o]) => sum + Math.abs(o.x - x[name]), 0) };
    };
    return { long, at };
  }
  // Whether nothing is in front of any of it.
  function inSight({ ledge, x1, x2, off }) {
    const q = ledge.geom(), wins = world.windowList(), { S } = env;
    if (!q) return false;
    const l = x1 + q.x1 - off, r = x2 + q.x1 - off, t = q.y - own.high * S;
    if (r > q.x2 + 1 || l < -1 || r > env.W + 1 || t < (world.ceiling() ?? 0) || reachInto(inFrontOf(ledge), { l, t, r, b: q.y })) return false;
    // (So close together that no window fits between two of them.)
    for (let k = 0, n = Math.ceil((r - l) / (own.step * 2 * S)); k <= n; k++) for (const y of [q.y - S, (q.y + t) / 2, t + S]) if (!world.showsAt(ledge, clamp(lerp(l, r, k / n), l + 1, r - 1), y, wins)) return false;
    return true;
  }
  // Whether all of them are still on the page, and nothing is in front of where they threw it from. (Each of them asks that in every frame: it is looked at once in each, and when the windows are others.)
  function stands(site) {
    const wins = world.windowList(), page = cast();
    if (sight.site !== site || sight.step !== steps || sight.wins !== wins) sight = { site, step: steps, wins, is: site.teams.every(inSight) };
    return sight.is && site.members.every(me => page.includes(me));
  }
  // (On the way along it, too: whoever floats there has only where it is going.)
  const isOn = (me, ledge) => { const spot = me.anchor ?? me.dest; return (me.anchor || !me.along ? spot && baseOf(spot) : me.along)?.id === ledge.id; };
  // Where they burst: spread over the page, and none over those who threw them, who are to be seen cheering; where that leaves too little of it, as near to them as it takes, and the nearest at last.
  function aims({ ledge, teams }) {
    const { S, W, H } = env, R = cover.reach(), y2 = ledge.geom().y / S, boxes = teams.map(({ x1, x2 }) => ({ l: x1 / S, r: x2 / S, t: y2 - TALL, b: y2 }));
    const body = R * 0.76, away = ({ x, y }) => Math.min(...boxes.map(({ l, r, t, b }) => Math.hypot(x - clamp(x, l, r), y - clamp(y, t, b))));
    let places = [];
    for (const spares of own.spares) {
      places = placesFor(W / S, H / S, body, kind.cover, Math.random, (x, y) => away({ x, y }) >= R * spares);
      if (shareOf(W / S, H / S, body, places) >= own.covers) break;
    }
    return places.sort((a, b) => away(b) - away(a)).map(({ x, y }) => ({ x: x * S, y: y * S }));
  }

  // One after the other, and whoever the snow is going to cover throws before it does.
  function turnsOf({ ledge, teams, aims }) {
    const { S } = env, body = cover.reach() * 0.76 * S, { y } = ledge.geom(), n = aims.length;
    const until = teams.map(({ x1, x2 }) => { const k = aims.findIndex(aim => Math.hypot(aim.x - clamp(aim.x, x1, x2), aim.y - clamp(aim.y, y - TALL * S, y)) < body); return k < 0 ? n : k; });
    return teams.flatMap((_, i) => Array.from({ length: ballsOf(n, teams.length, i) }, (_, k) => ({ i, k }))).sort((a, b) => until[a.i] - until[b.i] || a.k - b.k || a.i - b.i).map(({ i }) => i);
  }

  // ---------- what they do ----------
  const begins = (gs, site, turn) => whileAllSeen(tokens => goesOn(tokens, site, turn))(gs);
  async function goesOn(gs, site, turn) {
    // (One of them may have had to finish something first.)
    if (!may() || !stands(site)) throw new Cancelled();
    const { ledge, teams, members } = site, its = scene = { site, n: 0, met: false, loads: false, fires: false, done: false, over: false };
    const there = () => scene === its && may() && stands(site) && (!its.met || members.every(me => isOn(me, ledge)));
    const tokens = new Map(asLongAs(gs, there).map(g => [g.me, g])), all = [...tokens.values()], [first] = all;
    // (A team as the scripts below take it: its places, and the run tokens of those in it.)
    const crews = teams.map(team => ({ team, its: team.members.map(me => tokens.get(me)), ...Object.fromEntries(['loads', 'makes', 'builds', 'holds'].map(name => [name, tokens.get(team[name]) ?? null])) }));
    const places = teams.map(team => keepsFree(team, members));
    try {
      for (const team of teams) makesRoom(team);
      await Promise.all(crews.map(crew => meets(crew)));
      tried = turn; hits = []; waits = null; seen.scenes++;
      its.met = true; its.n = site.aims.length;
      await Promise.all(crews.map(async (crew, i) => {
        await whispers(crew);
        const { team, loads, makes, builds, holds } = crew, it = team.it = catapultProp(builds.me, { kind, at: placeOn(ledge, placeNow(team, 'middle'), loads.me.y), dir: team.dir }), makers = [loads, makes].filter(Boolean), pile = { n: ballsOf(its.n, teams.length, i), made: 0 };
        await Promise.all([
          ...makers.map(async (g, k) => { await goes(g, team, k ? 'makes' : 'loads'); await wait(k * own.rolls / 2, g); await makesAll(g, team, k ? 'makes' : 'loads', pile); }),
          (async () => { await Promise.all([goes(builds, team, 'builds'), holds && goes(holds, team, 'holds')]); await putsUp(builds, holds, team); })(),
        ]);
      }));
      await aimsAt(crews, all);
      its.loads = true;
      while (!cover.makes(its.n)) await tick(first);
      await wait(own.hush, first);
      its.fires = true; from = site;
      // (One after the other, whoever throws it: never two within `every`.)
      for (let k = 0; k < its.n; k++) await fires(crews[site.turns[k]], all, its, k);
      its.fires = false;
      while (cover.now().flying.length) await tick(first);
      its.done = true;
      await Promise.all(all.map((g, i) => cheers(g, (i * 0.5) % 1 + (i >> 1) * 0.12)));
      await Promise.all(crews.map(crew => packs(crew)));
      its.over = true;
    } finally {
      // (First what others wait for: an error in the rest is only seen.)
      if (scene === its) scene = null;
      if (!its.over) cover.ends();
      for (const place of places) props.delete(place);
      for (const { it } of teams) if (it) gone(it);
    }
  }
  // A place of a team's, where that is now: its edge may have moved since.
  const placeNow = ({ ledge, off, x }, name) => x[name] + ledge.geom().x1 - off;
  async function goes(g, { ledge, off, x }, name, to = x[name]) {
    const { me } = g, at = to - off, q = ledge.geom();
    if (!q) throw new Cancelled();
    standHere(me);
    const on = me.anchor && baseOf(me.anchor).id === ledge.id;
    // (They can hardly wait.)
    me.hurry = true;
    try { if (!on || Math.abs(at + q.x1 - me.x) >= 1) await travelTo({ ledge, dx: at, rest: 'stand' }, g, on ? 'walk' : undefined); } finally { me.hurry = false; }
    setShape(me, 'normal', 'front');
    Object.assign(me.pose, { grip: EMPTY, armL: 'side', armR: 'side' });
    me.rotAround = 'feet';
    const there = ledge.geom();
    if (!there || !me.anchor || baseOf(me.anchor).id !== ledge.id || Math.abs(me.x - at - there.x1) >= 4 * env.S) throw new Cancelled();
  }
  // As long as they are at it nobody else chooses a place there. (A thing that is only asked for that: freeBeside in apart.js.)
  function keepsFree({ ledge, off, x1, x2, loads }, members) {
    const place = { kind: 'place', owner: loads, keeps(me) {
      const q = members.includes(me) ? null : ledge.geom();
      return q && { l: x1 + q.x1 - off, r: x2 + q.x1 - off, t: q.y - own.high * env.S, b: q.y + env.S };
    } };
    props.add(place);
    return place;
  }
  // Whoever else stands where they are going to be goes somewhere else, off that edge where there is anything else. (Not one that does what the person asked it for.)
  function makesRoom({ ledge, off, x1, x2, loads }) {
    const { S } = env, q = ledge.geom(), points = [];
    for (let x = x1 + 6 * S; x <= x2 - 6 * S; x += 10 * S) points.push({ x: x + q.x1 - off, y: q.y });
    hooks.makeRoom?.([loads, ...points], 14 * S, goesAway, cast().filter(o => doings(o).some(r => r.asked)));
  }
  // (Most of the floor may be behind windows: then it takes some looks to find a place there.)
  async function goesAway(g) {
    let spot = null;
    for (let k = 0; !spot && k < 6; k++) { spot = spots.far(g.me); if (!spot) await tick(g); }
    await (spot ? travelTo(spot, g, undefined, true, 'life') : goNear(g));
  }
  // Close together, in the middle of where they are going to be.
  async function meets({ team, loads, makes, builds, holds }) {
    const { dir, x } = team, { S } = env, size = g => sizeOn(g.me, team.ledge), its = [makes, loads, builds, holds].filter(Boolean);
    let far = -its.reduce((sum, g) => sum + size(g), 0) - (its.length - 1) * S / 2;
    await Promise.all(its.map(g => { const at = far + size(g); far += 2 * size(g) + S; return goes(g, team, null, (x.loads + x.builds) / 2 + dir * at); }));
  }
  const watching = (g, at) => everyFrame(g, () => { const p = at(); if (p) eyesOn(g.me, p); });
  const armTo = side => (side > 0 ? 'armR' : 'armL');
  // Their heads together, a look at the pointer, a giggle: they are up to something.
  async function whispers({ loads, builds, its }) {
    const [g] = its, middle = (loads.me.x + builds.me.x) / 2, all = its.map(({ me }, i) => ({ me, to: Math.sign(middle - me.x) || 1, off: 0.25 * (i % 2) }));
    for (const { me, to } of all) me.pose.eyes = ahead(to);
    await animate(260, g, t => { for (const { me, to } of all) me.rot = to * own.leans * easeOut(t); });
    await wait(own.whispers, g);
    for (const { me } of all) { const p = pointerAt(); if (p) eyesOn(me, p); }
    await wait(own.looks, g);
    for (const { me } of all) me.pose.eyes = 'closed';
    await animate(480, g, t => { for (const { me, to, off } of all) { me.jump = Math.abs(Math.sin((t + off) * 2 * Math.PI)) * 1.5 * me.s; me.rot = to * own.leans * (1 - t); } });
    for (const { me } of all) { Object.assign(me, { rot: 0, jump: 0 }); me.pose.eyes = 'center'; }
  }
  // The places of the balls in their pile, in units from the catapult's middle: two or three side by side, the nearest to the catapult first, and the rest on top of them.
  function slot(team, k, n) {
    const R = own.across / 2, middle = (team.x.pile - team.x.middle) * team.dir / env.S, below = rowOf(n), up = k < below ? 0 : 1, col = up ? below - 2 - 2 * (k - below) : below - 1 - 2 * k;
    return { x: middle + col * R, y: -R - up * R * 1.74 };
  }
  // One after the other, as long as some are missing (`pile`: { n, made }): it bends down, pats some snow together until that is as large as itself, nearly, and heaves it onto the pile, whoever makes more of them over the other one's head.
  async function makesAll(g, team, name, pile) {
    const { me } = g, p = me.pose, { S } = env, { dir, ledge, it, x } = team, R = own.across / 2, arm = armTo(dir), side = (x[name] - x.middle) * dir / S + half(me) / S + 1, over = name === 'makes' ? tallOf(team.loads) / S + R : 5;
    while (pile.made < pile.n) {
      const k = pile.made++, ball = { x: side + 1.5, y: -1, r: 1, angle: 0, slot: k }, to = slot(team, k, pile.n);
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(dir), armL: 0.5, armR: 0.5 });
      await wait(200, g);
      hooks.weather?.take?.(ledge, me.x, own.takes);
      it.balls.push(ball);
      await animate(own.rolls, g, t => {
        ball.r = lerp(1, R, easeOut(t)); ball.x = side + ball.r * 0.8; ball.y = -ball.r; ball.angle = 5 * t;
        const pat = Math.sin(t * 6 * Math.PI);
        me.rot = dir * 0.07 * Math.abs(pat); p[arm] = 1 + 0.4 * pat;
        if (Math.random() < 0.25) specks(it.place(ball.x, -1), 1, 0.6);
      });
      setShape(me, 'normal', 'front'); me.rot = 0;
      pulse(me, 'stretch');
      p[arm] = 'reach';
      const was = { ...ball };
      await animate(name === 'makes' ? 1.6 * own.heaves : own.heaves, g, t => { ball.x = lerp(was.x, to.x, t); ball.y = lerp(was.y, to.y, t) - over * 4 * t * (1 - t); });
      specks(it.place(to.x, to.y + R), 3, 0.8);
      p.armL = p.armR = 'side';
      await wait(90, g);
    }
    me.pose.eyes = ahead(dir);
  }
  // Piece by piece: one digs a twig thing out of the snow and holds it up (whoever helps, or else whoever builds), and that is put where it belongs and knocked firm.
  async function putsUp(g, helper, team) {
    const { it, dir, x } = team, digs = helper ?? g, { me } = digs, p = me.pose, b = g.me, { S } = env, arm = armTo(-dir), off = (x[helper ? 'holds' : 'builds'] - x.middle) * dir / S;
    for (const name of PIECES) {
      me.target = { ...me.shapes.squash, view: 'front', face: me.face };
      Object.assign(p, { eyes: ahead(-dir), armL: 0.5, armR: 0.5 });
      if (helper) b.pose.eyes = ahead(dir);
      await wait(170, digs);
      specks({ x: me.x, y: me.y - S }, 5, 1);
      setShape(me, 'normal', 'front');
      p.armL = p.armR = 'up'; p.eyes = 'up';
      it.hand = { x: off, y: -tallOf(me) / S - 5, over: helper ? tallOf(b) / S - 2 : 0 };
      it.has[name] = 0;
      pulse(me, 'stretch');
      await wait(own.holds, digs);
      p.armL = p.armR = 'side'; if (helper) p[arm] = 'reach';
      p.eyes = b.pose.eyes = ahead(-dir); b.pose[arm] = 'reach';
      await animate(helper ? 1.5 * own.puts : own.puts, g, t => { it.has[name] = easeInOut(t); });
      p[arm] = 'side';
      specks(it.place(0, -1), 4, 0.8);
      for (let k = 0; k < 2; k++) {
        b.pose[arm] = 'up';
        await wait(90, g);
        b.pose[arm] = 'reach'; pulse(b, 'squash');
        await wait(110, g);
      }
    }
    // (Does it work? Up and down once.)
    await animate(own.proves, g, t => { it.angle = lerp(LIES, STANDS * 0.7, Math.sin(Math.PI * t)); });
    b.pose.armL = b.pose.armR = 'side';
  }
  // They have it all: a look at the pointer, and an arm of whoever loads that points there.
  async function aimsAt(crews, all) {
    const at = () => pointerAt() ?? { x: env.W / 2, y: env.H / 2 };
    for (const { me } of all) eyesOn(me, at());
    for (const { team, loads: { me } } of crews) { me.pose[armTo(Math.sign(at().x - me.x) || team.dir)] = 'reach'; pulse(me, 'stretch'); }
    await Promise.all(crews.map(({ loads }) => wait(own.points, watching(loads, at))));
    for (const { loads: { me } } of crews) me.pose.armL = me.pose.armR = 'side';
  }
  // Into the spoon with one, and out of the screen.
  async function fires({ team, loads: a, builds: b }, all, its, k) {
    const { dir, it } = team, began = clockNow(), R = own.across / 2, ball = it.balls.reduce((top, one) => (one.slot > top.slot ? one : top)), was = { ...ball }, arm = armTo(dir), other = armTo(-dir);
    a.me.pose[arm] = 'reach'; a.me.pose.eyes = ahead(dir); pulse(a.me, 'stretch');
    b.me.pose[other] = 'up'; b.me.pose.eyes = ahead(-dir);
    await animate(own.loads, a, t => { const to = inSpoon(it.angle = lerp(it.angle, LIES, t), R); ball.x = lerp(was.x, to.x, t); ball.y = lerp(was.y, to.y, t) - 6 * 4 * t * (1 - t); });
    a.me.pose[arm] = 'side';
    await wait(own.waits, a);
    // (Whoever built it lets go of it, with all it has.)
    b.me.pose[other] = 'side'; pulse(b.me, 'squash');
    let one = null;
    await animate(own.swings, a, t => {
      it.angle = lerp(LIES, STANDS, t * t);
      Object.assign(ball, inSpoon(it.angle, R));
      if (t < 0.75 || one) return;
      it.balls = it.balls.filter(o => o !== ball);
      cover.waits(k < its.n - 1);
      one = cover.flies({ ...it.place(ball.x, ball.y), r: R }, its.site.aims[k]);
      seen.thrown++;
    });
    // (All of them look after it, and who has nothing in their hands throws them up.)
    const swung = it.angle, others = all.filter(g => g !== a && g !== b);
    for (const { me } of others) { me.pose.armL = me.pose.armR = 'up'; pulse(me, 'stretch'); }
    const looks = () => { for (const { me } of all) eyesOn(me, one); };
    await animate(own.swings * 2, a, t => { looks(); it.angle = swung - 0.18 * Math.sin(Math.PI * t); });
    while (clockNow() - began < own.every) { looks(); await tick(a); }
    for (const { me } of others) me.pose.armL = me.pose.armR = 'side';
  }
  // Up with their arms and off the ground, a few times, a look at the pointer, and again, until nothing lies on the glass any more.
  async function cheers(g, off) {
    const { me } = g, p = me.pose;
    await wait(off * 200, g);
    do {
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
      for (let k = 0; k < own.cheers; k++) {
        pulse(me, 'stretch');
        await animate(own.hops, g, t => { me.jump = 4 * own.jumps * me.s * t * (1 - t); me.rot = (k % 2 ? 1 : -1) * 0.09 * Math.sin(Math.PI * t); });
        pulse(me, 'squash');
      }
      Object.assign(me, { jump: 0, rot: 0 }); Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      const at = pointerAt();
      if (at) eyesOn(me, at);
      await wait(own.looks, g);
    } while (cover.busy());
  }
  // And away with the thing: a knock, and it goes down into the snow.
  async function packs({ team: { it, dir }, builds: g }) {
    const { me } = g, p = me.pose;
    p.eyes = ahead(-dir); p[armTo(-dir)] = 'reach'; pulse(me, 'stretch');
    const was = it.angle;
    await animate(own.packs, g, t => { it.angle = lerp(was, 0, Math.min(1, 1.6 * t)); it.sunk = clamp((t - 0.35) / 0.65, 0, 1) ** 2; if (t > 0.35 && Math.random() < 0.5) specks(it.place(rand(-9, 9), 0), 1, 0.8); });
    it.sunk = 1;
    p.armL = p.armR = 'side'; p.eyes = 'center';
  }
  function specks({ x, y }, n, power) {
    const { S } = env;
    for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-3, 3) * S, y, vx: rand(-7, 7) * S * power, vy: -rand(5, 13) * S * power, g: 55 * S, life: rand(300, 520), size: rand(0.4, 0.8), color: SNOW[k % 3], fade: 1 });
  }
  // What is left of it goes in a puff of snow, whatever ended it.
  function gone(it) {
    if (!props.has(it)) return;
    props.delete(it);
    if (it.sunk >= 1) return;
    for (const { x, y } of it.balls) specks(it.place(x, y), 6, 1);
    if (Object.keys(it.has).length) specks(it.place(0, -5), 8, 1.2);
  }

  // ---------- each frame ----------
  // It is over, now: what they still do ends with their next frame (there).
  function stops() { scene = null; cover.ends(); }
  function step() {
    steps++;
    // (Somebody has a moment for this only now and then, and the host only looks who else is watching while it is asked: so it is asked as soon as enough were hit.)
    said = busy() || victims(counted()) ? bigSnow.alone() : null;
    // A no in any frame ends all of it. (Whoever threw it and their place have to be there until the last of it is gone, too: nobody is to wonder where it came from.)
    if (busy() && !may()) stops();
    if (cover.busy() && !stands(from)) cover.ends();
    // (After a sleep, or where it takes too long, all of it is over, also what they were only getting ready, and forgotten. Their things aren't even in this frame.)
    if (cover.step(pointerAt())) { for (const { it } of scene?.site.teams ?? []) if (it) props.delete(it); stops(); hits = []; }
    if (scene?.n && !scene.done) cover.makes(scene.n);
    if (!busy()) from = null;
    tells();
  }
  // (`glass` a moment before anything lies there: by then nothing of ours takes a click any more.)
  function tells() {
    const what = cover.busy() || (scene?.loads && !scene.done) ? 'glass' : scene && !scene.done ? 'building' : false;
    if (what === told) return;
    told = what;
    bigSnow?.covers?.(what);
  }
  const busy = () => scene !== null || cover.busy();
  // Nothing of it is there any more, at once. (Also where nobody is on the page any more, and so no step comes.)
  function clear() { scene = from = waits = null; hits = []; cover.clear(); tells(); }
  const level = () => (scene?.fires || (cover.busy() && (cover.now().flying.length || cover.now().slides !== null)) ? 'fast' : busy() ? 'active' : 'still');

  return { notice, struck, step, clear, busy, level, draw: cover.draw, thrower: () => (scene?.site ?? (cover.busy() ? from : null))?.teams[0].loads ?? null, isAt: me => !!scene?.site.members.includes(me),
    now: () => ({ scene, hits: hits.length, tried, told, ...seen, cover: cover.now() }) };
}
