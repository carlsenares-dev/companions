// Shared life loop and controls. A host owns its canvas, geometry, input and persistence.
import { env, clamp, rand, pick, Cancelled, frame, startRun, isCurrent, tick, theirs, faultOf, asOne, ledBy } from '../engine/core.js';
import { open, close, during, doing, handOn, apart, admit, refusal, why, effect, canMakeRoom, settling as takesOver } from '../engine/records.js';
import { skinEffects, skinsFor } from '../engine/skins.js';
import { bringHats, wardrobe } from '../engine/outfits.js';
import { ledgesFor, cast, makeCompanion, bodyAt, morph, drawCompanion, drawWhole, spotPoint, spotScale, scaleOf, fits, fitsHere, landsOn, heightOf, marginOn, restOnScreen, applyRest, followRest, resetPose, snapShape, setShape, letGo } from '../engine/companion.js';
import { createLooks, freeBeside, stays } from '../engine/apart.js';
import { pace, forAll, ACTIVITY, OWN_LEVELS, GATHERINGS, STILL, directorPace, activity, keepsStill } from '../engine/activity.js';
import { modeOf, modesAvailable, setMode } from '../engine/modes.js';
import { loadModeRules, naps } from '../engine/mode-rules.js';
import { trips } from '../engine/mode-trips.js';
import { alongEdge, comesAndGoes } from '../engine/edges.js';
import { initWorld, discoverLedges, sameLine, newName, visibleOn, visibleUnder, wallOf, surfaceBelow, FLOOR, castleLeft, refreshWorld, viewport } from '../engine/world.js';
import { drawStage, drawStageFront, props, clearProps } from '../engine/stage.js';
import { clickBoxes, insideBoxes, takesClick } from '../engine/clickable.js';
import { boxesLeft, coveredAt, cut, cutOff, drawnIn, hiding, leavesAll, lookBehind, unseen } from '../engine/cover.js';
import { keepsFree } from '../engine/occupied.js';
import * as fx from '../engine/particles.js';
import { shows, look } from '../engine/lost.js';
import { travelTo, arrive, fallDown, fallOn, placeGone, tooHighUp, spotUnder, baseOf, stopHere } from '../engine/travel.js';
import * as acts from '../engine/acts.js';
import { partyOn } from '../engine/party.js';
import { duelOn, dueling, duelApart, releaseDuelFeet, mayBegin } from '../engine/duel.js';
import { importMoves, loadWanted, registerDesigns, forgetDesign } from '../engine/abilities.js';
import { loadApart } from '../engine/load-apart.js';
import { inOpenAir } from '../engine/wander.js';
import { applySettings, dress, eventsToSave, goBy, isOwnSkin, newSwitches, settingsOf, settingsToSave, wearChosen, wornOf } from '../engine/settings.js';
import { choice, screenSize } from '../engine/setting-values.js';
import { CHUTE_PATTERNS } from '../engine/props.js';
import { can, airborne, cleanEvents, hasSwitch } from '../engine/catalog.js';
import { drawing } from '../engine/stage.js';
import { pointerInput, pointerAt, travelled, resetPointer } from '../engine/pointer.js';

import { clockNow } from '../engine/clock.js';
import { useClock } from '../engine/clock.js';
import { createClock, report } from './clock.js';
import theFights from './fights-source.js';
import { createFights } from './fights.js';
import theGames from './together-source.js';
import { createTogether } from './together.js';
import thePaint from './paint-source.js';
import { createPaint } from './paint.js';
import { changedSettings, createStorage, loadSettings, readRecord, recordText } from './storage.js';
import { SIDES, planExit, leaveOver, placeOutside, comeIn } from './edges.js';
import { comesOut, intoSight } from './sight.js';
import { backAgain, comesBack, goesAway, hideAway, isAway, mayComeBack, nowhere } from './keep-free.js';
import theShows from './showme-source.js';
import { createEvents } from './mode-events.js';
import { createChosenModes } from './chosen-modes.js';
import { createWhyNot } from './why-not.js';
import { createShowMe } from './showme.js';
import { followOwn } from './follow-own.js';
import * as weatherSlot from './weather.js';
import { createOverTop } from './over-top.js';
import { createGesture } from './gesture.js';
import { createThings } from './things.js';
import { createStrikes } from './strike.js';
import { createShake } from './shake.js';
import { createWork } from './work.js';
import { createLanguage, isChoice, AUTO } from './language.js';

const runtimeSlot = Symbol.for('companions.runtime');
// The moves of these designs, and the designs registered: each on its own, so one that can't have its
// moves (it names one that isn't there) costs only itself. Resolves to those that are here; the others'
// errors are in `missed` (id -> error). counts(id): whether it's still wanted once its moves are here.
async function loadEach(designs, missed, counts = () => true) {
  await Promise.all(Object.entries(designs).map(([id, design]) => importMoves([design]).catch(e => { missed.set(id, e); })));
  const here = Object.fromEntries(Object.entries(designs).filter(([id]) => !missed.has(id) && counts(id)));
  registerDesigns(here);
  await loadWanted();
  return here;
}

const LANGUAGE_WAIT = 3000;                 // ms the runtime waits for its language's table at the start
export async function createRuntime({ canvas, designs, catalog = null, load = null, fights: fightsFrom = theFights, together: togetherFrom = theGames, showMe: showMeFrom = theShows, paint: paintFrom = thePaint, world, input, storage, clock, languages = {},
  weather: loadWeather = null, elsewhere = () => false, saving = () => false, hinting = () => false, bigSnow = null, options = {}, waitForStart = p => p }) {
  if (globalThis[runtimeSlot]) throw new Error('Only one companion runtime may exist on a page. Destroy it before creating another.');
  if (!canvas || !world?.snapshot || !designs || !(Object.keys(designs).length || (catalog?.length && load))) {
    throw new Error('A canvas, designs (or a catalog and load) and world.snapshot() are required.');
  }
  const reservation = {}; globalThis[runtimeSlot] = reservation;
  let unguardOwn;
  try {
    const missed = new Map();                                  // id -> why it couldn't be loaded
    designs = await waitForStart(loadEach(designs, missed, () => globalThis[runtimeSlot] === reservation));
    const scheduler = createClock(clock), store = createStorage(storage), events = new Map(), busy = new Set(), fights = createFights(fightsFrom), together = createTogether(togetherFrom);
    let destroyed = false, started = false, initializing = true, loopFrame = null, looked = -Infinity;
    function checkLive() { if (destroyed) throw new Error('This companion runtime was destroyed.'); }
    // The colors a person chose, and clothes (the page's choice too). The code for that is here before anybody who needs it (null:
    // nobody of these does).
    const all = {}, paint = createPaint(paintFrom, () => Object.values(all), me => emit('change', { type: 'companion', id: me.design.id }));
    const paintFor = ids => paint.before(ids.map(id => loadSettings(store, id, { outfit: options.looks?.[id]?.outfit }))), paintHere = paintFor(Object.keys(designs));
    // What a page wants of some of them for now (forNow): id -> { activity, does }, over what the person chose.
    const passing = new Map();
    // The language (language.js): the host's choice, else the saved one, else 'auto'. Its table is
    // in before the runtime is (so a menu draws in it at once), unless it takes longer than
    // LANGUAGE_WAIT: then the runtime starts in English and reports an options change once it's in.
    const lang = createLanguage(languages);
    const languageWanted = options.language ?? store.get('language', AUTO);
    if (options.language !== undefined && !isChoice(options.language)) console.warn(`Companions: language "${options.language}" is unknown; using auto.`);
    const firstTable = lang.use(isChoice(languageWanted) ? languageWanted : AUTO);
    let waiting;
    try {
      const late = await waitForStart(Promise.race([firstTable.then(() => false), new Promise(resolve => { waiting = setTimeout(resolve, LANGUAGE_WAIT, true); })]));
      if (late) firstTable.then(changed => { if (changed && !destroyed) emit('change', { type: 'options' }); });
      await waitForStart(paintHere);
    } catch (e) { lang.reset(); throw e; }
    finally { clearTimeout(waiting); }
    let disposal = null;
    let stopInput = null, stopWorld = null;
    useClock(scheduler);
    env.ctx = canvas.getContext('2d');
    // The person's size (2-8) and the host's canvas pixels per size step: the drawing scale is
    // their product in whole pixels, so every art pixel covers whole canvas pixels. A size between
    // the whole ones (2.5) is drawn in whole pixels of the screen, `density` of them to a canvas
    // pixel: at the next whole size where that is one.
    const pixelScale = Number(options.pixelScale) > 0 ? Number(options.pixelScale) : 1;
    let size = screenSize(options.size);
    let density = globalThis.devicePixelRatio ?? 1;            // (the world's, once there is one: resizeCanvas)
    const applySize = () => {
      env.unit = pixelScale;
      env.S = pixelScale !== 1 ? Math.round(size * pixelScale) : Number.isInteger(size) ? size : Math.round(size * density) / density;
    };
    applySize();
    initWorld(world);
    // Companions the host brings later (the website loads each one when it's needed): `catalog`
    // lists everyone it can bring ([{ id, name, group }], in menu order; `about` may wait for the
    // design), and `load(ids, { moves })` resolves to their designs; with `moves`, the abilities
    // they use are registered too (engine/abilities.js) or can be imported. Without them, `designs`
    // is everyone.
    const listing = c => ({ id: c.id, name: c.name, group: c.group || 'Others', about: c.about || '' });
    const listed = (catalog || Object.values(designs)).map(listing);
    const known = new Set(listed.map(c => c.id));
    const unlist = id => {
      known.delete(id);
      const at = listed.findIndex(c => c.id === id);
      if (at >= 0) listed.splice(at, 1);
    };
    if (modesAvailable) {
      setMode(options.mode, cast);
      if (modeOf() && loadModeRules && !await waitForStart(loadModeRules())) setMode(null, cast);
    }
    // What was chosen about modes. (Whose own mode is given may come later: nothing to warn about.)
    const chosenModes = import.meta.companionsEmbed || import.meta.companionsModes === false ? null : modeOf() && createChosenModes(options, {
      all, passing, events: () => modeEvents, defaultsToStill: () => defaultsToStill(), again: goesAgain, emit: (name, value) => emit(name, value) });
    const looks = new Map();
    for (const [id, settings] of Object.entries(options.looks || {})) {
      if (known.has(id)) looks.set(id, settings);
      else if (import.meta.companionsEmbed || !chosenModes?.has(id)) console.warn(`Companions: no companion called ${id} in looks; ignored.`);
    }
    // Skins and animations a person made for these companions (setOwn): a companion has its design with them laid in.
    const ownFiles = followOwn({ all, report, change: change => emit('change', change),
      registerGuard: install => { if (!destroyed) unguardOwn = install(); } });
    const activitySaved = options.activity ?? store.get('activity');
    let activityChosen = !!choice(ACTIVITY, activitySaved), reducedMotion = options.reducedMotion === true;
    const defaultsToStill = () => reducedMotion && !(!import.meta.companionsEmbed && chosenModes ? chosenModes.chosen() : activityChosen);
    function behavior(me, now = passing.get(me.design.id)) {
      if (!import.meta.companionsEmbed && chosenModes) chosenModes.behavior(me, now);
      else if (defaultsToStill() && me.chosen.activity === null && now?.activity === undefined) {
        goBy(me, { ...now, activity: STILL });
      } else goBy(me, now);
    }
    const runs = new WeakMap();                               // request order and run generations, private to this runtime
    const storedSettings = (id, base, text) => {
      // Page looks are only a starting point, including for companions brought later. Only a
      // visitor's changes (setCompanion) save them; old individual choices still win too.
      const page = looks.get(id) || {}, defaults = { size: page.size,
        parachute: { color: page.parachute?.color, pattern: choice(CHUTE_PATTERNS, page.parachute?.pattern) }, outfit: {} };
      if (page.skin !== undefined) {
        if (skinsFor(base).includes(page.skin) || isOwnSkin(page.skin)) defaults.skin = page.skin;   // (a person's own may come later)
        else console.warn(`Companions: looks.${id}.skin "${page.skin}" is unknown; ignored.`);
      }
      for (const slot of ['head', 'body']) {
        const key = page.outfit?.[slot];
        if (key === undefined) continue;
        if (base.outfits?.includes(slot) && Object.hasOwn(wardrobe(base, slot), key)) defaults.outfit[slot] = key;
        else console.warn(`Companions: looks.${id}.outfit.${slot} "${key}" is unknown; ignored.`);
      }
      return loadSettings(store, id, defaults, text);
    };
    const add = (id, base) => {
      // (Which of the animations play is one of its settings.)
      const settings = storedSettings(id, base), laid = ownFiles.lay(id, base, settings), { design } = laid, me = makeCompanion(design, env.S);
      if (import.meta.companionsEmbed && modesAvailable && modeOf()) me.mode = looks.get(id)?.mode;   // (elsewhere: chosen-modes.js)
      applySettings(me, settings); behavior(me);
      runs.set(me, {});
      all[id] = me;                                            // only once all of it worked
      ownFiles.keep(id, laid);
      registerDesigns({ [id]: design });
    };
    // The new ones of these, each on its own like loadEach.
    const addEach = found => {
      for (const [id, design] of Object.entries(found)) {
        if (all[id]) continue;
        try { add(id, design); } catch (e) { missed.set(id, e); forgetDesign(id); }
      }
    };
    addEach(designs);
    if (!catalog) {                                            // a catalog's stay listed: the host may bring them yet
      if (missed.size && !Object.keys(all).length) throw missed.values().next().value;
      for (const id of missed.keys()) unlist(id);
    }
    const withMoves = new Set(Object.keys(all));       // here with their abilities: they can go on screen
    const pending = new Map();                         // 'design:id' or 'moves:id' -> its load, while it runs
    const isReady = (id, { moves = true } = {}) => (moves ? withMoves.has(id) : !!all[id]);
    // Resolves once these companions are here: their designs (for portraits, looks and settings) and,
    // with `moves` (the default), their abilities, so they can go on screen.
    async function ready(ids = [...known], { moves = true } = {}) {
      checkLive();
      const unknown = ids.filter(id => !known.has(id));
      if (unknown.length) throw new Error('Unknown companion: ' + unknown.join(', '));
      const key = id => (moves ? 'moves:' : 'design:') + id;
      const missing = ids.filter(id => !isReady(id, { moves }) && !pending.has(key(id)));
      if (missing.length) {
        if (!load) throw new Error('These companions are not loaded and the host has no load(): ' + missing.join(', '));
        const loading = (async () => {
          for (const id of missing) missed.delete(id);
          // Removed meanwhile (removeDesign), also when one with the same id was added since: what this load brings for it is
          // dropped, whatever that is. (Nothing of it is registered; an error of it is nobody's.)
          const counts = id => pending.get(key(id)) === loading, failed = new Map();
          let [found] = await Promise.all([loadApart(load, missing, { moves }, failed), paintFor(missing)]);
          if (destroyed) return;
          found = Object.fromEntries(missing.filter(id => found[id] && counts(id)).map(id => [id, found[id]]));
          if (moves) found = await loadEach(found, failed, counts); else registerDesigns(found);
          if (destroyed) return;
          const mine = missing.filter(counts), fresh = mine.filter(id => found[id] && !all[id]);
          for (const id of mine) if (failed.has(id)) missed.set(id, failed.get(id));
          for (const id of mine) if (all[id]) registerDesigns({ [id]: all[id].design });   // (here already, maybe newer: replaceDesign. That one counts)
          addEach(Object.fromEntries(fresh.map(id => [id, found[id]])));
          const came = mine.filter(id => found[id] && all[id]);
          if (moves) for (const id of came) {
            if (!fresh.includes(id) && !withMoves.has(id)) {
              Object.assign(all[id].chosen.does, savedSwitches(all[id]));
              behavior(all[id]);
            }
            withMoves.add(id);
          }
          if (came.length) emit('change', { type: 'loaded', ids: came, moves });
          for (const id of fresh) ownFiles.tell(id);
        })();
        for (const id of missing) pending.set(key(id), loading);
        loading.finally(() => { for (const id of missing) if (pending.get(key(id)) === loading) pending.delete(key(id)); }).catch(() => {});
      }
      await Promise.all(ids.map(id => pending.get(key(id))).filter(Boolean));
      const still = ids.filter(id => known.has(id) && !isReady(id, { moves }));
      if (still.length && !destroyed) throw new Error('Could not load: ' + still.join(', '), { cause: missed.get(still[0]) });
    }
    const companion = id => {
      const me = typeof id === 'string' ? all[id] : id;
      if (!me && typeof id === 'string' && known.has(id)) throw new Error(`${id} isn't loaded yet: ready(['${id}']) first.`);
      if (!me || all[me.design?.id] !== me) throw new Error('Unknown companion: ' + id);
      return me;
    };
    const emit = (name, value) => {
      for (const fn of events.get(name) || []) {
        try { fn(value); } catch (e) { console.error(e); }
      }
    };
    const on = (name, fn) => {
      if (!events.has(name)) events.set(name, new Set());
      events.get(name).add(fn); return () => events.get(name)?.delete(fn);
    };
    let alive = options.alive ?? true, chatOpen = false, lastInput = clockNow();
    const state = {
      alive: () => alive,
      chatOpen: () => chatOpen,
      idleFor: () => clockNow() - lastInput,
      // Sleepers wake on a click, a key, or a lot of mouse movement; small nudges don't wake them.
      wakeUp: me => {
        if (me.wakeRequest) { me.wakeRequest = false; return true; }
        return travelled(2000) > 600;
      },
    };

    const work = createWork(clockNow());
    // What is in the person's hand (gesture.js), and what they can grab besides companions (things.js).
    const gesture = createGesture();
    const things = createThings({ gesture, shown: () => started && cast.length > 0, release: pointerId => input?.release?.(pointerId),
      changed: () => { if (!destroyed) emit('hitRegions', hitRegions()); }, gaveWay: () => { gaveWay = true; } });
    let gaveWay = false;                                       // ... for the input that is being answered
    const weather = weatherSlot.createWeatherSlot({ ...(!import.meta.companionsEmbed && { controls: weatherSlot.weatherControls, elsewhere, bigSnow }), load: loadWeather, store, idle: state.idleFor, resting: () => clockNow() - work.at(), saving, hinting, dances: () => (together.ready() ? together.code : null), things: things.group,
      hittable: (me, at) => strikes.hittable(me, at), strike: (...hit) => strikes.strike(...hit),
      failed: text => emit('change', { type: 'weather-failed', text }) });

    // ---------- running actions ----------
    // What is under its feet, or below them. The line a person put it on counts too, whatever it covers there (ledgesFor).
    const under = (me, { feet = me.y, ok = landsOn } = {}) => surfaceBelow(me.x, feet - 1, ledgesFor(me), undefined, l => ok(me, l));

    function toNewName(me) {
      const spot = newName(me.anchor);
      if (spot === me.anchor) return;
      me.anchor = spot;
      if (me.put) me.put = spot.ledge;
    }

    // A new action first settles the companion's old one: it stops where it walks, or comes down from where it is in the
    // air (run), and what it had put into the world is cleared. A fall keeps its position instead (snap: false).
    // `hanging`: one that hangs by its feet goes on hanging, looking as it does (strike.js sees to its look).
    function settle(me, snap, hanging = false) {
      if (snap && me.moving && me.dest && spotPoint(me, me.dest)) {
        // Walking (or hopping along: me.jump), it stops where it is; out of sight it is where it was going.
        const here = under(me);
        arrive(me, !me.atHome && Math.abs(here.g.y - me.y) <= 2 ? spotUnder(me, here) : me.dest);
      }
      clearAction(me);
      if (hanging && spotPoint(me, me.anchor)) { Object.assign(me, { bob: 0, think: false, typing: false }); return; }
      letGo(me);                                   // hanging by its feet: a new action never starts there
      if (me.anchor && !spotPoint(me, me.anchor)) me.anchor = null;
      if (snap && !me.anchor && !me.atHome) {
        arrive(me, spotUnder(me, under(me)));
      }
      resetPose(me);
      if (me.anchor) toNewName(me);
      restoreSize(me);
      if (me.anchor) applyRest(me, me.anchor); else setShape(me, 'normal');
      snapShape(me);
      Object.assign(me, { jump: 0, bob: 0, chute: 0, sink: 0, think: false, typing: false, alpha: me.atHome ? 0 : 1 });
      me.pose.stride = 0;
    }

    function clearAction(me) {
      me.carrier = null;
      me.moving = me.steady = false; me.dest = me.along = me.landing = null; me.held = false; me.sleeping = me.napping = me.wakeRequest = false; me.dancing = false; me.aside = false;
      clearProps(me); me.chair = me.bed = me.speaker = me.stand = null;
      wearChosen(me);
    }

    // On somebody's head or back (ontop.js) it is only while a meeting has it there.
    const mounted = me => me.anchor?.ledge?.kind === 'top';
    // Where anybody can see it in the air with nothing under its feet: falling or flying, let go of there, or what it stood on is gone.
    // (Not the one that nobody has put anywhere yet, nor one that waits where the page has scrolled it to: follow.)
    const inTheAir = me => !me.atHome && !me.riding && me.alpha > 0 && !!me.bbox && (me.moving || !me.anchor || !spotPoint(me, me.anchor)) && me.anchor?.rest !== 'hang'
      && under(me).g.y - me.y > 2;

    const mainBusy = me => busy.has(me);
    // Requests outlive the runs they start. A late download must also yield to a command
    // that has already finished, or to somebody picked up and put down again.
    let turns = 0;
    const nextTurn = () => ++turns;
    function request(members, turn = nextTurn()) {
      if (members.some(me => runs.get(me).requested > turn)) return false;
      for (const me of members) runs.get(me).requested = turn;
      return true;
    }
    // Alive governs the life after a command, even when it changes in the middle of one.
    const explicit = me => runs.get(me).explicit === me.gen;
    // What a click on it means while a host's own run goes on that said so (`clicked` in commands.run), or null. It stays at it until then:
    // nobody takes it along or sends it aside, and nothing of the weather hits it.
    const answers = me => { const its = import.meta.companionsEmbed ? null : runs.get(me).answers; return its?.n === me.gen ? its.clicked : null; };
    const wish = id => ({ id, asked: true });
    function command(members, begin, { turn } = {}) {
      if (!request(members, turn) || begin() === false) return;
      for (const me of members) runs.get(me).explicit = me.gen;
    }
    // After an action: its own life (aliveLoop), or staying where it is (stayLoop) at Still, while
    // a Show me holds it or while it's only visiting; a visitor whose Show me is over goes again.
    async function thenLive(me, g, record) {
      const current = runs.get(me);
      current.explicit = current.hunt = current.answers = null;
      if (trips?.quiet(me)) current.stopping = null;   // the fall is over even when its token lives on
      if (destroyed || !cast.includes(me)) { me.idle = true; return; }
      keepsSize(me);
      if (visiting(me) && !showMe.of(me)) { await showMe.leave(g); return; }
      while (mainBusy(me)) await tick(g);
      close(record, g);
      if (!alive) me.idle = true;
      else if (own(me) && !showMe.of(me)) await acts.aliveLoop(g, state);
      else await acts.stayLoop(g);
    }

    // A new run starts once the run it interrupts has stopped and cleaned up, so
    // that run's cleanup (putting its pose back, say) can't undo the new one. It never waits long:
    // a run stuck on something other than frames is left behind after a moment.
    const STOP_WAIT = 250;
    async function stopped(me) {
      if (!me.running) return;
      let timer;
      try { await Promise.race([me.running, new Promise(r => { timer = setTimeout(r, STOP_WAIT); })]); }
      finally { clearTimeout(timer); }
    }

    // Where the last picture shows one that a jump of its own (me.jump) has well up in the air: how high its feet are (y), what it
    // jumped from (on), and how fast it falls already (pace). From there it falls (comesDown, goOn), whatever ends or begins before
    // the next picture: many a move puts it down while it cleans up. It is noted with every picture, and over in the first one that
    // shows it down again, in the hand or out of sight. A small hop just ends.
    const HOP = 6.5;                                           // its pixels: a little more than somebody's ordinary hop (the dino's is 6)
    const SWIFT = 400;                                         // its pixels a second: faster than that is a move putting it lower, not a jump coming down
    function noteLeap(me, now) {
      const y = me.y - me.jump, was = me.inLeap, shows = !me.held && !me.atHome && !me.riding && me.alpha > 0 && me.anchor?.rest !== 'hang';
      // (Falling out of it, or between a fall that has been cut short and the next run, which hasn't settled it yet.)
      // (One that is `out` of an animation with things in it: until somebody has let it down.)
      const falls = shows && was && (me.fall ? me.fall.inLeap : me.gen !== runs.get(me).acting?.n && inTheAir(me)) || !import.meta.companionsEmbed && shows && was?.out && !me.anchor;
      const pace = was ? Math.max(0, (y - was.y) * 1000 / (now - was.at || 1)) : 0;
      if (falls) me.inLeap = { ...was, y, at: now, pace };
      // (On its way down it goes on falling as fast as it was; one that a move puts lower in one go doesn't.)
      else if (shows && me.jump > HOP * me.s) me.inLeap = { y, at: now, pace: pace < SWIFT * me.s ? pace : 0, on: me.along?.pieceAt?.(me.x) ?? me.along ?? (me.anchor && baseOf(me.anchor)) };
      else me.inLeap = null;
    }

    // Settles it for what it does next. One that is up in the air comes down first, the way it falls: nobody is somewhere else
    // from one moment to the next. Gives how it has to fall (fallDown), or null.
    function comesDown(me, snap = true) {
      const inLeap = mounted(me) ? null : me.inLeap, down = snap && (inLeap || mounted(me) || inTheAir(me));   // (not when it's picked up: it's in the hand at once)
      if (down) { me.anchor = null; me.y = Math.min(me.y - me.jump, inLeap?.y ?? Infinity); }
      settle(me, snap && !down);
      return down ? { inLeap } : null;
    }

    // `settling`: settles it another way (strike.js, shake.js), and says false when it is to be settled as ever after all. `clicked`: answers.
    function run(me, what, action = async () => {}, { snap = true, settling = null, clicked = null } = {}) {
      const decision = !destroyed && admit(me, what, [], null);
      if (!decision) return false;
      const g = startRun(me), before = stopped(me), record = open([g], decision);
      if (!import.meta.companionsEmbed) runs.get(me).answers = clicked && { n: g.n, clicked };
      me.idle = false;
      me.running = (async () => {
        await before;
        if (g.n !== me.gen) return;                            // replaced again while it waited
        if (destroyed || !cast.includes(me)) { close(record, g); return; }
        takesOver(g);
        runs.get(me).acting = g;
        try {
          strikes.putBack(me, g.n);
          const falls = !settling || settling() === false ? comesDown(me, snap) : null;
          if (falls) await during(g, 'fall', () => fallDown(g, falls));
          if (g.n === me.gen) await action(g);
          if (g.n === me.gen) await thenLive(me, g, record);           // not when it handed itself over (a race, a duel: playWith)
        }
        catch (e) { runFailed(g, e); }
        finally { close(record, g); }
      })().catch(report);                                      // (its next run waits for this one: that never fails)
      return true;
    }

    // After something done together, back to its own life. When that ended early (a friend was taken
    // away) while it was on its way somewhere, moved by hand off its spot, or up in the air (on its friend's
    // head), it stops where it is or comes down: no jump to the far end, to the ground, or back to where it
    // began. Asked twice (the group's end, then the Show me's), it's stopping already.
    function goOn(me) {
      if (!me.idle && runs.get(me).stopping === me.gen) return;
      releaseDuelFeet(me);
      const pt = me.anchor && spotPoint(me, me.anchor);
      const { inLeap } = me, feet = Math.min(me.y - me.jump, inLeap?.y ?? Infinity), below = under(me, { feet });
      const up = (!me.anchor || inLeap) && !me.atHome && !me.riding && below.g.y - feet > 2;
      const away = up || me.moving && me.dest || (pt && Math.hypot(pt.x - me.x, pt.y - me.y) > 2);
      if (!away) { run(me, 'settle'); return; }
      const ledges = [below.ledge, me.dest || me.anchor ? baseOf(me.dest || me.anchor) : null];
      me.y = feet; me.jump = 0; me.anchor = null;
      run(me, 'stop', g => stopHere(g, ledges, { inLeap }), { snap: false });
      runs.get(me).stopping = me.gen;
    }

    // Companions doing something together. If one gets interrupted (picked up, say), the others
    // go back to their own lives. Their run tokens say so (g.together), so an ability can tell it's
    // part of something bigger and doesn't start a game of its own.
    const groups = new WeakMap();                              // companion -> the run tokens of its group
    let duelPair = null;                                       // from the request through the fighters' preparations
    const inGroup = me => !!groups.get(me)?.some(g => g.me === me && g.n === me.gen);
    function runGroup(members, what, script, inherit = false) {
      const decision = !destroyed && admit(members[0], what, members.slice(1), null);
      if (!decision) return false;
      const continued = inherit ? handOn(members, decision) : undefined;
      naps?.group(decision);
      const gs = members.map(me => Object.assign(startRun(me), { together: true })), before = Promise.all(members.map(stopped));
      open(gs, decision, continued);
      for (const me of members) { me.idle = false; groups.set(me, gs); }
      const group = (async () => {
        const left = () => gs.some(g => g.n !== g.me.gen);     // one was given something else meanwhile
        try {
          await before;
          if (left()) return;
          // (Whoever is up in the air comes down before it begins, and the others wait for it.)
          for (const g of gs) { takesOver(g); runs.get(g.me).acting = g; }
          await asOne(tokens => {
            const falls = tokens.map(({ me }) => { strikes.putBack(me, me.gen); return theirs(comesDown)(me); });
            return Promise.all(tokens.map((g, k) => falls[k] && theirs(() => during(g, 'fall', () => fallDown(g, falls[k])))(g.me)));
          })(gs);
          for (const g of gs) if (isCurrent(g)) g.me.ranAt = null;
          if (!left()) await script(gs);
        }
        catch (e) { await groupFailed(gs, e); }
        finally {
          if (duelPair === gs) duelPair = null;
          for (const { me } of gs) if (groups.get(me) === gs) groups.delete(me);
          for (const g of gs) if (g.me.gen === g.n) try { goOn(g.me); } catch (e) { fail(g.me, e); }
        }
      })().catch(report);                                      // (as in run)
      for (const me of members) me.running = group;
      return true;
    }
    // One that goes off the screen ends that for all of them at once: a script may be waiting on the
    // others only, and would keep them for the rest of its part.
    function endGroup(me) {
      if (!inGroup(me)) return;                                // (it had left it already)
      for (const g of groups.get(me)) if (g.me !== me && g.n === g.me.gen) goOn(g.me);
    }
    const runPair = (A, B, what, script) => runGroup([A, B], what, ([gA, gB]) => script(gA, gB));

    // ---------- the guard ----------
    // An error in one companion never stops the others. Wherever it comes from, its drawing and its
    // life in the frame loop (loop, draw) or one of its moves (run, runGroup), it ends in fail():
    // that one goes off the screen and a `failed` change says so, instead of an `onScreen` one: nobody
    // took it off, so it stays in the saved list (keepSaved) and is back at the next start. After
    // FAILURES of them it stays off (barred) until then, or until a new design replaces it.
    const FAILURES = 3;
    const failures = new Map();                                // id -> { times, text }
    const barred = id => (failures.get(id)?.times ?? 0) >= FAILURES;
    function fail(me, error) {
      const id = me.design.id, text = report(error);
      if (destroyed || !cast.includes(me)) return;             // it's gone already
      failures.set(id, { times: (failures.get(id)?.times ?? 0) + 1, text });
      wanted.set(id, false);
      const show = showMe.of(me);
      if (show) show.failed = true;
      keepSaved(me);
      updateOnScreen(me, false, { failed: true });
      sayFailed(id, text);
    }
    // What fails before the first start(), when nobody can listen yet (a design that couldn't be loaded,
    // one that couldn't be put on screen), is said then.
    const unsaid = [];
    let everStarted = false;
    const failedChange = (id, text) => ({ type: 'failed', id, text, ...(barred(id) && { last: true }) });
    function sayFailed(id, text) {
      const change = failedChange(id, text);
      if (everStarted) emit('change', change); else unsaid.push(change);
    }
    for (const [id, error] of missed) sayFailed(id, report(error));
    // A run ends early in one of two ways. Cut short: something else began for it (its gen moved on),
    // and the next wait (tick in core.js) throws Cancelled; whatever its cleanup throws after that is
    // reported and no more. Failed: anything else, thrown while the run was still its own.
    function runFailed(g, e) {
      const { me } = g, current = g.n === me.gen;
      if (e instanceof Cancelled) {
        if (current) run(me, 'settle');                  // only a part of it was called off (a friend that left): back to its life
      } else if (current) fail(me, e);
      else report(e);
    }
    // The same for several together: cut short when any of them was given something else. Else the one
    // whose part threw fails, and the others go back to their own lives (runGroup). When it can't be told
    // whose part it was, nobody goes: the script is over for all of them, and the error is reported.
    async function groupFailed(gs, e) {
      if (e instanceof Cancelled) return;
      const cut = () => gs.some(g => g.n !== g.me.gen);
      const whose = cut() ? null : faultOf(e) ?? await whosePart(gs.map(g => g.me));
      if (whose && !cut()) { fail(whose, e); return; }          // (finding out took a moment: something else may have begun)
      report(e);
      for (const g of gs) { const show = showMe.of(g.me); if (show && g.n === g.me.gen) show.failed = true; }
    }
    // Whose part of a script threw, when the error doesn't say (theirs in core.js). Every part waits on
    // its companion's run token, so it's the one whose wait ended in this frame and that isn't waiting
    // again, as the parts that go on are. Before anyone's first wait it's the one whose script it is.
    // Null when another one's part came to its end in the same frame: they look alike.
    const SAME_FRAME = 4;                                      // ms
    async function whosePart(members) {
      const last = Math.max(...members.map(me => me.ranAt ?? -Infinity));
      const ran = members.filter(me => me.ranAt != null && last - me.ranAt < SAME_FRAME);
      for (let i = 0; i < 20; i++) await null;                 // (the others get to their next wait: promise jobs, no time)
      const over = ran.filter(me => !me.waits);
      return over.length > 1 ? null : over[0] ?? ran[0] ?? members[0];
    }

    // Free to join in: on screen, waiting around, not asleep, carried, at home or already dancing.
    // Reachable: on screen and not carried, asleep, at home or dancing. Free: also not busy with an action, nor covered by windows.
    const reachable = me => cast.includes(me) && !me.riding && (!options.ride || me.alpha >= 0.5)
      && !me.sleeping && !me.held && !me.atHome && !me.dancing;
    const free = me => reachable(me) && me.idle && !unseen(me);
    const strikes = createStrikes({ run, settle, mounted, here: me => started && !destroyed && cast.includes(me) && !gesture.holds(me),
      engaged: me => inGroup(me) || showMe.of(me) || visiting(me) || busy.has(me) || !!answers(me) });
    // Whoever is on a window that is dragged too quickly (shake.js).
    const shake = createShake({ run: (me, ...args) => run(me, 'shake', ...args), settle, here: me => started && !destroyed && cast.includes(me) && !gesture.holds(me),
      mates: me => (inGroup(me) ? groups.get(me).map(g => g.me) : []), stood: me => stood.get(me) });
    // Who takes part in what others or the screen start (parties, games, fights, evil spells,
    // helping against pests, what abilities start with others): not one at Still (activity.js), nor
    // one only visiting for a Show me. The companions of a Show me (showme.js) take part in it and
    // in nothing else meanwhile. joins(me, asker): free for something `asker` starts (null: the screen).
    const visitors = new Set();
    // A visitor that a host's command brought (invite) and not a Show me lives like the others here until the host sees it off: 'here' so long,
    // then 'goes'. One that a person picked up 'stays'.
    const guests = new Map();
    const visiting = me => visitors.has(me) && (import.meta.companionsEmbed || !['here', 'stays'].includes(guests.get(me)));
    const own = me => !keepsStill(me) && !visiting(me);
    // A Show me with a reserved partner keeps its chosen cast. A solo session can still recruit
    // ordinary friends (Duo's lesson, Yuzu's visitors, or an evil one's victims).
    const joins = (me, asker = null) => {
      const session = showMe.of(me), asking = showMe.of(asker);
      return free(me) && (!asking || asking.members.size === 1 || session === asking)
        && (session ? session === asking : own(me) && !busy.has(me)) && trips?.friends(asker, me) !== false;
    };
    // Could play once it's free: the director's clock for games runs while someone could.
    const playsAlong = me => reachable(me) && own(me) && !showMe.of(me);

    // Show me (showme.js): what it needs of the runtime. A visitor comes on screen like a newcomer
    // but isn't a member: the menu's On screen, the saved list and the host's list stay as they were.
    const modeEvents = modesAvailable && modeOf() ? createEvents(goOn) : null;
    const showMe = createShowMe({
      modeEvents,
      nextTurn, request, explicit, canDuel, runDuel,
      all, cast, companion, ready, fights, together, weather: loadWeather && weather.code, letItSnow: weather.show, joins, free, emit, barred, intoSight,
      order: () => listed.map(c => c.id).filter(id => !barred(id)),
      known: id => known.has(id),
      started: () => started && !destroyed,
      destroyed: () => destroyed,
      run: (me, action) => run(me, showMe.of(me).action, action),
      goOn: me => goOn(me),
      runPair: (A, B, script) => runPair(A, B, showMe.of(A).action, script),
      startParty: host => startParty(host),
      turnEvil: me => turnEvil(me),
      visit: me => updateOnScreen(me, true, { visit: true }),
      visiting,
      dismiss: (me, { puff = false } = {}) => { if (visitors.has(me)) updateOnScreen(me, false, { visit: true, quiet: !puff }); },
    }, showMeFrom);
    const keepsGoing = me => me.held || explicit(me) || visiting(me) || !!showMe.of(me)
      || (inGroup(me) && groups.get(me).some(g => isCurrent(g) && showMe.of(g.me)));

    // The party: the host sets it up; when the beat drops, everyone who joins parties dances along.
    // Sleepers wake up to the music and join once they're up, and so does anyone who comes free later.
    // (It only begins once the code for it is here: runtime/together.js.) noPlace(): hears that the host found none for it.
    // A late arrival has its own run, but asks with the people already in it.
    function join(me, id, participants, action) {
      const by = participants[0];
      const decision = admit(me, { id, by, asked: modeEvents ? false : undefined }, participants, doing(by));
      if (!decision) return false;
      return action ? run(me, decision, action) : effect(me, decision);
    }
    const joinParty = (me, P) => join(me, 'party.join', [P.host], g => together.code.danceAlong(g, P));
    const joinsParty = me => can(me, 'party.join') && own(me) && !showMe.of(me) && !unseen(me);
    const event = (me, id, asked = false) => {
      const session = showMe.of(me);
      return { id, turn: true, by: session?.me, asked: asked || !!session };
    };
    function startParty(host, noPlace, what = event(host, 'party.host')) {
      return run(host, what, async g => {
        host.hosting = g;                                      // from here on, long before there is music, it is busy with it
        try {
          await acts.comeOut(g);
          await intoSight(g);
          if (g.event?.over) return;
          const found = await together.code.party(g, P => {
            for (const me of cast) {
              if (me === host || !joinsParty(me)) continue;
              if (me.sleeping && join(me, 'party.join', [host])) {
                if (g.event) g.event.invite(me);
                else me.wakeRequest = true;
              }
              else if (free(me)) joinParty(me, P);
            }
          });
          if (!found) noPlace?.();
        } finally { if (host.hosting === g) host.hosting = null; }     // (not the mark of a party it has begun since)
      });
    }

    // Fights (fights.js): two that fight have a duel. One turned evil goes after the others one by one:
    // those that fight have a duel with it, the rest run away. Both only begin once the fights are here (runtime/fights.js).
    // One duel at a time, including an ultra shown on its own. Asking one of its fighters
    // for a new duel interrupts the old one in the usual way.
    function canDuel(A, B) {
      const pair = duelOn()?.fighters ?? (duelPair?.every(isCurrent) && duelPair.map(g => g.me));
      return !pair || pair.includes(A) || pair.includes(B);
    }
    function runDuel(A, B, script, asked) {
      if (destroyed || !canDuel(A, B)) return false;
      const request = showMe.of(A);
      if (!runPair(A, B, request && request.key !== 'fight.evil' ? request.action : event(A, 'fight.duel', asked), script)) return false;
      duelPair = groups.get(A);
      // The fighters clean up together, then finish independently. A new
      // action on one needn't wait for the other to get back on its feet.
      for (const g of duelPair) {
        const finished = new Promise(resolve => { g.finishedFighting = resolve; });
        g.me.running = Promise.race([g.me.running, finished]);
      }
      return true;
    }
    // trial: what somebody who tries something wants to be different in it (startDuel in commands).
    const startDuel = (A, B, asked, trial) => runDuel(A, B, (gA, gB) => fights.code.duel(gA, gB, {
      shown: !!(showMe.of(A) || showMe.of(B)),   // also when a Show me started an evil spell
      ...fights.code.godScore(store), ...trial,
      canHelp: me => playsAlong(me) && !unseen(me) && !inGroup(me) && !mainBusy(me) && !strikes.reacts(me)
        && admit(me, { id: 'help', by: A, asked: modeEvents ? false : undefined }, [A, B], doing(A)),
      runHelper: (me, action, decision) => run(me, decision, async g => {
        try { await action(g); }
        finally { if (me.gen === g.n && !destroyed && cast.includes(me)) goOn(me); }
      }),
    }), asked);
    const turnEvil = (me, asked, decision) => run(me, decision ?? event(me, 'fight.evil', asked), async g => {
      await acts.comeOut(g);
      await intoSight(g);
      if (g.event?.over) return;
      g.event?.begin?.();
      await fights.code.turnEvil(g);
    });
    // A host's command may come before the code for it (the fights, or what they play together): then it begins once that is
    // here, if all it's for are still there for it: on screen, not in the hand or asleep since, nor doing something else that
    // was asked of them since.
    const onceHere = (part, begin, kind) => (...members) => {
      const turn = nextTurn(), pending = modeEvents?.request(kind, true);
      const beginNow = () => command(members, () => begin(...members), { turn });
      const start = () => pending ? pending.start(beginNow) : beginNow();
      if (part.code) { start(); return; }
      request(members, turn);
      const were = members.map(({ gen, sleeping }) => ({ gen, sleeping }));
      const goesOn = (me, was) => cast.includes(me) && (me.gen === was.gen || me.idle || me.living === me.gen) && (!me.sleeping || was.sleeping);
      part.bring().then(here => {
        if (here && !destroyed && members.every((me, i) => goesOn(me, were[i]))) start();
        else pending?.unused();
      });
    };
    // For a host's own dances: engine/together.js, or null when it can't be had.
    const bringTogether = () => together.bring().then(() => together.code);
    const hunting = {
      duelWith: (E, T) => { if (joins(T, E)) startDuel(E, T); },
      scare: (T, E) => { if (joins(T, E)) join(T, 'flee', [E], g => fights.code.runFrom(g, E)); },
    };

    // Companions standing where others want to play (within `reach` of a player) walk somewhere else, or as `goes` says
    // (not one at Still, visiting or in a Show me, nor one doing something with others itself, reacting to a hit or in the middle of something in the snow: it stays; and so do those in `stays`). `asked`: for something the person began; then they go in any mode.
    acts.hooks.makeRoom = (players, reach = 22 * env.S, goes = acts.goNear, stays = [], asked = false) => {
      if (!asked && !canMakeRoom(players, reach)) return false;
      for (const me of cast) {
        if (players.includes(me) || stays.includes(me) || modeEvents && (me.atHome || me.alpha <= 0) || me.held || me.sleeping || me.riding || unseen(me) || (options.ride && me.alpha < 0.5) || !own(me) || showMe.of(me) || inGroup(me)
          || dueling(me) || strikes.reacts(me) || answers(me) || acts.hooks.weather?.midst?.(me)) continue;
        if (players.some(p => Math.abs(p.x - me.x) < reach && Math.abs(p.y - me.y) < 10 * env.S)) run(me, { id: 'makeRoom', by: players[0], asked: asked || players[0].hosting?.event?.asked }, g => !asked && trips?.quiet(me) ? trips.rescue(g, 'aside') : goes(g));
      }
    };

    // A companion asks others to play a game of its own (an ability: Ferris racing Clawd). If they're
    // all free, everyone leaves what they're doing and plays script(gs), the asker's run token first.
    // True when it starts. It's over as soon as one of them has something else to do (picked up, clicked, its
    // place gone): a script that waits for one of them would else go on with another one, who has left. With one
    // friend that ends it for both. With more it goes on without a friend that leaves (the script looks whether
    // it's still there: isCurrent), and is over for all when the asker leaves. `alone`: so it is with one friend, too.
    const shared = (others, script, alone) => (alone || others.length > 1 ? ledBy : asOne)(script);
    Object.assign(acts.hooks, { intoSight, hideAway, backAgain });
    acts.hooks.lostTrip = g => { if (g.n === g.me.gen && cast.includes(g.me)) goOn(g.me); };
    acts.hooks.joins = joins;                                  // (who may be asked: free in abilities/company.js)
    function recruit(me, others, script, alone, what) {
      // Another run may already own the asker while this one's continuation is queued in the same frame.
      const asker = runs.get(me)?.acting;
      if (!asker || !isCurrent(asker) || !cast.includes(me)) return false;
      const requested = explicit(me), members = [me, ...others];
      const current = doing(me);
      const game = what ?? { id: current?.id ?? 'game', snow: current?.snow, turn: true, by: current?.by, asked: current?.asked };
      const decision = admit(me, game, others, what?.by ? doing(what.by) : current);
      if (!decision || !runGroup(members, decision, shared(others, script, alone), !what)) return false;
      if (requested) for (const member of members) runs.get(member).explicit = member.gen;
      return true;
    }
    acts.hooks.playWith = (me, others, script, { alone = false, what } = {}) => {
      if (!others.length || unseen(me) || !others.every(o => joins(o, me))) return false;
      return recruit(me, others, script, alone, what);
    };
    // With more than one friend: one of them has done its part and goes back to its own life, the others go on without it.
    acts.hooks.partOver = me => { if (inGroup(me)) goOn(me); };
    // Like playWith, but busy ones are taken along too (Krampus coming for the evil one Santa's
    // list found, which is off hunting): any that are reachable, not in a duel and not just hit by something. True when it starts.
    acts.hooks.takeAlong = (me, others, script, { alone = false, what } = {}) => {
      const ok = o => reachable(o) && !unseen(o) && !dueling(o) && !strikes.reacts(o) && !answers(o)
        && (showMe.of(o) ? showMe.of(o) === showMe.of(me) : own(o));
      if (!others.length || ![me, ...others].every(ok)) return false;
      return recruit(me, others, script, alone, what);
    };

    // A requested scene with independent parts. A hit can keep a place until the reaction ends.
    if (!import.meta.companionsEmbed) acts.hooks.snowRun = (me, script) => {
      if (strikes.reacts(me)) return 'hit';
      if (me.held || gesture.holds(me)) return 'held';
      if (!reachable(me) || unseen(me) || dueling(me) || answers(me) || !own(me) || showMe.of(me)
        || mainBusy(me) || explicit(me) || inGroup(me)) return false;
      for (let r = doing(me); r; r = r.outer) if (r.asked || r.runs.size > 1 || r.event) return false;
      return !script || run(me, { id: 'bigSnow', snow: true, asked: true }, script);
    };
    acts.hooks.handBusy = gesture.busy;

    // Some who lay down together (gs, the run tokens of their meeting) sleep on, each by itself from now on: in a nap run of
    // its own that goes on where it lies, with its own wake-up signal, and that something else ends for it alone.
    // how(me): as nap in acts.js has it.
    // Only while all of them are still there; true when they do.
    function napApart(gs, how) {
      if (!gs.every(g => g.n === g.me.gen)) return false;
      const naps = new Map(gs.map(({ me }) => [me, admit(me, { id: 'nap', wake: me.wakeRequest }, [], null)]));
      if (gs.some(({ me }) => !naps.get(me))) return false;
      apart(gs, me => run(me, naps.get(me), g => acts.nap(g, state, how(me)), { settling: () => {} }));
      return true;
    }
    acts.hooks.napApart = napApart;

    // A host can place companions itself where the runtime would move them on its own (options.place):
    // a newcomer ('new'), one whose spot went away, stopped showing it or leaving it room, or is floor
    // it may not stay on ('lost'), one the visitor let go of ('dropped'), and, while Alive is off, one of two that stand over
    // each other ('over'). True when the host did.
    function place(me, why, previous = null) {
      try { return !!options.place?.(me, why, previous); } catch (e) { console.error(e); return false; }
    }

    // ---------- the frame loop ----------
    // Whether what it is on, moves along (me.along) or is going to has risen so close to the top of the
    // screen that its whole body wouldn't show up there any more (a window zoomed or gone full screen).
    const tooHigh = me => [me.anchor && baseOf(me.anchor), me.along, me.dest && baseOf(me.dest)]
      .some(l => l && tooHighUp(me, l));
    // Whether one that is under way has lost its ground: what it is going to, moves along or goes round on. (Out of
    // sight, in a wormhole or behind sky windows, it comes out first. And `back` is only where it would return to.)
    const groundGone = me => me.moving && me.alpha > 0
      && ((me.dest && !me.dest.back && placeGone(me, me.dest)) || (me.along && !me.along.geom()) || (me.anchor && !baseOf(me.anchor).geom()));

    // An edge that isn't told any more, but one of the same window is there now (sameLine): what a companion does with it goes on on that (goOnAs in
    // world.js), as long as that is still free where it matters. First where it is going, also while it is out of sight, or its own place, when it
    // moves about on that (windup.js). `aims`: where that edge was in the last frame (its window may have been dragged on the way).
    // (While its old name is still told that is only a part of it, which others may be on: then the place itself is put on what is there now.)
    function goesOn(me, place, now, x1) {
      if (!place.ledge.geom()) { place.ledge.goOnAs(now, x1); return; }
      Object.assign(place, { ledge: now, dx: place.dx + x1 - now.x1 });
      if (me.put && place === me.anchor) me.put = now;
    }
    const aims = new WeakMap(), aimOf = me => (me.moving ? me.dest ?? me.anchor : null);
    function aimAt(me) {
      const ledge = aimOf(me)?.ledge, g = ledge?.kind === 'edge' && ledge.geom();
      if (g) aims.set(me, { ledge, x1: g.x1, y: g.y });
    }
    function keepsGoal(me) {
      const to = aimOf(me), was = to?.ledge;
      if (was?.kind !== 'edge' || to.back || !placeGone(me, to)) return;
      const aim = aims.get(me), at = aim?.ledge === was ? aim : was, now = sameLine(was, at.x1 + to.dx, at.y);
      if (now && (!now.byHand || to === me.anchor)) goesOn(me, to, now, at.x1);
    }
    // Then what it stands on or moves along, where its feet are. A walk to a place that is gone ends there. `stood`: where that edge was in the
    // last frame (goAlong).
    function keepsLine(me, stood) {
      const { along } = me, spot = me.moving ? null : me.anchor;
      if (spot?.ledge.kind === 'edge' && !spotPoint(me, spot)) {
        const now = sameLine(spot.ledge, me.x, me.y);
        if (now) goesOn(me, spot, now, me.x - spot.dx);
      }
      if (along?.kind !== 'edge') return;
      if (!along.geom()) {
        const at = stood?.base === along ? stood : along, now = sameLine(along, me.x, at.y);
        if (now) along.goOnAs(now, at.x1);
      }
      const on = groundGone(me) && along.geom() && sameLine(along, me.x, me.y);
      if (!on) return;
      const ledge = along.goesOnAs?.ledge === on ? along.goOnAs(on, along.geom().x1) : on;   // (by the name that its move has)
      Object.assign(me, { anchor: { ledge, dx: me.x - ledge.geom().x1, rest: 'stand' }, dest: null, along: null });
      run(me, 'settle');
    }

    // Whether the floor jumped since the last frame while the screen stayed the same (a Dock that came
    // or went). Smaller steps, and those of a window made bigger, just take along whoever is on it.
    let ground = null, floorJumped = false, frameAt = 0;       // frameAt: when the frame before this one was
    const overTop = createOverTop();
    function watchFloor() {
      const { x1, y } = FLOOR.geom(), was = ground;
      ground = { x1, y, W: env.W, H: env.H };
      floorJumped = !!was && was.W === env.W && was.H === env.H && Math.max(Math.abs(x1 - was.x1), Math.abs(y - was.y)) > 4 * env.S;
    }

    // Whoever moves along a surface goes with it as soon as that moves, like one that rests on it: its walk only sees a frame later where that is, and
    // not at all while it turns or waits. `stood`: what it was on in the last frame, and where that was.
    const stood = new WeakMap();
    const edgeOf = ledge => ledge.geom()?.edge ?? ledge.id ?? ledge;      // (one in pieces is one edge: engine/edges.js)
    function goAlong(me, was) {
      const { along } = me, base = along ?? (me.anchor && !me.moving ? baseOf(me.anchor) : null), same = along && was && (was.base === along || edgeOf(along) === edgeOf(was.on));
      const now = same && Math.abs(me.y - was.y) <= 2 && was.on.geom();
      if (now) { me.x += now.x1 - was.x1; me.y += now.y - was.y; }
      const on = base && (was?.base === base ? was.on : alongEdge(base)), g = on?.geom();
      if (g) stood.set(me, { base, on, x1: g.x1, y: g.y });
    }

    function follow(me, now) {
      const was = stood.get(me);
      stood.delete(me);
      if (me.landing && (me.jump || (was && Math.abs(me.y - was.y) > 2))) {
        me.along = me.landing;
        me.landing = null;
      }
      if (options.ride) {
        let spot = me.dest || me.anchor;
        const geom = spot && baseOf(spot).geom();
        const riding = !me.held && !me.atHome && geom && baseOf(spot) !== FLOOR
          && (geom.riding || (geom.y < heightOf(me) && geom.room <= geom.y));
        if (riding) {
          // A wall used for leaning can leave discovery before the surface underneath it does.
          // In that case, stand on the surface itself rather than lose the page spot.
          if (!spotPoint(me, spot)) spot = { ledge: baseOf(spot), dx: clamp(me.x - geom.x1, 0, geom.x2 - geom.x1), rest: 'stand' };
          // End a walk or flight at its destination, then wait on the spot until it showMe again.
          // A fresh run wakes sleepers, but keeps a resting spot's stand, sit or lounge.
          if (!me.riding || me.rideGen !== me.gen) {
            me.riding = true;
            me.lost = false;
            run(me, 'ride', async g => { arrive(me, spot); while (me.riding) await tick(g); });
            me.rideGen = me.gen;
          }
          // Under something on top of its spot (a dialog, a banner) it waits out of sight: drawn over
          // the page, it would stand on top of that.
          // (Every frame: the run that keeps it waiting starts a frame later and showMe it again.)
          if (geom.covered) me.alpha = 0; else if (me.rideHidden) me.alpha = 1;
          me.rideHidden = !!geom.covered;
          const pt = spotPoint(me, spot);
          if (pt) { me.x = pt.x; me.y = pt.y; }
          return;
        }
        if (me.riding) me.nextVis = 0;                        // check covers and room as soon as it returns
        if (me.rideHidden) { me.rideHidden = false; me.alpha = 1; }
        me.riding = false;
      }
      if (me.held || me.atHome) {
        me.win = null;
        if (!import.meta.companionsEmbed && !me.held && !showMe.of(me) && mayComeBack(me)) run(me, 'return', comesBack);   // (out of sight for want of a place)
        return;
      }
      fallOn(me, now, !options.ride);                          // (a page scrolls under a trip: that is no window coming under it)
      keepsGoal(me);
      const atRest = me.anchor && !me.moving && (me.sleeping || (me.idle && me.atIt !== me.gen));
      const seatGone = atRest && !followRest(me);
      keepsLine(me, was);
      if (atRest && !me.sleeping) toNewName(me);               // (in the middle of nothing)
      const resting = !!me.anchor && !me.moving, hang = resting && me.anchor.rest === 'hang';
      const pt = resting && !seatGone ? spotPoint(me, newName(me.anchor)) : null, slips = hang && pt ? Math.hypot(pt.x - me.x, pt.y - me.y) : 0;
      // What it sat on went away or shrank: it falls. So it does under way, when what it's going to or moving along
      // is gone: its move ends there, resting or not, and never goes on to read where a closed window is. And so it
      // does, awake or asleep, once that is too high up: from as high as all of it shows (over-top.js). Hanging
      // under something, it lets go as soon as that moves, but goes along with a window that is dragged (shake.js). When the floor jumps, whoever is on it falls to it
      // or is lifted onto it from where it is (fallDown does both), if companions move at all just now.
      const offFloor = floorJumped && alive && (me.along || (resting && baseOf(me.anchor))) === FLOOR;
      if ((resting && (!pt || (slips > 1 && !shake.carries(baseOf(me.anchor).ownerId, slips)))) || groundGone(me) || offFloor || tooHigh(me)) {
        const previous = me.anchor || me.dest, up = hang ? null : overTop.placeOn(me);
        if (!import.meta.companionsEmbed) me.around?.end(true);   // (before its place goes: that says how high up its feet are)
        if (hang) letGo(me); else me.anchor = null;
        me.y -= me.jump;                                       // (in the middle of a hop)
        me.jump = 0; me.dest = me.along = null;
        me.lost = false;                                       // (that was said of the place that is gone; where it lands is looked at anew)
        if (!place(me, 'lost', previous)) run(me, 'fall', up === null ? g => fallDown(g) : g => overTop.rideUp(g, up), { snap: false });
        return;
      }
      goAlong(me, was);
      aimAt(me);
      overTop.remember(me);
      if (!resting) return;
      const base = baseOf(me.anchor);
      // (With a bar that hides itself, and what is on that, it goes up and down bit by bit: a host sees that only now and then on its way. Where the
      // host knows it for every picture, `inStep`, it is right on it.)
      const slides = (me.anchor.slides || comesAndGoes(base)) && !base.geom()?.inStep, left = slides ? (pt.y - me.y) * Math.exp((frameAt - now) / 40) : 0;
      const y = overTop.level(me, Math.abs(left) < 0.5 ? pt.y : pt.y - left);
      if (me.x !== pt.x || me.y !== y) effect(me, 'follow');
      me.x = pt.x; me.y = y;
      if (slides && me.y === pt.y) me.anchor.slides = false;
      if (now > (me.nextVis || 0)) {
        me.nextVis = now + 700;
        const off = pt.y < (hang ? 0 : 6 * me.s) || pt.y > env.H + 2 || pt.x < 0 || pt.x > env.W;
        // Up in the air (engine/wander.js) its whole body must stay in open air; when a window or the
        // page's text comes under it, it moves on at once rather than hang over it until its next move.
        const air = base.kind === 'air';
        // (Behind a window it stays: cover.js. Whoever leans is looked at as far as the wall.)
        const shows = hang ? visibleUnder(base, pt.x, pt.y, me.s, hiding()) : visibleOn(base, pt.x, pt.y, me.s, hiding(), wallOf(me.anchor.ledge));
        const hidden = off || !shows || !fitsHere(me, base) || (air && !inOpenAir(me, pt.x, pt.y));
        if (hidden && place(me, 'lost', me.anchor)) return;
        if (hidden || comesOut(me)) {
          me.lost = hidden || 'covered';           // covered by something it would lie over, or no room left above: it moves somewhere visible
          // (Without a life of its own just now it moves here: Alive off, at Still, a Show me, a visit; up in
          // the air it always does.)
          if (me.idle && (air || !alive || !own(me) || showMe.of(me))) { me.lost = false; run(me, 'moveOn', g => acts.moveOn(g, true)); }
        } else if (me.lost === 'covered') me.lost = false;       // (the window went away in time)
      }
      // Where it may not stay it moves on, also from the middle of something it does by itself, but not out of a nap, a
      // Show me or what it does with others while that lasts.
      if (!me.sleeping && !mainBusy(me) && !showMe.of(me) && (me.idle || me.living === me.gen) && acts.restless(me)
        && (alive || !place(me, 'lost', me.anchor))) run(me, 'moveOn', acts.moveOn);
    }

    // Two that stand over each other for longer than a moment (engine/apart.js): one that lives its own life steps aside
    // (acts.stepAside), which leaves out whoever sleeps, plays with others, is picked up, at Still or in a Show me. While
    // everybody's life is paused the host may put one beside the other (options.place, 'over').
    const pausedByHost = me => !alive && !!options.place && me.idle && own(me) && !showMe.of(me);
    const keepApart = createLooks(me => (me.anchor.rest === 'hang' || me.sleeping ? 0
      : me.idle && me.living === me.gen ? (me.atIt === me.gen ? 1 : 2) : pausedByHost(me) ? 2 : 0));
    function moveApart(now) {
      keepApart(now);
      if (!alive) for (const me of cast) if (me.aside) stays(me, place(me, 'over', me.anchor));
    }

    // It watches the pointer when it's close, else an evil one (fights.js), if there is one.
    function gaze(me) {
      me.gaze = null;
      if (!me.idle || me.sleeping || me.moving) return;
      const pointer = pointerAt(), near = pointer && Math.hypot(pointer.x - me.x, pointer.y - (me.y - 3 * me.s)) <= 200;
      const at = near ? pointer : cast.find(o => o.evil && o !== me && o.alpha > 0.5);
      if (!at) return;
      const dx = at.x - me.x, dy = at.y - (me.y - 3 * me.s);
      me.gaze = Math.abs(dx) > Math.abs(dy) * 0.8 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    }

    function blink(me, now) {
      if (now > (me.nextBlink || 0) + 130) { me.pose.blink = false; me.nextBlink = now + rand(2200, 5200); }
      else if (now > (me.nextBlink || 0)) me.pose.blink = true;
    }

    function loop(now) {
      if (!started || destroyed) return;
      loopFrame = frame(loop);                                 // first, so there's a next one whatever happens in this one
      refreshWorld();
      resizeCanvas();
      watchFloor(); overTop.watch(); shake.step();
      if (now > looked + 10000) { looked = now; look(); }
      weather.step(now);
      for (const me of [...cast]) {
        try {
          blink(me, now); morph(me, now); follow(me, now); keepsSize(me); gaze(me);
          trips?.floorTime(me, now);
          acts.updateBabies(me, now);
          skinEffects(me, now);
        } catch (e) { fail(me, e); }
      }
      try { moveApart(now); direct(now); showMe.frame(now); duelApart(now); } catch (e) { report(e); }
      lookBehind();
      for (const me of cast) noteLeap(me, now);
      const letUp = shake.braces();                            // (for as long as all of this is drawn)
      modeEvents?.drawn();
      emit('draw', now);
      const drawn = drawAll(now);
      letUp();
      // A lost context can accept all the drawing calls without painting a single pixel.
      const picture = drawn && !env.ctx.isContextLost?.();
      if (picture) emit('drawn', now);
      emit('hitRegions', picture ? hitRegions() : []);
      emit('frame', now);
      frameAt = now;
    }
    // When the browser has lost its pictures (engine/lost.js): on a fresh canvas, as in WebKit this one goes on without its
    // settings (smoothing, the color last used), and at once, as no next frame comes while everything is paused.
    const drawAgain = () => { if (everStarted && !destroyed) { canvas.width = 0; resizeCanvas(); drawAll(clockNow()); } };
    // Whatever can't be drawn is taken away and the rest drawn again, on a fresh canvas (it may have
    // left this one clipped or turned).
    function drawAll(now) {
      let drawn = draw(now);
      for (let left = cast.length + props.size + 2; !drawn && left > 0; left--) {
        canvas.width = 0; resizeCanvas(); drawn = draw(now);
      }
      return drawn;
    }
    const drawBehind = now => weather.draw('drawBehind', now);
    // The order they're drawn in: as they came, and the host's topCompanion in front of all.
    const backToFront = () => [...cast].sort((a, b) => (a.design.id === options.topCompanion) - (b.design.id === options.topCompanion));
    // Draws everyone and their things. False when something failed: that is gone now.
    function draw(now) {
      let who = null, stage = true;                            // whose drawing it is, or a thing's on the stage (stage.js: drawing)
      try {
        env.ctx.clearRect(0, 0, env.W, env.H);
        drawStage(now, drawBehind);
        for (const me of cast) for (const b of me.babies) { who = me; cut(me.behind, () => drawCompanion(b.c, now)); }
        // (What is around one in an animation with things in it can reach further than itself: there every window in front counts.)
        for (const me of backToFront()) { who = me; cut(me.behind, () => (import.meta.companionsEmbed ? drawCompanion : drawWhole)(me, now), !import.meta.companionsEmbed && me.around ? null : drawnIn(me)); }
        who = null;
        weather.draw('drawFeet', now);
        drawStageFront(now);
        stage = false;
        fx.draw(now);
        weather.draw('drawFront', now);
        return true;
      } catch (e) {
        if (e === weatherSlot.WEATHER_GONE || ownFiles.fault(who, e)) return false;   // (a picture somebody drew for it: that one is off now)
        if (!who && stage && drawing) { props.delete(drawing); who = drawing.owner; }
        if (cast.includes(who)) fail(who, e);
        else { (clock?.onError ?? report)(e); if (!stage) fx.clear(); }     // (nobody's: an effect, or a thing of someone who left)
        return false;
      }
    }

    // Now and then the companions play together: a party or file basketball. They're decided on one
    // clock for the whole screen, not by a chance for each companion that could start one, so more
    // hosts on screen don't make more parties: one about every 6 to 10 minutes at normal activity,
    // a little rarer than the things each companion does on its own, and rarer the calmer the
    // screen's level (and a host's gatherings option: gatherings() in activity.js). The time only
    // counts while someone awake on screen could play, and once it's due the game starts as soon as
    // players are free. Who throws parties and joins them comes from each companion's switches, who
    // throws and catches files from what it is (catalog.js).
    const PLAY_FIRST = [3, 6], PLAY_EVERY = [6, 10];             // minutes, at normal activity
    // The two take turns, a party first, so there are never more games than parties: nearly everybody can
    // throw, and going by who is free just then a host who is busy would lose every turn. So a party's turn
    // waits for a host who is asleep or at home, and is over once there was one, or once the host found no place for it
    // (on a small screen, or a floor over content, there never is one). Cut short before the music (the host was picked up)
    // it has one more try, whatever comes of that. With nobody on screen who throws parties their turns pass (one who rides
    // along out of sight is nobody, and so is one that has no place on the page or the screen), so a game comes only every other time; with
    // nobody to catch, all turns are the parties'.
    // While a host still has to bring the code for both (together.js) whatever is due stays due, and begins with those who
    // are free once it's here. For one alone it isn't brought, and the time doesn't count.
    const hosts = me => can(me, 'party.host');
    const throws = me => !me.babies.length && can(me, 'basketball.throw');
    const catches = me => !me.babies.length && can(me, 'basketball.catch');
    function gamesPossible() {
      let thrower, catcher;
      for (const me of cast) if (playsAlong(me)) {
        if (hosts(me) || (catcher && throws(me)) || (thrower && catches(me))) return true;
        thrower ||= throws(me);
        catcher ||= catches(me);
      }
      return false;
    }
    // Busy players can keep a game due. Only free ones need a decision.
    function gameChoice(me, id, ready, other) {
      const others = other && [other];
      if (!joins(me) || other && !joins(other)) return;
      const yes = admit(me, { id, turn: true }, others, null);
      if (yes) ready.push(yes);
    }
    const staysAway = me => me.riding || isAway(me) || (me.alpha < 0.5 && !me.atHome && !me.moving);   // (halfway through a wormhole it is back at once)
    const hadTurn = kind => Object.assign(clocks, { played: kind, tried: false });
    const whoseTurn = (host, ball) => (ball && (clocks.played === 'party' || (!clocks.played && !host)) ? 'ball' : 'party');
    const direct = modeEvents?.direct({
      ...(!import.meta.companionsEmbed && options.snowByMode && loadWeather && { weather, restoreHit: strikes.putBack }),
      state, together, fights, own, joins, free, join, joinsParty, joinParty, staysAway, runs, visiting, under, emit,
      run, startParty, startDuel, turnEvil, runPair, hunting, inGroup, shown: showMe.of, store, checkLive,
    }) ?? director;
    function director(now) {
      const dt = Math.min(1000, now - (clocks.last ?? now));
      clocks.last = now;
      const P = partyOn();
      // Usually the next hunt ends a spell with a shake of the head. It may never
      // get a turn (in the hand, at Still, behind a window, or while others play).
      for (const me of cast) if (me.evil) {
        const shown = showMe.of(me);
        const blocked = P || chatOpen || duelOn() || !free(me) || (!own(me) && !shown);
        if ((!shown && (!alive || keepsStill(me))) || (now > me.evil.until && blocked && runs.get(me).hunt !== me.gen)) me.evil = null;
      }
      if (P) { hadTurn('party'); for (const me of cast) if (me !== P.host && free(me) && joinsParty(me)) joinParty(me, P); return; }
      if (fightDirector(now, dt)) return;                      // a duel, or an evil one about: no games meanwhile
      if (!alive || chatOpen || !gamesPossible()) return;
      if (!together.code && cast.filter(own).length < 2) return;
      clocks.play += dt;
      if (clocks.play < clocks.playDue * directorPace().wait) return;
      const games = [], parties = [];
      let host = false, ball = false;
      for (const me of cast) if (own(me) && hosts(me)) {
        gameChoice(me, 'party.host', parties);
        if (!staysAway(me)) host = true;
      }
      const players = cast.filter(playsAlong), catchers = players.filter(catches);
      for (const a of players.filter(throws)) for (const b of catchers) if (a !== b) {
        gameChoice(a, 'basketball.throw', games, b);
        ball = true;
      }
      const turn = whoseTurn(host, ball), passes = turn === 'party' && !host;
      const ready = turn === 'party' ? parties : games;
      if (!passes && !(ready.length && together.ready())) return;   // due: it starts once players are free (and the code is here)
      // Draw the next interval in its usual place, spend it only on a start
      // (or a scheduled pass on a screen without a host).
      const playDue = minutes(PLAY_EVERY);
      if (!passes) {
        const chosen = pick(ready);
        if (turn === 'party') {
          if (!startParty(chosen.members[0], () => hadTurn('party'), chosen)) return;
        } else if (!runPair(...chosen.members, chosen, together.code.basketball)) return;
      }
      Object.assign(clocks, { play: 0, playDue });
      if (passes || turn === 'ball' || clocks.tried) hadTurn(turn); else clocks.tried = true;
    }

    // Fights now and then: a duel about once in 30 to 60 minutes while two that fight are on screen,
    // an evil spell at most about once in two hours, both rarer the calmer the activity level
    // (activity.js). The time only counts while there's someone to fight. Never during the chat or a
    // party, and switched off ("Alive") an evil one is itself again at once. Everyone free on screen
    // watches a duel, and keeps an eye on an evil one, backing off when it comes close.
    const FIGHT_EVERY = [30, 60], EVIL_EVERY = [110, 150];       // minutes, at normal activity
    const minutes = ([lo, hi]) => rand(lo, hi) * 60000;
    const paired = (some, all = some) => some.filter(me => all.some(o => mayBegin(me, o)));     // those with somebody there to begin a fight with
    const clocks = modeEvents?.timers ?? { fight: 0, evil: 0, fightDue: minutes(FIGHT_EVERY), evilDue: minutes(EVIL_EVERY),
      play: 0, playDue: minutes(PLAY_FIRST), played: null, tried: false, last: null };   // (played: what there was last, 'party' or 'ball'; tried: a party since then came to nothing)
    function fightDirector(now, dt) {
      const evil = cast.filter(me => me.evil);
      if (!alive && !evil.length) return false;
      const D = duelOn();
      if (D) { if (alive) for (const me of cast) if (joins(me) && !D.fighters.includes(me)) join(me, 'watch', D.fighters, g => fights.code.watch(g, D)); return true; }
      if (duelPair?.every(isCurrent)) return true;
      if (chatOpen) return evil.length > 0;
      for (const E of evil) {
        if (free(E) && (own(E) || showMe.of(E))) {
          if (run(E, event(E, 'hunt'), g => fights.code.hunt(g, {
            victims: cast.filter(o => o !== E && joins(o, E) && why(E, 'hunt', [o])), ...hunting,
          }))) runs.get(E).hunt = E.gen;
        }
        if (!alive) continue;
        for (const me of cast) {
          if (me === E || me === E.evil?.target || !joins(me) || now < (me.waryAt || 0)) continue;
          if (Math.abs(me.x - E.x) < 30 * env.S && Math.abs(me.y - E.y) < 12 * env.S) {
            if (run(me, { id: 'keepAway', by: E }, g => fights.code.keepAway(g, E))) me.waryAt = now + 5000;
          }
        }
      }
      if (!alive) return true;
      const fighters = cast.filter(me => can(me, 'fight.duel') && !me.babies.length && playsAlong(me));
      if (paired(fighters).length) clocks.fight += dt;
      if (paired(cast).some(me => can(me, 'fight.evil') && playsAlong(me))) clocks.evil += dt;
      const level = activity().fights;
      if (clocks.fight >= clocks.fightDue * level) {
        const ready = paired(fighters.filter(me => joins(me) && why(me, 'fight.duel', undefined, null)));
        if (ready.length && fights.ready()) {
          const A = pick(ready), fightDue = minutes(FIGHT_EVERY);
          if (startDuel(A, pick(ready.filter(o => mayBegin(A, o))))) {
            Object.assign(clocks, { fight: 0, fightDue });
            return true;
          }
        }
      }
      if (clocks.evil >= clocks.evilDue * level && !evil.length) {
        const ready = paired(cast.filter(me => joins(me) && can(me, 'fight.evil')), cast)
          .map(me => admit(me, event(me, 'fight.evil'), [], null)).filter(Boolean);
        if (ready.length && fights.ready()) {
          const evilDue = minutes(EVIL_EVERY);
          const chosen = pick(ready);
          if (turnEvil(chosen.members[0], false, chosen)) {
            Object.assign(clocks, { evil: 0, evilDue });
            return true;
          }
        }
      }
      return evil.length > 0;
    }


    // Who takes a click at a point: the front one of which something can be seen there (clickable.js), and no window over it.
    // A pointer can move into a play between frames. Give the host and press() the same answer.
    const clickableNow = me => {
      if (!me.hit?.parts.length || me.alpha < 0.5 || me.atHome) return false;
      const p = me.playingPointer && pointerAt();
      return !p?.hover || !insideBoxes(clickBoxes(me.hit), p);
    };
    const hit = pt => backToFront().reverse().find(me => clickableNow(me) && takesClick(me.hit, pt.x, pt.y) && !coveredAt(me, pt.x, pt.y)) ?? null;

    // pressedAt: when the press began that this click ends. What answers it may have come up meanwhile.
    function activate(me, pressedAt = clockNow()) {
      if (answers(me)?.(pressedAt)) return;
      emit('click', { id: me.design.id });
      if (me.sleeping) { request([me]); me.wakeRequest = true; }
      else command([me], () => run(me, wish('click'), g => acts.clicked(g)));
    }

    // Picks one up: a press on it, or the host's hold (`dragging` from the start). It's a drag once the pointer has moved
    // a little, else a click.
    function pickUp(me, pointerId, { x, y }, dragging = false) {
      const pressedAt = clockNow(), ptr = { x, y, down: true }, drag = () => {
        me.held = true;                                        // follow must leave it alone even before dragged starts
        if (!import.meta.companionsEmbed && guests.has(me)) guests.set(me, 'stays');
        command([me], () => run(me, wish('pickUp'), g => acts.dragged(g, ptr, land), { snap: false }));
      };
      const move = p => {
        Object.assign(ptr, { x: p.x, y: p.y });
        if (!dragging && Math.hypot(p.x - x, p.y - y) > 5) { dragging = true; drag(); }
      };
      gesture.begin(pointerId, me, { move,
        up(p) {
          move(p);                                   // (a host can say the release before the last moves were heard)
          ptr.down = false;
          if (dragging) return;
          activate(me, pressedAt);
        },
        cancel() { ptr.down = false; },
      }, { x, y });
      if (dragging) drag();
    }
    // Who takes a press, asked in the reverse of the order they're drawn in: the things in front, the companions, the
    // other things. Answers with the companion's id or { thing: id }: only a companion can go to another screen. With `over`
    // the press is used up and nothing is in the hand (things.js).
    function press(pointerId, pt, button = 0) {
      if (gesture.busy() || acts.hooks.weather?.onGlass?.()) return false;
      const inFront = things.press(pointerId, pt, true, button);
      if (inFront) return inFront;
      const me = hit(pt);
      if (me) {
        if (button !== 0) return false;
        pickUp(me, pointerId, pt);
        return me.design.id;
      }
      return things.press(pointerId, pt, false, button) ?? false;
    }
    function inputEvent(e) {
      if (destroyed || !started) return false;
      const now = clockNow();
      const did = pointerInput(e, now);                        // where the pointer is and what the person does with it (pointer.js)
      gaveWay = false;
      const took = answer(e, now, did);
      modeEvents?.pointerInput(now);
      work.heard(e, now, took, gaveWay);
      return took;
    }
    function answer(e, now, did) {
      if (e.type === 'idle') { lastInput = now - e.ms; return; }
      if (e.type === 'out') { things.pointerAt(null); return; }   // it left this screen: no input
      naps?.signal(e.type, now, did, travelled);
      if (e.type === 'key') for (const me of cast) if (me.sleeping && !me.napState) me.wakeRequest = true;
      const pt = { x: e.x, y: e.y };
      // (A move without a button down, and something is still in that pointer's hand: its release never got here.)
      if (e.type === 'move') { things.pointerAt(pt); if (e.pressed === false) gesture.finish(e.pointerId, 'cancel'); else gesture.move(e.pointerId, pt); }
      if (did) lastInput = now;
      if (e.wheel) things.wheel(pt, hit);
      if (e.type === 'down') return press(e.pointerId, pt, e.button);
      if (e.type === 'up' || e.type === 'cancel') gesture.finish(e.pointerId, e.type, pt);
    }
    // Let go: the host places it, or it goes to what is nearest to its feet (fallDown).
    // It stays there for a while, whoever else is there (engine/apart.js). Where text and controls are kept free and it covers some
    // there, it goes on at once to the place nearest to where it was let go.
    async function land(g) {
      const at = { x: g.me.x, y: g.me.y };
      if (!place(g.me, 'dropped')) await fallDown(g, { dropped: true, byHand: true });
      stays(g.me);
      if (!import.meta.companionsEmbed && keepsFree()) await acts.moveOn(g, false, at);
    }
    // Where they take clicks: of each the box around it all, and in it the parts that do (what hit() takes; of
    // a turned one a little more), without those under a window it is behind. Things (things.js) come after them, `exact`; while paused they have none.
    function hitRegions() {
      const companions = cast.filter(clickableNow).flatMap(me => {
        const parts = boxesLeft(me, clickBoxes(me.hit));
        if (!parts.length) return [];
        const x = Math.min(...parts.map(q => q.x)), y = Math.min(...parts.map(q => q.y));
        return { id: me.design.id, x, y, width: Math.max(...parts.map(q => q.x + q.width)) - x, height: Math.max(...parts.map(q => q.y + q.height)) - y, parts };
      });
      return [...companions, ...things.regions()];
    }
    // One that isn't here yet comes on screen once it has loaded (a promise), unless it was taken off
    // again meanwhile: the latest call for a companion wins.
    const wanted = new Map();
    function setOnScreen(id, on, quiet = false) {
      checkLive();
      if (on && barred(id)) { emit('change', failedChange(id, failures.get(id).text)); return; }   // stays off, and says why again
      wanted.set(id, !!on);
      if (!on) asked = asked.filter(o => o !== id);
      if (!on) {
        const saved = kept.has(id);
        dropKept(id);
        if (!all[id] && (saved || known.has(id))) return;    // (not here to take off, or not yet: what comes stays off)
      }
      if (on && known.has(id) && !withMoves.has(id)) {
        return ready([id]).then(() => { if (!destroyed && wanted.get(id) === true) updateOnScreen(companion(id), true); });
      }
      return updateOnScreen(companion(id), on, { quiet });
    }
    // Where a newcomer appears: on the floor, or with `startOn: 'surfaces'` on one of the world's
    // surfaces, chosen like any trip (where it fits and showMe, away from the others; not leaning),
    // and on the floor only when there is none.
    // While they first arrive, one without an opening spot of its own leaves the others' opening spots free.
    const onSurface = l => l !== FLOOR && !l.wallSide;
    const reservedFor = me => new Set(Object.entries((initializing && options.initialSpots) || {})
      .filter(([id]) => id !== me.design.id).flatMap(([, spot]) => [].concat(spot?.surfaceId)));
    const newcomerSpot = me => {
      const reserved = reservedFor(me);
      return (options.startOn === 'surfaces' && acts.chooseSpot(me, { lean: false, filter: l => onSurface(l) && !reserved.has(l.id) }))
        || acts.chooseSpot(me, { only: 'floor' });
    };
    // A newcomer's opening spot from options.initialSpots: its surface, or the first of several that the
    // world has now (and, with checkInitialSpots, that is wide enough, leaves room for it, showMe and is
    // nobody else's), first one with room for all of it beside the others, else one where it isn't too close to them
    // (engine/apart.js). Null: it starts as any newcomer.
    function openingFor(me, initial) {
      const ledges = discoverLedges(), ids = [].concat(initial.surfaceId), besides = freeBeside(me);
      for (const roomy of options.checkInitialSpots ? [true, false] : [false]) for (const id of ids) {
        const ledge = ledges.find(l => l.id === id), g = ledge?.geom();
        if (!g) continue;
        const opening = { ledge, dx: (g.x2 - g.x1) * clamp(initial.at ?? 0.5, 0, 1), rest: initial.rest ?? 'stand' };
        if (!options.checkInitialSpots) return opening;
        const s = spotScale(me, opening), half = marginOn(me, g, s);
        const taken = cast.some(o => o !== me && [o.anchor, o.dest].some(a => a && baseOf(a).id === ledge.id));
        if (g.x2 - g.x1 < 2 * half || !fits(me, ledge) || taken) continue;
        opening.dx = clamp(g.x1 + opening.dx, ...restOnScreen(me, s, g.x1 + half, g.x2 - half, half)) - g.x1;
        const at = g.x1 + opening.dx;
        const free = besides(at, at, g.y, s, roomy ? bodyAt(me, 0, g.y, s) : null).length > 0;
        if (free && visibleOn(ledge, at, g.y, s)) return opening;
      }
      return null;
    }
    const members = () => cast.filter(c => !visitors.has(c)).map(c => c.design.id);
    // The saved list of who is on screen: the members, and in their places those that are off without
    // anyone having taken them off (kept): the ones that failed, a companion nobody here knows (it may
    // be back at the next start) and one that hasn't loaded. They leave the list when a person takes
    // them off, never by a save.
    // The host puts these on screen with their files. Keep their order and opening spots.
    const waitingForFiles = new Set(options.waiting), kept = new Set();
    let savedList = [];
    // Newcomers stand in the order they were asked for together (at the start, setOptions), whichever of
    // them had loaded first; one put on by itself comes last.
    let asked = [];
    function placeIn(list, one, idOf = id => id) {
      const at = asked.indexOf(idOf(one)), next = at < 0 ? -1 : list.findIndex(o => asked.indexOf(idOf(o)) > at);
      list.splice(next < 0 ? list.length : next, 0, one);
    }
    function listToSave() {
      const here = members(), list = savedList.filter(id => kept.has(id) || here.includes(id));
      for (const id of here) if (!list.includes(id)) placeIn(list, id);
      return list;
    }
    // A browser host can share these records with other tabs. Tell it which member
    // changed, or what the person edited, before writing the record.
    const merged = (key, next, before) => storage?.mergeChoices?.(key, next, before) ?? next;
    function saveOnScreen(id) { savedList = listToSave(); store.set('onScreen', JSON.stringify(merged('onScreen', savedList, id))); }
    // The text of a record after a change. toSave (settingsToSave, eventsToSave) lays what another version of the app wrote beside
    // the choices. Beside those from before, too: a host that merges sees no edit in it.
    const recordFor = (key, chosen, before, toSave, change) =>
      recordText(store.get(key), chosen, saved => merged(key, toSave(chosen, saved, change), toSave(before, saved)));
    function keepSaved(me) {
      const id = me.design.id;
      if (visitors.has(me)) return;
      if (!savedList.includes(id)) savedList = listToSave();
      kept.add(id);
    }
    const dropKept = id => { if (kept.delete(id)) saveOnScreen(id); };
    const storedList = () => {                                 // as the host's storage has it; null: none
      try {
        const list = JSON.parse(store.get('onScreen', 'null'));
        return Array.isArray(list) ? [...new Set(list.filter(id => typeof id === 'string'))] : null;
      } catch { return null; }
    };
    // Out of the saved list, and nothing else in it changes: it can hold more than is on screen or kept,
    // when the host chose who starts (options.companions).
    function unsave(id) {
      kept.delete(id);
      waitingForFiles.delete(id);                              // brought back, it comes like any other, and is saved
      savedList = savedList.filter(o => o !== id);
      const stored = storedList();
      if (stored?.includes(id)) store.set('onScreen', JSON.stringify(stored.filter(o => o !== id)));
    }
    // On or off screen. A visit (a Show me's, showme.js) is on screen without being a member, and
    // reported as `visit` changes; put on screen meanwhile, the visitor stays as a member.
    // One that failed too often, or was removed, doesn't come on; one that can't be put there has failed.
    function updateOnScreen(me, on, how) {
      if (on && (barred(me.design.id) || all[me.design.id] !== me)) return;
      try { changeOnScreen(me, on, how); } catch (e) { if (!on || !cast.includes(me)) throw e; fail(me, e); }
    }
    // failed: taken off by the guard, which reports it itself. swap: a new design taking an old one's
    // place (replaceDesign), so who is on screen doesn't change. removed: for good (removeDesign), which
    // takes it out of the saved list itself.
    function changeOnScreen(me, on, { quiet = false, visit = false, failed = false, swap = false, removed = false } = {}) {
      if (on && !visit && visitors.has(me)) {
        const waits = visiting(me);
        visitors.delete(me); kept.delete(me.design.id);
        if (!import.meta.companionsEmbed) guests.delete(me);
        if (!initializing) saveOnScreen(me.design.id);
        emit('change', { type: 'onScreen', id: me.design.id, on: true });
        // From waiting (or walking off: it's back on the floor at once) to a life of its own.
        if (waits && !showMe.of(me) && !me.held) run(me, 'settle');
        return;
      }
      if (on === cast.includes(me)) return;
      const openingNow = on && waitingForFiles.delete(me.design.id);
      if (on) leavesAll(me);
      if (on && visit) visitors.add(me);
      if (on && !withMoves.has(me.design.id)) throw new Error(`${me.design.id} can't go on screen before its moves have loaded.`);
      if (!on) {
        cast.splice(cast.indexOf(me), 1);                      // first: whatever is wrong with it, it's off
        trips?.off(me);
        if (!import.meta.companionsEmbed) me.around?.end();
        me.placedIn = me.gen; me.inLeap = null;                // (when it comes back it has a new place: putSince in core.js)
        if (!visit) request([me]);                            // a visitor leaving on its own can come for the next Show me
        const puff = !quiet && !unseen(me) && !isAway(me);
        endGroup(me);
        startRun(me);                                          // stops whatever it was doing
        gesture.take(me); shake.clear(me);
        strikes.putBack(me);
        try {
          me.depart?.();
          clearAction(me); me.babies.length = 0;
          me.s = scaleOf(me);
          me.evil = null;
          if (puff) fx.puff(me.x, me.y - 4 * me.s, me.s);
        } catch (e) { if (!failed) report(e); }              // (the error it goes for has been reported)
        me.running?.then(() => { if (!cast.includes(me)) { clearAction(me); me.s = scaleOf(me); } }).catch(() => {});   // what its last run still put out as it ended (it's gone: an error in that harms nobody, and what made it go has been reported)
      } else if (quiet) {
        cast.push(me); me.atHome = false;                      // the host command places it
      } else {
        placeIn(cast, me, c => c.design.id);
        const initial = initializing || openingNow ? options.initialSpots?.[me.design.id] : null;
        const opening = initial ? openingFor(me, initial) : null;
        me.anchor = null; me.atHome = false;
        const before = me.gen;
        if (!opening && place(me, 'new')) {
          snapShape(me);
          if (me.gen === before) {
            if (initializing) me.openingPlaced = true;
            else run(me, 'settle');
          }
        } else {
          let spot = opening || newcomerSpot(me);
          // (Where text and controls are kept free: any place there is, and out of sight until there is one. A visitor comes all the same.)
          if (!import.meta.companionsEmbed && !spot && keepsFree()) {
            spot = acts.anyPlace(me);
            if (!spot && !visit) { Object.assign(me, { x: rand(0, env.W), y: FLOOR.geom().y }); goesAway(me); }
          }
          if (!me.atHome) {
            arrive(me, spot || { ledge: FLOOR, dx: rand(20 * env.S, castleLeft() - 20 * env.S), rest: 'stand' }); snapShape(me);
            if (opening && options.checkInitialSpots) me.openingPlaced = true;
            if (!opening) fx.puff(me.x, me.y - 4 * me.s, me.s);
          }
          if (started || !initializing) run(me, 'arrive', async g => { if (!me.atHome) await acts.happyHop(g, 1); });
        }
      }
      if (swap) return;
      if (visitors.has(me)) {
        if (!on) visitors.delete(me);
        if (!on && !import.meta.companionsEmbed) guests.delete(me);
        emit('change', { type: 'visit', id: me.design.id, on });
        return;
      }
      if (failed) return;
      kept.delete(me.design.id);
      if (!initializing && !openingNow && !removed) saveOnScreen(me.design.id);
      emit('change', { type: 'onScreen', id: me.design.id, on });
    }

    // ---------- designs that come and go ----------
    // Companions a person makes while the runtime runs. The host checks a design before it gets here;
    // the runtime keeps a copy of its own, so a later change to the host's object (or to one it gave
    // before) shows only once it's handed in again: what the engine works out about a design is kept
    // by its object. For one companion the latest call wins: a replacement still loading its moves when
    // the next one comes, or anything still loading when it's removed, resolves to false and changes nothing.
    const changing = new Map();                                // id -> its add or replacement that is loading
    async function bring(id, given, put) {
      const design = { ...structuredClone(given), id }, turn = {};
      changing.set(id, turn);
      try {
        await Promise.all([importMoves([design]), paintFor([id])]);
        await loadWanted();
        checkLive();
        if (changing.get(id) !== turn) return false;
        put(design);
        return true;
      } finally { if (changing.get(id) === turn) changing.delete(id); }
    }
    const isDesign = d => !!d && typeof d === 'object' && !Array.isArray(d);
    // A companion nobody had until now, its moves loaded before anyone hears of it. Not on screen yet.
    async function addDesign(given) {
      checkLive();
      const id = given?.id;
      if (!isDesign(given) || typeof id !== 'string' || !id) throw new Error('A design needs an id.');
      if (known.has(id) || changing.has(id) || id in all) throw new Error(`There is a companion called ${id} already.`);
      return bring(id, given, design => {
        add(id, design);
        listed.push(listing(design)); known.add(id); withMoves.add(id); missed.delete(id);
        emit('change', { type: 'designs', id, how: 'added' });
        ownFiles.tell(id);
      });
    }
    // (What only the apps ask for begins with a return for the website's script, so the rest of it is left out there: web/build.mjs.)
    // Another design for a companion: off the screen, swapped, and back on in its place, with its saved
    // look and switches as far as the new design has them. All of it at once, when the new one is
    // ready; if it can't be loaded, everything stays as it was.
    async function replaceDesign(id, given) {
      if (import.meta.companionsEmbed) return;
      checkLive();
      if (!known.has(id)) throw new Error('Unknown companion: ' + id);
      if (!isDesign(given)) throw new Error(`No design to replace ${id} with.`);
      return bring(id, given, design => {
        const old = all[id];
        let broken = null;
        add(id, design);                                       // throws before it changes anything
        Object.assign(listed.find(c => c.id === id), listing(design)); withMoves.add(id); missed.delete(id);
        failures.delete(id);
        if (old) try { takePlace(all[id], old); } catch (e) { broken = e; }
        emit('change', { type: 'designs', id, how: 'replaced' });
        ownFiles.tell(id);
        if (broken) fail(all[id], broken);
      });
    }
    // Takes a companion away for good: off the screen, out of whatever it did with others, and nothing
    // of it kept but its saved settings (the host's storage) and what somebody made for it (setOwn), so
    // bringing it back finds its look.
    function removeDesign(id) {
      checkLive();
      const me = all[id], heardOf = known.has(id);
      if (!heardOf && !changing.has(id) && !kept.has(id)) throw new Error('Unknown companion: ' + id);
      unsave(id);
      asked = asked.filter(o => o !== id);
      if (me) { updateOnScreen(me, false, { removed: true }); setBusy(me, false); }
      delete all[id]; unlist(id);
      for (const byId of [withMoves, looks, wanted, failures, changing, missed, passing]) byId.delete(id);
      ownFiles.forget(id);
      for (const kind of ['moves:', 'design:']) pending.delete(kind + id);
      forgetDesign(id);
      if (heardOf) emit('change', { type: 'designs', id, how: 'removed' });   // (else it was still loading, or only in the saved list)
    }
    // The skins and the animations somebody made for one of these companions, all of them, as cleanOwnSkin and cleanAnimation
    // (engine/own-file.js) give them, skins in the order they are listed in; in the place of the set before. A kind that is left
    // out stays as it was. What the companion does goes on, in the new look. For one that isn't here the set waits until it
    // comes, whenever that is. (One somebody made has both in its own design.)
    function setOwn(id, own) {
      checkLive();
      return ownFiles.set(id, own);
    }
    function setBlocks(blocks) {
      checkLive();
      return ownFiles.blocks(blocks);
    }
    function setColors(colors) {
      checkLive();
      return ownFiles.colors(colors);
    }
    // The hats somebody made, all of them, for everybody: hatOf's (engine/own-file.js), each with `for`; in the place of those before. Whoever has
    // chosen one of them wears it from here on as it is now, and does without one that isn't there any more or can't be worn by it. placeOf:
    // engine/hat-place.js's, from whoever has hats to give, so that a script without any doesn't bring it.
    function setHats(hats, placeOf) {
      checkLive();
      if (!import.meta.companionsEmbed) {
        bringHats(hats, placeOf);
        for (const me of Object.values(all)) dress(me);
        emit('change', { type: 'hats' });
      }
    }
    // Other skins for one whose design has them in it (somebody made it), all of them, by their ids. What it does goes on, in
    // the new look. Answers whether that was done: not for one that isn't here, that has failed, or whose design is just being
    // changed. Those need a whole design (replaceDesign).
    function setSkins(id, skins) {
      checkLive();
      return !!all[id] && !failures.has(id) && !changing.has(id) && ownFiles.setIn(id, structuredClone(skins));
    }
    // The new companion where the old one was: resting where that rested, else on what is under it
    // (up in the air it falls). A visit (a Show me's) ends instead.
    function takePlace(me, old) {
      if (import.meta.companionsEmbed) return;
      const at = cast.indexOf(old), member = at >= 0 && !visitors.has(old);
      if (busy.has(old)) { setBusy(old, false); setBusy(me, true); }
      old.around?.end();
      letGo(old);                                              // hanging by its feet: upright where its body is
      const { moving, inLeap } = old;                          // (they go with its action)
      updateOnScreen(old, false, { quiet: true, swap: member });
      if (!member) return;
      updateOnScreen(me, true, { quiet: true, swap: true });
      cast.splice(at, 0, cast.pop());
      Object.assign(me, { x: old.x, y: old.y, atHome: old.atHome, alpha: old.atHome ? 0 : 1, put: old.put, inLeap: inLeap?.out ? inLeap : null });
      if (isAway(old)) goesAway(me);
      const a = old.anchor, rests = a && !moving && a.ledge === baseOf(a) && a.rest !== 'lean' && a.ledge.kind !== 'top'
        && (a.ledge.kind !== 'air' || airborne(me.design)) && fits(me, a.ledge) && spotPoint(me, a);
      const below = under(me, { ok: fits });
      if (rests) arrive(me, { ledge: a.ledge, dx: a.dx, rest: ['sit', 'air'].includes(a.rest) ? a.rest : 'stand' });   // (not on its chair)
      else if (!me.atHome && !me.inLeap && below.g.y - me.y < 2 * env.S) arrive(me, { ledge: below.ledge, dx: me.x - below.g.x1, rest: 'stand' });
      if (me.anchor || me.atHome) run(me, 'settle'); else run(me, 'fall', g => fallDown(g), { snap: false });
    }

    function resize() {
      applySize(); refreshWorld();
      for (const me of Object.values(all)) { me.resized = me.gen; keepsSize(me); }
    }
    // Many moves put the size back on that they began with, frame by frame or as they end. After it was changed it keeps the new one, until
    // it is at rest again or does something else.
    function restoreSize(me) { me.s = me.anchor ? spotScale(me, me.anchor) : scaleOf(me); }
    function keepsSize(me) {
      if (me.resized !== me.gen) return;
      restoreSize(me);
      if (me.idle && !me.moving && !me.sleeping && me.atIt !== me.gen) me.resized = null;
    }
    function resizeCanvas() {
      const view = viewport(), dpr = view.dpr ?? globalThis.devicePixelRatio ?? 1;
      env.W = view.width; env.H = view.height; env.dpr = view.dpr ?? null;
      if (dpr !== density) { density = dpr; if (!Number.isInteger(size)) resize(); }
      // The stage may have fewer pixels than the screen. Keep the person's size and client coordinates.
      const pixels = view.renderDpr ?? dpr, width = Math.round(env.W * pixels), height = Math.round(env.H * pixels);
      canvas.style.width = env.W + 'px'; canvas.style.height = env.H + 'px';
      if (canvas.width !== width || canvas.height !== height) {
        if (width > canvas.width && height < canvas.height) canvas.height = height;
        canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
      }
      env.ctx.setTransform(pixels, 0, 0, pixels, 0, 0);
      env.ctx.imageSmoothingEnabled = false;
    }
    // What would be saved for it now, after this change of what it had before.
    function companionText(id, change, before) {
      const me = companion(id), chosen = settingsOf(me);
      return recordFor('companion.' + me.design.id, chosen, before ?? chosen, (its, saved, change) => settingsToSave(me.design, its, saved, change), change);
    }
    const savedSwitches = me => newSwitches(me, readRecord(store.get('companion.' + me.design.id))?.does);
    function setCompanion(id, change) {
      const me = companion(id), settings = changedSettings(settingsOf(me), change);
      // An ability can arrive before ready() finishes. The menu hasn't seen its switches yet.
      if (!withMoves.has(me.design.id)) settings.does = { ...savedSwitches(me), ...settings.does };
      putSettings(me, settings, change);
    }
    function readCompanion(id, text) {
      putSettings(companion(id), storedSettings(id, ownFiles.base(id), text));
    }
    function putSettings(me, settings, change) {
      checkLive();
      const id = me.design.id, old = settingsOf(me), wasStill = keepsStill(me), now = passing.get(id);
      paint.apply(me, settings);
      if (me.size !== old.size) me.resized = me.gen;
      // (What is chosen counts at once: what a page wanted there is over, and stays so for the rest. For what has no switch nobody
      // chose anything, whatever was saved for it once: there the page's wish stays.)
      if (now) {
        const { activity: level, does } = settingsOf(me);
        // (With a mode the levels count for nothing, and a companion's own mode ends that wish: chosen-modes.js.)
        if (level !== old.activity && (import.meta.companionsEmbed || !chosenModes)) delete now.activity;
        for (const action of Object.keys(now.does)) if (hasSwitch(action) && does[action] !== old.does[action]) delete now.does[action];
      }
      behavior(me, now);
      if (change) store.set('companion.' + id, companionText(id, change, old));
      goesBy(me, wasStill);
      emit('change', { type: 'companion', id });
    }
    // It goes by other settings than before.
    function goesBy(me, wasStill) {
      ownFiles.chosen(me.design.id);
      settleActivity(me, wasStill);
    }
    // It goes by what counts for it now, whatever that was before.
    function goesAgain(me) {
      const wasStill = keepsStill(me);
      behavior(me);
      settleActivity(me, wasStill);
    }
    function settleActivity(me, wasStill) {
      // Still (activity.js) applies at once: it stops where it is (an evil spell ends with it); back
      // from Still, its own life starts again once it rests. A Show me playing on it goes on.
      if (keepsStill(me) === wasStill || !cast.includes(me)) return;
      if (!wasStill && (!showMe.of(me) || me.held)) me.evil = null;
      if (!showMe.of(me) && (wasStill ? me.idle : !me.held)) run(me, 'settle');
    }
    // For now it goes by this level and these switches, whatever was chosen for it; null: by what was chosen again. Nothing
    // of it is saved, or among its settings. One that isn't here yet has it from the start.
    function forNow(id, wants) {
      checkLive();
      if (!known.has(id)) throw new Error('Unknown companion: ' + id);
      const level = wants?.activity, now = { does: Object.fromEntries(Object.entries(wants?.does ?? {}).filter(([, on]) => typeof on === 'boolean')) };
      if (level === null || choice(OWN_LEVELS, level)) now.activity = level;
      if (wants) passing.set(id, now); else passing.delete(id);
      const me = all[id];
      if (!me) return;
      const wasStill = keepsStill(me);
      behavior(me);
      goesBy(me, wasStill);
    }
    // What was chosen; `worn` only when it wears something else, because a skin somebody made isn't here.
    function getCompanion(id) {
      const me = companion(id), { skin, chute } = wornOf(me), other = skin !== me.chosen.skin || chute !== me.chosen.chute;
      return { ...settingsOf(me), ...(other && { worn: { skin, chute } }) };
    }
    const screenActivity = value => choice(ACTIVITY, value, 'normal');
    const storedEvents = text => cleanEvents(readRecord(text));
    function readEvents(text) {
      checkLive();
      forAll.events = storedEvents(text);
      emit('change', { type: 'options' });
    }
    function setOptions(next) {
      checkLive();
      if (Object.hasOwn(next, 'size')) {
        size = screenSize(next.size); resize();
      }
      const wasDefaultStill = defaultsToStill();
      if (typeof next.reducedMotion === 'boolean') reducedMotion = next.reducedMotion;
      if (Object.hasOwn(next, 'activity')) {
        pace.activity = screenActivity(next.activity);
        store.set('activity', next.activity === null ? '' : pace.activity);   // (null: nobody has chosen any more)
        activityChosen = !!choice(ACTIVITY, store.get('activity'));   // (as at the next start: a host that hears of a level it doesn't know keeps that one)
      }
      if (choice(GATHERINGS, next.gatherings)) {
        pace.gatherings = next.gatherings;
        if (!hostsPace) {
          store.set('together', next.gatherings);
          if (!import.meta.companionsEmbed && chosenModes) pace.gatherings = 'normal';
        }
      }
      if (defaultsToStill() !== wasDefaultStill) for (const me of Object.values(all)) goesAgain(me);
      // What is switched for everyone (catalog.js, can). The whole of it, so that one can go back to nobody having switched it.
      if (typeof next.events === 'object' && next.events) {
        const before = forAll.events;
        forAll.events = cleanEvents(next.events);
        store.set('events', recordFor('events', forAll.events, before, eventsToSave, next.events));
      }
      if (typeof next.alive === 'boolean' && alive !== next.alive) {
        alive = next.alive;
        for (const me of cast) if (!keepsGoing(me)) run(me, 'settle');
      }
      if (Array.isArray(next.companions)) {
        const list = next.companions.filter(id => known.has(id));
        asked = list;
        for (const id of known) { wanted.set(id, list.includes(id)); if (!list.includes(id)) dropKept(id); }
        const apply = () => {
          for (const [id, me] of Object.entries(all)) if (wanted.get(id) !== true && !visitors.has(me)) updateOnScreen(me, false);
          for (const id of list) if (wanted.get(id) === true && withMoves.has(id)) updateOnScreen(all[id], true);
        };
        const missing = list.filter(id => !withMoves.has(id));
        apply();                                             // those that are here now; the others once they have loaded
        if (missing.length) ready(missing).catch(() => {}).then(() => {
          if (destroyed) return;
          apply();
          for (const id of missing) if (known.has(id) && !withMoves.has(id)) sayFailed(id, report(missed.get(id) ?? new Error('Could not load: ' + id)));
        });
      }
      // The language: saved, and an options change again once its table is in (language.js).
      if (next.language !== undefined) {
        if (isChoice(next.language)) {
          store.set('language', next.language);
          lang.use(next.language).then(changed => { if (changed && !destroyed) emit('change', { type: 'options' }); });
        } else console.warn(`Companions: language "${next.language}" is unknown; ignored.`);
      }
      if (next.weather) weather.set(next.weather);
      modeEvents?.setPointer(next.pointer);
      emit('change', { type: 'options' });
    }
    // The screen's activity level: the host's, else the saved one. The gatherings level, too, but where a host has one it's
    // the host's alone, and what is chosen while it runs isn't saved. (It's saved as `together`: a `gatherings` of an old
    // version was chosen long ago, in a menu that has been gone since, and nobody would know why.) A mode has a pace of its own:
    // with one what is saved there counts for nothing, "never" included, and only a host's holds.
    pace.activity = screenActivity(activitySaved);
    const hostsPace = choice(GATHERINGS, options.gatherings);
    pace.gatherings = hostsPace ?? (!import.meta.companionsEmbed && chosenModes ? 'normal' : choice(GATHERINGS, store.get('together'), 'normal'));
    forAll.events = options.events == null ? storedEvents(store.get('events')) : cleanEvents(options.events);
    resizeCanvas();
    let saved = storedList();
    savedList = saved ?? [];
    // Only companions that are gone: as if nothing was saved. (An empty list stays: everyone was taken off.)
    if (options.companions) saved = options.companions;
    else if (saved?.length && !saved.some(id => known.has(id))) saved = null;
    if (!Array.isArray(saved)) saved = Object.keys(all).slice(0, 1);
    asked = saved;
    for (const id of savedList) if (!known.has(id) || (saved.includes(id) && (!withMoves.has(id) || waitingForFiles.has(id)))) kept.add(id);
    if (waitingForFiles.size) {
      // (Also where nothing was saved yet, or not of them: a save while they wait has them.)
      for (const id of saved) if (waitingForFiles.has(id)) { if (!savedList.includes(id)) placeIn(savedList, id); kept.add(id); }
      saved = saved.filter(id => !waitingForFiles.has(id));
    }
    for (const id of saved) if (withMoves.has(id)) updateOnScreen(all[id], true);
    initializing = false;
    // Saved ones the host didn't bring yet come once they have loaded.
    for (const id of saved) if (known.has(id) && !withMoves.has(id) && !missed.has(id)) setOnScreen(id, true)?.catch?.(e => sayFailed(id, report(e.cause ?? e)));
    // language: the choice ('auto' or a code); languageInUse: the language whose texts are in use
    // ('en' until a table is in, and when it can't be had); systemLanguage: what 'auto' picks here,
    // systemLanguageFrom: whether the 'page' says so or the 'system'.
    // activityChosen: whether somebody chose the level. With reducedMotion and without a choice they keep still.
    const getOptions = () => ({ size, alive, activity: pace.activity, activityChosen, reducedMotion, gatherings: pace.gatherings, events: { ...forAll.events }, companions: members(), weather: weather.options(),
      language: lang.choice, languageInUse: lang.inUse(), systemLanguage: lang.system(), systemLanguageFrom: lang.systemFrom(), ...modeEvents?.pointerOptions() });

    // ---------- moving between runtimes ----------
    // A host with one runtime per screen (the desktop app, one per monitor) moves companions
    // between them: one leaves over an edge here and comes in over an edge there, or is handed
    // over while held. Settings are the host's to carry along (getCompanion / setCompanion).
    // Free to go: nothing keeps it here, whatever way it goes. (A party or a fight is no matter of one that has nowhere to stay here.)
    const freeToGo = me => own(me) && !showMe.of(me) && !busy.has(me) && !me.babies.length && !me.evil
      && (isAway(me) || (free(me) && !partyOn() && !duelOn()));
    // Really at rest: between two steps of a far trip it only looks like that (engine/mode-steps.js).
    const atRest = me => isAway(me) || (!!me.anchor && !me.moving && !me.inLeap && !trips?.onItsWay(me));
    // It goes off screen over `side` ('left', 'right', 'top', 'bottom') its own way and is then
    // off this runtime. Resolves to where it left ({ x, y }), or null when it stays: it is busy
    // (a game, a party, held, asleep), its mode or its way doesn't let it, or something interrupts it on
    // the way. With `quiet` its mode and its way keep nobody: then it goes from where it is, with a puff.
    function leave(id, side, { quiet = false } = {}) {
      if (import.meta.companionsEmbed) return;
      const me = companion(id);
      if (destroyed || !started || !SIDES.has(side) || !freeToGo(me)) return Promise.resolve(null);
      // (One that has nowhere to stay on this screen goes over to the other one out of sight, as it is.)
      const away = isAway(me), plan = planExit(me, side, away);
      // The unpaced visitor exit shares the name. Ask for the full size here.
      const what = plan && (plan.size ? { id: 'leave', kind: 'crossing', size: plan.size, turn: true, raise: true } : 'leave');
      const departure = what && admit(me, what, [], null);
      // (Somebody else's turn is soon over, so for that it waits.)
      if (!departure && !(quiet && atRest(me) && !(what && refusal(me, what, [], null) === 'turn'))) return Promise.resolve(null);
      if (away || !departure) { const { x, y } = me; setOnScreen(id, false, away); return Promise.resolve({ x, y }); }
      let finish;
      const result = new Promise(resolve => { finish = resolve; });
      const goes = async g => {
        try {
          await leaveOver(g, side, plan);
          if (g.n !== me.gen) return;
          const at = { x: me.x, y: me.y };
          remove(id);
          finish(at);
        } finally { finish(null); }
      };
      command([me], () => {
        if (!run(me, departure, goes)) return false;
        runs.get(me).leaves = me.gen;
      });
      me.running.then(() => finish(null));                     // replaced before it began
      return result;
    }
    // Whoever is on the way out (`leave`) stays after all, where it is: that `leave` says null. Who is gone already is gone.
    function stayAfterAll() {
      if (import.meta.companionsEmbed) return;
      for (const me of cast) if (runs.get(me).leaves === me.gen) goOn(me);
    }
    // It comes in over `side`, `at` 0..1 along the top or bottom (from the side it walks in on
    // the floor). With a spot it starts right there, already settled for this frame.
    function enter(id, { side, at = 0.5, spot } = {}) {
      const me = companion(id);
      if (destroyed || (!spot && !SIDES.has(side)) || cast.includes(me)) return false;
      wanted.set(id, true);                                    // (a list of who is to be here that still loads doesn't take it off)
      updateOnScreen(me, true, { quiet: true });
      if (!cast.includes(me)) return false;                    // it failed too often
      if (spot) {
        settle(me, false);
        arrive(me, spot); snapShape(me);
        command([me], () => run(me, 'settle'));
      } else if (!import.meta.companionsEmbed) {
        placeOutside(me, side, at);
        // (With nowhere to stay here it doesn't come in to be seen and go again: it is out of sight from the start.)
        if (nowhere(me)) { goesAway(me); command([me], () => run(me, 'settle')); }
        else command([me], () => run(me, 'enter', async g => {
          await comeIn(g, side);
          if (me.gen !== g.n) return;
          // A landing can be occupied even when both lives are paused.
          const crowded = modeEvents && me.anchor && !freeBeside(me, { least: 0, passing: false })(
            me.x, me.x, me.y, me.s, bodyAt(me, 0, me.y, me.s, me.anchor.rest)).length;
          if (crowded || keepsFree()) await acts.moveOn(g, !!crowded);
        }, { snap: false }));
      }
      return true;
    }
    // On screen held at (x, y) by the pointer `pointerId`, as if picked up there (dragged in
    // from another screen): it follows that pointer's moves and drops when it lets go. While stopped
    // nothing comes into the hand: it's let go there at once, and false.
    function hold(id, { x, y, pointerId }) {
      if (import.meta.companionsEmbed) return;
      if (!started) { drop(id, { x, y }); return false; }
      const me = hangAt(id, x, y);
      if (me) pickUp(me, pointerId, { x, y }, true);
      return !!me;
    }
    // On screen let go at (x, y), as if it had been held there until now.
    function drop(id, { x, y }) {
      if (import.meta.companionsEmbed) return;
      const me = hangAt(id, x, y);
      if (me) command([me], () => run(me, wish('drop'), land, { snap: false }));
      return !!me;
    }
    // Somebody who isn't here comes for something the host starts: a visitor, as for a Show me, who lives like the others here until
    // the host sees it off. Its files are here already (ready). Whether it is here as one: not when it is on screen anyway.
    function invite(id) {
      if (import.meta.companionsEmbed) return;
      checkLive();
      const me = companion(id);
      if (!cast.includes(me)) updateOnScreen(me, true, { visit: true });
      if (!visitors.has(me)) return false;
      if (guests.get(me) !== 'stays') guests.set(me, 'here');
      return true;
    }
    // It leaves again, its own way, once what it does with others is over. It stays when it was put on screen, or picked up, meanwhile.
    function seeOff(id) {
      if (import.meta.companionsEmbed) return;
      const me = all[id];
      if (destroyed || guests.get(me) !== 'here') return;
      guests.set(me, 'goes');
      if (me.idle || me.living === me.gen) goOn(me);           // (else it goes as what it does ends: thenLive)
    }
    // Hanging below that point, as in the hand (acts.js: dragged). Whatever was in the hand is let go: the app has moved this one already.
    function hangAt(id, x, y) {
      if (import.meta.companionsEmbed) return;
      const me = companion(id);
      if (destroyed || !Number.isFinite(x) || !Number.isFinite(y)) return null;
      wanted.set(id, true);                                    // (as in enter)
      if (!cast.includes(me)) updateOnScreen(me, true, { quiet: true });
      if (!cast.includes(me)) return null;                     // it failed too often
      gesture.take(); leavesAll(me);
      me.anchor = me.dest = me.along = me.landing = null; me.inLeap = null; me.moving = false; me.jump = me.bob = 0;   // (nor is it on its way anywhere any more)
      restoreSize(me); me.x = x; me.y = y + (me.shape.bh + me.shape.leg) * me.s;
      me.placedIn = me.gen;                                    // (it goes on from here, whatever it did until now: putSince in core.js)
      return me;
    }
    // Off screen at once without a trace (handed to another runtime).
    function remove(id) {
      if (destroyed) return;
      setOnScreen(id, false, true);
    }
    function setBusy(me, on) {
      if (on) busy.add(me); else busy.delete(me);
      chatOpen = busy.size > 0;
    }
    function start() {
      checkLive();
      if (started) return;
      started = true; scheduler.resume();
      stopInput = input?.subscribe(inputEvent);
      stopWorld = world.subscribe?.(() => { refreshWorld(); resizeCanvas(); shake.see(); });
      loopFrame = frame(loop);
      for (const me of cast) if (!me.running) {
        const placed = me.openingPlaced; delete me.openingPlaced;
        run(me, 'arrive', async g => { if (!placed && !isAway(me)) await acts.happyHop(g, 1); });
      }
      everStarted = true;
      for (const change of unsaid.splice(0)) emit('change', change);
    }
    function stop() {
      if (!started) return;
      started = false;
      if (things.any()) emit('hitRegions', hitRegions());       // (without them: they come back with the next frame)
      gesture.take();                                          // (while the input still listens: it lets go of the pointer)
      shake.clear();
      scheduler.pause();
      scheduler.cancel(loopFrame); loopFrame = null;
      // (Each by itself: a host's end that fails keeps neither the other nor what comes after it, so a new runtime can start.)
      for (const end of [stopInput, stopWorld]) try { end?.(); } catch (e) { report(e); }
      stopInput = stopWorld = null;
      resetPointer();                                          // not listening: where the pointer is is unknown until it moves again
    }
    function destroy() { return disposal ??= dispose(); }
    async function dispose() {
      try {
        stop(); destroyed = true; alive = false;
        modeEvents?.destroy();
        if (!import.meta.companionsEmbed && import.meta.companionsModes !== false) createWhyNot.endModes();
        showsNoMore();
        showMe.dispose(); lang.reset();
        for (const me of Object.values(all)) { startRun(me); me.evil = null; }
        scheduler.flush();
        await Promise.all(Object.values(all).map(stopped));
        for (const me of Object.values(all)) strikes.putBack(me);
        weather.destroy();
        try { env.ctx.clearRect(0, 0, env.W, env.H); } catch (e) { report(e); }
      } finally {
        destroyed = true;
        release(() => {
          emit('hitRegions', []); emit('destroy');
          events.clear(); scheduler.clear();
        });
      }
    }
    // "Let it snow now": a shower begins, if weather is on. `ago`: as if it had begun so many ms ago, and here what fell since then is seen settling in a moment.
    function startShower({ ago = 0 } = {}) { const started = weather.on() ? weather.begins(ago) : null; if (started !== null) setOptions({ weather: { started } }); }
    // "More snow now": as much more as two minutes of it, on every page, as often as somebody asks. Whether weather is on.
    function moreSnow() { const next = weather.adds(); if (next) setOptions({ weather: next }); return next !== null; }
    // "Stop snow": clear this snowfall on every page, leaving the choice to snow again as it is.
    function stopSnow() { const next = weather.stops(); if (next) setOptions({ weather: next }); return next !== null; }
    const showsNoMore = shows(drawAgain);
    return { start, stop, pause: stop, resume: start, destroy, setOptions, getOptions, setCompanion, forNow, setOnScreen, on, hasWeather: !!loadWeather,
      showMe: showMe.api, ...modeEvents?.relay,
      // What a person changed about the modes, all of it at once (why-not.js). Not where there are no modes.
      ...(!import.meta.companionsEmbed && import.meta.companionsModes !== false && { setModes: createWhyNot.setModes }),
      // Things of the host's that take clicks (things.js); failed(error) hears what goes wrong in one.
      ...(!import.meta.companionsEmbed && { things: failed => things.group(failed) }),
      // A description the host's catalog left out comes with the design, once that's here.
      ready, isReady, addDesign, removeDesign, ...(!import.meta.companionsEmbed && { replaceDesign, setSkins, setOwn, setHats, setColors, setBlocks, companionText, readCompanion, readEvents,
        readWeather(snapshot) { checkLive(); weather.read(snapshot); emit('change', { type: 'options' }); },
        getOwn: id => ownFiles.state(companion(id).design.id), baseOf: ownFiles.base,
        isSaved: async id => !(await store.unsaved()).includes(`companion.${id}`) }),   // (whether the storage has what was chosen for it last)
      catalog: () => listed.map(c => ({ ...c, about: c.about || all[c.id]?.design.about || '' })),
      getCompanion, getCompanions: () => [...known],
      getPreference: (key, fallback) => store.get(key, fallback), setPreference: (key, value) => store.set(key, value),
      // Host extensions (the preview's test actions and chat) use the same action lifecycle.
      commands: {
        redraw: drawAgain,
        setMode: !import.meta.companionsEmbed && chosenModes ? chosenModes.set : (mode, how) => modeEvents?.change(mode, how) ?? false,
        activate(id) { if (started && !gesture.busy() && cast.includes(all[id]) && clickableNow(all[id])) activate(all[id]); },
        run: (me, action, options) => command([me], () => run(me, options?.what === 'firstWords' ? 'firstWords' : wish(options?.what ?? 'scene'), action, options)),
        runGroup: (members, script) => command(members, () => runGroup(members, wish('scene'), script)),
        bringTogether, enter, remove,
        ...(!import.meta.companionsEmbed && {
          runPair: (A, B, script) => command([A, B], () => runPair(A, B, wish('scene'), script)),
          startParty: onceHere(together, me => startParty(me, null, event(me, 'party.host', true)), 'party'),
          // (trial: { plan, wins } of atTheBow in engine/who-wins.js, for somebody who tries something. Nothing of such a fight is counted.)
          startDuel: (A, B, trial) => onceHere(fights, (a, b) => startDuel(a, b, true, trial && { onGodResult: null, ...trial }), 'duel')(A, B),
          turnEvil: onceHere(fights, me => turnEvil(me, true), 'evil'),
          setModeOf: (id, mode, how) => chosenModes?.setOf(id, mode, how) ?? false,
          setBusy: (id, on) => setBusy(companion(id), on), leave, stays: stayAfterAll, hold, drop, invite, seeOff, startShower, moreSnow, stopSnow,
          idle(ms) { lastInput = clockNow() - ms; },
        }),
      },
      // free(me): on screen, idle, awake, not held or at home. weatherLevel(): what the weather's next frame needs ('still', 'drift', 'active', 'fast').
      // weatherCounts(): what there is of it, for a measurement ({ flakes, heaps, strips }, or null). weatherChoice(): getOptions().weather with the names as they are saved, also those this version doesn't know.
      // weatherNeeds(): what a screen with nobody on it still needs of frames for the weather, also while paused ('frames', 'look' or null: weather.js, needs).
      // weatherSeen(): whether any of the weather is to be seen.
      // behind(): whether windows cover anything of anybody, in the world as the host tells it now, before the next frame.
      inspect: { all, cast, state, get mode() { return modeEvents ? modeOf() : null; }, props, free, keepsGoing, weatherLevel: () => (started ? weather.level() : 'still'), weatherChoice: () => weather.chosen(),
        ...(!import.meta.companionsEmbed && { clocks, weatherCounts: () => weather.counts(), weatherNeeds: () => (destroyed ? null : weather.needs()), weatherSeen: () => !destroyed && weather.seen(), inForce: weather.inForce, modeOf: id => chosenModes?.of(id) ?? null,
          behind: () => started && !destroyed && (refreshWorld(), lookBehind(), cast.some(cutOff)) }),
        // What a menu asks about the modes, whyNot and its like (why-not.js). Not where there are no modes.
        ...(!import.meta.companionsEmbed && import.meta.companionsModes !== false && createWhyNot({ all, isReady, snowsIn: weather.snowsIn })) },
    };
  } catch (e) {
    release();
    throw e;
  }

  // The same stage and hooks are shared by every run, even one whose setup failed.
  function release(finish) {
    if (modesAvailable) setMode(null);
    unguardOwn?.();
    unguardOwn = null;
    cast.length = 0; props.clear(); fx.clear();
    for (const name of ['makeRoom', 'playWith', 'partOver', 'takeAlong', 'snowRun', 'handBusy', 'napApart', 'joins', 'intoSight', 'hideAway', 'backAgain', 'paintCame', 'lostTrip']) delete acts.hooks[name];
    finish?.();
    useClock(null); initWorld(null); env.ctx = null; env.unit = 1; env.dpr = null;
    if (globalThis[runtimeSlot] === reservation) delete globalThis[runtimeSlot];
  }
}
