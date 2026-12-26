// Whom this menu has known, and who was ever on the screen: what New, Never used and Used before go by (pages/add.js). Only the menu wants
// to know that, and nobody comes on the screen while there is none, so it writes it down itself, as lists of ids:
//   panel.known   who isn't new any more: everybody who was there the first time, and later whoever was opened or put on the screen
//   panel.used    who was ever on the screen
// Without such a list (nobody wrote one yet, or it can't be read) nobody is new, and used are those on the screen and those somebody has
// set something of. One of a person's own is in neither: it's never new, and was on the screen as soon as it was made.
import { isMadeId } from '../../engine/made-name.js';

const KNOWN = 'panel.known', USED = 'panel.used';

export function createKnown(runtime) {
  let known = new Set(), used = new Set();
  function read(key) {
    try {
      const list = JSON.parse(runtime.getPreference(key, 'null'));
      return Array.isArray(list) ? new Set(list) : null;
    } catch { return null; }
  }
  // The list with these in it as well, saved when that changes it. first(): what it is as long as there is none.
  function withThem(key, first, ids) {
    const was = read(key), now = new Set([...was ?? first(), ...ids]);
    if (now.size !== was?.size) runtime.setPreference(key, JSON.stringify([...now]));
    return now;
  }
  return {
    // Before every drawing: who is on the screen, and whose page is open (null: nobody's). Everybody the host has counts, also one
    // whose design isn't here yet.
    note(onScreen, open = null) {
      const isOurs = id => !isMadeId(id), all = runtime.getCompanions().filter(isOurs), on = onScreen.filter(isOurs);
      known = withThem(KNOWN, () => all, [...on, open].filter(id => all.includes(id)));
      used = withThem(USED, () => all.filter(id => runtime.getPreference(`companion.${id}`, null)), on);
    },
    isNew: id => !isMadeId(id) && !known.has(id),
    isUsed: id => isMadeId(id) || used.has(id),
  };
}
