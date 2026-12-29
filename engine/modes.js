// A screen opts in once, when its runtime starts. Times in this table
// are minutes, except wake (seconds). A null interval means never.
export const MODES = {
  ambient: { rest: 8, fidget: 2.5, own: .04, many: true, largest: 'small', turn: 'small', medium: 0, far: 0, wait: 1, ball: null, party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: false, snow: false, back: 20, tired: 5, wake: 60 },
  relaxed: { rest: 3, fidget: 1.5, own: .07, many: true, largest: 'medium', turn: 'medium', medium: .25, far: .25, wait: 1, ball: [12, 20], party: null, duel: null, evil: null, bugs: 0, babies: 0, pointer: true, snow: 'rarely', back: 20, tired: 5, wake: 20 },
  lively: { rest: 1, fidget: 1, own: .12, many: false, largest: 'big', turn: 'big', medium: 1, far: 1, wait: 1, ball: [6, 10], party: [20, 30], first: 5, duel: [30, 60], evil: null, bugs: 1, babies: 1, pointer: true, snow: 'rarely', back: null, tired: 5, wake: 5 },
  wild: { rest: .55, fidget: .8, own: .3, many: false, largest: 'big', turn: null, medium: 1, far: 1, wait: .5, ball: [2, 4], party: [2, 4], duel: [4, 6], evil: 15, bugs: 3, babies: 3, pointer: true, snow: 'rarely', back: null, tired: null, wake: 5 },
};
export const order = Object.keys(MODES);
export const screenMode = { mode: null, cast: [] };
export function setMode(mode, cast = []) {
  screenMode.mode = order.includes(mode) ? mode : null;
  screenMode.cast = cast;
}
export const modeOf = me => screenMode.mode && (order.includes(me?.mode) ? me.mode : screenMode.mode);

const rank = { small: 1, medium: 2, big: 3 };
export const louder = (a, b) => (rank[a] ?? 0) > (rank[b] ?? 0);
export const unpaced = new Set(['nap', 'bed', 'down', 'shuffle', 'near', 'far', 'travel', 'leave']);
