// What the website's script has in the place of runtime/weather.js, things.js, strike.js and work.js (web/build.mjs puts it there): the
// weather, things to grab, hits on a companion and when the person last worked, which only the weather asks for. Few pages want snow, so
// the real ones come in a file of their own with the first Companions.snow() (web/snow.js).
//
// The runtime makes each of them once, at its start, and keeps their functions. So what it gets here passes every call on to the real one
// from when there is one (`real`), and until then answers with nothing, which is what they say without any weather: also for a function that
// nobody here knows. (`empty` has the same keys as the real one.) `given`: what the runtime made it with, and the real one is made with.
export const stands = { gone(error) { WEATHER_GONE = error; } };       // the latest runtime's: { given, real } of each
// That runtime is gone: nothing here holds on to anything of it any more. (Another one only begins after that: embed.js.)
export function forget() { for (const name of Object.keys(stands)) if (name !== 'gone') delete stands[name]; }
const standIn = (name, empty) => (...given) => {
  const its = stands[name] = { given };
  return new Proxy(empty, { get: (_, key) => (...asked) => (its.real ?? empty)[key]?.(...asked) });
};
const none = () => ({ kind: 'off', often: 'sometimes', started: 0, ended: 0, more: 0, piles: 'slowly', balls: true, atYou: 'all', bottom: false, overFull: false });
export const createWeatherSlot = standIn('weather', { on: () => false, level: () => 'still', counts: () => null, code: async () => null, adds: () => null, stops: () => null, needs: () => null,
  set() {}, begins: () => 0, show: () => ({ falls() {}, over() {} }), step() {}, draw() {}, destroy() {},
  options: none, chosen: none });
export const createThings = standIn('things', { group: () => null, regions: () => [], press: () => null, pointerAt() {}, wheel() {}, any: () => false });
export const createStrikes = standIn('strikes', { hittable: () => 'no', reacts: () => false, strike: () => false, putBack() {} });
export const createWork = standIn('work', { at: () => 0, heard() {} });
// (What the real weather throws when it fails: the runtime has to know that one.)
export let WEATHER_GONE = {};
