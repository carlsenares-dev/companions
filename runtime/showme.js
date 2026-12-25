// Show me: a companion does one of its moves now, once, so the person can see what it does. It's
// the one exception to "companions act on their own": everything else they still decide
// themselves. Every action a companion can do has one, whatever its switch says, and
// so do its attacks (a pest of each kind it meets, a duel, turning evil), walking and hopping, going
// home and coming out (where the world has a home) and the games. Keys are stable strings without
// interface text: the menu has their labels. runtime/README.md documents the API:
//
//   list(id)                → [{ key, action, partner? }]: action is the catalog action it belongs
//                             to (catalog.js; null for walking and going home), partner: true when it
//                             needs another companion the person may pick (a duel's foe)
//   partners(id, key)       → the ids that could take part in one with a partner, best first: on
//                             screen and free, then on screen, then the others
//   partner(id, key)        → the one it takes when none is asked for, also the one an own thing of
//                             its needs (the elf helps Santa), or null
//   play(id, key, { with, what }) → resolves once the move is over: { played, reason }. played is false when
//                             it couldn't, and reason a word for why (null when it played): 'room' (no
//                             free spot on screen for it), 'paused' (the runtime isn't running),
//                             'partner' (nobody to take part, or not that one), 'elsewhere' (it's on
//                             another screen), 'unknown' (no such key), 'nothing' (nothing came of it),
//                             'replaced' (a newer Show me took it over, or somebody picked one of them up or
//                             took it off while something loaded for it) or 'failed' (an error in it, or
//                             its partner, ended it, or it had too many and stays off).
//                             `elsewhere`: ids on screen in another runtime (the desktop's other
//                             monitors), never brought here as visitors; `puff`: visitors leave in a
//                             puff instead of walking off (a host whose companions hold still).
//                             `what` ('weather' only): 'fight', a snowball fight, or 'snowman', and nothing else;
//                             there `with` is who it does that with, though the menu offers nobody for it
//   run(id, key, { with })  → the same, and only whether it played: true or false
//
// It interrupts whatever the companion is doing and plays while Alive is off and at Still too
// (activity.js). One that isn't on screen comes for it as a visitor, and so does a partner it needs:
// a visit is no change of who is on screen (runtime/index.js), and once the move is over the
// visitor leaves again its own way, unless it was put on screen meanwhile. While it plays, the
// companions in it take part in nothing else (index.js: joins).
import { clockNow } from '../engine/clock.js';
import { env, clamp, rand, weighted, tick, isCurrent } from '../engine/core.js';
import { WEATHER_PLAYS } from '../engine/weather-options.js';
import { actionsFor, possible, can, ownTravel, ownIdle, walkStyle } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { isPlayName, playsFor } from '../engine/plays-here.js';
import { applyRest, spotPoint, spotScale, tripLength, heightOf } from '../engine/companion.js';
import { FLOOR, floorY, castleLeft, home } from '../engine/world.js';
import { travelTo, fallDown, baseOf, generalWay, wormholeEnds } from '../engine/travel.js';
import { skyWindowsFit, bringSky } from '../engine/skywindows.js';
import * as acts from '../engine/acts.js';
import { keepsStill } from '../engine/activity.js';
import * as together from '../engine/together.js';
import { play as playWithPointer } from '../engine/pointer.js';
import { canWander } from '../engine/wander.js';
import { leaveOver } from './edges.js';
import { intoSight } from './sight.js';

// Who can be the partner in the games and fights that need one: the part that other one plays.
const ROLES = {
  'fight.duel': 'fight.duel',             // a duel: another that fights
  'basketball.throw': 'basketball.catch', // shooting: a catcher
  'basketball.catch': 'basketball.throw', // catching: a shooter
  'party.join': 'party.host',             // joining a party: one who throws it
};
const FIGHTS = new Set(['fight.duel', 'fight.evil']);   // what needs the fights (fights.js)
const PARTNER_WAIT = 6000;                // ms a friend has to get ready for an own thing done with it (one walking in needs a few seconds)
const NAP = 12000;                        // ms of a nap (a click wakes it sooner)
const LONGEST = 5 * 60000;                // ms after which a Show me counts as over, whatever happens

// rt: what the runtime lends it (index.js): all, cast, order (every id the host can bring, in menu
// order), known(id), barred(id) (failed too often: it stays off), ready(ids), fights (fights.js), weather (null for a
// host without: brings the module's code, or null), letItSnow() (weather.js, show), companion(id), started(),
// destroyed(), run, runPair, startParty, turnEvil, visit(me), visiting(me), dismiss(me, { puff }),
// free(me), joins(me, asker), emit.
export function createShowMe(rt) {
  const sessions = new Map();             // companion -> the Show me it is in (the one it's of, or a partner)
  const waiting = new Set();              // promises waiting for a frame condition
  let snow = null;                        // the weather's code, once a Show me needed it
  let turns = 0;                          // which Show me was asked for first, while something loads for one
  let frames = 0;                         // counted, to tell a move that took none: nothing came of it

  // ---------- what there is to show ----------
  function list(id) {
    const me = rt.companion(id), keys = [];
    const add = (key, action) => keys.push(ROLES[key] ? { key, action, partner: true } : { key, action });
    add('near', null); add('far', null);
    for (const a of actionsFor(me.design)) {
      if (a.id === 'weather' && !rt.weather) continue;
      if (a.id === 'pests') { add('pests:bug', 'pests'); add('pests:glitch', 'pests'); } else add(a.id, a.id);
    }
    if (home()) { add('home', null); add('out', null); }
    return keys;
  }
  const has = (me, key) => list(me.design.id).some(e => e.key === key);

  // The ids of those that could take part, best first. For a game or a fight, those that could play
  // the other part: on screen and free (and taking part in things), then on screen, then the
  // others; among equals, those whose switch says they play it, in menu order. Only those whose
  // designs are here (a host that brings them later readies every design before its menu shows
  // them). For an own thing done with a particular friend (an ability's `partners`: the elf
  // helps Santa), those friends, the ones on screen first.
  const onScreen = id => rt.cast.includes(rt.all[id]);
  function candidates(me, key) {
    const role = ROLES[key];
    if (role) {
      const rank = o => (rt.cast.includes(o) ? (rt.joins(o) ? 0 : 1) : 2) * 2 + (can(o, role) ? 0 : 1);
      return rt.order().map(id => rt.all[id]).filter(o => o && o !== me && possible(o.design, role))
        .map((o, i) => [o.design.id, rank(o), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([id]) => id);
    }
    if (ownIdle(me.design).includes(key)) {
      const friends = (ability(key)?.partners || []).filter(id => id !== me.design.id && rt.known(id) && !rt.barred(id));
      return [...friends.filter(onScreen), ...friends.filter(id => !onScreen(id))];
    }
    return [];
  }
  // Whether one can be named for the snow: anybody who plays in it and joins in with others, wherever it is. (It isn't among the candidates: nobody has to be chosen for that.)
  const joinsInSnow = o => possible(o.design, 'weather') && !keepsStill(o) && !rt.visiting(o) && !o.evil;
  const mayName = (me, key, id) => (key === 'weather' ? id !== me.design.id && rt.known(id) && !rt.barred(id) : candidates(me, key).includes(id));
  const partners = (id, key) => (ROLES[key] ? candidates(rt.companion(id), key) : []);
  const partnerOf = (me, key, away = new Set()) => candidates(me, key).find(id => !away.has(id)) ?? null;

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
  async function to(g, spot, how) {
    if (spot) await travelTo(spot, g, how);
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
    await to(g, spot, how);
  };
  // What `look` finds for it if it stood there already (it is back where it was before anyone sees).
  function standingAt(me, spot, look) {
    const { x, y, s, anchor } = me;
    try { return look(Object.assign(me, spotPoint(me, spot), { s: spotScale(me, spot), anchor: spot })); } finally { Object.assign(me, { x, y, s, anchor }); }
  }
  const wormhole = (me, spot) => {
    const { here, there } = wormholeEnds(me, spot);
    return !!here && !!there && Math.hypot(there.x - here.x, there.y - here.y) >= ENDS * me.s;
  };
  // Its own way itself, not another it turns into for that trip (an ability's `goes`).
  const itself = way => (me, spot) => ability(way)?.goes?.(me, spot, me.anchor ? baseOf(me.anchor) : null) ?? true;
  // Up its own way (or a general way up), so it can show a way down.
  const upWay = me => ownTravel(me.design).find(w => !ability(w)?.down) || generalWay(me, 'up', w => possible(me.design, w)) || 'hop';
  // ... and up into the air: a flier flies, the others take the jetpack, or jump.
  const airWay = me => (['fly', 'none'].includes(walkStyle(me.design)) && ownTravel(me.design).find(w => !ability(w)?.down))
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
  // A pest of a kind turns up beside it.
  const pest = type => g => (g.me.anchor ? acts.pestFight(g, g.me.anchor, type) : null);
  // A nap of NAP ms, its own way (a click wakes it, as always).
  async function nap(g, bed) {
    const me = g.me, until = clockNow() + NAP;
    const awake = () => { if (me.wakeRequest) { me.wakeRequest = false; return true; } return clockNow() > until; };
    await acts.sleep(g, awake, { minMs: 3000, bed });
  }
  // One dance move on its own for two bars, to a beat only it hears.
  async function soloDance(g, move) {
    const t0 = clockNow(), beatMs = 60000 / together.BPM;
    const beat = { host: null, t0, beatMs, on: true, live: () => true,
      beat: now => { const k = Math.max(0, now - t0); return { n: Math.floor(k / beatMs), f: (k % beatMs) / beatMs }; } };
    await together.dance(g, beat, 8, move);
  }
  const STEPS = {
    near: g => acts.goNear(g),
    far: travel(undefined, [elsewhere]),
    jetpack: travel('jetpack', [higher, anyEdge]),
    parachute: g => upThenDown(g, 'parachute'),
    hook: travel('hook', [otherEdge]),
    wormhole: travel('wormhole', [higher, otherEdge], wormhole),
    skywindows: travel('skywindows', [higher, elsewhere], skyWindowsFit),
    'pests:bug': pest('bug'),
    'pests:glitch': pest('glitch'),
    async lounge(g) {
      const me = g.me, a = me.anchor;
      if (!a || a.ledge === FLOOR || a.rest === 'lean' || a.ledge.kind === 'text') {
        const edge = acts.chooseSpot(me, { only: 'edge', reachable: true }) || acts.chooseSpot(me, { only: 'edge' });
        if (edge) await to(g, edge);
      }
      if (me.anchor) { me.anchor.rest = 'lounge'; applyRest(me, me.anchor); }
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
    pointer: g => playWithPointer(g, { shown: true }),   // with wherever the pointer is (pointer.js)
    weather(g) {
      const session = sessions.get(g.me), { partner = null, what = null } = session ?? {};
      if (!session?.asked) return snow.playInSnow(g, session?.snows?.falls);
      const tells = reason => { if (what && sessions.get(session.me) === session) Object.assign(session, { played: !reason, reason }); };
      return snow.playInSnow(g, session.snows.falls, { friend: partner, what, tells });
    },
    nap: g => nap(g, false),
    bed: g => nap(g, true),
  };
  // What it does for a key that it plays alone: one of the above, its own way to travel (one that
  // only goes down goes up first), its own thing, a dance move.
  function stepOf(me, key) {
    if (key.startsWith('dance.')) return g => soloDance(g, key.slice('dance.'.length));
    if (ownTravel(me.design).includes(key)) return ability(key)?.down ? g => upThenDown(g, key) : travel(key, [elsewhere], itself(key));
    // (An animation somebody drew for it can rest in the skin it wears: plays.js.)
    if (isPlayName(key) && !playsFor(me.design)?.playOf(me, key)) return g => { couldnt(g.me, 'skin'); return true; };
    if (ownIdle(me.design).includes(key)) return g => ability(key).idle(g);
    return STEPS[key];
  }

  // Starts it: its runs (the runtime's), with the partner where it has one. `own`: the host's own version of a move that one
  // does alone.
  function start(me, key, partner, own) {
    const both = script => async (gA, gB) => { await Promise.all([out(gA), out(gB)]); await script(gA, gB); };
    switch (key) {
      case 'home': return rt.run(me, async g => { await intoSight(g); await acts.goHome(g); });
      case 'out': return rt.run(me, async g => { if (!g.me.atHome) await acts.goHome(g); await acts.comeOut(g); });
      case 'fight.duel': return rt.runPair(me, partner, both((gA, gB) => rt.fights.code.duel(gA, gB)));
      case 'fight.evil': return rt.turnEvil(me);
      case 'party.host': return rt.startParty(me);
      case 'basketball.throw': return rt.runPair(me, partner, both(together.basketball));
      case 'basketball.catch': return rt.runPair(partner, me, both(together.basketball));
      case 'party.join':
        // The partner throws it; this one waits for the beat and dances along, its switch or not.
        rt.startParty(partner);
        return rt.run(me, async g => {
          await out(g);
          const t0 = clockNow();
          while (together.partyOn()?.host !== partner) {
            if (clockNow() - t0 > 30000 || partner.idle || !rt.cast.includes(partner)) return;   // the party didn't happen
            await tick(g);
          }
          await together.danceAlong(g, together.partyOn());
        });
      default: {
        const step = own || stepOf(me, key);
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

  // What it answers comes from here: how it went (perform), and with a bare false that the companion
  // or the move isn't there (any more).
  const no = reason => ({ played: false, reason });
  const play = async (id, key, options) => (await perform(id, key, options)) || no('unknown');
  const run = async (id, key, options) => (await play(id, key, options)).played;

  async function perform(id, key, { with: chosen = null, what = null, elsewhere = [], puff = false, step = null } = {}) {
    const turn = ++turns, before = new Map(rt.cast.map(m => [m, { held: m.held, member: !rt.visiting(m) }]));
    if (rt.destroyed()) return no('paused');
    if (!rt.known(id)) throw new Error('Unknown companion: ' + id);
    if (what != null && !(key === 'weather' && WEATHER_PLAYS.includes(what))) throw new Error(`Unknown play for ${key}: ${what}`);
    if (rt.barred(id)) return no('failed');                    // failed too often: it stays off
    // `elsewhere`: on screen in another runtime (the desktop's other monitors), so not a visitor here.
    const away = new Set(elsewhere);
    if (away.has(id)) return no('elsewhere');
    await rt.ready([id]);                                      // its design and moves (a host that brings them later)
    if (rt.destroyed() || !rt.started()) return no('paused');
    const me = rt.all[id];
    if (!me || !has(me, key)) return false;                    // (removed meanwhile)
    let partnerId = null;
    if (chosen != null) {
      if (away.has(chosen) || !mayName(me, key, chosen)) return no('partner');
      partnerId = chosen;
    } else partnerId = partnerOf(me, key, away);
    if (ROLES[key] && !partnerId) return no('partner');       // a duel needs someone to fight
    if (partnerId) await rt.ready([partnerId]);
    const equipped = key === 'weather' ? !!(snow ??= await rt.weather())
      : FIGHTS.has(key) ? !!rt.fights.code || await rt.fights.bring() : key !== 'skywindows' || await bringSky();
    if (rt.destroyed() || !rt.started()) return no('paused');
    if (!equipped) return no('failed');                        // the weather's code, a fight or the sky windows, and they can't be had
    const partner = partnerId ? rt.all[partnerId] : null;
    if (rt.all[id] !== me || (partnerId && !partner)) return false;   // removed or replaced meanwhile
    // Something newer while it loaded counts: another Show me, or a person who picked one of them up or took it off.
    const newer = m => sessions.get(m)?.turn > turn || (m.held && !before.get(m)?.held) || (before.get(m)?.member && !rt.cast.includes(m));
    if ([me, partner].some(m => m && newer(m))) return no('replaced');
    if (key === 'weather' && partner && !joinsInSnow(partner)) return no('partner');

    // (`asked`: with whom, or what, was said for the snow. Until that begins, nothing has come of a `what`: whatever ends it before.)
    const asked = key === 'weather' && !!(partner || what);
    const session = { me, key, partner, what, asked, turn, members: new Set([me, partner].filter(Boolean)), played: !what, reason: what ? 'nothing' : null };
    for (const m of session.members) {
      const older = sessions.get(m);
      if (older) Object.assign(older, { played: false, reason: 'replaced' });
      sessions.set(m, session);
    }
    for (const m of session.members) if (!rt.cast.includes(m)) rt.visit(m);
    rt.emit('showMe', { id, key, playing: true });
    session.snows = key === 'weather' ? rt.letItSnow() : null;
    try { start(me, key, partner, step); await frameUntil(over(session), LONGEST); } finally { session.snows?.over(); }
    // Back to its own life (or a visitor leaves): those resting now, and one left alone by the
    // other; the others once they are.
    const alone = broken(session);
    for (const m of session.members) {
      if (sessions.get(m) !== session) continue;
      sessions.delete(m);
      if (rt.destroyed() || !rt.cast.includes(m)) continue;
      if (puff && rt.visiting(m)) rt.dismiss(m, { puff: true });
      else if (m.idle || (alone && !m.held)) rt.goOn(m);          // (on its way somewhere: it stops where it is)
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
        check(now) { if (cond()) w.done(true); else if (now - t0 > ms) w.done(false); },
        done(value) { waiting.delete(w); resolve(value); },
      };
      waiting.add(w);
    });
  }

  // A visitor whose Show me is over goes again: off over the nearer side, its own way (from home
  // it simply goes, out of sight already), and is then off screen without a trace.
  async function leave(g) {
    const me = g.me;
    if (!me.atHome) await leaveOver(g, me.x < env.W / 2 ? 'left' : 'right');
    rt.dismiss(me);
  }

  return {
    api: { list, partners, partner: (id, key) => partnerOf(rt.companion(id), key), play, run },
    of: me => sessions.get(me) || null,                    // the Show me a companion is in, if any
    leave,
    frame(now) { frames++; for (const w of [...waiting]) w.check(now); },
    dispose() { for (const w of [...waiting]) w.done(false); sessions.clear(); },
  };
}
