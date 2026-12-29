// A screen opts in once, when its runtime starts.
export const order = ['ambient', 'relaxed', 'lively', 'wild'];
export const screenMode = { mode: null, cast: [] };
export function setMode(mode, cast = []) {
  screenMode.mode = order.includes(mode) ? mode : null;
  screenMode.cast = cast;
}
export const modeOf = me => screenMode.mode && (order.includes(me?.mode) ? me.mode : screenMode.mode);
