// The choices of the weather, by name: what falls, and how often a shower comes. Apart from the weather itself
// (engine/weather/), which only loads once somebody wants it: the runtime keeps the choice and the menu shows it without.
export const WEATHER_KINDS = ['off', 'snow'];
export const WEATHER_OFTEN = ['rarely', 'sometimes', 'often'];
// So long ago (ms) at most a host lets a shower have begun that it asks for (startShower): it's shorter than the shower, so that some still falls.
export const SHOWER_AGO = 4 * 60000;
// What a Show me of the weather can be asked for by name (`what`).
export const WEATHER_PLAYS = ['fight', 'snowman'];
