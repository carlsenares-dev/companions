// What only a page's own script has them do, at a point or a moment it says itself: stand exactly there (setOnScreen with a
// `place`), go there (showMe with a `place`), and dance together (party). A part of its own (on-demand.js loads it), because
// few pages ask. `page` is what runs on the page just now (embed.js).
import { happyHop } from '../engine/acts.js';
import { keepsStill } from '../engine/activity.js';
import { can, ownTravel } from '../engine/catalog.js';
import { ability } from '../engine/abilities.js';
import { isPlayName } from '../engine/plays-here.js';
import { clockNow } from '../engine/clock.js';
import { freeBeside } from '../engine/apart.js';
import { bodyAt, cast, fits, marginOn, restOnScreen, pulse, spotPoint, spotScale } from '../engine/companion.js';
import { clamp, env } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import * as fx from '../engine/particles.js';
import { WAYS, travelTo } from '../engine/travel.js';
import { busyIn, discoverLedges, visibleOn } from '../engine/world.js';
import { waitForFile } from '../runtime/later.js';

// ---------- a point of the page ----------
// place: { on, x, rest }: `on` an element or a selector, `x` how far from its left edge, in CSS pixels. A place that can't
// be meant is the page's mistake: it throws. (`name`: what the page calls it.)
function wanted({ on, x, rest } = {}, name = 'place') {
  let el = on;
  if (typeof on === 'string') {
    try { el = document.querySelector(on); } catch { throw new Error(`${name}.on "${on}" is not a valid selector.`); }
    if (!el) throw new Error(`${name}.on "${on}" matches nothing.`);
  }
  if (!(el instanceof Element)) throw new Error(`${name}.on is an element or a selector.`);
  if (!Number.isFinite(x)) throw new Error(`${name}.x is a number of pixels from the left edge of the element.`);
  return { el, x, rest: rest === 'sit' ? 'sit' : 'stand' };
}

// The spot of a companion at that very point, by what is there now: null where there is no surface, no room for it, where it
// wouldn't show, or somebody else is that close.
function spotAt(page, me, { el, x, rest }) {
  const ids = page.world.startIds(el), ledges = discoverLedges(), at = Element.prototype.getBoundingClientRect.call(el).left + x;
  for (const id of ids) {
    const ledge = ledges.find(l => l.id === id), g = ledge?.geom();
    if (!g || !fits(me, ledge) || g.y > env.H) continue;
    const spot = { ledge, dx: at - g.x1, rest }, s = spotScale(me, spot), half = marginOn(me, g, s);
    const [lo, hi] = restOnScreen(me, s, g.x1 + half, g.x2 - half, half);
    if (g.x2 - g.x1 < 2 * half || at < lo - 0.5 || at > hi + 0.5 || busyIn(bodyAt(me, at, g.y, s)) || !visibleOn(ledge, at, g.y, s)) continue;
    if (freeBeside(me)(at, at, g.y, s).length) return spot;
  }
  return null;
}

// Onto the page at that point from its first frame on, without a puff, a hop or a trip; or not at all. True once it is drawn
// there. `newest()`: whether nothing newer was asked of it while this loaded.
export async function putAt(page, id, place, newest, order = {}) {
  const { runtime } = page, there = wanted(place);
  if (!newest()) return false;                               // (also when they were stopped while this part loaded)
  await runtime.ready([id]);
  const me = runtime.inspect.all[id];
  if (!me || !newest() || cast.includes(me)) return false;
  const entered = spotAt(page, me, there);
  if (!entered || !runtime.commands.enter(id, { spot: entered })) return false;
  // A paused page may change completely before the next frame. Withdraw the entry before it
  // can be drawn elsewhere, and confirm only a successful frame at the requested spot.
  return new Promise((resolve, reject) => {
    function done(ok, error) {
      for (const off of offs) off();
      delete order.cancel;
      if (!ok && cast.includes(me)) runtime.commands.remove(id);
      if (error) reject(error); else resolve(ok);
    }
    function check(drawn) {
      try {
        const spot = newest() && !page.canvas?.hidden && isShown(there.el) && spotAt(page, me, there);
        if (!spot) return done(false);
        const point = spotPoint(me, spot);
        if (!point || me.anchor !== entered || spot.ledge.id !== entered.ledge.id || !cast.includes(me)
          || !me.alpha || me.riding || Math.abs(me.x - point.x) > 0.5 || Math.abs(me.y - point.y) > 0.5) return done(false);
        if (drawn) done(true);
      } catch (e) { done(false, e); }
    }
    order.cancel = () => done(false);
    // (Sent off before that, in Hidden or a pause: whoever has it come back since wants it wherever it is then.)
    const offs = [runtime.on('draw', () => check(false)), runtime.on('drawn', () => check(true)), runtime.on('destroy', order.cancel),
      runtime.on('change', c => { if ((c.type === 'onScreen' || c.type === 'visit') && c.id === id && !c.on) done(false); })];
  });
}

// Whether it is at that very point now. (While it was on its way its place can have become shorter, by something that lies over
// it: then it comes down elsewhere on it.)
const NEAR = 2;                                          // so many CSS pixels off still count
const isAt = (page, me, { el, x }) => page.world.startIds(el).includes(me.anchor?.ledge.id) && Math.abs((spotPoint(me, me.anchor)?.x ?? Infinity) - boxOf(el).left - x) <= NEAR;

// There by one of its ways to travel, or by whichever it would take itself (`way` is 'far'), as a Show me. True once it has
// arrived; false as soon as it won't: its place is gone, it was picked up or sent off, or something newer was asked of it.
// `was`: whether it was on the page when this was asked for, before anything loaded (one sent off since stays away).
export async function goTo(page, id, way, request, was = false) {
  const { signal, runtime } = page;
  if (signal?.aborted) return false;
  if (way === 'snowman') {
    const job = page.builds.begin('build', request.tell);
    if (!job) return false;
    try { return await build(page, job, request, id); }
    finally { if (!job.scene) job.end(); }
  }
  const { place, ...options } = request, there = wanted(place);
  if (!await waitForFile(runtime.ready([id]).then(() => true), signal)) return false;
  const me = runtime.inspect.all[id];
  if (signal?.aborted || !me || (was && !cast.includes(me))) return false;
  const isAny = way === 'far';
  if (!isAny && !Object.hasOwn(WAYS, way) && !ownTravel(me.design).includes(way)) throw new Error(`"${way}" isn't one of its ways to travel: only those go to a place.`);
  let arrived = false, isOver = false;
  return new Promise((resolve, reject) => {
    const off = [], over = (tell, value) => { isOver = true; for (const end of off) end(); tell(value); }, ends = () => over(resolve, arrived);
    // (Heard of at once, not in the next frame: none comes while the page is out of sight. A visitor that has arrived leaves again by itself.)
    off.push(runtime.on('destroy', ends), runtime.on('change', c => { if ((c.type === 'onScreen' || c.type === 'visit') && c.id === id && !c.on) ends(); }),
      runtime.on('frame', () => { if (me.held || (arrived && me.riding)) ends(); }));   // (its place left the screen right after: it goes with it, for as long as that takes)
    page.showMe(id, way, { ...options, ended: () => isOver, async step(g) {
      try {
        const isOwn = !isAny && isPlayName(way), spot = spotAt(page, me, isOwn ? { ...there, rest: 'stand' } : there);
        if (!spot || (way === 'parachute' && spotPoint(me, spot).y < me.y + 4 * me.s)) return;   // (one of those only goes down)
        if (isOwn && !ability(way)?.goes?.(me, spot)) return;
        await travelTo(spot, g, isAny ? undefined : way, isAny || way === 'hop');   // (with the hop somebody drew for it, as in a Show me)
        arrived = isAt(page, me, there);                       // (whatever has become of `spot`: a surface can be given anew while it lands)
      } finally { if (!arrived) ends(); }
    } }).then(ends, e => over(reject, e));
  });
}

// ---------- a snowman ----------
// Two who are here build one at that very point, with the engine's own way of doing it and a little snow that comes for it (engine/weather/scene.js, a file of its own: only a page
// that asks loads it). True once it stands there, whole; false when it doesn't come to that, or the file can't be had: nobody is taken away from the visitor's hand, a nap or a duel for it.
const loadScene = signal => waitForFile(import('../engine/weather/scene.js').catch(() => null), signal), SIZES = ['big', 'small', 'tiny'];
export const bringSnowman = async page => !!await loadScene(page.signal);

export async function build(page, job, { place, with: friend, size = null, heap, after = null, foot }, id) {
  const there = wanted(place), mark = foot && wanted(foot, 'foot');
  if (size !== null && !SIZES.includes(size)) throw new Error(`size is one of ${SIZES.join(', ')}.`);
  if (after !== null && !(Number.isFinite(after) && after >= 0)) throw new Error('after is a number of milliseconds, 0 or more.');
  const { runtime, builds } = page, { signal, tell } = job;
  const live = () => !signal.aborted && page.motion !== 'hidden';
  if (!live()) return false;
  const part = await loadScene(signal), old = builds.placed?.scene;
  if (!part || !live()) return false;
  // A hill alone can go straight away when the page already paints another over it.
  if (old?.leaving) {
    if (heap?.lies && !old.now().men.length) old.ends();
    else await waitForFile(old.gone, signal, 0);
  }
  if (!live()) return false;
  const moves = page.motion === 'moving';
  const scene = begins(page, part, [id, friend], there, mark, { size, heap, after });
  if (!scene) return false;
  if (!live()) { scene.ends(); return false; }
  job.scene = scene;
  job.remove = async () => {
    if (job.drawn && page.motion === 'moving') scene.takeAway(); else scene.ends();
    if (!scene.isOnStage()) {
      release();
      runtime.commands.redraw();                // the last picture can stay up through a pause
    }
    await scene.gone;
    return true;
  };
  builds.placed = job;

  // The scene can finish inside a draw which the runtime has to discard.
  // Wait for both its own answer and a successful drawing of this very man.
  let finished = false, seen = false, stands = false, resolve;
  const answer = new Promise(done => { resolve = done; });
  function confirm() {
    if (!stands && seen && finished && live() && !scene.leaving && scene.isOnStage()) {
      stands = job.drawn = true;
      resolve(true);
      tell?.('stands');
    }
  }
  const offs = [
    runtime.on('destroy', () => { builds.stop(); scene.ends(); }),
    page.on('change', () => {
      if ((page.motion === 'hidden' || (moves && page.motion === 'still')) && (!stands || scene.leaving)) scene.ends();
    }),
    runtime.on('drawn', () => {
      if (!scene.isOnStage() || scene.leaving) return;
      const { heap, men } = scene.now();
      if (stands && !men.some(man => !man.headless)) return scene.ends();
      if (!live()) return;
      if (!job.drawn && heap.strip?.bare === false) { job.drawn = true; tell?.('hill'); }
      seen = men.some(man => !man.site && !man.headless);
      confirm();
    }),
  ];
  signal.onabort = () => resolve(false);
  scene.built.then(is => {
    if (!is) { job.end(); resolve(false); }
    else { finished = true; confirm(); }
  });
  function release() {
    if (builds.placed === job) builds.placed = null;
    job.end();
  }
  scene.gone.then(() => {
    signal.onabort = null;
    release();
    for (const off of offs) off();
    resolve(false);
    if (stands) tell?.('lost');
  });
  return answer;
}
function begins(page, part, ids, { el, x }, mark, options) {
  const who = ids.map(one => cast.find(me => me.design.id === one));
  if (who[0] === who[1] || !who.every(canCome)) return null;
  const on = page.world.startIds(el), ledge = discoverLedges().find(one => on.includes(one.id)), q = ledge?.geom(), box = boxOf(el);
  if (!q) return null;
  // (Where its foot is, also out of view: as far from the element's upper left corner as now. Null once that isn't there any more, or doesn't reach so far. Once it is built, that is for `foot` alone to say, if there is one.)
  const over = q.y - box.top, onMark = () => { const { left, top } = boxOf(mark.el); return isShown(mark.el) ? { x: left + mark.x, y: top } : null; };
  let where = () => { const { left, top, width } = boxOf(el); return width >= x && x >= 0 && isShown(el) ? { x: left + x, y: top + over } : null; };
  const isMoving = () => page.motion === 'moving', run = (...how) => isMoving() && page.runtime.commands.runGroup(...how);
  const scene = part.build({ ...options, who, ledge, x: box.left + x, foot: () => where(), within: () => (where === onMark ? page.world.idsAround(mark.el) : null), still: !isMoving(),
    stays: me => page.regions.some(r => r.id === me.design.id && r.onHold), run });
  if (mark) scene?.built.then(is => { if (is) where = onMark; });
  return scene;
}
const boxOf = el => Element.prototype.getBoundingClientRect.call(el);
const isShown = el => el.isConnected && (el.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) ?? true);
const canCome = me => me?.alpha > 0 && !me.held && !me.sleeping && !me.atHome && !me.riding && !me.evil && !duelOn()?.fighters.includes(me);
// Remove only the scene captured at the time of the request.
export async function snowman(page) {
  return page.builds.stop('build')?.remove() ?? true;
}

// ---------- a party ----------
// Everybody dances from the first beat, without somebody setting up a speaker and lamps first, until the page ends it or its
// time is up. The dancing is the engine's (engine/together.js), another part of the script, which the runtime brings. Until it's
// here the party is on, but nobody is taken away from what they do; where it can't be had, it ends without anybody having danced.
const BEAT = 500, SLOWEST = 2000, FASTEST = 300;      // ms from one beat to the next: usual, at most, at least
const LASTS = 24000;                                  // ms of a party when the page doesn't say
const NOBODY = 5000;                                  // ms without a single dancer after which it is over
let current = null;                                   // the one that is on: { runtime, over, end }

// party(page, { ms, beat }): resolves once the last one has stopped, to the ids of all who danced. One that is on goes on, and
// this waits for its end. party(page, false) ends it; with none on, it brings what the next one needs (not in Still or Hidden,
// where there is none).
export function party(page, options) {
  const on = current?.runtime === page.runtime ? current : null;
  if (options === false) { if (on) on.end(); else if (page.runtime.getOptions().alive) page.runtime.commands.bringTogether(); }
  else if (!on?.live()) return begin(page, options || {});
  return on ? on.over : Promise.resolve([]);
}

function begin({ runtime, emit }, { ms, beat }) {
  const beatMs = Number.isFinite(beat) ? clamp(beat, FASTEST, SLOWEST) : BEAT, lasts = ms > 0 ? ms : LASTS;
  const dancing = new Set(), danced = new Set();
  const moving = () => runtime.getOptions().alive;           // (not in Still, which is also how less motion is wished for, nor in Hidden)
  let live = true, first = null, seen = clockNow(), told, dance = null;
  const over = new Promise(resolve => { told = resolve; });
  // What the dance needs to know of its party. (Nobody is its host: that one would play a speaker.)
  const music = { host: null, beatMs, live: () => live, beat: now => { const at = Math.max(0, now - first) / beatMs; return { n: Math.floor(at), f: at % 1 }; } };
  const mine = { runtime, over, live: () => live, end };

  // Whoever leads its own life just now leaves what it is doing for this, also a nap, and so does one that watches a duel. One
  // on its way somewhere arrives first; one held, in a duel or a game, in a Show me or on the page's hold finishes that first.
  const invited = me => can(me, 'party.join') && !keepsStill(me);
  const own = me => me.living === me.gen || !!duelOn()?.watchers.has(me);
  const comes = me => own(me) && me.anchor && !me.atHome && !me.held && !(me.moving && (me.dest || me.along));

  function join(me) {
    runtime.commands.run(me, async g => {
      if (!live) return;                                     // (it ended before this began)
      if (first === null) { first = clockNow(); emit('party', { on: true }); }
      dancing.add(me); danced.add(me.design.id);
      me.dancing = true;
      pulse(me, 'stretch');
      try { await dance(g, music); } finally { me.dancing = false; dancing.delete(me); finish(); }
      if (!moving()) return;
      fx.heart(me.x, me.y - 9 * me.s, me.s);
      await happyHop(g, 1);
    });
  }
  // Also those who come free only later: whoever comes onto the page, lands or is let go of.
  function frame() {
    if (!live) return;
    const now = clockNow(), guests = cast.filter(invited);
    if (dancing.size || !dance) seen = now;
    if (!guests.length || now - seen > NOBODY || (first !== null && now - first >= lasts)) { end(); return; }
    if (dance) guests.filter(comes).forEach(join);
  }
  function end() { live = false; finish(); }
  function finish() {
    if (live || dancing.size || !told) return;
    for (const off of offs) off();
    if (current === mine) current = null;
    const ids = [...danced], tell = told;
    told = null;
    if (first !== null) emit('party', { on: false, ids });
    tell(ids);
  }
  // Over at once, with nobody finishing their step: they are gone, or hold still now (out of sight no frame would come to say so).
  const cut = () => { dancing.clear(); end(); };
  const offs = [runtime.on('frame', frame), runtime.on('destroy', cut), runtime.on('change', () => { if (!moving()) cut(); })];
  current = mine;
  if (moving() && cast.length) runtime.commands.bringTogether().then(code => { dance = code?.dance ?? null; if (!dance) end(); }); else cut();
  return over;
}
