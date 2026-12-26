// The choices of the weather, by name: what falls, how often a shower comes, and how fast the snow piles up. Apart from the weather itself
// (engine/weather/), which only loads once somebody wants it: the runtime keeps the choice and the menu shows it without.
export const WEATHER_KINDS = ['off', 'snow'];
export const WEATHER_OFTEN = ['rarely', 'sometimes', 'often'];
// How fast what falls piles up.
export const WEATHER_PILES = ['slowly', 'fast'];
// So long ago (ms) at most a host lets a shower have begun that it asks for (startShower): it's shorter than the shower, so that some still falls.
export const SHOWER_AGO = 4 * 60000;
// "More snow now": how many helpings of it (engine/weather/helpings.js) the shower that was asked for at `started` has. They are saved as '<started>:<n>'. Of another one than that, and whatever else is saved there, it is none. As many as
// somebody asks for; only so that a number that nobody ever pressed stays one that can be counted on, there is an end to it.
export const COUNTED = 1e6;
export function helpingsOf(saved, started) {
  const [, of, n] = /^(\d+(?:\.\d+)?):(\d+)$/.exec(String(saved ?? '')) ?? [];
  return started > 0 && Number(of) === started ? Math.min(COUNTED, Number(n)) : 0;
}
// What to choose for one more of them now: for the shower that was asked for last, as long as that goes on for a while, else for a new one. There always is one more.
export function oneMore({ started, ended = 0, more }, now) {
  const goesOn = started > ended && started <= now && now - started <= SHOWER_AGO && more < COUNTED;
  const next = Math.max(now, ended + 1);
  return goesOn ? { more: `${started}:${more + 1}` } : { started: next, more: `${next}:1` };
}
// What a Show me of the weather can be asked for by name (`what`).
export const WEATHER_PLAYS = ['fight', 'snowman'];
