// The choices of the weather, by name: what falls, how often a shower comes, and how fast the snow piles up. Apart from the weather itself
// (engine/weather/), which only loads once somebody wants it: the runtime keeps the choice and the menu shows it without.
export const WEATHER_KINDS = ['off', 'snow'];
export const WEATHER_OFTEN = ['rarely', 'sometimes', 'often'];
// How fast what falls piles up.
export const WEATHER_PILES = ['slowly', 'fast'];
// So long ago (ms) at most a host lets a shower have begun that it asks for (startShower): it's shorter than the shower, so that some still falls.
export const SHOWER_AGO = 4 * 60000;
// "More snow now": so many helpings (engine/weather/helpings.js) at most for one shower. They are saved as '<started>:<n>', n of them for the shower that was asked for at `started`. Of another one than that, and whatever else
// is saved there, it is none.
export const MOST_HELPINGS = 8;
export function helpingsOf(saved, started) {
  const [, of, n] = /^(\d+(?:\.\d+)?):(\d+)$/.exec(String(saved ?? '')) ?? [];
  return started > 0 && Number(of) === started ? Math.min(MOST_HELPINGS, Number(n)) : 0;
}
// What to choose for one more of them now: for the shower that was asked for last, as long as that goes on for a while, else for a new one. Null when that one has as many as there are.
export function oneMore({ started, more }, now) {
  if (!(started > 0 && started <= now && now - started <= SHOWER_AGO)) return { started: now, more: `${now}:1` };
  return more < MOST_HELPINGS ? { more: `${started}:${more + 1}` } : null;
}
// What a Show me of the weather can be asked for by name (`what`).
export const WEATHER_PLAYS = ['fight', 'snowman'];
