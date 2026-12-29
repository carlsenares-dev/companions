// A screen opts in once, when its runtime starts.
export const modesAvailable = import.meta.companionsModes !== false;
export const order = ['ambient', 'relaxed', 'lively', 'wild'];
export const screenMode = { mode: null, cast: [] };
export function setMode(mode, cast = []) {
  screenMode.mode = order.includes(mode) ? mode : null;
  screenMode.cast = cast;
  if (!screenMode.mode) screenMode.events = null;
}
export const modeOf = modesAvailable ? me => screenMode.mode && (order.includes(me?.mode) ? me.mode : screenMode.mode) : () => null;
