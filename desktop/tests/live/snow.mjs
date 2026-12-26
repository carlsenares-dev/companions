// The app while it snows, for the run that measures it (many.mjs --steps weather): five companions, one start of the app,
// and the weather in turns, switched in the settings window as a person does it. Turns and not one start with snow and one
// without, because a machine that is lent out changes its speed within an hour: so each turn has one without weather
// shortly before it and one after it. All of it once with everybody awake and once at rest. What is noted meanwhile is
// turned into numbers by snowcost.mjs. The app, the windows and the clock are handed in, so tests/live-snow.test.mjs plays
// all of it on a made-up desktop.
import { WEATHER_OFTEN } from '../../../engine/weather-options.js';
import { nextSnow } from '../../../engine/weather/showers.js';
import { SNOW_WEATHER } from '../../../engine/weather/snow.js';
import { mix } from './cast.mjs';
import { SETTINGS } from './day.mjs';
import { AT_REST, measuring, TIMES as STEPS } from './steps.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND;
export const MANY = 5;
// (The third snowfall is there for the memory: whether what the second one left behind goes on growing.)
export const TURNS = ['off', 'falling', 'lying', 'off', 'falling', 'lying', 'off', 'falling', 'off'];
// awake: as many.mjs has it, somebody is always moving and the frames come anyway. resting: nobody at the computer, so all
// of them nap, and the snow alone keeps the frames up.
export const RUNS = { awake: { flags: 'log,awake,measure' }, resting: { flags: AT_REST.flags, settings: AT_REST.settings } };
// Other turns and other starts of the app than those, each a list of names: throws what is wrong with it.
// (`alone`: it falls as well, but begins when nobody has touched anything for a while. Right after a touch companions at rest
// stay up to play in it for whoever watches, and that costs more than the flakes do.)
export function turnsOf(list) {
  if (!/^(off,((falling|alone),(lying,)*)?)+$/.test(`${list.join()},`) || !list.some(falls)) throw new Error(`--turns ${list.join()}: they are off, falling, alone and lying. The first is off, falling or alone comes right after off, and lying after one of those.`);
  return list;
}
const falls = turn => turn === 'falling' || turn === 'alone';
const settling = (turn, i, turns) => turn === 'lying' && falls(turns[i - 1]);
// About how many minutes one start of the app takes with them.
export const minutesOf = turns => 5 * (turns.length + turns.filter(settling).length) + turns.filter(turn => turn === 'alone').length * TIMES.alone / MINUTE + 3;
export function runsOf(list) {
  if (!list.every(run => Object.hasOwn(RUNS, run))) throw new Error(`--runs ${list.join()}: it takes ${Object.keys(RUNS).join(' and ')}, as often as the app is to be started for each.`);
  return list;
}
// What a start of the app is called where it is written down.
export const startName = ({ run, start = 1 }) => (start > 1 ? `${run}-${start}` : run);
export const TIMES = {
  arrive: STEPS.arrive, settle: STEPS.settle,
  rest: AT_REST.after,   // from the switch until a turn counts: a nap begins 45 s after the last input. (Heaps grow evenly for about three minutes, so a turn has the most there is to draw.)
  settles: 5 * MINUTE,   // so long after the last flake snow still settles into its hills: "it lies" begins after that
  alone: 3 * MINUTE,     // so long before nobody has touched anything where it falls `alone`. (The app makes no flakes from ten minutes on.)
  life: 3,               // so many times a minute with nobody at the computer, with a sample before and after each
  look: 20 * SECOND,     // while it gives way: from one look whether it may go on to the next
  most: 240 * MINUTE,    // after so long no turn begins any more
};
// What the page says of its weather (runtime.inspect.weatherCounts()) in each kind of turn.
export const AS = { off: snow => snow === null, falling: snow => snow?.flakes > 0, lying: snow => snow?.flakes === 0 && snow.heaps > 0 };

// Showers that come by themselves would mix up the turns, so there are as few of them as can be chosen, and it is switched
// on when none comes before this turn and the next are over.
const OFTEN = 'rarely', { asked } = SNOW_WEATHER.showers;
const BOTH = ({ rest, life, settles, alone }) => asked + settles + alone + rest + life * MINUTE + 3 * MINUTE;

// Each start of the app plays all the turns, a series. Where others need the computer now and then, `taken()` says whether
// somebody does: it is asked before the app starts and before each turn, and then the app is quit and the test's window
// closed until nobody does, and the series begins anew. The turns it had played are kept.
//
// `ids`, `tell` and the rest as in steps.mjs liveSteps(). `turns`, `runs`: turnsOf(), runsOf(). `taken`: see above, or null.
// `load()`: the computer's load average of the last minute, or null for a run without. `lent`: whether the computer is only
// there for this run (unattended.mjs lentOut()); `picture()`: takes one of the whole screen and answers its name, or why
// there is none, or null for a run without. Returns { steps, waits, left, motion, picture, rates, broke }:
//   steps       { run, start, cut, turns, ... measuring().live()'s } for each start of the app: `start` counts those of the same run
//               from 1, and `cut` is why the series ended early, 'taken' or 'late', or null. A turn is { kind, touch, life, samples,
//               load }: `touch` is { t: when the test touched the mouse, ms since the app was started, ... windows.mjs
//               nudge() }, `load` [when it began to count, at its end] or null, the rest as there.
//   waits       [{ t: ms since the beginning of all, ms: how long it gave way }], or null without `taken`
//   left        the runs whose series weren't played to the end, as there was no time left
//   motion      { found: whether the system showed animations, on: whether it did from then on, why: why not, or null }, or
//               null when it never came to that
//   picture     what picture() answered, or null
//   rates       measuring()'s
//   broke       why it ended early through no fault of the app's, or null
export async function liveSnow({ ids: everybody, tell = () => {}, times = TIMES, lent = false, picture = null, turns: order = TURNS, runs = Object.keys(RUNS), taken = null, load = null, ...given }) {
  const { windows, clock: { now, sleep } } = given, { steps, open, quiet, live, drive, rate, rates, ended } = measuring({ ...given, times }), ids = mix(everybody, MANY);
  const begun = now(), late = () => now() - begun >= times.most, waits = taken && [], todo = [...runs];
  let motion = null, pictured = null, broke = null, opened = false, away = null;   // (away: since when it gives way)

  // Before the app starts: waits for as long as somebody else needs the computer, with nothing of the test on the screen.
  // Answers whether there is time for a series.
  async function letIn() {
    if (away === null && taken?.()) away = now();
    if (away !== null) {
      tell('gives way');
      await windows.closeAll();
      opened = false;
      while (taken() && !late()) await sleep(times.look);
      waits.push({ t: away - begun, ms: now() - away });
      away = null;
    }
    if (late()) return false;
    if (!opened) await open();
    return opened = true;
  }

  // Where the system shows no animations the page makes only some of the flakes (snow.js, `calmer`), and what all of them
  // cost is the question here. So they are switched on, before the app starts, as its page may look only then.
  async function showMotion() {
    const { animations: found } = await windows.nudge();
    motion = { found, on: found, why: null };
    if (found) return;
    motion.why = lent ? await windows.animate(true).catch(e => e.message.trim().replace(/\s+/g, ' ')) : "this may be somebody's own computer, where the test changes no setting";
    motion.on = !motion.why;
  }

  async function play(run) {
    const { flags, settings } = RUNS[run], own = { run, start: steps.filter(s => s.run === run).length + 1, cut: null, turns: [] }, name = startName(own);
    const step = await live(own, { step: name, ids, flags, settings: { ...SETTINGS, ...settings, 'weather.often': OFTEN } }, async (played, { sample, time, log }) => {
      const snow = () => { log.read(); return log.last('timing').snow; };
      if (snow() === undefined) throw new Error('its log says nothing of the weather. Is it from before runtime.inspect.weatherCounts()?');
      // (Whether it came to that is judged by the log.)
      const waitFor = async (is, ms) => { for (const end = now() + ms; !is(snow()) && now() < end;) await sleep(SECOND); };
      const comes = t => nextSnow(t, t + BOTH(times), OFTEN, 0) < t + BOTH(times);
      const leaves = () => {
        if (!played.cut && taken?.()) { played.cut = 'taken'; away = now(); }
        return played.cut ??= late() ? 'late' : null;
      };
      let on = false;
      for (const [i, item] of order.entries()) {
        const alone = item === 'alone', kind = alone ? 'falling' : item;
        const pass = async ms => { for (const over = now() + ms; now() < over && !leaves();) await sleep(10 * SECOND); };
        if (kind === 'falling') while (comes(now()) && !leaves()) await sleep(10 * SECOND);
        if (kind === 'lying') await waitFor(is => !is?.flakes || leaves(), asked + MINUTE);
        if (settling(item, i, order)) await pass(times.settles);
        if (leaves()) break;
        // Each turn begins the same way: somebody touches the mouse and has the settings window open for a moment.
        const touch = { t: time(), ...await windows.nudge() };
        if (alone) await pass(times.alone);
        if (leaves()) break;
        await drive.openSettings();
        if (on !== (kind !== 'off')) {
          // (How often it snows: off, or as often as in the settings the app started with.)
          for (const press of ['everyone', 'weather', `weather/${on ? 1 : 2 + WEATHER_OFTEN.indexOf(OFTEN)}`]) await drive.byHand({ do: 'press', on: press });
          on = !on;
        }
        await drive.closeSettings();
        await waitFor(AS[kind], 30 * SECOND);
        await rate();
        // (The picture comes before the turn counts, as taking it is work for the computer.)
        const counts = now() + times.rest;
        if (kind === 'falling' && lent && picture && !pictured) {
          await sleep(times.rest * 0.6);
          pictured = await picture();
        }
        await sleep(Math.max(0, counts - now()));
        const turn = { kind, alone, touch, life: [], samples: [sample()], load: load && [load()] };
        played.turns.push(turn);
        for (let i = 0; i < times.life; i++) {
          turn.life.push(await quiet());
          turn.samples.push(sample());
          if (load) turn.load[1] = load();
        }
        tell(`${name}, ${item}: done`);
      }
    });
    if (step.problems.length) tell(`${name}: ${step.problems.map(p => p.what).join('; ')}`);
    return step;
  }

  try {
    while (todo.length && await letIn()) {
      if (!motion) await showMotion();
      const { cut } = await play(todo[0]);
      if (!cut) todo.shift();
    }
    if (todo.length && !steps.some(s => s.turns.some(t => t.kind !== 'off'))) broke = `nothing could be measured in ${times.most / 60 / MINUTE} hours, as somebody else needed the computer`;
  } catch (e) { broke = steps.length ? `${startName(steps.at(-1))}: ${e.message}` : e.message; } finally {
    if (motion?.on && !motion.found) await windows.animate(false).catch(e => tell(`the animations stayed on: ${e.message}`));
    await windows.closeAll();
    ended();
  }
  return { steps, waits, left: broke ? [] : todo, motion, picture: pictured, rates, broke };
}
