// A screen opts in once, when its runtime starts.
export const modesAvailable = import.meta.companionsModes !== false;
export const order = ['ambient', 'relaxed', 'lively', 'wild'];
// verdict: what a person changed about the modes counts, and this is what whoever picks something asks (mode-verdict.js, which puts it here and
// takes it away again). Not there as long as the switches from before do, and never on a website.
export const screenMode = { mode: null, cast: [] };
export function setMode(mode, cast = []) {
  screenMode.mode = order.includes(mode) ? mode : null;
  screenMode.cast = cast;
  if (!screenMode.mode) screenMode.events = null;
}
export const modeOf = modesAvailable ? me => screenMode.mode && (order.includes(me?.mode) ? me.mode : screenMode.mode) : () => null;
