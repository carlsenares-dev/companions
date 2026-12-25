// The weather on this page: what a host's `weather` loads (runtime/README.md, Weather). It ties together when it snows (showers.js), the snow
// that lies (field.js, heaps.js) and is trodden on (prints.js) or lies on whoever keeps still (caps.js), the snowmen in it (snowman.js, building.js), what falls off a window (clumps.js), also on somebody (bury.js), the flakes (flakes.js; heavier.js: a big snowfall's) and
// the snowball for the person (ball.js, offers.js, and the ones they make themselves, press.js and rub.js; only where the host has `things` that can be grabbed) with what it does to whom it hits (hits.js), who may throw
// one back (throwback.js), what they throw at the pointer (teasing.js) and at each other (throws.js), and tells the companions of it through `hooks.weather`. What costs is frames: snow that only lies asks for none, and shows what changed on
// the ones that come anyway.
import { easeInOut, env, hash, isCurrent, lerp, pick } from '../core.js';
import { can } from '../catalog.js';
import { clockNow } from '../clock.js';
import { hooks } from '../hooks.js';
import { idleIsHeld } from '../companion.js';
import { keepsStill } from '../activity.js';
import * as world from '../world.js';
import { SNOW_WEATHER } from './snow.js';
import { baseOf } from '../travel.js';
import { fighters, fightsBegun } from '../abilities/snowballfight.js';
import { showerAt, snowedBetween, strengthAt } from './showers.js';
import { createField, advance, atLeast, clear, forget, grow, setBottom, sync, hangs, moves, land, heapOn, depthAt, seenAt, mayLieAt, shelteredAt, take, put } from './field.js';
import { createPrints, tread } from './prints.js';
import { drawHeaps, drawFeetRow } from './heaps.js';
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
import { covered, createTeasing } from './teasing.js';
import { createThrows } from './throws.js';
import { createThrowBack } from './throwback.js';
import { createSnowmen } from './snowman.js';
import { createStacks } from './stacks.js';
import { createGaze } from './gaze.js';
import { createBuilding } from './building.js';
import { dismayed } from './reactions.js';
import { createCaps } from './caps.js';
import { createClumps, drop, anyClumps, endClumps, stepClumps, drawClumps } from './clumps.js';

export { showerAt, playInSnow };

// (Its number among the companions: each notices the snow at a moment of its own.)
const numberOf = ({ design: { id } }) => { let n = 0; for (let i = 0; i < id.length; i++) n = (Math.imul(n, 31) + id.charCodeAt(i)) | 0; return n; };

export function createWeather(host) {
  const { cast, idle, resting, saving, wallNow, report } = host;
  const kind = SNOW_WEATHER, { steps, settling, clearing, without, noticing: notices, playing, flakes: { after, fades } } = kind;
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), calmer = { ...kind, flakes: { ...kind.flakes, ...kind.calmer } };
  const clumps = createClumps(kind), prints = createPrints(kind), more = createHeavier(kind, calmer), above = createAbove(kind);
  const caps = createCaps({ kind });                       // the snow on those that keep still
  const hits = createHits({ kind, host, snowed: caps.knock, struck: me => men.busy(me), calm: () => !!calm?.matches, back: async g => { if (balls() && field) await back.throwsBack(g); } }), bury = createBury({ kind, cast, hits });
  let chosen = { kind: 'off', often: 'sometimes', started: 0 }, changed = false, anew = false;      // (anew: another shower was asked for)
  let field = null, flakes = null, left = false;           // left: switched off, whether any snow still lies
  let now = null, wall = null;                             // the last step's times
  // What fell in a shower before this page heard of it: that settles in a moment where the host asked for it (`wanted`, until the next step), else it lies there at once. `quick`: it does so now, up from the time
  // `from`, since the time `since` (-Infinity: at once), with the choice as it was then. Until that is over the field is behind the clock.
  // `fresh`: only for what was lost while it was switched off (when some of it last went: `lost`, null: none did). Then no less is to lie on any edge than on a page that begins at that moment, and `fresh` is the snow of such a one.
  let wanted = false, quick = null, lost = null;
  let answers = -Infinity;                                 // when a shower that began a while ago was asked for here
  // `began`: when it began to snow. A shower that follows another without a dry moment is the same snowfall. `sighted`: the last snowfall of
  // which a flake could be seen here, and `since` when. For the companions it begins with that.
  let shower = null, began = null, sighted = null, since = 0;
  const noticed = new WeakMap();                           // a companion -> the snowfall it noticed
  const fights = { in: null, before: 0 };                  // how many snowball fights there were before a snowfall
  const pace = { from: null, spent: 0, sum: 0, frames: 0, slow: null };   // how long the frames take; slow: in which snowfall they took too long

  // The snowmen. (Who sees one fall that it built is dismayed, if it's awake, up and about.)
  const gaze = createGaze({ kind, cast }), men = createSnowmen({ kind, cast, gaze, upToNow: () => { if (on()) upToNow(); },
    dismay: (me, dir) => hits.open(me) === 'yes' && !me.sleeping && !me.moving && !!me.anchor && me.anchor.rest !== 'hang' && !keepsStill(me) && hits.react(me, dismayed, { dir }) });

  const building = createBuilding({ kind, men, field: () => (on() ? field : null), upToNow, lying: () => ball?.now() ?? null, another: asked => another(asked), waits: () => goingUp.chosen(), drawn: k => hash(Math.floor(began / 1000), men.now().claimed, k) });
  let below = null;                                       // snow may lie at the bottom since a moment ago: { from: when, done: how much of what comes down there soon has }
  let tried = null, ahead = null;                          // the snowfall in which one was begun; the one that began with some snow there
  // How this one would build one now, with that friend or alone, or null (building.js). `asked`: somebody wants to see it, whether there was one already or not: 'any', or true for one that was chosen (building.js, plan).
  const builds = (me, friend, asked = false) => (began === null || wall - began < kind.building.first ? null : building.plan(me, friend, { asked, claimed: beside => { if (!asked && !beside) tried = began; } }));
  // Whether this snowfall has one to come. (Not in every one at the same moment: in each after a time of its own, but whoever wants to see one doesn't wait for that. A tiny one beside a big one is besides, whenever it is time for that.
  // While a play that somebody chose is on, or waits for its snow, nobody begins one by itself, of whichever kind: that one is to have the place.)
  const manFrom = () => kind.building.first + hash(Math.floor(began / 1000), 7, 5) * kind.building.late;
  const another = asked => began !== null && wall - began >= (asked ? kind.building.first : manFrom()) && (asked || (tried !== began && !goingUp.chosen()));

  // Whether there is soon enough for one, for those who go there for it; and whether a good deal more is about to lie there than now: what settles in a moment, or until it has snowed for that long.
  const nearly = () => shower !== null && wall - began >= kind.building.first - playing.settles[1], deepSoon = () => (field !== null && deepSomewhere()) || nearly();
  const moreSoon = () => quick !== null || (nearly() && wall - began < kind.building.first);

  // What two that come up into the snow could do there now.
  const manDue = () => building.due() && (another(false) || building.besideDue());
  const goingUp = createGoingUp({ kind, lies: () => !!field && on() && deepSomewhere(),
    due: () => ({ fight: mayFight() && fightsAgain(), man: manDue(), first: fightsNow() === 0 }), places: building.placesFor,
    builds: gs => building.together(gs, { claimed: beside => { if (!beside) tried = began; } }), buildsAsked: (gs, begins) => building.together(gs, { claimed: begins, asked: true, waits: moreSoon() }),
    sites: (...its) => sites(...its), thrower: () => thrower(), deepSoon, moreSoon });
  const deepSomewhere = () => { for (const heap of field.heaps.values()) if (heap.goneAt == null && heap.h.some((units, c) => units >= playing.deep && heap.show[c])) return true; return false; };

  // The snowball. What it does to whoever it touches: hits.js.
  let threw = false;                                       // the host knows that the person has thrown one
  const ball = host.things ? createBall({ kind, things: host.things, cast, hit: hits.hit, men, stacks: () => stacks, upToNow, thrown: () => { if (!threw) { threw = true; host.hintDone?.(); } } }) : null;
  const stacks = ball && createStacks({ kind, men, gaze, things: host.things, lifts: ball.lifts, building, resting });
  const offers = ball && createOffers({ kind, ball, cast, idle, resting, hint: () => !!host.hintDue?.(), inTheWay: men.inTheWay, goingUp, throws: (...its) => back.gives(...its) });
  const back = ball && createThrowBack({ kind, ball, offers, resting, free: () => !thrower() });
  const press = ball && createPress({ kind, things: host.things, ball, inTheWay: men.inTheWay, standing: men.changed, covered, calm: () => !!calm?.matches });
  const rub = ball && createRub({ kind, ball, cast, upToNow, inTheWay: men.inTheWay, isHill: press.isHill, calm: () => !!calm?.matches });
  // One throw at a time on a page, whoever throws at whom: at the pointer, at each other or in a fight. `thrower`: who has a ball for somebody just now, or is in a fight; `calmly`: nothing of that goes on, and no fight that somebody
  // chose waits to begin: that one is the next. (The person's own ball goes by itself. A companion's for them waits only while it would be in the air: throwback.js.)
  const teasing = ball && createTeasing({ kind, cast, resting, less: () => !!calm?.matches, free: () => free() && !throws.busy() });
  const throws = ball && createThrows({ kind, cast, hits, resting, less: () => !!calm?.matches, on: () => !!balls() && !!field, free: () => free() && !teasing.thrower(), apart: me => apart(me) });
  const returns = () => (ball?.now()?.state === 'flying' ? ball.now().from : null), waits = () => goingUp.chosen() === 'fight';      // (returns: who has just thrown the person one back)
  const thrower = () => fighters()?.[0] ?? teasing?.thrower() ?? throws?.thrower() ?? returns() ?? null;
  const free = () => offers.nobodyHas() && !rub.busy() && !fighters() && !waits(), calmly = () => !thrower() && !throws?.busy() && !waits();
  // Whom a ball from another one would spoil something for: who makes one for the person, builds a snowman, or stands before one that is being built. (Who is part of a chosen play has something with others: nobody's ball hits that one, runtime/strike.js.)
  const sites = (ledge, x1, x2) => { const heap = under(ledge); return !!heap && men.sites(heap, x1, x2); };
  const apart = me => !!offers?.makes(me) || men.builds(me) || (!!me.anchor && sites(baseOf(me.anchor), me.x - me.shape.bw / 2 * me.s, me.x + me.shape.bw / 2 * me.s));
  // Nobody makes one go who is in the middle of something here by itself: making or holding out a ball, throwing one and all that comes of it, building.
  const midst = me => !!offers?.makes(me) || men.builds(me) || teasing?.thrower() === me || !!throws?.isAt(me);

  const on = () => chosen.kind === kind.id;
  const balls = () => ball && on() && chosen.balls !== false;
  const falling = () => (flakes !== null && flakes.falling > 0) || more.falling() || above.falling();      // (in the air, also above the page and behind windows: they have to come down)
  const seen = () => flakes !== null && flakes.seen > 0;

  // What fell until now fell with the old choice. `settles`: of the shower that is asked for, what fell since it began settles in a moment, for all to see.
  function set(next, { settles = false } = {}) {
    const was = field !== null && on();
    if (was) upToNow();
    if (!next.bottom) below = null; else if (on() && field && !chosen.bottom) below = { from: wallNow(), done: 0 };
    anew ||= next.started !== chosen.started; wanted = settles;
    if (settles) answers = wallNow();
    chosen = { ...next }; changed = true;
    if (field) setBottom(field, !!chosen.bottom);
    if (!on()) {
      shower = null; left = field !== null; caps.clear();
      if (was) lost = wallNow();                           // (some of it goes from now on, also when it is on again before anybody saw that)
      if (quick) { quick = null; field.at = wallNow(); }   // (what hasn't settled by now never fell)
    }
    if (!balls()) { ball?.clear(field !== null); rub?.clear(); press?.clear(); throws?.clear(); }
  }

  // Which shower is on. (Looked for again only when the one there was is over or the choice changed: nothing is made in a frame for it.)
  function look() {
    if (!on() || (shower && !changed && wall >= shower.start && wall < shower.end)) return;
    const next = showerAt(wall, chosen.often, chosen.started), before = field?.at ?? 0;
    // (One that was asked for can have begun a while ago: this page only hears of it now.)
    const less = lost !== null && (!shower || wall - lost < clearing.heaps), late = next && (less || (anew && next.start === chosen.started)) && (!shower || began - next.start >= steps.gap);
    if (next && (!shower || next.start > shower.end || late)) { began = next.start; fightsNow(); }
    shower = next; changed = anew = false;
    // All that fell in it until now comes on top of what lies here.
    if (!field) return;
    if (late && less && wall - began >= steps.gap) makesUp(); else if (late && before - began >= steps.gap) { field.at = began; settles(-Infinity); }
    if (!(wall - lost < clearing.heaps)) lost = null;
  }
  // (Where some still lies it is there in a moment, too, whoever asked for it: nothing jumps.)
  function makesUp() {
    const from = begun();
    quick = { from, since: wanted || left ? wall : -Infinity, often: chosen.often, started: chosen.started, fresh: fieldFrom(from) };
    field.at = wall;
  }
  // A field with nothing on it yet, as of then. In the middle of a shower that is when it began.
  function fieldFrom(at) {
    const its = createField(kind, env.S, env.W, env.H, at);
    setBottom(its, !!chosen.bottom);
    sync(its, world, now, true);
    return its;
  }
  const begun = () => (shower ? Math.max(began, wall - kind.melting.replay) : wall);

  const settles = since => { quick = { from: field.at, since, often: chosen.often, started: chosen.started }; };

  function step(at) {
    const start = clockNow(), wasAt = wall, dt = now === null ? 0 : Math.max(0, Math.min(steps.longest, at - now));
    wall = wallNow(); now = at;
    const gap = wasAt !== null && wall - wasAt >= steps.gap;
    if (!field || field.S !== env.S || field.W !== env.W || field.H !== env.H) {
      caps.clear(); men.clear(); stacks?.clear();
      if (!on()) { field = flakes = null; left = false; more.end(); above.end(); endClumps(clumps); return; }   // (nothing there to clear away)
      // (In the middle of a shower what fell since it began lies there already, on the windows as they are.)
      look();
      field = fieldFrom(begun()); quick = lost = null;
      flakes = null;
      endClumps(clumps); above.end(); ball?.clear(); rub?.clear(); throws?.clear();
    }
    const flaky = calm?.matches ? calmer : kind;
    if (flakes?.kind !== flaky) flakes = createFlakes(flaky, env.S, env.W, env.H);
    if (gap) { endFlakes(flakes); more.end(); above.end(); endClumps(clumps); }     // (what was in the air then came down long ago; if it snows now, its flakes begin anew)
    look();
    if (wanted && shower && wall - field.at >= steps.gap) settles(wall);
    wanted = false;
    if (quick && (gap || calm?.matches || idleIsHeld())) quick.since = -Infinity;      // (nobody is to see it move)
    // The lying snow, now and then: what it does in a frame nobody could see.
    // (Once more as soon as a shower is over: until then the field takes what windows do for something that happens while it snows.)
    const late = wall - field.at, due = gap || quick !== null || late < 0 || (!shower && late > 0 && field.fell === field.at) || late >= (shower || !on() || field.sinks || moves(field) ? steps.falling : steps.lying);
    if (due) { if (on()) upToNow(); else { left = clear(field, wall); lost = wall; } }
    if (on()) tread(prints, field, cast(), due);
    const still = idleIsHeld(), lumps = sync(field, world, now, gap);
    if (below) soon();
    if (still || !on()) endClumps(clumps);
    else {
      if (anyClumps(clumps)) for (const lump of bury.step(clumps, stepClumps(clumps, field.S, field.H, dt))) land(field, lump);
      if (lumps.length) drop(clumps, lumps, field.S);      // (these begin to fall now)
    }
    gaze.begins();
    men.step(at, wall, field, { on: on(), gap, still, flaky: falling() ? began : null, wet: !!shower });
    if (balls()) { ball.step(at, field); press.step(at, field); if (still) rub.clear(); else rub.step(field); offers.step(at, field, shower && began, !unseen()); }
    stacks?.step(at, field, dt, { still, takes: balls() });
    fall(still, dt);
    if (shower && sighted !== began && seen()) { sighted = began; since = wall; wake(); }
    pace.start = start;
  }

  // The bottom of the screen was switched on while it snows: in a moment as much comes down there as in a while (`ahead`), and nowhere else.
  function soon() {
    const { from, done } = below, part = Math.min(1, (wall - from) / kind.soon), begins = from - kind.ahead;
    if (!shower || !(part >= 0)) { below = null; return; }
    grow(field, begins + done * kind.ahead, begins + part * kind.ahead, null, 0, world.FLOOR.id);
    if (part < 1) below.done = part; else below = null;
  }

  // Whoever touches the snow finds it as it is at that moment. (In a step that is the step's.)
  function upToNow() {
    const at = wallNow();
    if (quick) settle(at);
    else if (at !== field.at) advance(field, at, chosen.often, chosen.started);
  }
  // While it settles in a moment that is as it was at a time between then and now: `part` of the way, from 0 to 1. (Where the flakes of now come down says nothing about what fell then.)
  function settle(at) {
    const { from, since, often, started, fresh } = quick, its = fresh ?? field, part = (at - since) / settling.lasts, done = !(part >= 0 && part < 1);
    if (fresh) advance(field, at, often, started);
    forget(its);
    advance(its, done ? at : Math.max(its.at, lerp(from, at, easeInOut(part))), often, started);
    if (fresh) atLeast(field, fresh);
    if (!done) return;
    quick = null;
    for (const heap of field.heaps.values()) heap.waits = false;      // (drawn as it is from now on)
  }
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
    mayLie: (ledge, x) => { const heap = under(ledge); return heap ? mayLieAt(field, heap, x) : 0; },
    take: (ledge, x, units) => touch(ledge, take, x, units),
    put: (ledge, x, units, got) => touch(ledge, put, x, units, got),
  };
  // Whoever is in the snow, not only on it: as long as this run of it goes on, or until it says 0, so many units of what lies there are in front of it.
  const wading = new WeakMap(), wades = (g, units) => { if (isCurrent(g)) wading.set(g.me, { g, units }); };
  const deepIn = me => { const its = wading.get(me); return its && isCurrent(its.g) ? Math.max(1, Math.round(its.units)) : 1; };

  // Whether something above that one catches the snow, so that none comes down on it.
  const inside = ({ bbox: { l, r, t } }) => shelteredAt(field, l, r, t);

  // For a run of a Show me: more flakes come down where that one is.
  const snowsOn = g => { if (field && on()) above.begin(g, flakes?.kind ?? kind, field, now); };

  // The flakes: whether any come, and those in the air.
  function fall(still, dt) {
    measure();
    if (still) { if (falling() || flakes.on) { endFlakes(flakes); more.end(); above.end(); } return; }
    let whole = false;
    // One that begins by itself comes in from the top. One somebody asked for, or that was on already, is there at once; and in a moment where it is to look as if it had gone on for a while, also over one that has only just begun.
    if (shower && !spared()) {
      const sudden = shower.start === chosen.started && wall - answers < settling.lasts;
      if (sudden && flakes.on) spreadFlakes(flakes, field, (wall - answers) / settling.flakes);
      if (!flakes.on) {
        startFlakes(flakes, shower.wind, whole = shower.start === chosen.started || wall - shower.start >= steps.gap, field, Math.floor(began / 1000), sudden ? settling.flakes : undefined);
        // (With less motion few flakes come, and slowly: some snow lies there from the start.)
        if (whole && flakes.kind === calmer && ahead !== began && wall - began < steps.gap) { ahead = began; grow(field, wall - kind.ahead, wall); }
      }
    }
    else if (flakes.on || falling()) {
      const over = on() && !shower, wait = over ? after : 0, within = over ? fades : clearing.flakes;
      stopFlakes(flakes, now, wait, within); more.stop(now, wait, within);
    }
    const windows = world.windowList(), sky = world.ceiling() ?? 0, strength = shower ? strengthAt(wall, chosen.often, chosen.started) : 0;
    stepFlakes(flakes, field, windows, dt, now, sky, more.step(flakes, strength, whole, began, field, windows, dt, now, wall, sky));
    above.step(field, windows, dt, now, sky, on());
  }
  // It snows, but no flakes are made for it: they would cost the battery or a page that is busy enough, or there is nobody to see them.
  // Where windows leave nothing to see of it there are none either, and none lie on anybody or get caught, but for the first moments of a snowfall somebody asked for: that one is an answer.
  const unseen = () => !field.open && !(shower?.start === chosen.started && wall - Math.max(chosen.started, answers) < kind.open.asked);
  const spared = () => saving() || idle() > without.idle || cast().length > without.companions || pace.slow === began
    || unseen();

  // The time from the start of a step to the end of what is drawn last, over a while. (Written down at the next step: a frame can be drawn twice.)
  function measure() {
    if (!flakes.on || quick || more.leaves(began)) { pace.from = null; return; }
    if (pace.from === null) { pace.from = now; pace.sum = pace.frames = 0; return; }
    pace.sum += pace.spent; pace.frames++;
    if (now - pace.from < without.over) return;
    if (pace.sum / pace.frames > without.slow && !more.spares(began)) pace.slow = began;
    pace.from = null;
  }

  // One that naps wakes up to see it: the first flakes of a snowfall wake it, if somebody is there. (Its nap takes the wish back when it ends.)
  function wake() {
    if (idle() >= notices.there) return;
    const asleep = cast().filter(me => me.napping && me.sleeping);
    if (asleep.length) pick(asleep).wakeRequest = true;
  }
  // A snowball for the person, one at their pointer or at somebody else, or once in a snowfall a flake for itself: a script for this companion (for its run token); else null.
  function notice(me) {
    const offer = balls() && field && offers.notice(me);
    if (offer) return offer;
    const gift = balls() && field && stacks.notice(me);
    if (gift) return gift;
    const teases = balls() && field && teasing.notice(me, began, playful);
    if (teases) return teases;
    const at = balls() && field && throws.notice(me, began);
    if (at) return at;
    if (!shower || !seen() || noticed.get(me) === began || !can(me, 'weather')) return null;
    const into = wall - since;
    if (into < hash(numberOf(me), Math.floor(began / 1000), 4) * notices.within || into >= notices.until) return null;
    noticed.set(me, began);
    return g => catchFlake(g, report);
  }

  // What this one could do in the snow next: while it snows, by the clock, whether flakes are made or not, and for a while after.
  function things(me) {
    const share = playful();
    if (!share) return [];
    let man = false;                                       // whether it could build a snowman just there
    const here = thingsInSnow(me, share, mayFight(), (...its) => { const script = builds(...its); man = !!script; return script; });
    return [...here, ...goingUp.things(me, share, { friend: here.length > 1, man })];
  }
  // How likely anybody plays in it now, of about 100 for all the rest.
  const playful = () => (shower ? playing.falling : on() && snowedBetween(wall - playing.after, wall, chosen.often, chosen.started).last !== null ? playing.lying : 0);
  // How many fights there were in this snowfall, whoever began them, and whether there may be another one: of the snow's, or (`his`) the Snowman's own, which he has without any snow, too.
  function fightsNow() { if (fights.in !== began) Object.assign(fights, { in: began, before: fightsBegun() }); return fightsBegun() - fights.before; }
  const mayFight = () => fightsNow() < playing.fights && wall - began >= playing.first && calmly(), mayHis = () => (!playful() || fightsNow() < playing.fights) && calmly();

  const drawBehind = now => {
    if (!field) return;
    if (falling()) { drawFar(flakes); more.drawFar(); }
    drawHeaps(field, now, wall, quick && settling.each);
    if (falling()) { drawLying(flakes); more.drawLying(); above.drawLying(); drawNear(flakes); more.drawNear(); above.drawNear(); }
    men.draw(now);
    ball?.drawBehind(now);
  };
  const drawFeet = () => {
    if (!field) return;
    if (on()) caps.draw(cast(), wall, shower !== null && !unseen(), inside);
    drawFeetRow(field, cast(), deepIn);
  };
  function drawFront(now) {
    if (!field) return;
    men.drawFront(now);
    ball?.draw(now);
    if (anyClumps(clumps)) drawClumps(clumps, field.S);
    pace.spent = clockNow() - pace.start;
  }

  const over = () => !on() && !left && !falling() && !anyClumps(clumps) && !men.any();
  // Snow falls off a window or is about to, or all of it is being cleared away: active. Only flakes are in the air: drift, they need fewer
  // frames. (Everything here moves by the time that went by, however many frames that were.)
  function level() {
    if (!field) return 'still';
    const its = ball?.level() ?? 'still';
    if (its !== 'still' && its !== 'active') return its;
    if (rub?.busy() || throws?.flies()) return 'fast';
    if (quick || its === 'active' || anyClumps(clumps) || hangs(field) || field.sinks || men.moves() || stacks?.level() === 'active' || (!on() && !over())) return 'active';
    return flakes.on || falling() || gaze.busy() ? 'drift' : 'still';
  }

  // What there is of it, for a measurement: the flakes in the air, the heaps that show, how many pictures of heaps were made so far, and whether it's a big snowfall.
  const counts = () => ({ flakes: (flakes?.falling ?? 0) + more.count() + above.count(), strips: field?.drawn ?? 0,
    heaps: field ? [...field.heaps.values()].filter(({ strip }) => strip && !strip.bare).length : 0, big: shower?.heavy ?? false });

  // (`snows`: it does now, whether flakes are made for it or not; `falling`: some can be seen; `ball`: { state, x, y, r } of the snowball, or null; `cap`: the squares of snow on somebody; `snowmen`: all of them; `throws`: how many at each other. These only to look at.)
  const mine = { on, snows: () => shower !== null, falling: seen, notice, things, fights: beginsFight, mayFight: mayHis, thrower, apart, midst, builds, plays: goingUp.plays, ...hands, wades, snowsOn, waits: me => !!balls() && !!field && offers.waits(me), ball: () => ball?.now() ?? null, cap: caps.on, snowmen: () => men.now(), throws: () => throws?.seen() ?? null };
  hooks.weather = mine;
  function destroy() {
    if (hooks.weather === mine) delete hooks.weather;
    for (const heap of field?.heaps.values() ?? []) heap.strip = null;   // (a companion that naps may hold on to all this for hours, with what it chose last: not to the pictures)
    field = flakes = shower = quick = lost = null; left = wanted = false;
    endClumps(clumps); more.end(); above.end(); ball?.clear(); rub?.clear(); press?.clear(); throws?.clear(); men.clear(); stacks?.clear();
  }

  // Whether there is snow to play in where one is; for one that has no place yet, anywhere.
  const lies = me => (me.anchor ? hands.depthAt(baseOf(me.anchor), me.x) >= kind.playing.deep : counts().heaps > 0);

  return { set, step, drawBehind, drawFeet, drawFront, level, over, counts, lies, destroy };
}
