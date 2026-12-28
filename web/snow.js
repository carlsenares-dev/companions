// The app's own snow on a page, for as long as the page wants it (Companions.snow). A part of its own (on-demand.js loads it), because few
// pages ask. It brings the engine's weather (engine/weather/), and the runtime's own files for it, which the script has only something in the
// place of (snow-later.js). `page` is what runs on the page just now (embed.js).
import { cast } from '../engine/companion.js';
import { env, isCurrent } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { look as drawAnew } from '../engine/lost.js';
import { ability, registerAbilities } from '../engine/abilities.js';
import snowballfight, { fighters } from '../engine/abilities/snowballfight.js';
import * as weather from '../engine/weather/index.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { createStrikes } from '../runtime/strike.js';
import { createThings } from '../runtime/things.js';
import { createWeatherSlot, WEATHER_GONE } from '../runtime/weather.js';
import { createWork } from '../runtime/work.js';

const { building: { first, late }, showers: { asked: LASTS }, melting: { lies: LIES } } = SNOW_WEATHER;
const AGO = first + late;                        // ms that it has been snowing already when it comes: from then on companions do in it all they ever do by themselves
const AHEAD = 10000;                             // ms before a shower ends in which the next one is asked for: so it goes on as the same snowfall
const MOST_HELPINGS = 8;                         // the most our ending can begin with
const TRIES = 60;                                // pictures without any snow lying in them after which there is no place for it

// How much is to lie there from the start, by the options as a page gives them, whatever they are: a whole number from 0 to 8, else 3.
export function helpingsOf(options) { const n = options?.helpings; return Number.isInteger(n) && n >= 0 && n <= MOST_HELPINGS ? n : 3; }
export function snow(page, job, options) {
  const { runtime, stands } = page, calm = matchMedia('(prefers-reduced-motion: reduce)');
  const more = helpingsOf(options), { signal, tell } = job;
  const can = () => !signal.aborted && stands.things && page.motion === 'moving' && !calm.matches && cast.length > 0;
  if (!can()) return false;
  // Our own page can have all of them gone for a moment, until they come anew (options.keeps).
  const deserted = () => !cast.length && !options?.keeps?.();
  let started = 0, stepped = 0, size = '', tries = 0, lies = false, other = false;
  let pair = null, resolve;
  const answer = new Promise(done => { resolve = done; });
  job.again = () => can() && (job.drawn ? lies : answer);
  job.play = play;

  // The real ones, each made with what the runtime made the one in its place with. What the snow alone needs comes last.
  function open() {
    if (!stands.things.real) {
      stands.gone(WEATHER_GONE);
      stands.work.real = createWork(...stands.work.given);
      stands.things.real = forPage(createThings(...stands.things.given), stands.things.given[0]);
      stands.strikes.real = createStrikes(...stands.strikes.given);
    }
    const [given] = stands.weather.given, kept = new Map(), { weather: said } = runtime.getOptions();      // (nothing of it is saved, nor among the options)
    const its = createWeatherSlot({ ...given, load: async () => weather, saving: () => false,
      store: { get: (key, fallback = null) => kept.get(key) ?? fallback, set: (key, value) => { kept.set(key, value); } },
      failed: text => { given.failed(text); goes(false); } });
    oneFight();
    stands.weather.real = { ...its, options: () => ({ ...said }), step(now) { goesOn(); its.step(now); } };
    return its;
  }

  // Before each step: it snows, however long the page has been asleep, and a picture of another size begins with as much snow again.
  function goesOn() {
    const now = Date.now(), its = [env.S, env.W, env.H].join(), isNew = its !== size, ends = started + LASTS;
    if (isNew || now >= ends) falls(now - AGO, isNew || now - stepped > LIES ? more : 0);
    else if (now >= ends - AHEAD) falls(now, 0);
    size = its; stepped = now;
  }
  function falls(since, helpings) {
    started = since;
    slot.set({ kind: 'snow', often: 'rarely', started, more: helpings, piles: 'slowly', balls: true, bottom: true });
  }

  // All of it at once, out of the visitor's hand, too. (Whoever is in the middle of something with it stops where they are.)
  function goes(draws = true, destroyed = false) {
    if (!slot) return;
    const was = slot;
    slot = stands.weather.real = null;
    signal.onabort = null;
    for (const off of offs) off();
    const those = cast.filter(me => !me.held && (hooks.weather?.midst(me) || fighters()?.includes(me) || playing.has(me.design.id)));
    was.destroy();
    job.end();
    resolve(false);
    if (!destroyed) {
      for (const me of those) runtime.commands.run(me, async () => {});
      if (draws) drawAnew(true);                 // no other picture comes while paused
    }
    pair?.end();
    if (lies) tell?.('gone');
  }

  // The Snowman also brings his own copy of this fight.
  const oneFight = () => { if (ability('snowballfight')) registerAbilities({ snowballfight }); };
  const playing = new Set();
  let slot = open();
  const changed = () => {
    if (deserted() || page.motion === 'hidden' || (!job.drawn && !can())) job.stop();
  };
  const offs = [
    page.on('change', changed),
    runtime.on('change', ({ type }) => { if (type === 'onScreen') oneFight(); changed(); }),
    runtime.on('showMe', ({ id, key, playing: is }) => {
      if (key === 'weather') { if (is) playing.add(id); else playing.delete(id); }
    }),
    runtime.on('destroy', () => goes(false, true)),
    runtime.on('drawn', drawn),
  ];
  signal.onabort = () => page.signal?.aborted ? goes(false, true) : goes();
  return answer;

  function drawn() {
    if (!slot) return;
    if (deserted() || (!job.drawn && !can())) return job.stop();
    if (!cast.length) return;                    // nothing of it is drawn meanwhile, and nothing has changed
    const covered = !!slot.counts()?.heaps;
    if (covered !== lies) {
      lies = covered;
      if (lies) {
        job.drawn = true;
        resolve(true);
        tell?.('lies');
      } else tell?.('gone', job.stop);            // this snowfall could still cover another edge
    }
    if (!job.drawn && ++tries > TRIES) return goes();
    if (!slot || !(tell || pair)) return;
    const men = hooks.weather?.snowmen().men ?? [];
    pair?.drawn(men);
    const occupied = men.some(man => man !== pair?.man && !man.own && !man.site && !man.headless);
    if (occupied !== other && slot) { other = occupied; tell?.(other ? 'occupied' : 'clear'); }
  }

  // Keep the normal Show me recruitment and travel. For a build, use its
  // step hook to hear the engine's arrival and claim (goingup.js). The
  // claim is synchronous with men.claim, before either can start rolling.
  async function play(id, { with: partner, what, tell } = {}) {
    const { all } = runtime.inspect, me = all[id], friend = all[partner];
    const ended = () => !slot || !lies || !cast.includes(me) || !cast.includes(friend);
    if (ended() || !can() || me === friend || !partner || !what) return false;
    const options = { with: partner, what, ended };
    if (what !== 'snowman') return page.showMe(id, 'weather', options);
    if (pair) return false;
    let arrived = false, refused = true, stands = false, done, fail;
    const result = new Promise((yes, no) => { done = yes; fail = no; });
    const mine = pair = {
      end() {
        if (pair !== mine) return;
        pair = null;
        done(false);
        if (stands) tell?.('lost');
        else if (!slot) tell?.('stopped');
        else if (!refused) tell?.('interrupted');
      },
      drawn(men) {
        const { man } = mine;
        if (!man) return;
        if (!men.includes(man) || man.headless) return mine.end();
        if (!man.site && !stands) {
          stands = true;
          done(true);
          tell?.('stands');
        }
      },
    };
    const over = () => pair !== mine || ended();
    function falls() {
      if (over() || arrived) return;
      arrived = true;
      const run = me.gen;
      // Only this wait can be cut short, never the work after the claim
      // or a new run which has taken its place.
      tell?.('waiting', () => {
        if (over() || mine.man || run !== me.gen) return;
        refused = true;
        runtime.commands.run(me);
        mine.end();
      });
    }
    function tells(reason) {
      if (over()) return;
      if (reason) { refused = true; return; }
      mine.man = hooks.weather.snowmen().men.find(man => man.site?.gs.every(isCurrent) && man.who.includes(me) && man.who.includes(friend));
      if (mine.man) tell?.('building');
    }
    const step = g => {
      if (over()) return false;
      refused = false;
      return weather.playInSnow(g, falls, { friend, what, tells });
    };
    page.showMe(id, 'weather', { ...options, ended: over, step }).then(() => {
      if (!mine.man) mine.end();                 // otherwise only a drawing can say
    }, error => { fail(error); mine.end(); });
    return result;
  }

  // The snow's things (a ball, a hill to press into) are there for a pointer, and not where that is on a control of the page: a press there is
  // the page's, whatever snow lies over it. (Nobody knows of a finger before it presses: those are the page's as well.)
  function forPage(things, { gesture, changed, shown }) {
    let at = null, all = [], gives = true;       // gives: they give way just now
    const isOn = ({ x, y, width, height }) => at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height;
    const looks = () => { gives = !at || (all.some(({ parts }) => parts.some(isOn)) && page.world.controlAt(at.x, at.y) === true); };
    return { ...things,
      // On pause the runtime asks for regions if there is anything to forget.
      any: () => !!at || things.any(),
      regions() {
        if (at && !shown()) things.pointerAt(at = null);
        all = things.regions(); looks(); return gives && !gesture.busy() ? [] : all;
      },
      press(...args) { return gives ? null : things.press(...args); },
      pointerAt(pt) {
        const gave = gives;
        at = pt;
        things.pointerAt(pt);
        looks();
        if (gives !== gave && things.any()) changed();
      } };
  }

}
