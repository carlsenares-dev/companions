// The weather on this screen: what is chosen, and the one that makes it. The host brings the module (`load`); README.md
// (Weather) says what that has to give. It's asked for once weather is wanted while the runtime runs with somebody on
// screen, and only called for a frame with somebody on it. Whatever goes wrong in there ends the weather until the choice
// changes, and costs the companions nothing.
import { cast } from '../engine/companion.js';
import { clamp } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { SHOWER_AGO, WEATHER_PILES, beginsSnow, helpingsOf, isWeather, knowsOften, oneMore, snowsAlways } from '../engine/weather-options.js';
import { SNOW_TIMES } from '../engine/weather/snow-times.js';
import { beganAt, snowsUntil, snowToStop } from '../engine/weather/showers.js';
import { report } from './clock.js';

// Where each choice is saved, in this order: whoever hears of a kind from the store has the rest by then.
const KEYS = { started: 'weather.started', more: 'weather.more', often: 'weather.often', piles: 'weather.piles', balls: 'weather.balls', bottom: 'weather.bottom', overFull: 'weather.overFull', kind: 'weather' };
const HINTED = 'weather.hinted';             // whether a person has thrown a snowball: from then on nobody says how any more
// Thrown out of draw() when the weather failed, and is gone: the frame has to be drawn again without it.
export const WEATHER_GONE = new Error('The weather failed.');
const { heaps: clearsIn } = SNOW_TIMES.clearing;
function timesOf(value) {
  const [, start, end] = /^(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?$/.exec(String(value ?? '')) ?? [];
  const started = Number(start ?? 0), ended = Number(end ?? 0);
  return Number.isFinite(started) && Number.isFinite(ended) ? { started, ended } : { started: 0, ended: 0 };
}

// `things(failed)` opens a group of things that can be grabbed (things.js), `hittable(me, at)` and `strike(me, reaction, failed)`
// are for what hits a companion (strike.js). `hinting()`: the host has a hint of its own to say. `dances()`: engine/together.js, with
// what everybody dances, or null while that isn't here. `failed(text)` hears that it ended with an error.
export function createWeatherSlot({ load, store, idle, resting, saving, hinting = () => false, dances = () => null, things, hittable, strike, failed: tell = () => {} }) {
  // As saved. A name this version doesn't know (a newer one's) stays saved and counts as the default.
  const saved = {};
  for (const field of Object.keys(KEYS)) saved[field] = store.get(KEYS[field]);
  let times = timesOf(saved.started);
  const endAt = wall => times.ended <= wall + 1000 ? times.ended : 0;
  const on = () => isWeather(saved.kind), balls = () => String(saved.balls) !== 'false';
  const often = () => knowsOften(saved.often) ? saved.often : 'sometimes';
  // (`more` is saved with the `started` it is for: the two can come from another page one after the other, and until both are here it is none.)
  const options = (wall = Date.now()) => ({
    kind: on() ? saved.kind : 'off',
    often: often(),
    started: times.started,
    ended: endAt(wall),
    more: times.started > endAt(wall) ? helpingsOf(saved.more, times.started) : 0,
    piles: WEATHER_PILES.includes(saved.piles) ? saved.piles : 'slowly',
    balls: balls(),
    bottom: String(saved.bottom) === 'true',
    overFull: String(saved.overFull) === 'true',
  });
  // The same with the names as they are saved, also those this version doesn't know: what a way back puts there again.
  const chosen = () => ({ ...options(), ...Object.fromEntries(['kind', 'often', 'piles'].filter(field => saved[field] != null).map(field => [field, saved[field]])) });
  // For a Show me there is weather as long as that lasts, whatever is chosen: nothing of it is saved, and options() stays what a person chose.
  let shows = 0, since = null;               // how many want that now, and when it began to snow for them (null: as chosen)
  const wanted = () => on() || shows > 0;
  const clears = (wall, ended) => ended > 0 && wall < ended + clearsIn && !((since ?? times.started) > ended && (since ?? times.started) <= wall)
    && !(on() && snowsUntil(wall, often(), 0, ended) > wall);
  const asked = wall => (shows ? { ...options(wall), ...(since !== null && { started: since, more: 0 }), ...(!on() && { kind: 'snow', often: 'rarely', balls: false }) } : options(wall));

  let make = null, loading = false;          // the module's createWeather, once it's here
  let it = null, told = false;               // the one it made, and whether that knows the latest choice
  let grabs = null, wentOff = null;          // its things; and what was switched off since it was told, as options
  let toldEnd = 0, wasClearing = false;
  let failed = false, stepped = null;        // stepped: the time of the frame it has stepped in
  let choice = 0;                            // counts the changes of the choice
  let changed = null;                        // when it changed for the first time since the one it made was told (wall clock; null: it wasn't)
  let settling = null;                       // the shower whose snow is to be seen settling once it is told of that, by its `started`

  // Since when it snows, for a choice that begins a snowfall: from now on. Where it snows already, from now on without a break, it is the snowfall there is, with what somebody asked for in it.
  function startsAt(wall) {
    const { kind, often, started, ended } = options(wall), now = Math.max(wall, ended + 1);
    if (kind === 'off' || !(snowsUntil(wall, often, started, ended) > wall)) return now;
    const began = beganAt(wall, often, started, ended);
    return started >= began && started <= wall ? started : began;
  }
  // Each field on its own. Switched on without a time, a shower begins now; and so does snow without a break (beginsSnow in weather-options.js). (`more` as a number, as options() gives it, is for the shower there is then.)
  function set(next) {
    const wall = Date.now(), before = endAt(wall);
    if (next.started == null && beginsSnow(options(wall), next)) next = { ...next, started: startsAt(wall) };
    if (next.started != null || next.ended != null) {
      const read = timesOf(next.started ?? times.started), paired = typeof next.started === 'string' && next.started.includes(':');
      const ended = next.ended != null ? timesOf(next.ended).started : paired ? read.ended : before;
      times = { started: read.started, ended };
      next = { ...next, started: ended ? `${read.started}:${ended}` : read.started };
    }
    if (typeof next.more === 'number') next = { ...next, more: `${times.started}:${next.more}` };
    for (const field of Object.keys(KEYS)) {
      if (next[field] == null) continue;
      saved[field] = next[field];
      store.set(KEYS[field], String(next[field]));
    }
    told = failed = false; choice++; changed ??= wall;
    // Off, or without balls, its things are gone at once, also while paused, out of the hand too. It hears of that before
    // anything newer (step).
    if (!on()) wentOff = { ...wentOff, kind: 'off' };
    if (!balls()) wentOff = { ...wentOff, balls: false };
    const ended = endAt(wall);
    if (ended > before && since !== null && since <= ended) since = null;
    if (!on() || !balls() || ended > before) grabs?.clear();
  }

  async function bring() {
    loading = true;
    const asked = choice;
    try {
      make = (await load()).createWeather;
      if (!make) throw new Error('The weather module has no createWeather.');
    } catch (e) { if (load && asked === choice) fail(e); }   // (chosen anew meanwhile: asked for once more, for that choice)
    loading = false;
  }
  // The module's code for a Show me: null when it can't be had. (With that it can snow from the next frame on.)
  const code = async () => { try { const module = await load?.() ?? null; make ??= module?.createWeather ?? null; return module; } catch (e) { report(e); return null; } };
  // It has melted away, or failed (with an error), or the runtime goes.
  function end(error) {
    const was = it;
    it = null; told = false; wentOff = null; toldEnd = 0; wasClearing = false;
    grabs?.close(); grabs = null;
    try { was?.destroy(); } catch (e) { error ??= e; }
    delete hooks.weather;                    // (its own to take away, but it may not have come to that)
    if (error) { failed = true; tell(report(error)); }
  }
  // The hint is due until a person has thrown one, on any page, whatever is saved for that. Set again at each throw: a host
  // whose last save failed gets another try.
  const hinted = () => ![null, 'false'].includes(store.get(HINTED));
  const hintDue = () => !hinted() && !hinting();
  const hintDone = () => store.set(HINTED, hinted() ? store.get(HINTED) : 'true');
  const fail = error => end(error ?? new Error('The weather failed without a reason.'));
  function begin() {
    const oops = e => (grabs === mine && it ? fail(e) : report(e));   // (it's on its way out, or not there yet: only said)
    const mine = grabs = things(oops);
    wentOff = null;
    return make({ cast: () => cast, idle, resting, saving, wallNow: () => Date.now(), report, hintDue, hintDone, dances,
      things: { add: thing => { const wall = Date.now(); if (on() && balls() && !clears(wall, endAt(wall))) mine.add(thing); }, remove: mine.remove, open: mine.open, lets: mine.lets },
      hittable, strike: (me, reaction) => grabs === mine && strike(me, reaction, oops) });
  }
  // There is weather until over() is called. Where it is off it snows from now on; where it is on, only once falls(me) says that this one is in its place, if none lies there and it doesn't snow by
  // then anyway.
  function show() {
    const snows = () => { const wall = Date.now(); since = Math.max(wall, endAt(wall) + 1); told = false; };
    const wall = Date.now();
    if (!shows++ && (!on() || clears(wall, endAt(wall)))) snows();
    let over = false;
    return {
      falls(me) { if (!over && since === null && !it?.lies?.(me) && !hooks.weather?.snows?.()) snows(); },
      // (Switched off meanwhile, it was told of snow as long as that lasted.)
      over() { if (!over && !--shows) { if (since !== null || !on()) told = false; since = null; } over = true; },
    };
  }
  // When a shower that is asked for now begins, for its `started`: `ago` ms before this, and then its snow is to be seen settling. (That is said here only: whoever else hears of that `started`, another
  // page or this one the next time, shows all of the snow at once.) Null where it snows always, and has for as long as that, or more was asked for in it (that is saved for the `started` there is).
  function begins(ago) {
    const wall = Date.now(), before = clamp(Number(ago) || 0, 0, SHOWER_AGO), started = Math.max(wall - before, endAt(wall) + 1), now = options(wall);
    if (snowsAlways(now) && (now.started <= started || now.more)) return null;
    settling = started < wall ? started : null;
    return started;
  }
  // What to choose for more snow now (weather-options.js), or null while it's off.
  const adds = () => (on() ? oneMore(options(), Date.now()) : null);
  const stops = () => {
    const wall = Date.now();
    return load && cast.length && snowToStop(options(wall), wall).canStop ? { ended: wall } : null;
  };
  // Each frame, once the world was read and before anybody moves.
  function step(now) {
    if (it && !cast.length && !wanted()) end();        // (nobody sees it clear away; left as it is, it would count as going on until somebody comes)
    if (!load || failed || !cast.length || !(it || wanted())) return;
    const wall = Date.now(), ended = endAt(wall), clearing = clears(wall, ended), newStop = ended > 0 && ended !== toldEnd;
    if (!it && clearing) return;
    if (!make) { if (!loading) bring(); return; }
    stepped = now;
    try {
      // When nobody saw it clear away, begin with a clean field. A new shower can have fallen in the meantime.
      if (it && (newStop || wasClearing) && ended > 0 && wall >= ended + clearsIn) end();
      const offFirst = it && newStop && !clearing;
      it ??= begin();
      if (!told || toldEnd !== ended || wasClearing !== clearing) {
        const missed = wentOff;
        told = !offFirst; wentOff = null;
        if (missed && on() && !offFirst && !clearing && (missed.kind || balls())) it.set({ ...options(wall), ...missed });
        const next = asked(wall);
        if (offFirst || clearing) next.kind = 'off';
        it.set(next, { settles: next.started === settling, changed });      // (nothing is told while paused: what fell since then fell by the new choice)
        changed = null;
        if (next.kind !== 'off' && next.started === times.started) settling = null;      // (not while it only knows the shower of a Show me: once that is over it hears of the one that was asked for)
        toldEnd = ended; wasClearing = clearing;
      }
      it.step(now);
      if ((!wanted() || clearing) && it.over()) end();
    } catch (e) { fail(e); }
  }
  // One of its layers: 'drawBehind', 'drawFeet' or 'drawFront'.
  function draw(layer, now) {
    if (!it || stepped !== now || !cast.length) return;
    try { it[layer](now); } catch (e) { fail(e); throw WEATHER_GONE; }
  }
  // What the next frame needs, for a host that paces its frames.
  function level() {
    if (!it || !cast.length) return 'still';
    if (!told) return 'active';
    try { return it.level(); } catch (e) { fail(e); return 'active'; }   // (the next one, without it, comes soon)
  }
  // What there is of it now, for a measurement (null: no weather, or one that doesn't say).
  const counts = () => it?.counts?.() ?? null;
  function destroy() { load = null; end(); }

  return { on, options, chosen, set, begins, adds, stops, show, step, draw, level, counts, code, destroy };
}
