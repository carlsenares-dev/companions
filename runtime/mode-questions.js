// What a menu asks about the modes on a screen whose companions go by one: what is on, what stands against a thing, what its size is. It
// answers from the rules that decide it (engine/mode-verdict.js), of what was chosen, also on a runtime that never starts.
// What it takes and gives: runtime/README.md.
//
// Three answers are the same everywhere. null: that can't be told yet, the companion's moves are still loading, or an animation that
// somebody drew for it doesn't go with the skin it wears. undefined: this companion can't do that at all. Anything else is the answer.
import { STILL, keepsStill } from '../engine/activity.js';
import { MODE_SIZES, namesFor } from '../engine/mode-names.js';
import { order, screenMode } from '../engine/modes.js';
import { about, against, change, given, keeps, modesNow, tickOf } from '../engine/mode-verdict.js';

// All of what a person changed about the modes, in the place of what was there (`change` in engine/mode-verdict.js).
export const setModes = (saved, { inForce } = {}) => change(saved, { inForce });
// The runtime is destroyed: nothing here holds on to it any more.
export const endModes = () => change(null, { snowsIn: () => null });

// all: the companions, by id. isReady(id): its moves are here. snowsIn(mode): runtime/weather.js. before: whyNot of an id of the
// catalog (why-not.js), which has other reasons.
export function createModeQuestions({ all, isReady, snowsIn, before }) {
  change(null, { snowsIn });                                   // (what another runtime on this page was told is over)
  const isMode = mode => order.includes(mode);
  // Of a companion that is here and whose moves are.
  const of = (id, ask) => { const me = Object.hasOwn(all, id) ? all[id] : undefined; return me && (isReady(id) ? ask(me) : null); };
  const ownOf = ({ mode }) => (isMode(mode) ? mode : screenMode.mode);

  // mode: the one it is asked about. Without it the companion's own, and null is the screen's, as for everyone. screen: the screen's.
  // snowing: somebody asked for snow just now.
  function whyNot(id, name, { mode, screen = screenMode.mode, snowing = false } = {}) {
    if (typeof name !== 'string' || !name.includes(':')) return before(id, name, { mode, screen });
    return of(id, me => {
      const its = mode === undefined ? (keepsStill(me) ? STILL : ownOf(me)) : mode ?? screen;
      return its === STILL ? against(me, name, { mode: STILL }) : isMode(its) && isMode(screen ?? its) ? against(me, name, { mode: its, screen: screen ?? its, snowing }) : null;
    });
  }

  return {
    whyNot, given,
    modes: () => modesNow(all),
    tickOf: (id, name, mode) => of(id, me => (isMode(mode) ? tickOf(me, name, mode) : null)),
    keepsOne: (id, mode, name) => of(id, me => (isMode(mode) ? keeps(me, mode, name) : null)),
    sizeOf: (id, name) => of(id, me => { const found = about(me, name); return found && found.size; }),
    eventsOf: (id, name) => of(id, me => { const found = about(me, name); return found && found.events; }),
    // Whether it could do anything of that size, or for that event, whatever is switched.
    canAt: (id, what) => of(id, ({ design }) => namesFor(design)?.some(({ size, events, bySize }) => (MODE_SIZES.includes(what) ? bySize && size === what : events.includes(what))) ?? null),
  };
}
