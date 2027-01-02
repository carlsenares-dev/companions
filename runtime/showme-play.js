// What plays a Show me: where it goes, what it does there, and until when. What there is to show, and asking for one, is in
// showme.js, which has this from showme-source.js and hands over the companions in one that is asked for once all it
// needs is here. The website's script goes without this file until the first is asked for (web/build.mjs), so nobody else
// imports it. A visitor is only ever there for one, so it leaves by this too.
import { modeOf } from '../engine/modes.js';
import { clockNow } from '../engine/clock.js';
import { env, clamp, rand, weighted, tick, wait, isCurrent, asOne } from '../engine/core.js';
import { attackMoves, attackStyle, possible, ownDance, ownFight, ownTravel, readyTravel, ownIdle, walkStyle } from '../engine/catalog.js';
import { ability, readyUltras } from '../engine/abilities.js';
import { APART, hasRoomFor } from '../engine/foe-room.js';
import { pestPlace } from '../engine/pest-room.js';
import { isPlayName, playsFor } from '../engine/plays-here.js';
import { applyRest, spotPoint, spotScale, standHere, tripLength, heightOf } from '../engine/companion.js';
import { FLOOR, floorY, castleLeft } from '../engine/world.js';
import { travelTo, fallDown, baseOf, spotUnder, generalWay, wormholeEnds } from '../engine/travel.js';
import * as acts from '../engine/acts.js';
import { keepsStill } from '../engine/activity.js';
import { partyOn } from '../engine/party.js';
import { play as playWithPointer } from '../engine/pointer-play.js';
import { canWander } from '../engine/wander.js';
import { leaveSide } from './edges.js';

const PARTNER_WAIT = 6000;                // ms a friend has to get ready for an own thing done with it (one walking in needs a few seconds)
const NAP = 12000;                        // ms of a nap (a click wakes it sooner)
const LONGEST = 5 * 60000;                // ms after which a Show me counts as over, whatever happens

// rt: what the runtime lends a Show me (showme.js), its own functions too: with an import of their modules a website's script
// would hold the names of all that is in those.
export function createPlayer(rt) {
  const { sessions, intoSight } = rt;
  const waiting = new Set();              // promises waiting for a frame condition
  const lastUltra = new WeakMap();        // companion -> which of its ultras was shown last
  let snow = null;                        // the weather's code, once a Show me needed it
  let frames = 0;                         // counted, to tell a move that took none: nothing came of it

  // ---------- where it goes ----------
  // A way to travel is shown on any screen, also one with nothing to stand on but the floor, and the
  // trip is long enough to see. Distances are in the companion's own pixels.
  const SEEN = 40, LEAST = 20;            // how long a trip is, or where there's little room at least
  const HIGH = 30;                        // how far above the floor somewhere high is
  const AIR = 50;                         // how high it goes with nothing to go up to, to come down from
  const ENDS = 20;                        // how far apart the two ends of a wormhole are
  const LOOKS = 4;                        // looks at what there is, for a place far enough away
  const PLACES = 80;                      // places looked at along the floor, at most
  const STARTS = 6;                       // ... and how many of them to start a trip from
  const above = (me, y) => l => { const q = l.geom(); return !!q && q.y < y - HIGH * me.s; };
  const onFloor = me => !!me.anchor && baseOf(me.anchor) === FLOOR;
  const notHere = me => l => (l.base || l).id !== baseOf(me.anchor || { ledge: FLOOR }).id;

  const always = () => true;

  // Every place here is one engine/acts.js finds: it shows, it's free, and it may stay there.
  // One with `options` that `ok` allows, far enough away to see the trip: any of those (the ones it
  // likes more often), or the farthest when they all are near. A few looks at every surface, each at
  // another place on it, and then all along the floor (`quick`: just one look).
  function spotFor(me, options, ok = always, quick = false) {
    const { only = null, filter = always } = options;
    const trips = list => acts.roomiest(list.map(c => ({ ...c, far: tripLength(me, c.spot) })).filter(c => c.far >= LEAST && ok(c.spot)));
    const pickFrom = list => (weighted(list.filter(c => c.far >= SEEN), c => c.w) ?? list.reduce((a, c) => (a?.far >= c.far ? a : c), null))?.spot ?? null;
    let near = [];
    for (let i = 0; i < (quick ? 1 : LOOKS); i++) {
      const found = trips(acts.findSpots(me, options));
      if (found.some(c => c.far >= SEEN)) return pickFrom(found);
      near = near.concat(found);
    }
    if (!near.length && !quick && (!only || only === 'floor') && filter(FLOOR)) near = trips(alongFloor(me).map(spot => ({ spot, w: 1 })));
    return pickFrom(near);
  }
  // The places to stand along the floor, from end to end.
  function alongFloor(me) {
    const { lo, hi, y } = floorEnds(me), steps = Math.min(PLACES, Math.ceil((hi - lo) / (8 * me.s)));
    return Array.from({ length: steps + 1 }, (_, i) => acts.chooseSpot(me, { only: 'floor', near: { x: lo + ((hi - lo) * i) / Math.max(1, steps), y } })).filter(Boolean);
  }
  // The stretch of the floor it keeps to with room to its ends (its middle on one too short for that).
  function floorEnds(me) {
    const f = FLOOR.geom(), x2 = Math.min(f.x2, castleLeft()), side = Math.min(10 * me.s, (x2 - f.x1) / 2);
    return { lo: f.x1 + side, hi: x2 - side, y: f.y };
  }
  // The first of its wishes (functions of the companion) there is, or somewhere else along the floor.
  const goal = (me, wishes, ok, quick) => {
    for (const wish of [...wishes, floor]) { const spot = spotFor(me, wish(me), ok, quick); if (spot) return spot; }
    return null;
  };
  const floor = () => ({ only: 'floor' });
  const higher = me => ({ only: 'edge', filter: above(me, me.y) });
  const anyEdge = () => ({ only: 'edge' });
  const otherEdge = me => ({ only: 'edge', filter: notHere(me) });
  const elsewhere = me => ({ filter: notHere(me) });
  // Up in the air above the floor, where it is now, for a way that only goes down: a point it stands on
  // just until it jumps (cut short, there's nothing there, and it lands). Null under a low ceiling.
  function inAir(g) {
    const me = g.me, { lo, hi, y: floor } = floorEnds(me), up = Math.min(AIR * me.s, floor - heightOf(me) - 4 * me.s);
    if (up < HIGH * me.s) return null;
    const x = clamp(me.x, lo, hi), y = floor - up;
    return { ledge: { id: 'showme:air', kind: 'edge', ownerId: null, weight: 0, geom: () => (isCurrent(g) ? { x1: x - 1, x2: x + 1, y } : null) }, dx: 1, rest: 'stand' };
  }

  // ---------- the moves ----------
  // First to where it can be seen: from home, and from behind windows.
  const out = async g => { if (g.me.atHome) await acts.comeOut(g); await intoSight(g); };
  // Off to a spot. Without one the Show me couldn't be played, and that is why.
  async function to(g, spot, how, ownHop = false) {
    if (spot) await travelTo(spot, g, how, ownHop);
    else couldnt(g.me, 'room');
  }
  function couldnt(me, reason) {
    const session = sessions.get(me);
    if (session) Object.assign(session, { played: false, reason });
  }
  // Off by `how`, to the first of its wishes there is. `ok(me, spot)` says whether it can go that way
  // (a wormhole needs room for both its ends, a climber a wall). Where that's nowhere from where it
  // is, but there is from the floor, it goes there first.
  const travel = (how, wishes, ok = always) => async g => {
    const me = g.me, find = quick => goal(me, wishes, spot => ok(me, spot), quick);
    let spot = find();
    if (!spot && !onFloor(me)) {
      const places = alongFloor(me), few = places.filter((_, i) => i % Math.ceil(places.length / STARTS) === 0);
      const down = few.find(place => standingAt(me, place, () => !!find(true)));
      if (down) { await to(g, down); spot = find(); }
    }
    if (how && isPlayName(how)) await asked(me, how, () => to(g, spot ?? goal(me, wishes), how)); else await to(g, spot, how, how === undefined);
  };
  // What `look` finds for it if it stood there already (it is back where it was before anyone sees).
  function standingAt(me, spot, look) {
    const { x, y, s, anchor } = me;
    try { return look(Object.assign(me, spotPoint(me, spot), { s: spotScale(me, spot), anchor: spot })); } finally { Object.assign(me, { x, y, s, anchor }); }
  }
  // An animation somebody drew for it (what: its moment, or its name) plays while script goes on, however little room there is for it
  // (playHere in plays.js): it was asked for.
  async function asked(me, what, script) {
    me.askedFor = what;
    try { return await script(); } finally { me.askedFor = null; }
  }
  // Those of a key that has no name of its own for them. It stays where it is for the first two.
  const DRAWN = { near: 'walk', pointer: 'pointer', hop: 'hop', win: 'win', lose: 'lose', nap: 'sleep', 'pests:bug': 'attack', 'pests:glitch': 'attack' };
  const STAYS = ['near', 'pointer'];
  // What it does for a key, where somebody drew that: first it goes to where there is room for it, if that is anywhere. own: a host's own
  // version of it, which has its place.
  const drawn = (key, step, own) => async g => {
    const me = g.me, player = playsFor(me.design), what = isPlayName(key) ? key : DRAWN[key], play = what && (isPlayName(what) ? player?.playOf(me, what) : player?.playNow(me, what));
    if (!play || ownTravel(me.design).includes(key)) return step(g);    // (a trip looks for its room itself: travel)
    // (One with things in it needs a way for its feet, and is nothing without one.)
    if (play.scene) {
      const spot = player.spotToPlay(me, play);
      if (spot && spot !== me.anchor) await to(g, spot);
      return asked(me, what, () => (player.playHere(me, what) ? step(g) : couldnt(me, 'room')));
    }
    const box = own || STAYS.includes(key) ? null : player.boxIn(me, play);
    // (A bug or a glitch needs a place beside it, and without one nothing is to be seen: with no room for both anywhere, that comes first.)
    const pest = key.startsWith('pests:') && key.slice(6), comes = () => !pest || !!me.anchor && !!pestPlace(me, me.anchor, pest);
    for (const [ok, reach] of [[() => player.playHere(me, what) && comes(), box], [comes, { left: 0, right: 0 }]]) {
      if (!box || ok()) break;
      const fits = spot => spot && standingAt(me, spot, ok), spot = aside(me, reach, fits) ?? goal(me, [elsewhere], fits);
      if (spot) { await to(g, spot); break; }
    }
    return asked(me, what, () => step(g));
  };
  // On what it stands on, as little further from its end as something that reaches so far needs, or else as far to one side as that can be:
  // the first place that fits, or null.
  function aside(me, { left, right }, fits) {
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return null;
    const lo = Math.max(q.x1, 0) + left * me.s, hi = Math.min(q.x2, env.W) - right * me.s, on = { filter: l => l.id === base.id };
    for (const x of lo <= hi ? [clamp(me.x, lo, hi), lo, hi] : []) { const spot = acts.chooseSpot(me, { ...on, near: { x, y: me.y } }); if (fits(spot)) return spot; }
    return null;
  }
  const wormhole = (me, spot) => {
    const { here, there } = wormholeEnds(me, spot);
    return !!here && !!there && Math.hypot(there.x - here.x, there.y - here.y) >= ENDS * me.s;
  };
  // Its own way itself, not another it turns into for that trip (an ability's `goes`).
  const itself = way => (me, spot) => ability(way)?.goes?.(me, spot, me.anchor ? baseOf(me.anchor) : null) ?? true;
  // Up its own way (or a general way up), so it can show a way down.
  const upWay = me => readyTravel(me.design).find(w => !ability(w)?.down) || generalWay(me, 'up', w => possible(me.design, w)) || 'hop';
  // ... and up into the air: a flier flies, the others take the jetpack, or jump.
  const airWay = me => (['fly', 'none'].includes(walkStyle(me.design)) && readyTravel(me.design).find(w => !ability(w)?.down))
    || (possible(me.design, 'jetpack') ? 'jetpack' : 'hop');
  async function upThenDown(g, way) {
    const me = g.me;
    // Where it comes down: beside where it is, or as close to that as there's a place.
    const landing = () => {
      const { lo, hi, y } = floorEnds(me), x = clamp(me.x + (me.x < env.W / 2 ? 1 : -1) * rand(15, 35) * me.s, lo, hi);
      const far = spot => Math.abs(spotPoint(me, spot).x - x);
      return acts.chooseSpot(me, { only: 'floor', near: { x, y } }) || alongFloor(me).sort((a, b) => far(a) - far(b))[0];
    };
    let air = null;
    if (landing() && me.y > floorY() - HIGH * me.s) {
      const high = spotFor(me, { only: 'edge', filter: above(me, floorY()) });
      air = high ? null : inAir(g);
      if (!high && !air) { couldnt(me, 'room'); return; }
      await to(g, high || air, high ? upWay(me) : airWay(me));
    }
    const down = landing();
    await to(g, down, way);
    if (!down && air) await fallDown(g);       // (its place went away while it was up there)
  }
  // A pest of a kind turns up beside it. attack: the one it fights it with, else what it would do now.
  const pest = (type, attack = null) => g => (g.me.anchor ? acts.pestFight(g, g.me.anchor, type, attack) : null);
  // A nap of NAP ms, its own way (a click wakes it, as always).
  async function nap(g, bed) {
    const me = g.me, until = clockNow() + NAP;
    const awake = () => { if (me.wakeRequest) { me.wakeRequest = false; return true; } return clockNow() > until; };
    await acts.sleep(g, awake, { minMs: 3000, bed });
  }
  // One dance move on its own for two bars, to a beat only it hears. (One somebody made for it goes on to the end of its round.)
  async function soloDance(g, move) {
    const { BPM, dance } = rt.together.code, t0 = clockNow(), beatMs = 60000 / BPM;
    const beat = { host: null, t0, beatMs, on: true, live: () => true,
      beat: now => { const k = Math.max(0, now - t0); return { n: Math.floor(k / beatMs), f: (k % beatMs) / beatMs }; } };
    await dance(g, beat, 8, move);
  }
  const soloMoment = (as, method) => async g => {
    const me = g.me, player = playsFor(me.design), picked = player?.playNow(me, as);
    if (!picked) { couldnt(me, 'skin'); return; }
    standHere(me);
    await player[method](picked, g, me.face);
  };
  const STEPS = {
    near: g => acts.goNear(g),
    far: travel(undefined, [elsewhere]),
    hop: g => to(g, g.me.anchor && { ...g.me.anchor, rest: 'stand' }, 'hop', true),
    win: soloMoment('win', 'winIn'),
    lose: soloMoment('lose', 'loseIn'),
    jetpack: travel('jetpack', [higher, anyEdge]),
    parachute: g => upThenDown(g, 'parachute'),
    hook: travel('hook', [otherEdge]),
    wormhole: travel('wormhole', [higher, otherEdge], wormhole),
    skywindows: travel('skywindows', [higher, elsewhere], rt.skyWindowsFit),
    'pests:bug': pest('bug'),
    'pests:glitch': pest('glitch'),
    async lounge(g) {
      const me = g.me, a = me.anchor;
      if (!a || a.ledge === FLOOR || a.rest === 'lean' || a.ledge.kind === 'text') {
        const edge = acts.chooseSpot(me, { only: 'edge', reachable: true }) || acts.chooseSpot(me, { only: 'edge' });
        if (edge) await to(g, edge);
        // None anywhere, and it leans on something: on what it stands on there, a step from that.
        else if (a?.rest === 'lean' && baseOf(a).geom()) await to(g, spotUnder(me, { ledge: baseOf(a), g: baseOf(a).geom() }, 'lounge'), 'walk');
      }
      if (me.anchor && me.anchor.rest !== 'lean') { me.anchor.rest = 'lounge'; applyRest(me, me.anchor); }
      return true;                    // (it may lounge where it is, at once)
    },
    // Slowly through open air (engine/wander.js). Where there's none above it, it goes first to a place that has some.
    async wander(g) {
      const me = g.me;
      if (!canWander(me)) await to(g, goal(me, [elsewhere], spot => standingAt(me, spot, () => canWander(me))));
      await acts.flyAround(g);
    },
    lean: g => to(g, acts.chooseSpot(g.me, { only: 'lean' })),
    text: g => to(g, acts.chooseSpot(g.me, { only: 'text' })),
    sunglasses: g => acts.sunglasses(g),
    chair: g => acts.chairBreak(g),
    think: g => acts.think(g),
    async babies(g) { await acts.spawnBabies(g); await acts.goNear(g); },
    pointer: g => playWithPointer(g, { shown: true }),   // with wherever the pointer is
    weather(g) {
      const session = sessions.get(g.me), { partner = null, what = null } = session ?? {};
      if (!session?.asked) return snow.playInSnow(g, session?.snows?.falls);
      const tells = reason => { if (what && sessions.get(session.me) === session) Object.assign(session, { played: !reason, reason }); };
      return snow.playInSnow(g, session.snows.falls, { friend: partner, what, tells });
    },
    nap: g => nap(g, false),
    bed: g => nap(g, true),
  };
  const attackOf = (me, key) => attackMoves(me.design).find(({ id }) => id === key)?.move;
  // An attack that takes another companion: they stand there with some room between them, the other one gets out of the way once, and then
  // it doesn't. (Its own `show` has the first of the two where it is there to answer with, too.) One that somebody drew for its duels hits at once.
  const onFoe = (me, key) => {
    if (ownFight(me.design).includes(key)) return { id: key, drawn: true };
    const move = attackOf(me, key);
    return move?.partner ? move : null;
  };
  async function onAnother(gA, gB, move) {
    const rests = (why = 'skin') => { const it = move.drawn && playsFor(gA.me.design)?.playOf(gA.me, move.id)?.as !== 'fight'; if (it) couldnt(gA.me, why); return it; };
    if (rests()) return;
    const me = gA.me, o = gB.me, { attackOnce } = rt.fights.code, U = env.S, room = (me.shapes.normal.bw * me.s + o.shapes.normal.bw * o.s) / 2 + APART * U;
    // (On what it stands on where there is room for both, and over them for this one, else on the floor.)
    const endsOf = base => { const q = base.geom(); return q && [Math.max(q.x1, 0) + 14 * me.s, Math.min(base === FLOOR ? castleLeft() : q.x2, env.W) - 14 * me.s]; };
    let base = me.anchor ? baseOf(me.anchor) : FLOOR, ends = endsOf(base);
    if (!ends || ends[1] - ends[0] < room + 40 * U || !hasRoomFor(move, base.geom().y / U)) ends = endsOf(base = FLOOR);
    const x1 = base.geom().x1, side = Math.sign(o.x - me.x) || 1, x = clamp(me.x, ...(side > 0 ? [ends[0] + 14 * U, ends[1] - room - 14 * U] : [ends[0] + room + 14 * U, ends[1] - 14 * U]));
    const at = px => ({ ledge: base, dx: px - x1, rest: 'stand' });
    // (What it does can be a file of its own: they wait a moment for it, and without it nothing comes of this.)
    await Promise.all([to(gA, at(x)), to(gB, at(x + side * room)), Promise.race([move.ready?.(), wait(PARTNER_WAIT, gA)])]);
    // (Where one of them has got something else to do, that is the end of it: another blow would take the place of a duel it is in by now.)
    const there = () => isCurrent(gA) && isCurrent(gB);
    if (!there() || !me.anchor || !o.anchor) return;
    if (move.ready && !move.blow) { couldnt(me, 'failed'); return; }
    if (rests()) return;                                       // (it can be gone by now, or for another moment, or the skin another)
    if (move.show) await move.show(gA, gB, attackOnce); else if (!move.drawn) await attackOnce(gA, gB, { move: move.id, fate: 'out', after: 500 });
    // (Gone in the middle, a drawn one has come to nothing. One that is there and hits nobody, since it goes over that one, has been shown.)
    if (there() && !await attackOnce(gA, gB, { move: move.id, after: 700 }) && rests('nothing')) return;
    if (there()) await acts.happyHop(gA);
  }
  // Its own thing. One that needs a place of its own kind (`room`: a balcony, the end of an edge) goes to one first. (One that somebody
  // drew has been there: drawn.)
  const ownThing = key => async g => {
    const me = g.me, { idle, room } = ability(key);
    if (room && !isPlayName(key) && !room(me)) {
      const spot = goal(me, [elsewhere], spot => standingAt(me, spot, () => room(me)));
      await to(g, spot);
      if (!spot) return true;
    }
    return idle(g);
  };
  // What it does for a key that it plays alone: one of the above, its own way to travel (one that
  // only goes down goes up first), its own thing, a dance move.
  function stepOf(me, key) {
    // (An animation somebody drew for it can rest in the skin it wears: plays.js.)
    const plays = () => !!playsFor(me.design)?.playOf(me, key), rests = g => { couldnt(g.me, 'skin'); return true; };
    if (ownDance(me.design).includes(key)) return plays() ? g => soloDance(g, key) : rests;
    if (key.startsWith('dance.')) return g => soloDance(g, key.slice('dance.'.length));
    if (attackOf(me, key)) return pest('bug', acts.oneOf([attackOf(me, key)]));
    if (isPlayName(key) && !plays()) return rests;
    if (ownTravel(me.design).includes(key)) return ability(key)?.down ? g => upThenDown(g, key) : travel(key, [elsewhere], itself(key));
    if (ownIdle(me.design).includes(key)) return ownThing(key);
    return STEPS[key];
  }

  // Which of its last resorts is shown: the one that was asked for, else one after the other, the first one first.
  function nextUltra(me, asked) {
    const all = readyUltras(me.design), next = all.includes(asked) ? asked : all[(all.indexOf(lastUltra.get(me)) + 1) % all.length];
    lastUltra.set(me, next);
    return next;
  }

  // Starts it: its runs (the runtime's), with the partner where it has one. `own`: the host's own version of a move that one
  // does alone.
  function start(me, key, partner, own, ultra) {
    const both = script => async (gA, gB) => {
      await asOne(tokens => Promise.all(tokens.map(out)))([gA, gB]);
      if (isCurrent(gA) && isCurrent(gB)) await script(gA, gB);
    };
    switch (key) {
      case 'home': return rt.run(me, async g => { await intoSight(g); await acts.goHome(g); });
      case 'out': return rt.run(me, async g => { if (!g.me.atHome) await acts.goHome(g); await acts.comeOut(g); });
      case 'fight.duel': return rt.runDuel(me, partner, both((gA, gB) => rt.fights.code.duel(gA, gB, { shown: true, beds: false })));   // (that has a key of its own)
      case 'fight.ultra': return rt.runDuel(me, partner, both((gA, gB) => rt.fights.code.ultraOnce(gA, gB, { ultra: nextUltra(me, ultra) })));
      // (What they do there can be a file of its own: they wait a moment for it, and without it nothing comes of this.)
      case 'fight.beds': return rt.runDuel(me, partner, both(async (gA, gB) => {
        const here = await Promise.race([Promise.resolve(ability(attackStyle(me.design)).beds()).catch(() => null), wait(PARTNER_WAIT, gA)]);
        if (!isCurrent(gA)) return;
        const why = !isCurrent(gB) ? 'partner' : !here ? 'failed' : here.fits(me, partner) ? null : 'room';
        if (why) couldnt(me, why); else await rt.fights.code.duel(gA, gB, { shown: true, beds: true });
      }));
      case 'fight.evil': return rt.turnEvil(me);
      case 'party.host': return rt.startParty(me);
      case 'basketball.throw': return rt.runPair(me, partner, both(rt.together.code.basketball));
      case 'basketball.catch': return rt.runPair(partner, me, both(rt.together.code.basketball));
      case 'party.join':
        // The partner throws it; this one waits for the beat and dances along, its switch or not.
        rt.startParty(partner);
        return rt.run(me, async g => {
          await out(g);
          const t0 = clockNow();
          while (partyOn()?.host !== partner) {
            if (clockNow() - t0 > 30000 || partner.idle || !rt.cast.includes(partner)) return;   // the party didn't happen
            await tick(g);
          }
          await rt.together.code.danceAlong(g, partyOn());
        });
      default: {
        const attack = partner && onFoe(me, key);
        if (attack) return rt.runDuel(me, partner, both((gA, gB) => onAnother(gA, gB, attack)));
        const step = drawn(key, own || stepOf(me, key), own);
        // An own thing with a friend: the friend stops what it's doing and waits for it. (For the snow it comes out of its home, too.)
        const snowy = key === 'weather' && !!sessions.get(me)?.asked, calls = () => rt.run(partner, snowy ? out : intoSight);
        // (One that sits in a snowball just then comes when it is out of it, if that is over before nobody waits any longer.)
        const inBall = () => snowy && !!partner && !!acts.hooks.weather?.inBall?.(partner), later = inBall();
        if (partner && !later) calls();
        return rt.run(me, async g => {
          await out(g);
          if (later) {
            for (const t0 = clockNow(); inBall() && clockNow() - t0 < PARTNER_WAIT;) await tick(g);
            if (sessions.get(partner) === sessions.get(me) && rt.cast.includes(partner) && !partner.held) calls();
          }
          if (partner) { const t0 = clockNow(); while (!rt.free(partner) && clockNow() - t0 < PARTNER_WAIT) await tick(g); }
          // Over without a frame, nothing came of it, unless it goes on in another run (a group's).
          const before = frames;
          if (await step(g) !== true && frames === before && isCurrent(g) && sessions.get(me)?.played) couldnt(me, 'nothing');
        });
      }
    }
  }

  // ---------- playing one ----------
  // Over once the companion is back to resting (an evil one: also itself again), when it left the
  // screen or its partner did, or when another Show me took it over.
  const broken = session => [...session.members].some(m => !rt.cast.includes(m));
  const over = session => () => {
    const { me, key } = session;
    if (sessions.get(me) !== session || broken(session)) return true;
    return me.idle && !(key === 'fight.evil' && me.evil);
  };

  const no = reason => ({ played: false, reason });
  // Whether one that was named for the snow plays along: who plays in it and joins in with others, wherever it is.
  const joinsInSnow = o => possible(o.design, 'weather') && !keepsStill(o) && !rt.visiting(o) && !o.evil;
  // One that is asked for, once everything it needs is here (showme.js): { me, partner (its id, or null), key, what (the
  // snow's), ultra (which last resort), turn, puff, step, ended }. Answers as play() there does, or with a bare false when one of them isn't there any more.
  async function play({ me, partner: partnerId, key, what = null, ultra = null, turn, puff = false, step = null, ended = () => false, pending }) {
    const { id } = me.design;
    if (key === 'weather') {
      snow ??= await rt.file(rt.weather());
      if (!rt.started()) return no('paused');
      if (!snow) return no('failed');
    }
    const beds = modeOf(me) && key === 'fight.beds' && await rt.file(Promise.resolve(ability(attackStyle(me.design)).beds()).catch(() => null));
    let partner = partnerId ? rt.all[partnerId] : null;
    if (rt.all[id] !== me || (partnerId && !partner)) return false;   // removed or replaced meanwhile
    // A named friend already here would be stopped to wait for the show.
    // Leave it alone and let the solo version play if the site is occupied.
    if (modeOf(me) && partner?.anchor && me.anchor && rt.cast.includes(me) && rt.cast.includes(partner)) {
      if (beds && !beds.fits(me, partner)) return no('room');
      const snowRoom = key === 'weather' && what && acts.hooks.weather?.plays?.roomForPair;
      if (snowRoom && !snowRoom(me, partner, what)) return no('room');
      const room = ability(key)?.roomForPair;
      if (room && !room(me, partner)) partner = null;
    }
    // Something newer while it loaded counts: another Show me, or a person who picked one of them up or took it off. And nobody is taken out of a person's hand for it.
    const members = new Set([me, partner].filter(Boolean));
    if (ended() || [...members].some(m => m.held) || !rt.request([...members], turn)) return no('replaced');
    // (One duel at a time, and an attack on another companion is one, too: a new one only takes the place of its own two's.)
    if ((/^fight\.(duel|ultra|beds)$/.test(key) || onFoe(me, key)) && !rt.canDuel(me, partner)) return no('partner');
    if (key === 'weather' && partner && !joinsInSnow(partner)) return no('partner');

    // (`asked`: with whom, or what, was said for the snow. Until that begins, nothing has come of a `what`: whatever ends it before.)
    const asked = key === 'weather' && !!(partner || what);
    const action = { id: key.startsWith('pests:') ? 'pests' : key, by: me, asked: true,
      turn: ownIdle(me.design).includes(key) || !!partner && key !== 'party.join' || /^(weather$|babies$|pests:|party\.host$|fight\.)/.test(key) };
    const session = { me, key, partner, what, action, asked, members, played: !what, reason: what ? 'nothing' : null };
    for (const m of session.members) {
      const older = sessions.get(m);
      if (older?.key === 'fight.evil') m.evil = null;
      if (older) Object.assign(older, { played: false, reason: 'replaced' });
      sessions.set(m, session);
    }
    for (const m of session.members) if (!rt.cast.includes(m)) rt.visit(m);
    rt.emit('showMe', { id, key, playing: true });
    session.snows = key === 'weather' ? rt.letItSnow() : null;
    let finished;
    try {
      const begin = () => start(me, key, partner, step, ultra);
      if (pending) pending.start(begin); else begin();
      finished = await frameUntil(over(session), LONGEST);
    } finally { session.snows?.over(); }
    // Back to its own life (or a visitor leaves): those resting now, and one left alone by the
    // other; the others once they are.
    const alone = broken(session);
    for (const m of session.members) {
      if (sessions.get(m) !== session) continue;
      sessions.delete(m);
      if (rt.destroyed() || !rt.cast.includes(m)) continue;
      if (m.held || rt.explicit(m)) continue;
      if (!finished && key === 'fight.evil') m.evil = null;
      if (puff && rt.visiting(m)) rt.dismiss(m, { puff: true });
      else if (!finished || m.idle || alone) rt.goOn(m);        // (on its way somewhere: it stops where it is)
    }
    rt.emit('showMe', { id, key, playing: false });
    if (session.failed) return no('failed');                   // an error in one of them ended it (index.js, fail)
    return { played: session.played, reason: session.reason };
  }

  // Waits for cond() on the runtime's frames, at most ms; false when it ran out of time or the
  // runtime went away.
  function frameUntil(cond, ms) {
    return new Promise(resolve => {
      if (cond()) { resolve(true); return; }
      const t0 = clockNow(), w = {
        check(now) { if (cond()) w.done(true); else if (now - t0 >= ms) w.done(false); },
        done(value) { waiting.delete(w); resolve(value); },
      };
      waiting.add(w);
    });
  }

  // A visitor whose Show me is over goes again: off over the nearer side, its own way (from home
  // it simply goes, out of sight already), and is then off screen without a trace.
  async function leave(g) {
    const me = g.me;
    if (!me.atHome) await leaveSide(g, me.x < env.W / 2 ? 'left' : 'right');
    if (isCurrent(g)) rt.dismiss(me);
  }

  return {
    play, leave,
    frame(now) { frames++; for (const w of [...waiting]) w.check(now); },
    dispose() { for (const w of [...waiting]) w.done(false); },
  };
}
