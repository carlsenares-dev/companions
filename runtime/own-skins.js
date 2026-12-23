// The skins a person made for companions of ours, while a runtime runs (setOwn in runtime/README.md): the newest set of
// each companion, the design they are laid into, and what it wears when one of them comes or goes. A set stays for a
// companion that isn't here, now or any more.
//
// Only a host that keeps a person's files has such skins. The website's script goes without all this: its build
// (web/build.mjs) puts WITHOUT_OWN in place of this module, and setOwn says so there. A choice of a skin that isn't here is
// kept and saved by every host (engine/settings.js).
//
//   const ownSkins = followOwn({ all, change, report });      all: the companions that are here, by id; change: hears each
//   ownSkins.lay(id, base)       → laid, with laid.design: that design with its skins laid in (own.js)
//   ownSkins.keep(id, laid)      it's the one the companion has now
//   ownSkins.tell(id)            once it's here: what became of its skins, if there is a set for it
//   ownSkins.forget(id)          the companion is gone
//   ownSkins.set(id, { skins })  the newest set
//   ownSkins.setIn(id, skins)    the skins that are in its design itself, for one that is here (a companion somebody made: setSkins
//                                in runtime/README.md): all of them, by their ids, or undefined for none. The rest of the design
//                                stays the very same, so whatever it's doing goes on. True once it has them; false when it isn't here
import { registerDesigns } from '../engine/abilities.js';
import { withLayer } from '../engine/look-over.js';
import { wornOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';
import { effective } from './own.js';

export function followOwn({ all, change, report }) {
  const now = new Map();                                       // id -> laid, { base, design, again, gone }: base as it was loaded or replaced last
  const sets = new Map();                                      // id -> the newest set, as text (so nobody else can change it)
  const layInto = (base, set = '[]') => ({ base, ...effective(base, { skins: JSON.parse(set) }, report) });
  const tell = id => {
    const { again, gone } = now.get(id);
    change({ type: 'own', id, again, gone });
  };
  // It has this design from now on, and wears it at once.
  function wear(id, laid) {
    now.set(id, laid);
    changeSkins(all[id], laid.design);
    registerDesigns({ [id]: laid.design });
    tell(id);
  }
  return {
    lay: (id, base) => layInto(base, sets.get(id)),
    keep: (id, laid) => { now.set(id, laid); },
    tell: id => { if (sets.has(id) && now.has(id)) tell(id); },
    forget: id => { now.delete(id); },
    set(id, { skins = [] } = {}) {
      if (typeof id !== 'string' || !id || !Array.isArray(skins) || !skins.every(skin => typeof skin?.id === 'string')) throw new Error('setOwn needs the id of a companion and a list of skins.');
      const set = JSON.stringify(skins);
      if (set === (sets.get(id) ?? '[]')) return;
      const laid = now.has(id) ? layInto(now.get(id).base, set) : null;
      if (skins.length) sets.set(id, set); else sets.delete(id);
      if (laid) wear(id, laid);
    },
    setIn(id, skins) {
      if (!now.has(id)) return false;
      const { skins: before, ...base } = now.get(id).base;
      wear(id, layInto(skins ? { ...base, skins } : base, sets.get(id)));
      return true;
    },
  };
}

// Gives it `design`: the same companion, only with other skins somebody made. It wears what was chosen as far as that is
// there now, and its babies with it. What lies over its skin for a while (look-over.js) stays as far as it is, over the new
// one. Nothing else about it changes, also in the middle of a move.
function changeSkins(me, design) {
  const before = me.look;
  me.design = design;
  const worn = wornOf(me), over = look => onAnother(look, lookFor(design, worn.skin, me.paint), design);
  me.look = over(before);
  me.parachute = { ...me.parachute, color: worn.chute };
  for (const { c } of me.babies) {
    c.design = design;
    c.look = c.look === before ? me.look : over(c.look);
  }
}
// `worn` with everything over it that lies over `look`.
const onAnother = ({ laid }, worn, design) => (laid ? withLayer(onAnother(laid.under, worn, design), laid.layer, design) : worn);
