// Stands in for something a person can grab (runtime/README.md: Things that can be grabbed), in tests. `at` is what its
// box() answers, `takes` whether it lets itself be grabbed; both can change at any time. `heard` is what it was asked,
// in order: 'down', 'move', 'up', 'cancel'; `points` where. `plan` says what one of its calls does besides.
export function standInThing(id, { front = false, at = null, takes = true, plan = {} } = {}) {
  const thing = {
    id, front, at, takes, plan, heard: [], points: [], boxes: 0,
    box() { thing.boxes++; plan.box?.(); return thing.at; },
    down(pt) {
      hears('down', pt);
      if (!thing.takes) return null;
      return { move: p => hears('move', p), up: p => hears('up', p), cancel: p => hears('cancel', p) };
    },
    // How often it heard of an end: [up, cancel].
    ends: () => ['up', 'cancel'].map(how => thing.heard.filter(h => h === how).length),
  };
  function hears(how, pt) { thing.heard.push(how); thing.points.push(pt); plan[how]?.(pt); }
  return thing;
}
export const square = (x, y, side = 20) => ({ x, y, width: side, height: side });
