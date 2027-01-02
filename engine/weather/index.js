// The weather on this page: what a host's `weather` loads (runtime/README.md, Weather). It ties together when it snows (showers.js), the snow
// that lies (field.js, heaps.js) and is trodden on (prints.js) or lies on whoever keeps still (caps.js), the snowmen in it (snowman.js, building.js) and who keeps them company (company.js), what falls off a window (clumps.js), also on somebody (bury.js), the flakes (flakes.js; heavier.js: a big snowfall's) and
// the snowball for the person (ball.js, offers.js, and the ones they make themselves, press.js and rub.js; only where the host has `things` that can be grabbed) with what it does to whom it hits (hits.js), who may throw
// one back (throwback.js), what they throw at the pointer (teasing.js) and at each other (throws.js), and tells the companions of it through `hooks.weather`. What costs is frames: snow that only lies asks for none, and shows what changed on
// the ones that come anyway.
import { easeInOut, env, hash, isCurrent, lerp, pick, admit, effect } from '../core.js';
import { can } from '../catalog.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { sincePress } from '../pointer.js';
import { idleIsHeld } from '../companion.js';
import { keepsStill } from '../activity.js';
import * as world from '../world.js';
import { SNOW_WEATHER } from './snow.js';
import { baseOf } from '../travel.js';
import { fighters, fightsBegun } from '../abilities/snowballfight.js';
import { unseen as isCovered } from '../cover.js';
import { ownTimes } from '../weather-options.js';
import { isHidden, whileSeen } from './hidden.js';
import { countedSince, nextSnow, showerAt, snowedBetween, snowsLong, strengthAt } from './showers.js';
import { createField, advance, atLeast, clear, forget, grow, setBottom, setOverFull, sync, goneOver, hangs, moves, land, heapOn, columnAt, depthAt, seenAt, tallAt, mayLieAt, shelteredAt, shakenOff, take, put } from './field.js';
import { slides } from './ends.js';
import { mayComeAt } from './lent.js';
import { createPrints, tread } from './prints.js';
import { drawHeaps, drawFeetRow, seenDownTo } from './heaps.js';
import { fightsWithin } from './fight.js';
import { createFlakes, spreadFlakes, startFlakes, stopFlakes, endFlakes, stepFlakes, drawFar, drawLying, drawNear } from './flakes.js';
import { createHeavier } from './heavier.js';
import { createAbove } from './above.js';
import { catchFlake, thingsInSnow, playInSnow, fightsAgain, fights as beginsFight } from './moves.js';
import { createGoingUp } from './goingup.js';
import { createHits } from './hits.js';
import { createBury } from './bury.js';
import { createBall } from './ball.js';
import { createOffers } from './offers.js';
import { createRub } from './rub.js';
import { createPress } from './press.js';
import { covered, createTeasing, laughsAt } from './teasing.js';
import { createThrows } from './throws.js';
import { createThrowBack } from './throwback.js';
import { createGlass } from './glass.js';
import { createEndings } from './endings.js';
import { createSnowmen } from './snowman.js';
import { createStacks } from './stacks.js';
import { createGaze } from './gaze.js';
import { createBuilding } from './building.js';
import { createCompany } from './company.js';
import { createHelpings } from './helpings.js';
import { dismayed } from './reactions.js';
import { createCaps } from './caps.js';
import { createClumps, drop, slideOut, anyClumps, endClumps, stepClumps, drawClumps } from './clumps.js';

export { showerAt, playInSnow };

// (Its number among the companions: each notices the snow at a moment of its own.)
const numberOf = ({ design: { id } }) => { let n = 0; for (let i = 0; i < id.length; i++) n = (Math.imul(n, 31) + id.charCodeAt(i)) | 0; return n; };

// `createBig`: the big ones on the glass (big.js), for a host that loads with-big.js.
export function createWeather(host, { createBig = null } = {}) {
  const { cast, idle, resting, saving, wallNow, report } = host;
  const kind = SNOW_WEATHER, { steps, settling, clearing, without, noticing: notices, playing, flakes: { after, fades } } = kind;
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), calmer = { ...kind, flakes: { ...kind.flakes, ...kind.calmer } };
  const clumps = createClumps(kind), prints = createPrints(kind), more = createHeavier(kind, calmer), above = createAbove(kind, me => goingUp.chosenBy(me) || men.builds(me) || !!fighters()?.includes(me));
  const caps = createCaps({ kind });                       // the snow on those that keep still
  const hits = createHits({ kind, host, snowed: caps.knock, struck: (me, thrown) => { men.busy(me); if (thrown) big?.struck(me); }, interrupt: me => company.hit(me), calm: () => !!calm?.matches, back: async g => { if (balls() && field && !big?.busy()) await back.throwsBack(g); } }), bury = createBury({ kind, cast, hits });
  let chosen = { kind: 'off', often: 'sometimes', started: 0, more: 0, piles: 'slowly', atYou: 'all' }, changed = false, anew = false;      // (anew: another shower was asked for)
  const timesOf = ({ piles }) => kind.piles[piles] ?? 1, sooner = ms => ms / timesOf(chosen);       // how many times the units it brings; and so long something waits for enough of it, then
  let field = null, flakes = null, left = false;           // left: switched off, whether any snow still lies
  let now = null, wall = null;                             // the last step's times
  // What fell in a shower before this page heard of it: that settles in a moment where the host asked for it (`wanted`, until the next step), else it lies there at once. `quick`: it does so now, up from the time
  // `from`, since the time `since` (-Infinity: at once), with the choice as it was then. Until that is over the field is behind the clock.
  // `fresh`: only for what was lost while it was switched off (when some of it last went: `lost`, null: none did). Then no less is to lie on any edge than on a page that begins at that moment, and `fresh` is the snow of such a one.
  let wanted = false, quick = null, lost = null, stoppedAt = 0;
  const helpings = createHelpings(kind);                   // what somebody asked for besides (`more`)
  let helps = false;                                       // whether any of that settles, or did in this step
  let answers = -Infinity;                                 // when a shower that began a while ago was asked for here
  // `began`: when it began to snow. A shower that follows another without a dry moment is the same snowfall. `sighted`: the last snowfall of
  // which a flake could be seen here, and `since` when. For the companions it begins with that.
  // `counted`: since when it is counted what there is only so often in a snowfall. That is when it began, or later in one that goes on for long (countedSince in showers.js): then there are fights, a snowman, a first snowball and so on again,
  // while nothing begins anew of the snow itself. `woke`: the last snowfall that woke somebody.
  let shower = null, began = null, counted = null, sighted = null, woke = null, since = 0;
  let heard = -Infinity;                                   // since when this page knows how often it snows (-Infinity: as long as it is there)
  const caught = new WeakMap();                            // a companion -> the snowfall in which it has caught a flake
  const fights = { in: null, before: 0 };                  // how many snowball fights there were before a snowfall
  const pace = { from: null, spent: 0, sum: 0, frames: 0, slow: null };   // how long the frames take; slow: in which snowfall they took too long

  // The snowmen. (Who sees one fall that it built is dismayed, if it's awake, up and about.)
  const gaze = createGaze({ kind, cast }), men = createSnowmen({ kind, cast, gaze, upToNow: () => { if (on()) upToNow(); },
    dismay: (me, dir) => hits.open(me) === 'yes' && !me.sleeping && !me.moving && !!me.anchor && me.anchor.rest !== 'hang' && !keepsStill(me) && hits.react(me, dismayed, { dir }) });

  const building = createBuilding({ kind, men, field: () => (on() ? field : null), upToNow, lying: () => ball?.now() ?? null, another: asked => another(asked), waits: () => goingUp.chosen(), drawn: k => hash(Math.floor(began / 1000), men.now().claimed, k),
    handFree: () => handFree(), leaves: (man, boxes) => stacks.leaves(man, boxes) });
  // Whether the person's hand has been off everything for a while, their snow too, and there is no ball in it: nobody begins anything beside a snowman of theirs before that.
  const handFree = () => { const { hand } = kind.building.beside.own; return ball?.now()?.state !== 'inHand' && sincePress() >= hand && resting() >= hand; };
  let below = null;                                       // snow may lie at the bottom since a moment ago: { from: when, done: how much of what comes down there soon has }
  let tried = null, ahead = null;                          // the snowfall in which one was begun; the one that began with some snow there
  const manFirst = () => sooner(kind.building.first);
  // How this one would build one now, with that friend or alone, or null (building.js). `asked`: somebody wants to see it, whether there was one already or not: 'any', or true for one that was chosen (building.js, plan).
  // (It takes a while until there is snow for one. A tiny one beside one of the person's own has a time of its own.)
  const builds = (me, friend, asked = false) => { const early = began === null || wall - began < manFirst(); return began === null || (early && asked) ? null : building.plan(me, friend, { asked, beside: early ? 'own' : undefined, claimed: beside => { if (!asked && !beside) tried = counted; } }); };
  // Whether this snowfall has one to come. (Not in every one at the same moment: in each after a time of its own, but whoever wants to see one doesn't wait for that. A tiny one beside a big one is besides, whenever it is time for that.
  // While a play that somebody chose is on, or waits for its snow, nobody begins one by itself, of whichever kind: that one is to have the place.)
  const manFrom = () => manFirst() + hash(Math.floor(counted / 1000), 7, 5) * sooner(kind.building.late);
  const another = asked => began !== null && (asked ? wall - began >= manFirst() : wall - counted >= manFrom() && tried !== counted && !goingUp.chosen());

  // Whether a good deal more is about to lie there than now: what settles in a moment.
  const moreSoon = () => quick !== null || helpings.busy();

  // What two that come up into the snow could do there now.
  const manDue = () => building.due() && (another(false) || building.besideDue());
  const goingUp = createGoingUp({ kind, lies: () => !!field && on() && deepSomewhere(),
    due: () => ({ fight: mayFight() && fightsAgain(), man: manDue(), first: fightsNow() === 0 }), places: building.placesFor, isParent: building.isParent,
    builds: (gs, big) => building.together(gs, { beside: big, claimed: beside => { if (!beside) tried = counted; } }), buildsAsked: (gs, begins, waits) => building.together(gs, { claimed: begins, asked: true, waits: waits || moreSoon() }),
    sites: (...its) => sites(...its), inFront: (ledge, x1, x2) => { const heap = under(ledge); return !!heap && men.inTheWay(heap, x1, x2); }, across: (...those) => across(...those), thrower: () => thrower() });
  const deepSomewhere = () => { for (const heap of field.heaps.values()) if (heap.goneAt == null && heap.h.some((units, c) => units >= playing.deep && heap.show[c])) return true; return false; };

  // The snowball. What it does to whoever it touches: hits.js.
  let threw = false;                                       // the host knows that the person has thrown one
  const ball = host.things ? createBall({ kind, things: host.things, cast, hit: hits.hit, men, stacks: () => stacks, upToNow, thrown: () => { if (!threw) { threw = true; host.hintDone?.(); } } }) : null;
  const stacks = ball && createStacks({ kind, men, gaze, things: host.things, lifts: ball.lifts, building, resting });
  const offers = ball && createOffers({ kind, ball, cast, idle, resting, hint: () => !!host.hintDue?.(), goingUp, ends: (...its) => endings.ends(...its) });
  // What is thrown at the person, if they want that: at the glass, and at their pointer (teasing.js).
  const atYou = () => chosen.atYou !== 'off';
  const glass = ball && createGlass({ kind, cast, covered, atEase: () => resting() >= kind.teases.free, less: () => !!calm?.matches });
  const back = ball && createThrowBack({ kind, ball, offers, glass, laughs: (g, dir) => laughsAt(g, dir, kind.teases), resting, free: () => !thrower(), wanted: atYou });
  const press = ball && createPress({ kind, things: host.things, ball, inTheWay: men.inTheWay, standing: men.changed, covered, calm: () => !!calm?.matches });
  const rub = ball && createRub({ kind, ball, cast, upToNow, inTheWay: men.inTheWay, isHill: press.isHill, calm: () => !!calm?.matches });
  // One throw at a time on a page, whoever throws at whom: at the pointer, at each other or in a fight. `thrower`: who has a ball for somebody just now, or is in a fight; `calmly`: nothing of that goes on, and no play that somebody
  // chose is on or waits to begin, a fight or a snowman: that one is the next, or has the page to itself. (The person's own ball goes by itself. A companion's for them waits only while it would be in the air: throwback.js.)
  const teasing = ball && createTeasing({ kind, cast, resting, less: () => !!calm?.matches, free: () => atYou() && free() && !throws.busy() && !glass.busy() });
  const throws = ball && createThrows({ kind, cast, hits, resting, less: () => !!calm?.matches, on: () => !!balls() && !!field, free: () => free() && !teasing.thrower(), other: () => offers.has() || !!teasing.thrower() || !!fighting(), apart: me => apart(me) });
  const big = ball && createBig?.({ cast, report, bigSnow: host.bigSnow, resting, counted: () => (on() ? counted : null), less: () => !!calm?.matches, wanted: () => chosen.atYou === 'all' && !!balls() && !!field && !chosen.show, apart: me => apart(me),
    free: () => !offers.has() && !fighting() && !waits() && !teasing.thrower() && !returns() && !throws.busy() && !glass.busy(),
    hand: () => ['inHand', 'flying'].includes(ball.now()?.state), inFront: (ledge, x1, x2) => { const heap = under(ledge); return !!heap && (men.inTheWay(heap, x1, x2) || men.sites(heap, x1, x2)); } });
  // What becomes of one that nobody took. (The snowman it builds then is this snowfall's one.)
  const endings = ball && createEndings({ kind, throws, on: () => !!balls() && !!field, less: () => !!calm?.matches,
    builds: (me, fits) => (began === null || goingUp.chosen() ? null : building.plan(me, null, { asked: 'gift', fits, claimed: () => { tried = counted; } })) });
  const returns = () => (ball?.now()?.state === 'flying' ? ball.now().from : null), waits = () => goingUp.chosen() !== null;      // (returns: who has just thrown the person one back)
  // (A fight that nobody can see any more is no matter here: the Snowman's own goes on behind a window.)
  const fighting = () => { const both = fighters(); return both?.every(isHidden) ? null : both; };
  const thrower = () => fighting()?.[0] ?? teasing?.thrower() ?? throws?.thrower() ?? returns() ?? big?.thrower() ?? null;
  const free = () => offers.nobodyHas() && !rub.busy() && !fighting() && !waits() && !big?.busy(), calmly = () => !thrower() && !throws?.busy() && !waits();
  // Whom a ball from another one would spoil something for: who makes one for the person or has one that nobody took, builds a snowman, or stands before one that is being built. (Who is part of a chosen play has something with others: nobody's ball hits that one, runtime/strike.js.)
  const sites = (ledge, x1, x2) => { const heap = under(ledge); return !!heap && men.sites(heap, x1, x2); };
  // Whether one is being built where this one stands; or for two who would throw at each other also between them, or where a ball comes down behind them.
  const across = (...those) => { const wide = those.length > 1 ? fightsWithin : me => me.shape.bw / 2 * me.s, x1 = Math.min(...those.map(me => me.x - wide(me))), x2 = Math.max(...those.map(me => me.x + wide(me))); return those.some(me => !!me.anchor && sites(baseOf(me.anchor), x1, x2)); };
  const busy = me => !!offers?.makes(me) || !!endings?.isAt(me) || men.builds(me) || across(me), apart = me => busy(me) || company.has(me);
  // Nobody makes one go who is in the middle of something here by itself: making or holding out a ball or doing something with it, throwing one and all that comes of it, building.
  const midst = me => !!offers?.makes(me) || !!endings?.isAt(me) || men.builds(me) || teasing?.thrower() === me || !!throws?.isAt(me) || !!big?.isAt(me) || company.isAt(me);
  // Whoever keeps a snowman company. (Whatever somebody chose, and the person's own ball, come first.)
  const company = createCompany({ kind, men, building, hits, cast, resting, idle, busy, waits, dances: host.dances, less: () => !!calm?.matches, holds: () => ball?.now()?.state === 'inHand', leaves: (man, boxes) => !stacks || stacks.leaves(man, boxes) });

  const on = () => chosen.kind === kind.id;
  const balls = () => ball && on() && chosen.balls !== false;
  const falling = () => (flakes !== null && flakes.falling > 0) || more.falling() || above.falling();      // (in the air, also above the page and behind windows: they have to come down)
  const seen = () => flakes !== null && flakes.seen > 0;

  // What fell until now fell with the old choice; or until a shower began that was asked for since the last step (this page slept, or hears of it a little late). `settles`: of the shower that is asked for, what fell since it began settles in a moment, for all to see.
  // `changed`: when it was chosen, if that was before now (this page was paused): what fell since then falls by the new choice, with the next step. (Switched off it melts from now on, for all to see.)
  function set(next, { settles = false, changed: since = null } = {}) {
    const was = field !== null && on(), from = next.kind === 'off' ? wallNow() : Math.min(wallNow(), since ?? Infinity);
    const stopped = next.kind === 'off' && (next.ended ?? 0) > (chosen.ended ?? 0);
    if (was) { const at = wallNow(), { started } = next; if (stopped) upTo(Math.max(field.at, Math.min(at, next.ended))); else if (!quick && started !== chosen.started && started > field.at && started < at) upTo(started); else upTo(quick ? at : Math.min(at, Math.max(field.at, from))); }
    if (!next.bottom) below = null; else if (on() && field && !chosen.bottom) below = { from: wallNow(), done: 0 };
    anew ||= next.started !== chosen.started; wanted = settles;
    if (wall !== null && next.often !== chosen.often) heard = from;
    if (settles) answers = wallNow();
    chosen = { ...next }; changed = true;
    if (field) { setBottom(field, !!chosen.bottom); setOverFull(field, !!chosen.overFull); }
    if (on()) stoppedAt = 0;
    else {
      blocked = false; shower = null; left = field !== null; if (!chosen.thaw) caps.clear(); helpings.stops(); below = null;
      men.endsAside(); company.stops();
      if (was) lost = wallNow();                           // (some of it goes from now on, also when it is on again before anybody saw that)
      if (quick) { quick = null; field.at = wallNow(); }   // (what hasn't settled by now never fell)
      if (stopped) { stoppedAt = next.ended; if (field) field.at = Math.min(wallNow(), stoppedAt); }
    }
    if (!balls()) { ball?.clear(field !== null); rub?.clear(); press?.clear(); throws?.clear(); }
    if (!balls() || !atYou()) glass?.clear();
    if (!balls() || chosen.atYou !== 'all') big?.clear();
  }

  // Which shower is on. (Looked for again only when the one there was is over or the choice changed: nothing is made in a frame for it.)
  let blocked = false;
  function look() {
    if (!on() || (shower && !changed && wall >= shower.start && wall < shower.end)) return;
    const next = showerAt(wall, chosen.often, chosen.started, chosen.ended), before = field?.at ?? 0;
    // (One that was asked for can have begun a while ago: this page only hears of it now.)
    const less = lost !== null && (!shower || wall - lost < clearing.heaps), late = next && (less || (anew && next.start === chosen.started)) && (!shower || began - next.start >= steps.gap);
    const begins = next && (!shower || next.start > shower.end || late);
    // A page may sleep through the whole shower. Its heaps need the
    // same permission as the flakes, even when there are none left.
    const from = field ? Math.max(before, shower?.end ?? before) : begun();
    const replay = !next && wall - from >= steps.gap && nextSnow(from, wall, chosen.often, chosen.started, chosen.ended) < wall;
    if (!next && !shower && !changed && !replay && !blocked && lost === null) return;
    if ((begins || replay) && !effect(null, { id: 'shower', asked: wanted || (isAsked() && (!next || next.start === chosen.started)) })) {
      blocked = true;
      return false;
    }
    blocked = false;
    if (begins) began = next.start;
    const { started } = chosen, missed = anew && isAsked() && wall >= started + kind.showers.asked;
    shower = next; changed = anew = false;
    // All that fell in it until now comes on top of what lies here.
    if (!field) return;
    if (late && less && wall - began >= steps.gap) makesUp(); else if (late && before - began >= steps.gap) { field.at = began; settles(-Infinity); }
    // (One that is over already: this page slept, and moved on before it was told. Where it snowed since then the snow is there.)
    else if (missed && field.fell <= started && field.at > started) field.at = started;
    if (!(wall - lost < clearing.heaps)) lost = null;
  }
  // Whether any snow of the last shower that somebody asked for can still lie there.
  const isAsked = () => chosen.started > (chosen.ended ?? 0) && chosen.started <= wall && wall - chosen.started < kind.melting.replay;
  // (Where some still lies it is there in a moment, too, whoever asked for it: nothing jumps.)
  function makesUp() {
    const from = begun(), since = wanted || left ? wall : -Infinity, fresh = fieldFrom(from);
    quick = { from, since, often: chosen.often, started: chosen.started, ended: chosen.ended, times: timesOf(chosen), fresh };
    helpings.asks(fresh, chosen, wall, since, false); helpings.has(field, chosen);
    field.at = wall;
  }
  // A field with nothing on it yet, as of then. In the middle of a shower that is when it began.
  function fieldFrom(at) {
    const its = createField(kind, env.S, env.W, env.H, at);
    setBottom(its, !!chosen.bottom); setOverFull(its, !!chosen.overFull);
    sync(its, world, now, true);
    return its;
  }
  // (What fell in the last one that somebody asked for lies there for as long as that can, also when it is over. By own times it can snow again before the last of it is gone, so that all the last ones count, as on a page that slept.)
  const begun = () => { const from = Math.min(shower ? began : Infinity, isAsked() ? chosen.started : ownTimes(chosen.often) ? heard : Infinity); return from < wall ? Math.max(from, wall - kind.melting.replay) : wall; };

  const settles = since => { quick = { from: field.at, since, often: chosen.often, started: chosen.started, ended: chosen.ended, times: timesOf(chosen) }; };

  // Snowmen and stacks read these synchronously, even on a quiet frame.
  const frame = {};
  function step(at) {
    const start = clockNow(), wasAt = wall, dt = now === null ? 0 : Math.max(0, Math.min(steps.longest, at - now));
    wall = wallNow(); now = at;
    const gap = wasAt !== null && wall - wasAt >= steps.gap;
    let opens = false;                                     // (a page that begins with this step: all there is lies there at once)
    if (!field || field.S !== env.S || field.W !== env.W || field.H !== env.H) {
      if (on() && look() === false) return;
      caps.clear(); company.clear(); men.clear(); stacks?.clear(); building.clear();
      if (!on()) { field = flakes = null; left = false; more.end(); above.end(); endClumps(clumps); return; }   // (nothing there to clear away)
      // (In the middle of a shower what fell since it began lies there already, on the windows as they are.)
      field = fieldFrom(begun()); quick = lost = null; opens = true;
      helpings.stops();
      flakes = null;
      endClumps(clumps); above.end(); ball?.clear(); rub?.clear(); throws?.clear(); glass?.clear(); big?.clear();
    }
    const flaky = calm?.matches ? calmer : kind;
    if (flakes?.kind !== flaky) flakes = createFlakes(flaky, env.S, env.W, env.H);
    if (gap) { inAir ||= flakes.on || falling(); endFlakes(flakes); more.end(); endClumps(clumps); }     // (what was in the air then came down long ago; if it snows now, its flakes begin anew)
    if (!opens && look() === false) return;
    const turn = shower ? countedSince(wall, began, chosen.often) : counted;
    if (turn !== counted) { counted = turn; fightsNow(); }
    if (wanted && shower && wall - field.at >= steps.gap) settles(wall);
    wanted = false;
    const jumps = gap || calm?.matches || idleIsHeld();    // (nobody is to see it move)
    if (jumps) { helpings.hurries(); if (quick) quick.since = -Infinity; }
    helps = false;
    let comes = false;                                     // (some of what was asked for came in this step)
    if (on()) {
      const since = jumps || opens || quick?.since === -Infinity ? -Infinity : wall;
      if (helpings.asks(field, chosen, wall, since) && since === wall) helpings.shows(wall);
      if (quick?.fresh) helpings.asks(quick.fresh, chosen, wall, since, false);
      helps = helpings.busy();
      comes = helpings.step(wall, laysEvery());
      if (helps && !helpings.busy()) drawn();
    }
    // The lying snow, now and then: what it does in a frame nobody could see.
    // (Once more as soon as a shower is over: until then the field takes what windows do for something that happens while it snows.)
    const late = wall - field.at, due = gap || quick !== null || comes || late < 0 || (!shower && late > 0 && field.fell === field.at) || late >= (slides(field) ? settling.each : field.swells ? sinksEvery : shower || !on() || field.sinks || moves(field) ? steps.falling : steps.lying);
    if (due) { if (on()) upToNow(); else { left = clear(field, wall); lost = wall; } }
    if (on()) tread(prints, field, cast(), due);
    const still = idleIsHeld(), lumps = sync(field, world, now, gap), slid = goneOver(field);
    if (below) soon();
    if (still || !on()) endClumps(clumps);
    else {
      if (anyClumps(clumps)) for (const lump of bury.step(clumps, stepClumps(clumps, field.S, field.H, dt))) land(field, lump);
      // (These begin to fall now. What went over the end of an edge in a gap came down long ago.)
      if (lumps.length) drop(clumps, lumps, field.S);
      if (slid.length && !gap) slideOut(clumps, slid, field.S);
    }
    gaze.begins();
    frame.on = on(); frame.gap = gap; frame.still = still;
    frame.flaky = falling() ? counted : null; frame.wet = !!shower; frame.long = snowsLong(chosen.often);
    men.step(at, wall, field, frame);
    building.step(at, still, gap);
    if (balls()) { ball.step(at, field); press.step(at, field); if (still) rub.clear(); else rub.step(field); offers.step(at, field, shower && counted); throws.step(); }
    glass?.step(); big?.step();
    if (stacks) { frame.takes = balls(); stacks.step(at, field, dt, frame); }
    men.settles();
    if (on()) company.step(at, field, still, gap);
    fall(still, dt);
    if (above.has(field)) above.step(field, dt, now, world.ceiling() ?? 0, on(), jumps);
    if (shower && sighted !== counted && seen()) {
      if (woke === began || wake() !== false) { sighted = counted; since = wall; woke = began; }
    }
    pace.start = start;
  }

  // The bottom of the screen was switched on while it snows: in a moment as much comes down there as in a while (`ahead`), and nowhere else.
  function soon() {
    const { from, done } = below, part = Math.min(1, (wall - from) / kind.soon), begins = from - kind.ahead;
    if (!shower || !(part >= 0)) { below = null; return; }
    grow(field, Math.max(chosen.ended || -Infinity, begins + done * kind.ahead), begins + part * kind.ahead, null, 0, world.FLOOR.id, timesOf(chosen));
    if (part < 1) below.done = part; else below = null;
  }

  // How often it is drawn while what was asked for settles: less often where there is so much already that it hardly gets higher. And while what is too much sinks again.
  const sinksEvery = 3 * settling.each, laysEvery = () => (field.swells ? 2 : 1) * settling.each;
  // Whoever touches the snow finds it as it is at that moment. (In a step that is the step's.)
  function upToNow() { upTo(wallNow()); }
  function upTo(at) {
    if (blocked) return;
    if (quick) settle(at);
    else if (at !== field.at) advance(field, at, chosen.often, chosen.started, timesOf(chosen), chosen.ended);
  }
  // While it settles in a moment that is as it was at a time between then and now: `part` of the way, from 0 to 1. (Where the flakes of now come down says nothing about what fell then.)
  function settle(at) {
    const { from, since, often, started, ended, times, fresh } = quick, its = fresh ?? field, part = (at - since) / settling.lasts, done = !(part >= 0 && part < 1);
    if (fresh) advance(field, at, often, started, times, ended);
    forget(its);
    advance(its, done ? at : Math.max(its.at, lerp(from, at, easeInOut(part))), often, started, times, ended);
    if (fresh) atLeast(field, fresh);
    if (!done) return;
    quick = null;
    drawn();
  }
  // What settled in a moment is there: drawn as it is from now on.
  const drawn = () => { for (const heap of field.heaps.values()) heap.waits = false; };
  // What a companion does with it, at x on a surface of engine/world.js: how high it lies there (0 where there is none) and how high it can, taking so many units away and putting
  // some there; both give how many that were. `got`: when it last snowed on what is put there; not known, it is taken for what fell last.
  const under = ledge => (field && on() ? heapOn(field, ledge) : null);
  function touch(ledge, what, x, units, got) {
    const heap = under(ledge);
    if (!heap) return 0;
    upToNow();
    const done = what(field, heap, x, units, got ?? field.fell);
    if (heap.dirty) heap.waits = false;                      // (it's right under somebody's hands: it shows at once)
    return done;
  }
  const hands = {
    depthAt: (ledge, x) => { const heap = under(ledge); return heap ? depthAt(field, heap, x) : 0; },
    seenAt: (ledge, x) => { const heap = under(ledge); return heap ? seenAt(field, heap, x) : 0; },
    // (What the picture shows there: a little less than lies there, and nothing where none is drawn.)
    drawnAt: (ledge, x) => { const heap = under(ledge); return heap ? tallAt(heap, columnAt(field, heap, x)) : 0; },
    mayLie: (ledge, x) => { const heap = under(ledge); return heap ? mayLieAt(field, heap, x) : 0; },
    // (And how high it could with what a Show me brings, also at the bottom of the screen where none is to lie.)
    mayCome: (ledge, x) => { const heap = under(ledge); return heap ? mayComeAt(field, heap, x) : 0; },
    take: (ledge, x, units) => touch(ledge, take, x, units),
    put: (ledge, x, units, got) => touch(ledge, put, x, units, got),
  };
  // Whoever is in the snow, not only on it: as long as this run of it goes on, or until it says 0, so many units of what lies there are in front of it.
  const wading = new WeakMap(), wades = (g, units) => { if (isCurrent(g)) wading.set(g.me, { g, units }); };
  const deepIn = me => { const its = wading.get(me); return its && isCurrent(its.g) ? Math.max(1, Math.round(its.units)) : 1; };

  // How far down one of them is seen, drawn from l to r, or null: all of it (heaps.js; only for those that have the drift in front of them).
  const downTo = (me, l, r) => (field && cast().some(o => o === me || o.babies?.some(({ c }) => c === me)) ? seenDownTo(field, me, l, r) : null);

  // Whether something above that one catches the snow, so that none comes down on it.
  const inside = ({ bbox: { l, r, t } }) => shelteredAt(field, l, r, t);

  // For a run of a Show me: where that one is, or on that stretch of its edge ([x1, x2]), snow comes down very fast, for as long as that run goes on. And whether it still does (above.js).
  const snowsOn = (g, where) => { if (field && on()) above.begin(g, field, where); }, comes = g => above.comes(g);

  // A window that comes and covers the whole page (another Space with one in full screen) takes all flakes with it at once: also those of a snowfall somebody has just asked for, they saw it where they were then.
  let filledBy = [], filledAt = -Infinity, inAir = false;
  const isThere = id => world.windowList().some(w => w.id === id);
  function covers() {
    const comes = !field.open && field.full.some(id => !filledBy.includes(id)), were = inAir || flakes.on || falling();
    if (!field.open) filledBy = field.full; else if (filledBy.length) filledBy = filledBy.filter(isThere);      // (something small in front of it, a dialog, comes and goes: it has been there all along)
    inAir = false;
    if (!comes || !were) return;       // (one that was there before any: whoever asks for snow then is to see some)
    filledAt = wall;
    endFlakes(flakes); more.end();
  }

  // The flakes: whether any come, and those in the air.
  function fall(still, dt) {
    measure();
    covers();
    if (stoppedAt && wall - stoppedAt >= clearing.flakes) { if (flakes.on || falling()) { endFlakes(flakes); more.end(); } return; }
    if (still) { if (falling() || flakes.on) { endFlakes(flakes); more.end(); } return; }
    let whole = false;
    // One that begins by itself comes in from the top. One somebody asked for, or that was on already, is there at once; and in a moment where it is to look as if it had gone on for a while, also over one that has only just begun.
    if (shower && !spared()) {
      const sudden = shower.start === chosen.started && wall - answers < settling.lasts;
      if (sudden && flakes.on) spreadFlakes(flakes, field, (wall - answers) / settling.flakes);
      if (!flakes.on) {
        startFlakes(flakes, shower.wind, whole = !chosen.gentle && (shower.start === chosen.started || wall - shower.start >= steps.gap), field, Math.floor(began / 1000), sudden ? settling.flakes : undefined);
        // (With less motion few flakes come, and slowly: some snow lies there from the start.)
        if (whole && flakes.kind === calmer && ahead !== began && wall - began < steps.gap) { ahead = began; grow(field, Math.max(chosen.ended || -Infinity, wall - kind.ahead), wall, null, 0, null, timesOf(chosen)); }
      }
    }
    else if (flakes.on || falling()) {
      const over = on() && !shower, wait = over ? after : 0, within = over ? fades : clearing.flakes;
      stopFlakes(flakes, now, wait, within); more.stop(now, wait, within);
    }
    const windows = field.fronts, sky = world.ceiling() ?? 0, strength = shower ? strengthAt(wall, chosen.often, chosen.started, chosen.ended) : 0;
    stepFlakes(flakes, field, windows, dt, now, sky, more.step(flakes, strength, calm?.matches ? 0 : helpings.thicker(wall), whole, counted, field, windows, dt, now, wall, sky));
  }
  // It snows, but no flakes are made for it: they would cost the battery or a page that is busy enough, or there is nobody to see them.
  // Where windows leave nothing to see of it there are none either, and none lie on anybody or get caught, but for the first moments of a snowfall somebody asked for: that one is an answer.
  const unseen = () => {
    const since = Math.max(chosen.started, answers);
    return !field.open && !(shower?.start === chosen.started && wall - since < kind.open.asked && !(filledAt > since));
  };
  const spared = () => saving() || idle() > without.idle || cast().length > without.companions || pace.slow === counted
    || unseen();

  // The time from the start of a step to the end of what is drawn last, over a while. (Written down at the next step: a frame can be drawn twice.)
  function measure() {
    if (!flakes.on || quick || helps || more.leaves(counted)) { pace.from = null; return; }
    if (pace.from === null) { pace.from = now; pace.sum = pace.frames = 0; return; }
    pace.sum += pace.spent; pace.frames++;
    if (now - pace.from < without.over) return;
    if (pace.sum / pace.frames > without.slow && !more.spares(counted)) pace.slow = counted;
    pace.from = null;
  }

  // One that naps wakes up to see it: the first flakes of a snowfall wake it, if somebody is there. (Its nap takes the wish back when it ends.)
  function wake() {
    if (chosen.show || idle() >= notices.there) return;
    const asleep = cast().filter(me => me.napping && me.sleeping);
    if (asleep.length) {
      const choices = asleep.map(me => admit(me, 'firstFlakes', [], null)).filter(Boolean);
      if (!choices.length) return false;
      const decision = pick(choices), me = decision.members[0];
      if (effect(me, decision)) me.wakeRequest = true;
    }
  }
  // A snowball for the person, one at their pointer or at somebody else, or once in a snowfall a flake for itself: a script for this companion (for its run token); else null.
  // (Nothing for one that windows cover, and over as soon as they do: hidden.js.)
  // Ask in priority order, before a notice can consume its clock.
  const plays = { offer: offers, stack: stacks, company, tease: teasing, throw: throws };
  // Poll synchronously with the same callback. Only a ready play asks
  // for a decision, just before it would spend its offer or its clock.
  const noticesInOrder = Object.keys(plays).map(id => ({ id, turn: true, snow: true }));
  let checking, action, accepted;
  const accept = (...others) => !!(accepted = admit(checking, action, others.length ? others : undefined));
  function notice(me) {
    if (chosen.show || isCovered(me) || big?.busy()) return null;      // (while the big ones come, everybody watches)
    if (field && on()) for (const what of noticesInOrder) {
      const { id } = what;
      if (id !== 'company' && !balls()) continue;
      checking = me; action = what; accepted = undefined;
      const play = plays[id].notice(me, id === 'throw' ? began : counted, playful, accept);
      if (play && accepted === undefined) accept();
      const decision = accepted;
      checking = accepted = undefined;
      if (decision === null) return false;
      if (play) return Object.assign(whileSeen(play), { id, decision });
    }
    if (!shower || !seen() || caught.get(me) === counted || !can(me, 'weather')) return null;
    const into = wall - since;
    if (into < hash(numberOf(me), Math.floor(counted / 1000), 4) * notices.within || into >= notices.until) return null;
    const decision = admit(me, { id: 'flake', turn: true });
    if (!decision) return false;
    caught.set(me, counted);
    return Object.assign(whileSeen(g => catchFlake(g, report)), { id: 'flake', decision });
  }

  // What this one could do in the snow next: while it snows, by the clock, whether flakes are made or not, and for a while after.
  function things(me, draw) {
    const share = chosen.show || big?.busy() || isCovered(me) ? 0 : playful();
    if (!share) return [];
    let man = false;                                       // whether it could build a snowman just there
    const here = thingsInSnow(me, share, mayFight(), (...its) => { const script = builds(...its); man = !!script; return script; });
    // (2: what somebody else is there for, too.)
    here.push(...goingUp.things(me, share, { friend: here.some(([, , , after]) => after === 2), man }, draw));
    for (const play of here) {
      play[2] = whileSeen(play[2]);
      play[4] ??= 'up';
    }
    return here;
  }
  // How likely anybody plays in it now, of about 100 for all the rest.
  const playful = () => (shower ? playing.falling : on() && snowedBetween(wall - playing.after, wall, chosen.often, chosen.started, chosen.ended).last !== null ? playing.lying : 0);
  // How many fights there were in this snowfall, whoever began them, and whether there may be another one: of the snow's, or (`his`) the Snowman's own, which he has without any snow, too.
  function fightsNow() { if (fights.in !== counted) Object.assign(fights, { in: counted, before: fightsBegun() }); return fightsBegun() - fights.before; }
  const mayFight = () => fightsNow() < playing.fights && wall - began >= sooner(playing.first) && calmly(), mayHis = () => !chosen.show && (!playful() || fightsNow() < playing.fights) && calmly();

  const drawBehind = now => {
    if (!field) return;
    if (falling()) { drawFar(flakes); more.drawFar(); }
    drawHeaps(field, now, wall, quick || helps || above.busy(field) ? laysEvery() : field.swells ? sinksEvery : null);
    if (falling()) { drawLying(flakes); more.drawLying(); above.drawLying(); drawNear(flakes); more.drawNear(); above.drawNear(); }
    men.draw(now);
    ball?.drawBehind(now);
  };
  const drawFeet = () => {
    if (!field) return;
    if (on() || chosen.thaw) caps.draw(cast(), wall, shower !== null && !unseen(), inside, chosen.thaw);
    drawFeetRow(field, cast(), deepIn);
  };
  function drawFront(now) {
    if (!field) return;
    men.drawFront(now);
    ball?.draw(now);
    if (anyClumps(clumps)) drawClumps(clumps, field.S);
    glass?.draw(now); big?.draw(now);
    pace.spent = clockNow() - pace.start;
  }

  const over = () => !on() && !left && !falling() && !anyClumps(clumps) && !men.any() && !(chosen.thaw && cast().some(caps.has));
  // Snow falls off a window or is about to, or all of it is being cleared away: active. Only flakes are in the air: drift, they need fewer
  // frames. (Everything here moves by the time that went by, however many frames that were.)
  function level() {
    if (!field) return 'still';
    const its = ball?.level() ?? 'still';
    if (its !== 'still' && its !== 'active') return its;
    const panes = [glass?.level(), big?.level()], pane = ['fast', 'active', 'drift'].find(is => panes.includes(is)) ?? 'still';
    if (rub?.busy() || throws?.flies() || pane === 'fast') return 'fast';
    if (quick || helpings.busy() || its === 'active' || pane === 'active' || anyClumps(clumps) || hangs(field) || slides(field) || above.busy(field) || field.swells || field.sinks || men.moves() || stacks?.level() === 'active' || (!on() && !over())) return 'active';
    return flakes.on || falling() || gaze.busy() || pane === 'drift' ? 'drift' : 'still';
  }

  // What there is of it, for a measurement: the flakes in the air (`brought`: those of a Show me among them), the heaps that show, how high the highest of them is drawn (in the page's pixels), how many pictures of heaps were made so far, and whether it's a big snowfall.
  const shown = () => (field ? [...field.heaps.values()].filter(({ strip }) => strip && !strip.bare) : []);
  const counts = () => ({ flakes: (flakes?.falling ?? 0) + more.count() + above.count(), brought: above.count(), strips: field?.drawn ?? 0,
    heaps: shown().length, high: Math.round(10 * (field?.S ?? 0) * Math.max(0, ...shown().map(({ strip: { fine, m } }) => Math.max(...fine) / m))) / 10, big: shower !== null && !!showerAt(wall, chosen.often, chosen.started, chosen.ended)?.heavy });

  // (`snows`: it does now, whether flakes are made for it or not; `falling`: some can be seen; `ball`: { state, x, y, r } of the snowball, or null; `cap`: the squares of snow on somebody; `snowmen`: all of them; `company`: how often somebody kept one company in each way, who does now and whose turn it is; `throws`: how many at each other, `teases`: how many at the pointer in this snowfall, `gifts`: how many were held out to the person, and what became of those that nobody took: endings.js. These only to look at.)
  // A window was shaken so much that whoever stood on it flew off (runtime/shake.js), and so does the snow that was still there.
  function shaken(owner) { const lumps = field && on() && !idleIsHeld() ? shakenOff(field, owner, clockNow()) : []; if (lumps.length) drop(clumps, lumps, field.S); }
  const mine = { on, snows: () => shower !== null, falling: seen, notice, things, fights: beginsFight, mayFight: mayHis, thrower, apart, across, midst, inBall: hits.inBall, builds, plays: goingUp.plays, ...hands, wades, downTo, snowsOn, comes, waits: me => !!balls() && !!field && offers.waits(me), shaken, ball: () => ball?.now() ?? null, cap: caps.on, snowmen: () => men.now(), company: company.seen, throws: () => throws?.seen() ?? null, teases: () => teasing?.thrown() ?? 0, glass: () => glass?.now() ?? null, big: () => big?.now() ?? null, onGlass: big?.onGlass, gifts: () => (balls() ? { held: offers.held(), ...endings.seen() } : null) };
  hooks.weather = mine;
  function destroy() {
    if (hooks.weather === mine) delete hooks.weather;
    for (const heap of field?.heaps.values() ?? []) heap.strip = null;   // (a companion that naps may hold on to all this for hours, with what it chose last: not to the pictures)
    field = flakes = shower = quick = lost = null; left = wanted = false; helpings.stops();
    endClumps(clumps); more.end(); above.end(); ball?.clear(); rub?.clear(); press?.clear(); throws?.clear(); glass?.clear(); big?.clear(); company.clear(); men.clear(); stacks?.clear();
  }

  // Whether there is snow to play in where one is; for one that has no place yet, anywhere.
  const lies = me => (me.anchor ? hands.depthAt(baseOf(me.anchor), me.x) >= kind.playing.deep : counts().heaps > 0);

  // Whether anything of it is there to be seen: some that lies, falls or stands, or the ball.
  const any = () => counts().heaps > 0 || falling() || anyClumps(clumps) || men.any() || !!ball?.now();
  // Whether anything of a snowfall would show there just now: its flakes, or what comes to lie on an edge.
  const brings = () => !field || !spared() || field.edges.length > 0;
  // Nobody is on the page any more: until somebody comes there may be no steps, so what mustn't stay goes now.
  const nobody = () => big?.clear();

  return { set, step, nobody, drawBehind, drawFeet, drawFront, level, over, counts, any, brings, lies, destroy };
}
