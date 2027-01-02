// What somebody chose about modes, on a screen that has one: each companion's own, and whether the screen's was chosen or is only the
// one there is until somebody does. With a mode the activity levels of before count for nothing, neither the screen's nor a
// companion's own: Still is among a companion's own modes here. Whoever asks for less motion has them all at Still until a mode is
// chosen, for everybody or for that one.
//
// An own mode is kept by the companion's id, also of one that isn't here: it counts as soon as that one comes, or is brought back.
// Nothing here is saved, that is the host's. (The website's script goes without this file: runtime/index.js.)
import { STILL, keepsStill } from '../engine/activity.js';
import { modeOf, order } from '../engine/modes.js';
import { goBy } from '../engine/settings.js';

// all: the companions here, by id. events(): the runtime's (mode-events.js). defaultsToStill(): less motion, and nobody chose
// anything. again(me): it goes by what counts for it now. passing: what a page wants of some for now.
export function createChosenModes({ modeChosen, looks }, { all, passing, events, defaultsToStill, again, emit }) {
  const own = new Map();
  let chosen = modeChosen !== false;
  const isOne = that => that === STILL || order.includes(that);
  for (const [id, look] of Object.entries(looks ?? {})) if (isOne(look?.mode)) own.set(id, look.mode);

  return {
    has: id => own.has(id),
    of: id => own.get(id) ?? null,
    chosen: () => chosen,

    // It goes by its own mode from now on, or by the screen's, and over that by what a page wants of it for now.
    behavior(me, now) {
      const its = own.get(me.design.id);
      me.mode = its && its !== STILL ? its : null;
      goBy(me, { activity: (its ? its === STILL : defaultsToStill()) ? STILL : null, ...now });
    },

    // The screen's. The same one again can be a choice, too: the first there is.
    set(mode, how) {
      if (!events().change(mode, how)) return false;
      const before = chosen;
      chosen = how?.chosen !== false;
      if (chosen !== before) {
        for (const me of Object.values(all)) again(me);
        emit('change', { type: 'options' });
      }
      return true;
    },

    // One companion's: 'ambient' to 'wild', 'still', or null (as everyone).
    setOf(id, that, how) {
      if (that !== null && !isOne(that)) return false;
      if (that === (own.get(id) ?? null)) return true;
      if (that === null) own.delete(id); else own.set(id, that);
      delete passing.get(id)?.activity;                        // (a choice of its own counts at once, over what a page wanted there)
      if (!Object.hasOwn(all, id)) return true;                // (it counts once this one comes)
      const me = all[id];
      const before = modeOf(me), wasStill = keepsStill(me), refused = events().refused?.(me);
      again(me);
      if (modeOf(me) !== before && !wasStill && !keepsStill(me)) events().changeOne(me, { ...how, before: refused });
      emit('change', { type: 'companion', id });
      return true;
    },
  };
}
