// The weather on this screen: what is chosen, and the one that makes it. The host brings the module (`load`); README.md
// (Weather) says what that has to give. It's asked for once weather is wanted while the runtime runs with somebody on
// screen, and only called for a frame with somebody on it, or on another screen of the host's. Whatever goes wrong in there ends the weather until the choice
// changes, and costs the companions nothing.
import { cast } from '../engine/companion.js';
import { clamp } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { SHOWER_AGO, SNOW_AT_YOU, WEATHER_PILES, beginsSnow, helpingsOf, isWeather, knowsOften, oneMore, snowsAlways } from '../engine/weather-options.js';
import { SNOW_TIMES } from '../engine/weather/snow-times.js';
import { beganAt, snowsUntil, snowToStop, snowedBetween } from '../engine/weather/showers.js';
import { report } from './clock.js';

// Where each choice is saved, in this order: whoever hears of a kind from the store has the rest by then.
// (`once` is read only here: mode-weather.js. Nothing of this page writes it, and the website has no modes.)
const KEYS = { ...(!import.meta.companionsEmbed && { once: 'weather.once' }), started: 'weather.started', more: 'weather.more', often: 'weather.often', piles: 'weather.piles', balls: 'weather.balls', atYou: 'weather.atYou', bottom: 'weather.bottom', overFull: 'weather.overFull', calm: 'weather.calm', kind: 'weather' };
const HINTED = 'weather.hinted';             // whether a person has thrown a snowball: from then on nobody says how any more
// Thrown out of draw() when the weather failed, and is gone: the frame has to be drawn again without it.
export const WEATHER_GONE = new Error('The weather failed.');
const { heaps: clearsIn } = SNOW_TIMES.clearing;
const SETTLES = 60000;                      // ms after a snowfall: until then the hills still take on their form (engine/weather/snow.js, hills)
function timesOf(value) {
  const [, start, end] = /^(\d+(?:\.\d+)?)(?::(\d+(?:\.\d+)?))?$/.exec(String(value ?? '')) ?? [];
  const started = Number(start ?? 0), ended = Number(end ?? 0);
  return Number.isFinite(started) && Number.isFinite(ended) ? { started, ended } : { started: 0, ended: 0 };
}

// `things(failed)` opens a group of things that can be grabbed (things.js), `hittable(me, at)` and `strike(me, reaction, failed)`
// are for what hits a companion (strike.js). `hinting()`: the host has a hint of its own to say. `dances()`: engine/together.js, with
// what everybody dances, or null while that isn't here. `elsewhere()`: somebody is on another screen (README.md). `bigSnow` is the host's word on the big snowballs (README.md), null without. `failed(text)` hears that it ended with an error.
export function createWeatherSlot({ controls, bigSnow = null, load, store, idle, resting, saving, hinting = () => false, dances = () => null, elsewhere = () => false, things, hittable, strike, failed: tell = () => {} }) {
  // As saved. A name this version doesn't know (a newer one's) stays saved and counts as the default.
  const saved = {};
  for (const field of Object.keys(KEYS)) saved[field] = store.get(KEYS[field]);
  let times = timesOf(saved.started);
  const endAt = wall => times.ended <= wall + 1000 ? times.ended : 0;
  const balls = () => String(saved.balls) !== 'false';
  // (`more` is saved with the `started` it is for: the two can come from another page one after the other, and until both are here it is none.)
  const options = (wall = Date.now()) => ({
    kind: isWeather(saved.kind) ? saved.kind : 'off',
    ...(saved.calm && { calm: saved.calm }),
    often: knowsOften(saved.often) ? saved.often : 'sometimes',
    started: times.started,
    ended: endAt(wall),
    more: times.started > endAt(wall) ? helpingsOf(saved.more, times.started) : 0,
    piles: WEATHER_PILES.includes(saved.piles) ? saved.piles : 'slowly',
    balls: balls(),
    atYou: SNOW_AT_YOU.includes(saved.atYou) ? saved.atYou : 'all',
    bottom: String(saved.bottom) === 'true',
    overFull: String(saved.overFull) === 'true',
  });
  // The same with the names as they are saved, also those this version doesn't know: what a way back puts there again.
  const chosen = () => ({ ...options(), ...Object.fromEntries(['kind', 'often', 'piles', 'atYou'].filter(field => saved[field] != null).map(field => [field, saved[field]])) });
  let rules, settling = null;
  const inForce = (wall = Date.now()) => rules ? rules.apply(options(wall)) : options(wall);
  const on = () => isWeather(rules ? rules.kind() : saved.kind);
  // A Show me borrows its snow until the last one ends.
  let shows = 0, since = null;
  const wanted = () => on() || shows > 0;
  // Somebody is here, or on another screen of the same computer: then it snows here as well.
  const somebody = () => cast.length > 0 || (!import.meta.companionsEmbed && elsewhere());
  function clears(wall, ended) {
    if (rules && shows) return false;
    if (rules?.clearing(wall)) return true;
    if (!ended || wall >= ended + clearsIn) return false;
    const now = inForce(wall), start = since ?? now.started;
    return !(start > ended && start <= wall) && !(on() && snowsUntil(wall, now.often, 0, ended) > wall);
  }
  function asked(wall) {
    const next = inForce(wall);
    if (shows) {
      if (since !== null) Object.assign(next, { started: since, more: 0 });
      if (!on()) Object.assign(next, { kind: 'snow', often: 'rarely', balls: false });
      if (rules) rules.show(next, wall);
    } else rules?.thaw(next, wall, toldEnd);
    return next;
  }

  let make = null, loading = false;          // the module's createWeather, once it's here
  let it = null, told = false;               // the one it made, and whether that knows the latest choice
  let grabs = null, wentOff = null;          // its things; and what was switched off since it was told, as options
  let toldEnd = 0, wasClearing = false;
  let failed = false, stepped = false;       // stepped: whether it has in the latest frame
  let choice = 0;                            // counts the changes of the choice
  let changed = null;                        // when it changed for the first time since the one it made was told (wall clock; null: it wasn't)

  // Each field on its own. Switched on without a time, a shower begins now; and so does snow without a break (beginsSnow in weather-options.js). (`more` as a number, as options() gives it, is for the shower there is then.)
  function set(next, received = false) {
    const wall = Date.now(), before = endAt(wall);
    if (!received && next.started == null && controls) next = host.edit(next, wall);
    if (next.started != null || next.ended != null) {
      const read = timesOf(next.started ?? times.started), paired = typeof next.started === 'string' && next.started.includes(':');
      const ended = next.ended != null ? timesOf(next.ended).started : paired || received ? read.ended : before;
      times = { started: read.started, ended };
      next = { ...next, started: ended ? `${read.started}:${ended}` : read.started };
    }
    if (typeof next.more === 'number') next = { ...next, more: `${times.started}:${next.more}` };
    for (const field of Object.keys(KEYS)) {
      if (next[field] == null) continue;
      saved[field] = next[field];
      if (!received) store.set(KEYS[field], String(next[field]));
    }
    tellAgain(wall, before, next, received);
  }
  function tellAgain(wall, before, next, received) {
    rules?.update(wall, next, !!it, received);
    told = failed = false; choice++; changed ??= wall;
    // Off, or without balls, its things are gone at once, also while paused, out of the hand too. It hears of that before
    // anything newer (step).
    if (!on() && !(rules && shows)) wentOff = { ...wentOff, kind: 'off' };
    if (!balls()) wentOff = { ...wentOff, balls: false };
    const ended = endAt(wall);
    if (ended > before && since !== null && since <= ended) since = null;
    if (rules && shows && !on()) since ??= Math.max(wall, ended + 1);
    if (!on() || !balls() || ended > before) grabs?.clear();
    if (rules && !on() && !shows) tellNow(wall);
  }
  function tellNow(wall) {
    try { it?.set(asked(wall)); } catch (e) { fail(e); }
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
    return make({ cast: () => cast, idle, resting, saving, wallNow: () => Date.now(), report, hintDue, hintDone, dances, bigSnow,
      things: { add: thing => { const wall = Date.now(); if (on() && balls() && !clears(wall, endAt(wall))) mine.add(thing); }, remove: mine.remove, open: mine.open, lets: mine.lets },
      hittable: rules ? (...args) => shows || !on() ? 'no' : hittable(...args) : hittable, strike: (me, reaction) => grabs === mine && strike(me, reaction, oops) });
  }
  // There is weather until over() is called. Where it is off it snows from now on; where it is on, only once falls(me) says that this one is in its place, if none lies there and it doesn't snow by
  // then anyway.
  function show() {
    const snows = () => { const wall = Date.now(); since = Math.max(wall, endAt(wall) + 1); told = false; };
    const wall = Date.now();
    if (!shows && rules) { rules.pause(); grabs?.clear(); told = failed = false; }
    if (!shows && (!on() || clears(wall, endAt(wall)))) snows();
    shows++;
    if (shows === 1 && rules) tellNow(wall);
    let over = false;
    return {
      falls(me) { if (!over && since === null && !it?.lies?.(me) && !hooks.weather?.snows?.()) snows(); },
      // (Switched off meanwhile, it was told of snow as long as that lasted.)
      over() {
        if (!over && !--shows) {
          rules?.over();
          if (rules || since !== null || !on()) told = false;
          since = null;
        }
        over = true;
      },
    };
  }
  // Each frame, once the world was read and before anybody moves.
  function step(now) {
    stepped = false;
    if (it && !somebody() && !wanted()) end();         // (nobody sees it clear away; left as it is, it would count as going on until somebody comes)
    else if (it && !cast.length) it.nobody?.();
    if (!load || failed || !somebody() || !(it || wanted())) return;
    const wall = Date.now(), ended = endAt(wall), clearing = clears(wall, ended), newStop = ended > 0 && ended !== toldEnd;
    if (!it && clearing) return;
    if (!make) { if (!loading) bring(); return; }
    stepped = true;
    try {
      // When nobody saw it clear away, begin with a clean field. A new shower can have fallen in the meantime.
      if (!(rules && shows) && (rules?.melted(wall) || it && !clearing && (newStop || wasClearing) && ended > 0 && wall >= ended + clearsIn)) end();
      if (rules && !it && !wanted()) return;
      const offFirst = it && newStop && !clearing && !(rules && shows);
      it ??= begin();
      if (!told || toldEnd !== ended || wasClearing !== clearing) {
        const missed = wentOff;
        told = !offFirst; wentOff = null;
        if (missed && on() && !offFirst && !clearing && (missed.kind || balls())) it.set({ ...inForce(wall), ...missed });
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
  // One of its layers: 'drawBehind', 'drawFeet' or 'drawFront'. (A frame can be drawn again later, also while paused.)
  function draw(layer, now) {
    if (!it || !stepped || !somebody()) return;
    try { it[layer](now); } catch (e) { fail(e); throw WEATHER_GONE; }
  }
  // What the next frame needs, for a host that paces its frames.
  function level() {
    if (!it || !somebody()) return 'still';
    if (!told) return 'active';
    try { return it.level(); } catch (e) { fail(e); return 'active'; }   // (the next one, without it, comes soon)
  }
  // What there is of it now, for a measurement (null: no weather, or one that doesn't say).
  const counts = () => it?.counts?.() ?? null;
  function destroy() { load = null; end(); }

  // A page job always supplies its own start. Only a host with settings
  // needs the commands and the distinction between an edit and a relay.
  const host = controls?.({ saved, options, inForce, endAt, set, tellAgain,
    available: () => load, somebody, level, made: () => it, due: () => !!load && !failed && (!!it || wanted()), settle: start => { settling = start; }, follow: value => { rules = value; } });
  const none = () => null;
  return { on, options, chosen, set, show, step, draw, level, counts, code, destroy,
    ...(host ?? { begins: none, adds: none, stops: none, needs: none }) };
}

export function weatherControls({ saved, options, inForce, endAt, set, tellAgain, available, somebody, level, made, due, settle, follow }) {
  let rules;
  // Since when it snows, for a choice that begins a snowfall: from now on. Where it snows already, from now on without a break, it is the snowfall there is, with what somebody asked for in it.
  function startsAt(wall) {
    const { kind, often, started, ended } = inForce(wall), now = Math.max(wall, endAt(wall) + 1);
    if (kind === 'off' || !(snowsUntil(wall, often, started, ended) > wall)) return now;
    const began = beganAt(wall, often, started, ended);
    return started >= began && started <= wall ? started : began;
  }
  // When a shower that is asked for now begins, for its `started`: `ago` ms before this, and then its snow is to be seen settling. (That is said here only: whoever else hears of that `started`, another
  // page or this one the next time, shows all of the snow at once.) Null where it snows always, and has for as long as that, or more was asked for in it (that is saved for the `started` there is).
  function begins(ago) {
    const wall = Date.now(), before = clamp(Number(ago) || 0, 0, SHOWER_AGO), started = Math.max(wall - before, endAt(wall) + 1), now = inForce(wall);
    if (snowsAlways(now) && (now.started <= started || now.more)) return null;
    settle(started < wall ? started : null);
    return started;
  }
  // What to choose for more snow now (weather-options.js), or null while it's off.
  function adds() {
    const wall = Date.now(), now = inForce(wall);
    if (!isWeather(now.kind)) return null;
    // A natural shower cut here can extend past now. Only a saved stop
    // can put a new request in the future.
    if (!snowsAlways(now)) now.ended = endAt(wall);
    const next = oneMore(now, wall);
    if (now.started !== options(wall).started && next.started == null) next.started = now.started;
    return next;
  }
  const stops = () => {
    const wall = Date.now();
    return available() && somebody() && snowToStop(inForce(wall), wall).canStop ? { ended: wall } : null;
  };
  // For a host that gives a screen with nobody on it only the frames it needs (also asked while it is paused): 'frames' while it snows and that is to be seen, or any of the snow changes; 'look' while what may lie there keeps
  // still or it snows and nothing of that shows, so that a frame is due only once something around it is another; null: there is nothing of it. What it will do is known from the clock.
  function needs() {
    if (!due() || !somebody()) return null;
    const wall = Date.now(), now = inForce(wall), it = made();
    if (it && level() !== 'still') return 'frames';
    if (!isWeather(now.kind)) return null;
    const { lies, melts } = SNOW_TIMES.melting;
    if (snowsUntil(wall, now.often, now.started, now.ended) > wall) return it?.brings?.() === false ? 'look' : 'frames';
    const { last } = snowedBetween(wall - lies - melts, wall, now.often, now.started, now.ended), ago = last === null ? Infinity : wall - last;
    if (!it) return last === null ? null : 'frames';
    if (!it.any?.()) return last === null ? null : 'look';
    return ago < SETTLES || ago >= lies ? 'frames' : 'look';
  }
  return {
    begins, adds, stops, needs, inForce,
    // Whether any of it is to be seen, in the air or lying.
    seen: () => !!made()?.any?.(),
    // Whether it may snow in that mode of the screen (null: in none). And null for an answer where there is no weather at all.
    snowsIn: mode => (available() ? isWeather(mode && rules ? rules.kind(null, mode) : saved.kind) : null),
    edit(next, wall) {
      const change = rules ? { ...next, kind: rules.kind(next) } : next;
      return beginsSnow(inForce(wall), change) ? { ...next, started: startsAt(wall) } : next;
    },
    read: next => set(next, true),
    follow(makeRules, stop) {
      rules = makeRules({ saved, options, inForce, snowsUntil, snowsAlways, snowedBetween, times: SNOW_TIMES, stop });
      follow(rules);
      // mode: the screen's from now on. change(): changes the switches of the modes, `first` before there was any picture.
      return (mode, change, first) => {
        const wall = Date.now();
        if (first) rules.begin(change);
        else if (rules.mode(mode, wall, change)) tellAgain(wall, endAt(wall));
      };
    },
  };
}
