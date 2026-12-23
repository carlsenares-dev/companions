// The weather on this screen: what is chosen, and the one that makes it. The host brings the module (`load`); README.md
// (Weather) says what that has to give. It's asked for once weather is wanted while the runtime runs with somebody on
// screen, and only called for a frame with somebody on it. Whatever goes wrong in there ends the weather until the choice
// changes, and costs the companions nothing.
import { cast } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { WEATHER_KINDS, WEATHER_OFTEN } from '../engine/weather-options.js';
import { report } from './clock.js';

// Where each choice is saved, in this order: whoever hears of a kind from the store has the rest by then.
const KEYS = { started: 'weather.started', often: 'weather.often', kind: 'weather' };
// Thrown out of draw() when the weather failed, and is gone: the frame has to be drawn again without it.
export const WEATHER_GONE = new Error('The weather failed.');
const isWeather = kind => kind !== 'off' && WEATHER_KINDS.includes(kind);

// `things(failed)` opens a group of things that can be grabbed (things.js), `hittable(me)` and `strike(me, reaction, failed)`
// are for what hits a companion (strike.js). `failed(text)` hears that it ended with an error.
export function createWeatherSlot({ load, store, idle, resting, saving, things, hittable, strike, failed: tell = () => {} }) {
  // As saved. A name this version doesn't know (a newer one's) stays saved and counts as the default.
  const saved = {};
  for (const field in KEYS) saved[field] = store.get(KEYS[field]);
  const on = () => isWeather(saved.kind);
  const options = () => ({
    kind: on() ? saved.kind : 'off',
    often: WEATHER_OFTEN.includes(saved.often) ? saved.often : 'sometimes',
    started: Number(saved.started) || 0,
  });

  let make = null, loading = false;          // the module's createWeather, once it's here
  let it = null, told = false;               // the one it made, and whether that knows the latest choice
  let grabs = null, wentOff = false;         // its things; and whether it was switched off since it was told
  let failed = false, stepped = null;        // stepped: the time of the frame it has stepped in
  let choice = 0;                            // counts the changes of the choice

  // Each field on its own. Switched on without a time, a shower begins now.
  function set(next) {
    if (isWeather(next.kind) && !on()) next = { ...next, started: next.started ?? Date.now() };
    for (const field in KEYS) {
      if (next[field] == null) continue;
      saved[field] = next[field];
      store.set(KEYS[field], String(next[field]));
    }
    told = failed = false; choice++;
    // Off takes its things away at once, also while paused, out of the hand too. It hears of that before anything newer (step).
    if (!on()) { wentOff = true; grabs?.clear(); }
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
  // The module's code for a Show me, which needs no weather: null when it can't be had.
  const code = async () => { try { return await load?.() ?? null; } catch (e) { report(e); return null; } };
  // It has melted away, or failed (with an error), or the runtime goes.
  function end(error) {
    const was = it;
    it = null; told = wentOff = false;
    grabs?.close(); grabs = null;
    try { was?.destroy(); } catch (e) { error ??= e; }
    delete hooks.weather;                    // (its own to take away, but it may not have come to that)
    if (error) { failed = true; tell(report(error)); }
  }
  const fail = error => end(error ?? new Error('The weather failed without a reason.'));
  function begin() {
    const oops = e => (grabs === mine && it ? fail(e) : report(e));   // (it's on its way out, or not there yet: only said)
    const mine = grabs = things(oops);
    wentOff = false;
    return make({ cast: () => cast, idle, resting, saving, wallNow: () => Date.now(), report,
      things: { add: thing => { if (on()) mine.add(thing); }, remove: mine.remove, open: mine.open },
      hittable, strike: (me, reaction) => grabs === mine && strike(me, reaction, oops) });
  }
  // Each frame, once the world was read and before anybody moves.
  function step(now) {
    if (!load || failed || !cast.length || !(it || on())) return;
    if (!make) { if (!loading) bring(); return; }
    stepped = now;
    try {
      it ??= begin();
      if (!told) {
        told = true;
        if (wentOff && on()) it.set({ ...options(), kind: 'off' });
        wentOff = false;
        it.set(options());
      }
      it.step(now);
      if (!on() && it.over()) end();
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
    try { return it.level(); } catch (e) { fail(e); return 'active'; }   // (the next one, without it, comes soon)
  }
  function destroy() { load = null; end(); }

  return { on, options, set, step, draw, level, code, destroy };
}
