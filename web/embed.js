// The website host: one script tag puts the companions on a page.
//
//   <script defer src="/companions/companions.min.js" data-companions="bit,chrome"></script>
//
// It reads its options from its own tag (or Companions.start(options) from a page's script), lays
// a click-through overlay over the page, finds spots on the page's own elements (the page world)
// and offers a settings sheet. window.Companions is the page's handle on it.
//
// Which options win, from weakest to strongest: the built-in defaults, the page's options (the
// tag or start()), the visitor's own saved choices. The visitor's choices are kept only in this
// browser and only once they change something.
import { createRuntime } from '../runtime/index.js';
import { createBrowserInput } from '../runtime/input.js';
import { ACTIVITY, GATHERINGS } from '../engine/activity.js';
import { choice, screenSize } from '../engine/setting-values.js';
import { SKINS, skinsFor, lookFor, holdSkins } from '../engine/skins.js';
import { wardrobe } from '../engine/outfits.js';
import { SIZES, holdIdle, cast as onScreen } from '../engine/companion.js';   // (the engine's list; the runtime's is `cast` below)
import { baseOf } from '../engine/travel.js';
import { duelOn } from '../engine/duel.js';
import { busyIn } from '../engine/world.js';
import { count } from '../engine/particles.js';
import { paintBubble } from '../engine/speech.js';
import { env, tick } from '../engine/core.js';
import { loadApart } from '../engine/load-apart.js';
import { wave as waveAct, restBox, boxesAhead } from '../engine/acts.js';
import { drawPortrait as paintPortrait } from '../ui/draw-portrait.js';
import { shows } from '../engine/lost.js';
import { GROUP_ORDER } from '../ui/groups.js';
import { swatchBackground } from '../ui/swatches.js';
import { catalog, load } from './designs.js';
import { loadLanguage } from './languages.js';
import { report } from '../runtime/clock.js';
import { frameClock, guardFrames } from './clock.js';
import { namespaced, forget, prefixOf } from './storage.js';
import { createOverlay } from './overlay.js';
import { loadMenu } from './menu.js';
import { loadDirected, loadMade, loadSnow, weather } from './on-demand.js';
import { forget as forgetStands, stands } from './snow-later.js';
import { request } from './snow-wish.js';
import paint from '../runtime/paint-source.js';
import { createPageWorld } from './page-world.js';
import { isElement, reading, runningScript } from './dom.js';
import { createStill } from './still.js';
import { createBuilds } from './builds.js';
import { createOrders } from './orders.js';

export const VERSION = '0.1.0';
const MOTIONS = ['moving', 'still', 'hidden'];
// ms without a known control under it until it takes clicks again: one that jumps about over a wide one comes to parts
// of it that nobody has asked about yet.
const GIVES = 500;
const DEFAULTS = { size: 4, phoneSize: 3, activity: 'calm', gatherings: 'normal' };
// Who comes when the page doesn't say: Bit, the app's face (or the first companion there is).
const FACE = 'bit';
const faceOf = ids => (ids.includes(FACE) ? [FACE] : ids.slice(0, 1));
const slot = Symbol.for('companions.embed');

const warned = new Set();
function warn(message) {
  if (warned.has(message)) return;
  warned.add(message);
  console.warn('Companions: ' + message);
}

// The tag's data attributes, as start() options: data-companions="bit,chrome" data-size="5"
// data-activity="calm" data-gatherings="normal" data-language="de" data-settings-button="false"
// data-storage="mysite" (data-autostart="false": the page calls Companions.start() itself).
function tagOptions(tag) {
  const d = tag?.dataset;
  if (!d) return {};
  const o = {};
  if (d.companions !== undefined) o.companions = d.companions.split(',').map(id => id.trim()).filter(Boolean);
  if (d.size) o.size = d.size;
  if (d.activity) o.activity = d.activity;
  if (d.gatherings) o.gatherings = d.gatherings;
  if (d.language) o.language = d.language;
  if (d.scroll) o.scroll = d.scroll;
  if (d.settingsButton === 'false') o.settingsButton = false;
  if (d.storage) o.storage = d.storage;
  if (tag.nonce) o.nonce = tag.nonce;
  return o;
}

// A phone: a narrow screen or a touch screen as the main pointer.
const isPhone = () => matchMedia('(max-width: 600px), (pointer: coarse)').matches;

// The world decides whether this element actually has a usable spot; the runtime checks room
// and the other companions. Missing selectors are page mistakes; off-screen spots are normal.
function startingSpots(spots, world, ids) {
  const result = {};
  for (const [id, spot] of Object.entries(spots || {})) {
    if (!ids.has(id)) { warn(`no companion called ${id} in spots; ignored.`); continue; }
    let el = spot?.on;
    if (typeof el === 'string') {
      try { el = document.querySelector(el); }
      catch { warn(`spots.${id}.on "${spot.on}" is not a valid selector; ignored.`); continue; }
      if (!el) { warn(`spots.${id}.on "${spot.on}" matches nothing; ignored.`); continue; }
    }
    if (!isElement(el)) continue;
    result[id] = { surfaceId: world.startIds(el), at: Number.isFinite(spot.at) ? Math.max(0, Math.min(1, spot.at)) : 0.5,
      rest: spot.rest === 'sit' ? 'sit' : 'stand' };
  }
  return result;
}

// The size a page asks for. Whatever isn't one gives the usual one, and that is said.
function sizeFrom(wanted, phone) {
  const usual = phone ? DEFAULTS.phoneSize : DEFAULTS.size;
  if (wanted != null && !screenSize(wanted, 0)) warn(`size "${wanted}" is not one from ${env.MIN_S} to ${env.MAX_S}, like 4 or 2.5; using ${usual}.`);
  return screenSize(wanted, usual);
}

// Who's on screen, the size and the levels, after the page's options and the visitor's choices.
function choose(options, ids, store, phone) {
  const listed = new Set(ids), unknown = new Set();
  const known = list => (Array.isArray(list) ? list : []).filter(id => listed.has(id) || (unknown.add(String(id)), false));
  const page = phone ? (options.phone?.companions ? known(options.phone.companions) : known(options.companions).slice(0, 1))
    : known(options.companions);
  if (unknown.size) warn(`no companion called ${[...unknown].join(', ')}; ignored.`);
  let saved = null;
  try { saved = JSON.parse(store.get('onScreen', 'null')); } catch { /* the page's choice */ }
  // A saved list whose companions are all gone counts as none; one saved empty stays (everyone was taken off).
  const defaults = page.length ? page : faceOf(ids);
  store.roster = list => {
    if (!Array.isArray(list)) return [...defaults];
    return !list.length || list.some(id => listed.has(id)) ? list : [...list, ...defaults];
  };
  const companions = store.roster(saved).filter(id => listed.has(id));

  const size = screenSize(store.get('size'), sizeFrom(phone ? options.phone?.size : options.size, phone));

  const level = (key, levels, saved = store.get(key)) => {
    const wanted = options[key], level = choice(levels, wanted);
    if (wanted !== undefined && !level) warn(`${key} "${wanted}" is not one of ${Object.keys(levels).join(', ')}; ignored.`);
    return choice(levels, saved, level ?? DEFAULTS[key]);
  };
  // The gatherings level is only ever the page's (the settings don't offer it any more), so a
  // visitor's old choice is left alone.
  return { companions, size, activity: level('activity', ACTIVITY), gatherings: level('gatherings', GATHERINGS, null) };
}

// Moving skins, and what a drawing does by itself (swinging legs, a floater's bob), held still or let go.
const holdStill = on => { holdSkins(on); holdIdle(on); };

// A field the visitor types in (not a button, a box to tick or our own settings sheet).
const NOT_TYPING = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image', 'hidden']);
const typesIn = (node, dom) => isElement(node) && !dom.matches(node, 'companions-overlay')
  && (dom.editable(node) || dom.matches(node, 'textarea') || (dom.matches(node, 'input') && !NOT_TYPING.has(node.type)));

function install() {
  const events = new Map();
  let current = null, starting = null, destroying = null, lastOptions = {}, startup;
  // The companions the page brings itself (made.js), once it has asked for one: a promise.
  let made = null;
  const ofPage = { runtime: () => current?.runtime, starting: () => starting, paint };
  const madePart = () => (made ??= loadMade().then(m => m.createMade(ofPage), e => { made = null; throw e; }));
  const bringSnow = () => loadSnow().catch(e => { report(e); });
  const forNow = (id, wants) => need().runtime.forNow(id, wants);
  const tag = runningScript(document);              // the bundle's own <script>; null in an ES module
  const fromTag = tagOptions(tag);

  function emit(name, value) {
    for (const fn of events.get(name) || []) {
      try { fn(value); } catch (e) { console.error(e); }
    }
  }
  const need = () => {
    if (!current) throw new Error('Companions are not running: await Companions.start() first.');
    return current;
  };

  // `undo`: takes away again what a start put on the page, the last first. All of it goes at once, whatever goes wrong in
  // one of them, and it's over when the slowest is (the runtime waits for what everyone is doing).
  async function takeAway(undo) {
    const ended = await Promise.allSettled(undo.splice(0).reverse().map(async off => off()));
    forgetStands();                 // also if the runtime failed partway through startup
    for (const { reason } of ended) if (reason) report(reason);
  }
  // A start that fails on its way leaves nothing behind.
  async function boot(options, controller, reset) {
    const { signal } = controller, undo = [];
    signal.throwIfAborted();
    const stopped = new Promise((_, reject) => { signal.onabort = () => reject(signal.reason); });
    stopped.catch(() => {});
    const timer = setTimeout(() => controller.abort(new Error('Startup timed out')), 30000);
    try {
      const instance = await build(options, undo, signal, p => Promise.race([p, stopped]), reset);
      signal.throwIfAborted();
      current = instance;
      emit('start', api);
      return api;
    } catch (e) { controller.abort(); await takeAway(undo); throw e; }
    finally { clearTimeout(timer); signal.onabort = null; }
  }
  // The page can't be worked with: the companions leave it, and come back only when it calls start().
  function leave(error) {
    console.error('Companions have left this page: something in it keeps them from being drawn.', error);
    destroy();
  }

  async function build(options, undo, signal, waitForStart, reset) {
    if (document.readyState === 'loading') await waitForStart(new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, { once: true, signal })));
    const prefix = prefixOf(options.storage), builtIn = await waitForStart(catalog());
    if (reset) forget(prefix, new Set(builtIn.map(c => c.id)));
    const store = namespaced('localStorage', prefix), visit = namespaced('sessionStorage', prefix);
    // Every companion is listed; only those on screen load now (their designs and moves), the others
    // when they're put on screen, and all designs when a menu needs their pictures.
    const own = await waitForStart(made?.then(m => m.designs(), () => {})) || {};
    const list = [...builtIn, ...Object.values(own)], ids = new Set(list.map(c => c.id));
    const phone = isPhone(), reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const chosen = choose(options, [...ids], store, phone);
    const scroll = ['fall', 'ride'].includes(options.scroll) ? options.scroll : 'fall';
    if (options.scroll !== undefined && options.scroll !== scroll) warn(`scroll "${options.scroll}" is not one of fall, ride; using fall.`);
    // (The runtime asks again for one that fails, and says so.)
    const designs = { ...await waitForStart(loadApart(load, chosen.companions.filter(id => !own[id]), { moves: true })), ...own };
    // Reduced motion starts still (no moves of their own, no parties or games, no moving skins)
    // until the visitor picks Moving in the sheet; that choice, like Still and Hidden, lasts the visit.
    let motion = MOTIONS.includes(visit.get('motion')) ? visit.get('motion') : reduced ? 'still' : 'moving';
    let regions = [], sheet = null, menu = null, sheetWanted = false, gone = false, focus;
    const holds = new Set(), builds = createBuilds();
    // The overlay takes the runtime's own (with the parts of each that take clicks), but of nobody who is in the way of a
    // control; the page hears of the boxes of all.
    // (`exact`: a thing to grab, the snow's, and no companion.)
    const showRegions = list => {
      regions = list.filter(r => !r.exact).map(regionOf);
      overlay.setRegions(list.filter(r => r.exact || !inTheWay(all[r.id])));
      emit('hitRegions', regions);
    };
    // (Without a good frame nobody knows where they are: the pointer is the page's again.)
    const active = () => showing.size || count() || runtime.inspect.props.size || /^(active|fast)$/.test(runtime.inspect.weatherLevel());   // (a snowball in the hand, also in Still)
    const quiet = () => motion === 'still' && !active() && pageWorld.quiet() && cast.every(me => (me.idle || !me.alpha) && !me.held);
    const frames = guardFrames(frameClock(30, quiet), { missed: () => showRegions([]), over: leave });

    const dom = reading(document);                      // (a form's fields can hide the document's own properties)
    const overlay = createOverlay({ nonce: options.nonce, mount: options.mount, body: () => dom.body(document), button: options.settingsButton !== false,
      nameOf: id => all[id]?.design.name, activate: id => runtime.commands.activate(id), onOpen: opener => openSettings(opener),
      onTouch: () => stands.things?.real?.pointerAt(null), warn });
    undo.push(() => overlay.destroy());
    overlay.canvas.addEventListener('contextlost', () => showRegions([]), { signal });
    // Whoever isn't on its way somewhere is asked about, whatever it does there (a nap; in a duel nobody is on its way).
    // One over a control that is known gives its own clicks up, all of them, until the control has gone or it has left: it
    // may not be able to leave (asleep, held by the page, in a duel), or needn't: only something it has on or holds up for a
    // while is over it (a nightcap, a stretch), not its body (bodyAt in engine/companion.js). In the visitor's hand it keeps them.
    const spots = new WeakMap(), giving = new WeakMap();   // the spot each was last on; when it was last over a control
    const boxOf = me => {
      if (me.anchor) spots.set(me, { id: baseOf(me.anchor).id, kind: me.anchor.ledge.kind });
      return { ...(me.anchor ? restBox(me) : { ...me.bbox, b: Math.min(me.bbox.b, me.y) }), ...(spots.get(me) || { id: '' }) };
    };
    const stays = me => me.bbox && !me.held && (duelOn()?.fighters.includes(me) || (!me.dest && !me.along));
    // (And where one is going, and under the edge where it may sit down: known before it is there.)
    const ahead = me => (me.held ? [] : boxesAhead(me).map(box => ({ ...box, id: baseOf(me.dest || me.anchor).id, kind: (me.dest || me.anchor).ledge.kind })));
    const resting = () => [...onScreen.filter(stays).map(boxOf), ...onScreen.flatMap(ahead)];
    function inTheWay(me) {
      const t = performance.now(), gives = () => t - giving.get(me) < GIVES, box = me.bbox && !me.held && (gives() || stays(me)) && boxOf(me);
      if (!box || !pageWorld.asked(box)) return false;
      if (busyIn(box)) giving.set(me, t);
      return gives();
    }
    const pageWorld = createPageWorld({ exclude: [overlay.host], overlay, focus: phone ? () => focus?.() : null, resting, riders: scroll === 'ride' ? () => onScreen.flatMap(me =>
      [me.anchor, me.dest].filter(Boolean).flatMap(spot => [spot.ledge.id, baseOf(spot).id])) : null });
    undo.push(() => pageWorld.destroy());
    const initialSpots = startingSpots(phone ? options.phone?.spots ?? options.spots : options.spots, pageWorld, ids);
    // The next frame retries a failed look under guardFrames.
    const world = { ...pageWorld, subscribe: changed => pageWorld.subscribe(() => { try { changed(); } catch {} }) };
    // Still (still.js) places companions itself wherever the runtime would move them on its own.
    const still = createStill({ on: () => motion === 'still', ride: scroll === 'ride' });
    undo.push(() => { still.destroy(); holdStill(false); });
    holdStill(motion !== 'moving');
    // The language: 'auto' (unless the visitor chose one in the sheet) takes the page's own first
    // (the option or data-language, else <html lang>), then the browser's. Each language's texts
    // are a file of their own, loaded only when it's the one in use.
    const languages = { load: loadLanguage, page: () => [options.language, dom.documentElement(document).lang] };
    // Newcomers start on the page's own spots (the floor only when there are none); in Still
    // without the puff and the hop.
    const runtime = await createRuntime({
      canvas: overlay.canvas, designs, catalog: list, load, world, storage: store, clock: frames.clock, languages, weather, waitForStart,
      // (Presses on the companions' own targets and the snow's, not on all of the overlay: the settings are in it, too, and what is pressed there is
      // theirs, also where a companion stands on the page behind them.)
      input: createBrowserInput({ target: overlay.targets }),
      options: { ...chosen, mode: options.mode, looks: options.looks, initialSpots, checkInitialSpots: true, ride: scroll === 'ride',
        alive: motion === 'moving', startOn: 'surfaces', place: still.place },
    });
    const orders = createOrders(runtime);
    undo.push(() => runtime.destroy(), () => { gone = true; sheet?.destroy(); });
    const { all, cast, free } = runtime.inspect;
    // The snow is the page's (Companions.snow): no menu offers any, nor what they do in it.
    const { list: showsOf } = runtime.showMe;
    runtime.showMe.list = id => showsOf(id).filter(({ key }) => key !== 'weather');
    runtime.hasWeather = false;

    // Only the last release restarts the clock and discovery. Focus can move inside a
    // shadow tree during a pause, while its ordinary listeners are disconnected.
    function syncHolds(initial = false) {
      const typing = holds.has('typing');
      overlay.setHidden(typing || holds.has('hidden'));
      if (overlay.opener) overlay.opener.disabled = holds.has('page') || holds.has('tab');
      if (holds.size) {
        if (initial) pageWorld.suspend();                  // the runtime hasn't subscribed yet
        else runtime.pause();
        overlay.setRegions([]);
      } else runtime.resume();
      pageWorld.layout(holds.size > 0);
      const alive = motion === 'moving' && !typing;
      if (runtime.getOptions().alive !== alive) runtime.setOptions({ alive });
    }
    const setHold = (reason, on) => { if (on) holds.add(reason); else holds.delete(reason); };
    const pauseFor = (reason, on) => {
      setHold(reason, on);
      if (on && (reason === 'page' || reason === 'tab')) sheetWanted = false;
      try {
        if (phone && !on && reason !== 'typing') setHold('typing', typingNow());
        syncHolds();
      } catch (e) { leave(e); }
    };
    // Their own lives stop or go on first (the runtime settles each where it is), then Still places
    // those that can't stay where they are, or Moving brings back those Still kept out of sight.
    function setMotion(next) {
      if (!MOTIONS.includes(next)) throw new Error(`motion is one of ${MOTIONS.join(', ')}.`);
      if (next === motion) return;
      motion = next;
      kept.clear();                                     // changing Motion releases the page's holds
      visit.set('motion', next);
      if (next === 'hidden') { hiddenAt++; builds.stop(); }
      motionHolds();
      if (next === 'still') still.enter();
      else if (next === 'moving') still.leave();
      sheet?.refresh();
      emit('change', { type: 'options' });
    }

    // The page's hold (Companions.hold): it keeps a companion where it is, doing nothing new of its
    // own (a bubble over it, say), until the page lets go. A run of the page's own keeps it (or its
    // wave's, which then stays); anything else that moves it ends the hold: the visitor picks it up
    // or changes Motion, its spot goes away, it leaves the page, destroy().
    const kept = new Set(), mine = new Map();       // on hold; companion -> the page's latest run of it
    const ours = me => { const run = mine.get(me); return !!run && !run.done && run.gen === me.gen; };
    const onHold = me => kept.has(me) && ours(me);
    function pageRun(me, first = null) {
      const run = { done: false };
      runtime.commands.run(me, async g => {
        try {
          if (first) await first(g);
          while (kept.has(me)) await tick(g);
        } finally { run.done = true; }
      });
      run.gen = me.gen;
      mine.set(me, run);
    }
    function keep(me, on) {
      if (!on) { kept.delete(me); return false; }
      if (!cast.includes(me)) return false;
      if (ours(me)) { kept.add(me); return true; }    // on hold already, or waving: then it stays
      if (!free(me)) return false;
      kept.add(me);
      pageRun(me);
      return true;
    }
    function wave(me) {
      if (!free(me) && !onHold(me)) return false;
      pageRun(me, g => waveAct(g));
      return true;
    }
    const regionOf = ({ id, x, y, width, height }) => { const me = all[id]; return { id, x, y, width, height, at: me.x, asleep: !!me.sleeping, free: free(me), held: !!me.held, onHold: onHold(me) }; };

    // Show me from the sheet (runtime/showme.js). Moving: it plays. Still: it plays, with the
    // moving skins and the drawings' own motion let go for it; then they hold still again, each
    // where it can stay (still.js places any that can't). Hidden: they show for it (the others
    // hold still meanwhile, as in Still) and are hidden again after. Outside Moving a visitor
    // leaves in a puff instead of walking off. Only release Hidden once the files
    // are here, and only if the visitor hasn't chosen Hidden again meanwhile.
    const showing = new Set();
    let hiddenAt = 0;
    function motionHolds() {
      if (showing.size) holds.delete('empty');
      holdStill(motion !== 'moving' && !showing.size);
      pauseFor('hidden', motion === 'hidden' && !showing.size);
    }
    // Resolves to { played, reason } (runtime/showme.js): the menu has words for some reasons. A page's script hears only whether it played.
    async function play(id, key, { with: partner, what, step, ended } = {}) {
      const show = {}, asked = hiddenAt;
      const wake = () => {
        if (gone || (motion === 'hidden' && asked !== hiddenAt)) return;
        showing.add(show);
        motionHolds();
      };
      try {
        return await runtime.showMe.play(id, key, { with: partner, what, step, ended, puff: motion !== 'moving', wake });
      } finally {
        if (showing.delete(show) && !gone) {
          motionHolds();
          if (!showing.size && motion === 'still') still.enter();
        }
      }
    }
    const showMe = async (id, key, options) => !gone && (await play(id, key, options)).played;

    // The opener shows the first companion on screen (or the first there is). With nobody on screen at
    // the start no design is here yet: the face's comes for it, and its `loaded` change paints it.
    const paintOpener = () => {
      if (!overlay.portrait) return;
      const me = cast[0] || Object.values(all)[0];
      if (me) paintPortrait(overlay.portrait, me, { room: 2 });
      else runtime.ready(faceOf([...ids].filter(id => !chosen.companions.includes(id)))).catch(e => console.error(e));
    };
    let size = runtime.getOptions().size, hits = [], painted;
    undo.push(
      shows(() => { if (overlay.portrait) overlay.portrait.width = overlay.portrait.width; paintOpener(); }),   // (set up anew: lost.js)
      runtime.on('click', detail => emit('click', detail)),
      runtime.on('mode', mode => emit('mode', mode)),
      runtime.on('change', change => {
        if (cast.length && holds.has('empty')) pauseFor('empty', false);
        // The runtime keeps the levels and who's on screen; the size is kept here.
        if (change.type === 'options' && runtime.getOptions().size !== size) { size = runtime.getOptions().size; store.set('size', String(size)); }
        if ((change.type === 'onScreen' && !change.on) || change.type === 'failed') { kept.delete(all[change.id]); still.removed(all[change.id]); }
        emit('change', change);
        if (change.type === 'options') overlay.label();
        if (change.type !== 'options') paintOpener();          // last: a face that can't be drawn keeps nobody from hearing of it
      }),
      runtime.on('drawn', now => { painted = now; }),
      runtime.on('hitRegions', list => { hits = list; overlay.dropThings(list); }),
      runtime.on('frame', now => frames.drawn(() => {
        // (While the browser has lost its pictures nobody is there to be clicked at, and the frame isn't a bad one: it brings them back.)
        const lost = overlay.canvas.getContext('2d').isContextLost?.();
        if (!lost && (painted !== now || !overlay.canvas.width || !overlay.canvas.height)) throw new Error('No picture');
        showRegions(hits);
        for (const me of kept) if (!ours(me)) kept.delete(me);   // something else moved it: the hold is over
        still.frame(now);
        emit('frame', now);
        if (!cast.length && !active()) pauseFor('empty', true);
      })),
    );
    overlay.label();
    paintOpener();

    // Still brings back companions that lost their spot once the page has stopped scrolling.
    const moved = () => { still.scrolled(); if (holds.size) pageWorld.moved(); };
    store.watch(window, signal);
    document.addEventListener('scroll', moved, { capture: true, passive: true, signal });
    globalThis.visualViewport?.addEventListener('scroll', moved, { passive: true, signal });
    globalThis.visualViewport?.addEventListener('resize', moved, { passive: true, signal });
    window.addEventListener('resize', moved, { passive: true, signal });
    document.addEventListener('visibilitychange', () => pauseFor('tab', document.visibilityState === 'hidden'), { signal });
    // Any element with data-companions-settings opens the sheet, including ones added later.
    const openerAt = e => e.composedPath().find(node => isElement(node) && dom.hasAttribute(node, 'data-companions-settings'));
    document.addEventListener('click', e => {
      const opener = openerAt(e);
      if (!opener || holds.has('page')) return;
      e.preventDefault();
      openSettings(opener);
    }, { signal });

    // The settings sheet and the menu in it are a part of their own (menu.js). It loads when the
    // visitor reaches for the settings (a pointer or a finger on the button or on an element with
    // data-companions-settings, or the keyboard's focus there), so it's here by the click; a visitor
    // who never does never loads it. The sheet is made the first time it opens. What plays a Show me comes along (runtime/showme.js),
    // so the first one asked for there plays at once.
    const menuPart = () => {
      if (!menu) { runtime.showMe.bring(); menu = loadMenu().catch(e => { menu = null; throw e; }); }
      return menu;
    };
    const reach = () => { menuPart().catch(() => { /* said when it's opened */ }); };
    for (const type of ['pointerover', 'pointerdown', 'focusin']) {
      overlay.opener?.addEventListener(type, reach, { signal, passive: true });
      document.addEventListener(type, e => { if (openerAt(e)) reach(); }, { signal, passive: true });
    }
    // What the visitor does next takes precedence over a menu or its language that is still loading: a press, Escape, typing, a
    // field or a dialog of the page entered. What is left of the press that asked for it doesn't: its click, and the focus that a
    // page's menu gives back to a button.
    for (const type of ['pointerdown', 'input', 'keydown', 'focusin']) document.addEventListener(type, e => {
      if (type === 'keydown' ? e.key === 'Escape' : type !== 'focusin' || e.composedPath().some(node => typesIn(node, dom) || node.localName === 'dialog')) sheetWanted = false;
    }, { capture: true, signal });
    function openSheet(opener) {
      const request = sheetWanted = {}, page = document.body;
      menuPart().then(({ createSheet }) => {
        if (gone || sheetWanted !== request || document.body !== page) return;   // (a router can have gone on to another page)
        sheet ??= createSheet({ root: overlay.root, runtime, nonce: options.nonce, motion: () => motion, setMotion, showMe: play,
          onToggle: open => emit('settings', { open }) });
        overlay.attach();                                // (the page may have swapped its body, with nobody watching)
        sheet.open(opener);
      }).catch(e => { sheetWanted = false; console.error('Companions: the settings could not be opened.', e); });
    }
    function closeSheet() {
      sheetWanted = false;
      sheet?.close();
    }
    // Blur on the field itself still arrives during suspension, even when focus moves
    // to another control inside the same shadow tree and the document hears nothing.
    const blurred = () => queueMicrotask(focusChanged);
    function typingNow() {
      let node = document.activeElement;
      while (isElement(node) && node !== overlay.host && dom.shadowRoot(node)?.activeElement) node = dom.shadowRoot(node).activeElement;
      if (!typesIn(node, dom)) return false;
      node.addEventListener('blur', blurred, { once: true, signal });
      return true;
    }
    function focusChanged() {
      if (gone) return;
      const on = typingNow();
      if (on !== holds.has('typing')) pauseFor('typing', on);
    }

    still.attach(runtime);
    if (motion === 'hidden') {
      for (const me of cast) runtime.commands.run(me, async () => {});   // no opening hop
      holds.add('hidden');
    }
    if (document.visibilityState === 'hidden') holds.add('tab');
    if (phone) {
      focus = focusChanged;
      document.addEventListener('focusin', focus, { capture: true, signal });
      setHold('typing', typingNow());
    }
    syncHolds(true);

    return {
      runtime, orders, signal, builds, phone, dom, world: pageWorld, canvas: overlay.canvas, emit, on: api.on,
      stands,
      scroll,
      get motion() { return motion; },
      // (Where the last picture had them, and how they are at this very moment: one can have been picked up since.)
      get regions() { return regions.filter(r => all[r.id]).map(regionOf); },
      setMotion, pauseFor, keep, wave, showMe,
      openSheet, closeSheet,
      destroy: () => takeAway(undo),
    };
  }

  function start(options = {}, reset = false) {
    if (starting) return starting;
    const chosen = lastOptions = { ...fromTag, ...options }, controller = startup = new AbortController();
    starting = Promise.resolve(destroying).then(() => boot(chosen, controller, reset)).catch(e => {
      if (startup === controller) starting = null;
      throw e;
    });
    return starting;
  }

  function destroy() {
    if (!starting) return destroying || Promise.resolve();
    const was = starting, instance = current;
    starting = current = null;
    startup.abort();
    const going = destroying = (async () => {
      try { await was; } catch { return; }           // it never started
      await instance.destroy();
      emit('destroy');
    })();
    // (Now: the page hears of what ends with them, and may start them again right then. That waits for `destroying`.)
    instance?.builds.stop();
    instance?.orders.stop();
    return going;
  }

  function openSettings(opener) {
    if (current) current.openSheet(isElement(opener) ? opener : null);
    else starting?.then(() => openSettings(opener), () => {});
  }

  // A companion whose design is here (Companions.load() brings them; one on screen always is).
  const loaded = id => {
    const { runtime } = need();
    if (!runtime.getCompanions().includes(id)) throw new Error('No companion called ' + id);
    if (!runtime.isReady(id, { moves: false })) throw new Error(`${id} isn't loaded yet: await Companions.load(['${id}']) first.`);
    return id;
  };
  const instance = id => need().runtime.inspect.all[loaded(id)];
  const directed = async (...args) => request(need(), loadDirected, ...args);
  const snow = options => request(current, bringSnow, 'snow', options);

  const api = {
    version: VERSION,
    start: options => start(options), destroy,
    setMode: (mode, how) => need().runtime.commands.setMode(mode, how),
    // The page's own pause (a video playing, say): everything holds still until resume().
    pause() { current?.pauseFor('page', true); },
    resume() { current?.pauseFor('page', false); },
    // Forgets the visitor's choices and starts again with the page's options.
    reset() { destroy(); return start(lastOptions, true); },
    openSettings, closeSettings() { current?.closeSheet(); },
    on(name, fn) {
      if (!events.has(name)) events.set(name, new Set());
      events.get(name).add(fn);
      return () => events.get(name)?.delete(fn);
    },

    // Settings, as the runtime keeps them (runtime/README.md), plus the Pause choice as `motion`.
    // With { place: { on, x, rest } } it is put at that very point, or not at all: a promise of whether it is (directed.js).
    setOnScreen(id, on, { place } = {}) {
      const page = need(), order = page.orders.next(id);
      if (on && place) return request(page, loadDirected, 'putAt', id, place, order);
      // (The end of the order before can have called the page, and that asked for something newer.)
      if (!order.aborted) return page.runtime.setOnScreen(id, on);
    },
    // Everybody dances, for { ms } or until party(false). A promise of the ids of all who did, once the last has stopped.
    party: options => directed('party', options),
    async snow(on) {
      if (arguments.length > 1 || (arguments.length && typeof on !== 'boolean')) throw new TypeError('Use snow(), snow(true) or snow(false).');
      if (on !== false) return snow();
      current?.builds.stop('snow');
      return true;
    },
    // Only for our own page, built with this script. None of these names,
    // options or messages (tell, scoped to a single request) are promised.
    ours: {
      bringSnow: async () => !!await bringSnow(), bringSnowman: () => directed('bringSnowman'),
      snow,
      build: (id, options) => directed('build', options, id),
      addDesign: async (design, moves) => (await madePart()).add(design, { ...moves }),     // (only these of its plan's moves: made.js)
      endSnowman: async () => need().builds.stop('build')?.remove() ?? true,
      play: async (id, options) => current?.builds.current?.play?.(id, options) ?? false,
      // It falls that many times as slowly (engine/travel.js: drop), from now on and in the air, too. null: as ever.
      fallSlowly(id, times) { const me = current?.runtime.inspect.all[id]; if (me) me.slowFall = times; },
      forNow,
    },
    setCompanion: (id, settings) => need().runtime.setCompanion(loaded(id), settings),
    getCompanion: id => need().runtime.getCompanion(loaded(id)),
    // A level and switches the page wants of it for a while, never saved and not in its settings; null takes them back.
    forNow(id, wants) {
      if (wants?.does?.weather !== undefined) throw new Error('weather is not a switch for forNow.');
      forNow(id, wants);
    },
    getCompanions: () => need().runtime.getCompanions(),
    // (Nothing of the weather, either way: snow is the page's to ask for, and none of the options. What getOptions() gave would switch it off.)
    getOptions() { const { weather, ...options } = need().runtime.getOptions(); return { ...options, motion: need().motion, scroll: need().scroll }; },
    setOptions(next = {}) {
      const { motion, alive, weather, ...rest } = next, run = need();
      if (motion !== undefined) run.setMotion(motion);
      else if (typeof alive === 'boolean') run.setMotion(alive ? 'moving' : 'still');
      if (Object.hasOwn(rest, 'size')) rest.size = sizeFrom(rest.size, run.phone);
      if (Object.keys(rest).length) run.runtime.setOptions(rest);
    },

    // Companions of the page's own, made in the pixel editor or from a player skin (made.js checks them): promises.
    addDesign: async design => (await madePart()).add(design),
    removeDesign: async id => (await madePart()).remove(id),

    // What a page's own menu needs, without importing the engine. Every companion is listed (id,
    // name, group); its description, portrait, skins, outfits and settings need its design: load()
    // brings them (all by default).
    designs() {
      const { runtime } = need(), on = new Set(runtime.inspect.cast.map(me => me.design.id));
      return runtime.catalog().map(c => ({ ...c, onScreen: on.has(c.id) }));
    },
    // (A few come in files of their own, as when they go on screen. More take less in the one with every design.)
    load: (ids = null) => need().runtime.ready(ids ?? need().runtime.getCompanions(), { moves: ids?.length < 9 }),
    groups() {
      const groups = [...new Set(api.designs().map(d => d.group))];
      return groups.sort((a, b) => (GROUP_ORDER.indexOf(a) + 1 || 99) - (GROUP_ORDER.indexOf(b) + 1 || 99));
    },
    // Its skins: shared ones first, then its own; swatch is a CSS background (element.style.background).
    skins(id) {
      const { design } = instance(id);
      return skinsFor(design).map(key => {
        const look = lookFor(design, key);
        return { key, label: look.label, own: !SKINS[key], moving: !!look.fx, swatch: swatchBackground(look) };
      });
    },
    // The outfits it can wear, by slot (only the slots it has).
    outfits: id => Object.fromEntries((instance(id).design.outfits || []).map(slot =>
      [slot, Object.entries(wardrobe(instance(id).design, slot)).map(([key, label]) => ({ key, label }))])),
    sizes: () => Object.keys(SIZES).map(Number).sort((a, b) => a - b).map(step => ({ step, label: SIZES[step] })),
    // Draws it, still, as big as fits, standing on the canvas's bottom edge (in its current looks).
    drawPortrait(canvas, id) { paintPortrait(canvas, instance(id)); },
    // A speech bubble in the companions' pixel font, tail down, sized to fit: for a page's own
    // clickable bubble. Returns its size in CSS pixels (the canvas's style is set to it).
    drawBubble(canvas, text, { scale = 2 } = {}) {
      const dpr = globalThis.devicePixelRatio || 1, size = paintBubble(canvas, String(text), scale, dpr);
      canvas.style.width = size.width + 'px'; canvas.style.height = size.height + 'px';
      return size;
    },
    // Where they are now, in viewport pixels, and how they are: [{ id, x, y, width, height, asleep,
    // free, held, onHold }] (also the hitRegions event). free: on the page, idle, awake and not picked up. held: in the visitor's hand.
    regions: () => need().regions,
    // Waves, if it's on screen and free (or on hold: then it stays on hold). True when it does.
    wave: id => need().wave(instance(id)),
    // hold(id): it stays where it is and starts nothing new of its own (a bubble over it, say) until
    // hold(id, false). True when it's on hold. It lets go by itself when the visitor picks it up or
    // changes Motion, when its spot goes away, when it leaves the page and on destroy().
    hold: (id, on = true) => need().keep(instance(id), on !== false),
    // Show me (runtime/showme.js): what it can show, [{ key, action, partner }], and who could be the
    // partner of one that needs one (ids, best first).
    shows: id => need().runtime.showMe.list(loaded(id)),
    partners: (id, key) => need().runtime.showMe.partners(loaded(id), key),
    // It does that now, once, with the partner `with` if it needs one (one not on the page visits for
    // it). A promise: true once it played, false when it couldn't. In Still it plays and they hold
    // still again; in Hidden they show for it and are hidden again.
    // With { place } it goes to that point by one of its ways to travel (true once it's there).
    showMe(id, key, options) {
      if (key === 'snowman' || key === 'weather') return Promise.resolve(false);
      if (!options?.place) return need().showMe(id, key, options);
      const was = !!current?.runtime.inspect.cast.some(me => me.design.id === id);
      current?.runtime.showMe.bring();   // (beside the part for the place, not after it)
      return directed('goTo', id, key, options, was);
    },
  };

  if (tag && tag.dataset.autostart !== 'false') start().catch(e => { if (e.name !== 'AbortError') console.error('Companions could not start:', e); });
  return api;
}

// One copy per page: a second copy of the script only says so, once.
const existing = globalThis[slot];
if (existing) {
  if (!existing.warned) { existing.warned = true; console.warn('Companions: this page loads the companions script more than once; only the first copy runs.'); }
} else if (Object.hasOwn(globalThis, 'Companions')) {   // (not an element with that id or name)
  globalThis[slot] = { warned: true };
  warn('window.Companions is already in use; the embed did not start.');
} else {
  globalThis[slot] = { api: install(), warned: false };
  globalThis.Companions = globalThis[slot].api;
}
const Companions = globalThis[slot].api;
export default Companions;
