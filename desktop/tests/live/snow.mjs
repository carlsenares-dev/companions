// The app while it snows, for the run that measures it (many.mjs --steps weather): five companions, one start of the app,
// and the weather in turns, switched in the settings window as a person does it. Turns and not one start with snow and one
// without, because a machine that is lent out changes its speed within an hour: so each turn has one without weather
// shortly before it and one after it. All of it once with everybody awake and once at rest. What is noted meanwhile is
// turned into numbers by snowcost.mjs. The app, the windows and the clock are handed in, so tests/live-snow.test.mjs plays
// all of it on a made-up desktop.
import { nextSnow } from '../../../engine/weather/showers.js';
import { SNOW_WEATHER } from '../../../engine/weather/snow.js';
import { mix } from './cast.mjs';
import { SETTINGS } from './day.mjs';
import { measuring, TIMES as STEPS } from './steps.mjs';

const SECOND = 1000, MINUTE = 60 * SECOND;
export const MANY = 5;
export const TURNS = ['off', 'falling', 'lying', 'off', 'falling', 'lying', 'off'];
// awake: as many.mjs has it, somebody is always moving and the frames come anyway. resting: nobody at the computer, so all
// of them nap, and the snow alone keeps the frames up.
export const RUNS = { awake: { flags: 'log,awake,measure' }, resting: { flags: 'log,measure', settings: { activity: 'background' } } };
export const TIMES = {
  arrive: STEPS.arrive, settle: STEPS.settle,
  rest: 75 * SECOND,     // from the switch until a turn counts: a nap begins 45 s after the last input, and heaps grow fast at first
  life: 3,               // so many times a minute with nobody at the computer, with a sample before and after each
};
// What the page says of its weather (runtime.inspect.weatherCounts()) in each kind of turn.
export const AS = { off: snow => snow === null, falling: snow => snow?.flakes > 0, lying: snow => snow?.flakes === 0 && snow.heaps > 0 };

// Showers that come by themselves would mix up the turns, so there are as few of them as can be chosen, and it is switched
// on when none comes before this turn and the next are over.
const OFTEN = 'rarely', { asked } = SNOW_WEATHER.showers;
const BOTH = ({ rest, life }) => asked + rest + life * MINUTE + 3 * MINUTE;

// `ids`, `tell` and the rest as in steps.mjs liveSteps(). Returns { steps, untouched, rates, broke }:
//   steps       { run, turns, ... measuring().live()'s } for each of RUNS. A turn is { kind, life, samples }, both as there.
//   untouched   why the system took no notice of the test's hand at the mouse, or null
//   rates       measuring()'s
//   broke       why it ended early through no fault of the app's, or null
export async function liveSnow({ ids: everybody, tell = () => {}, times = TIMES, ...given }) {
  const { windows, clock: { now, sleep } } = given, { steps, open, quiet, live, drive, rate, rates, ended } = measuring({ ...given, times }), ids = mix(everybody, MANY);
  let untouched = null, broke = null;

  async function play(run) {
    const { flags, settings } = RUNS[run];
    const { problems } = await live({ run, turns: [] }, { step: run, ids, flags, settings: { ...SETTINGS, ...settings, 'weather.often': OFTEN } }, async ({ turns }, { sample, log }) => {
      const snow = () => { log.read(); return log.last('timing').snow; };
      if (snow() === undefined) throw new Error('its log says nothing of the weather. Is it from before runtime.inspect.weatherCounts()?');
      // (Whether it came to that is judged by the log.)
      const waitFor = async (is, ms) => { for (const end = now() + ms; !is(snow()) && now() < end;) await sleep(SECOND); };
      let on = false;
      for (const kind of TURNS) {
        if (kind === 'falling') for (let t = now(); nextSnow(t, t + BOTH(times), OFTEN, 0) < t + BOTH(times); t = now()) await sleep(10 * SECOND);
        if (kind === 'lying') await waitFor(is => !is?.flakes, asked + MINUTE);
        // Each turn begins the same way: somebody touches the mouse and has the settings window open for a moment.
        untouched ??= await windows.nudge();
        await drive.openSettings();
        if (on !== (kind !== 'off')) {
          await drive.byHand({ do: 'press', on: 'appentry' });
          await drive.byHand({ do: 'press', on: 'weather' });
          on = !on;
        }
        await drive.closeSettings();
        await waitFor(AS[kind], 30 * SECOND);
        await rate();
        await sleep(times.rest);
        const turn = { kind, life: [], samples: [sample()] };
        turns.push(turn);
        for (let i = 0; i < times.life; i++) { turn.life.push(await quiet()); turn.samples.push(sample()); }
        tell(`${run}, ${kind}: done`);
      }
    });
    if (problems.length) tell(`${run}: ${problems.map(p => p.what).join('; ')}`);
  }

  try {
    await open();
    for (const run of Object.keys(RUNS)) await play(run);
  } catch (e) { broke = steps.length ? `${steps.at(-1).run}: ${e.message}` : e.message; } finally { await windows.closeAll(); ended(); }
  return { steps, untouched, rates, broke };
}
