// Stands in for the weather (engine/weather/index.js) in tests of its place in the runtime (runtime/weather.js): it draws
// nothing and keeps what it's asked, in order. `plan` says what one of its calls does or answers: plan.step = () => { ... }.
// It imports nothing, so that a page can be given it in the weather's place.
export const calls = [];                                       // [name, what it was given]
export const plan = {};
const asked = (name, given) => { calls.push([name, given]); return plan[name]?.(given); };

export const playInSnow = g => asked('playInSnow', g);
export function createWeather(host) {
  asked('createWeather', host);
  return {
    set: chosen => asked('set', chosen),
    step: now => asked('step', now),
    drawBehind: now => asked('drawBehind', now),
    drawFeet: now => asked('drawFeet', now),
    drawFront: now => asked('drawFront', now),
    level: () => asked('level') ?? 'active',
    counts: () => plan.counts?.() ?? null,
    lies: me => plan.lies?.(me) ?? false,
    over: () => asked('over') ?? true,
    destroy: () => asked('destroy'),
  };
}
