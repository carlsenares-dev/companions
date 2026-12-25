// What only a page's own script has them do, at a point or a moment it says itself: stand exactly there (setOnScreen with a
// `place`), go there (showMe with a `place`), and dance together (party). A part of its own (on-demand.js loads it), because
// few pages ask. `page` is what runs on the page just now (embed.js).
import { happyHop } from '../engine/acts.js';
import { keepsStill } from '../engine/activity.js';
import { can, ownTravel } from '../engine/catalog.js';
import { clockNow } from '../engine/clock.js';
import { freeBeside } from '../engine/apart.js';
import { arrive, bodyAt, cast, fits, marginOn, onScreen, pulse, snapShape, spotPoint, spotScale } from '../engine/companion.js';
import { clamp, env } from '../engine/core.js';
import { duelOn } from '../engine/duel.js';
import * as fx from '../engine/particles.js';
import { WAYS, travelTo } from '../engine/travel.js';
import { busyIn, discoverLedges, visibleOn } from '../engine/world.js';

// ---------- a point of the page ----------
// place: { on, x, rest }: `on` an element or a selector, `x` how far from its left edge, in CSS pixels. A place that can't
// be meant is the page's mistake: it throws.
function wanted({ on, x, rest } = {}) {
  let el = on;
  if (typeof on === 'string') {
    try { el = document.querySelector(on); } catch { throw new Error(`place.on "${on}" is not a valid selector.`); }
    if (!el) throw new Error(`place.on "${on}" matches nothing.`);
  }
  if (!(el instanceof Element)) throw new Error('place.on is an element or a selector.');
  if (!Number.isFinite(x)) throw new Error('place.x is a number of pixels from the left edge of the element.');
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
    const [lo, hi] = onScreen(me, s, g.x1 + half, g.x2 - half);
    if (g.x2 - g.x1 < 2 * half || at < lo - 0.5 || at > hi + 0.5 || busyIn(bodyAt(me, at, g.y, s)) || !visibleOn(ledge, at, g.y, s)) continue;
    if (freeBeside(me)(at, at, g.y, s).length) return spot;
  }
  return null;
}

// Onto the page at that point from its first frame on, without a puff, a hop or a trip; or not at all. True once it is drawn
// there. `newest()`: whether nothing newer was asked of it while this loaded.
export async function putAt(page, id, place, newest) {
  const { runtime } = page, there = wanted(place);
  if (!newest()) return false;                               // (also when they were stopped while this part loaded)
  await runtime.ready([id]);
  const me = runtime.inspect.all[id];
  if (!me || !newest() || cast.includes(me)) return false;
  const spot = spotAt(page, me, there);
  if (!spot || !runtime.commands.enter(id, { side: 'top' })) return false;
  arrive(me, spot); snapShape(me);
  runtime.commands.run(me, async () => {});
  return new Promise(resolve => {
    const done = () => { for (const off of offs) off(); resolve(cast.includes(me)); };
    const offs = ['drawn', 'destroy'].map(name => runtime.on(name, done));
  });
}

// There by one of its ways to travel, as a Show me. True once it has arrived.
export async function goTo(page, id, way, { place, ...options }) {
  const { runtime } = page, there = wanted(place);
  await runtime.ready([id]);
  const me = runtime.inspect.all[id];
  if (!me) return false;
  if (!Object.hasOwn(WAYS, way) && !ownTravel(me.design).includes(way)) throw new Error(`"${way}" isn't one of its ways to travel: only those go to a place.`);
  let arrived = false;
  await page.showMe(id, way, { ...options, async step(g) {
    const spot = spotAt(page, me, there);
    if (!spot || (way === 'parachute' && spotPoint(me, spot).y < me.y + 4 * me.s)) return;   // (one of those only goes down)
    await travelTo(spot, g, way);
    arrived = me.anchor === spot;
  } });
  return arrived;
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
  if (moving()) runtime.commands.bringTogether().then(code => { dance = code?.dance ?? null; if (!dance) end(); }); else cut();
  return over;
}
