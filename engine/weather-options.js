// The choices of the weather, by name: what falls, how often a shower comes, and how fast the snow piles up. Apart from the weather itself
// (engine/weather/), which only loads once somebody wants it: the runtime keeps the choice and the menu shows it without.
export const WEATHER_KINDS = ['off', 'snow'];
export const isWeather = kind => kind !== 'off' && WEATHER_KINDS.includes(kind);
// How often it snows: one of these, by chance; ALWAYS, without a break; or own times, '<every>/<lasts>' in whole minutes. ('30/5': about every 30 minutes for 5 minutes.)
export const WEATHER_OFTEN = ['rarely', 'sometimes', 'often'];
export const ALWAYS = 'always';
// Own times, in minutes, each from and to; and none lasts longer than there is from one to the next.
export const OWN_TIMES = { every: [10, 720], lasts: [1, 720] };
const within = (n, [least, most]) => Number.isInteger(n) && n >= least && n <= most;
const areTimes = ({ every, lasts }) => within(every, OWN_TIMES.every) && within(lasts, OWN_TIMES.lasts) && lasts <= every;
// What such a word says, { every, lasts }, or null: it is none. And the word for them, or null where there can't be such times.
export function ownTimes(often) {
  const [, every, lasts] = (typeof often === 'string' && /^([1-9]\d{1,2})\/([1-9]\d{0,2})$/.exec(often)) || [], its = { every: Number(every), lasts: Number(lasts) };
  return areTimes(its) ? its : null;
}
export const oftenFor = ({ every, lasts }) => (areTimes({ every, lasts }) ? `${every}/${lasts}` : null);
// Whether this version knows that word. Whether it says that it snows without a break: also by own times, when each lasts until the next.
export const knowsOften = often => WEATHER_OFTEN.includes(often) || often === ALWAYS || ownTimes(often) !== null;
export function isAlways(often) { const { every, lasts } = ownTimes(often) ?? {}; return often === ALWAYS || (every > 0 && lasts === every); }
// Whether it snows without a break by a choice, as getOptions() has it: a stop holds until `started` is later than that.
export const snowsAlways = ({ often, started, ended = 0 }) => isAlways(often) && (!ended || started > ended);
// Whether choosing `next` (`kind`, `often`) after `now` also begins a snowfall, and so gets a `started`: it was off, or it is to snow always from now on and doesn't yet, or was stopped.
export const beginsSnow = (now, next) => isWeather(next.kind ?? now.kind) && (now.kind === 'off' || (isAlways(next.often) && !snowsAlways(now)));
// How fast what falls piles up.
export const WEATHER_PILES = ['slowly', 'fast'];
// What companions throw at the person: nothing, single snowballs, or the big ones, too. ALL is where it starts.
export const SNOW_AT_YOU = ['off', 'small', 'all'];
// So long ago (ms) at most a host lets a shower have begun that it asks for (startShower): it's shorter than the shower, so that some still falls.
export const SHOWER_AGO = 4 * 60000;
// "More snow now": how many helpings of it (engine/weather/helpings.js) the shower that was asked for at `started` has. They are saved as '<started>:<n>'. Of another one than that, and whatever else is saved there, it is none. As many as
// somebody asks for; only so that a number that nobody ever pressed stays one that can be counted on, there is an end to it.
export const COUNTED = 1e6;
export function helpingsOf(saved, started) {
  const [, of, n] = /^(\d+(?:\.\d+)?):(\d+)$/.exec(String(saved ?? '')) ?? [];
  return started > 0 && Number(of) === started ? Math.min(COUNTED, Number(n)) : 0;
}
// What to choose for one more of them now: for the shower that was asked for last, as long as that goes on for a while, else for a new one. There always is one more. Where it snows always it is for that, however long ago it
// began. (Nobody has said when that was: then an hour ago, since no page looks further back than that for what lies there.)
const HOUR = 60 * 60000;
export function oneMore({ often, started, ended = 0, more }, now) {
  const begun = started > ended && started <= now, goesOn = begun && now - started <= SHOWER_AGO && more < COUNTED, always = snowsAlways({ often, started, ended });
  const next = Math.max(always ? now - HOUR : now, ended + 1);
  return goesOn || (always && begun) ? { more: `${started}:${Math.min(COUNTED, more + 1)}` } : { started: next, more: `${next}:1` };
}
// What a Show me of the weather can be asked for by name (`what`).
export const WEATHER_PLAYS = ['fight', 'snowman'];
