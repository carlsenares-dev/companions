// Whom this menu has known, and who was ever on the screen: what New, Never used and Used before go by (pages/add.js). Only the menu wants
// to know that, and nobody comes on the screen while there is none, so it writes it down itself, as lists of ids:
//   panel.known   who isn't new any more: everybody who was there the first time, and later whoever was opened or put on the screen
//   panel.used    who was ever on the screen
// Without such a list (nobody wrote one yet, or it can't be read) nobody is new, and used are those on the screen and those somebody has
// set something of. One of a person's own is in neither: it's never new, and was on the screen as soon as it was made.
//
// Whoever only looks around leaves nothing behind: until something is changed in the menu both lists are only remembered, and with the first
// change they are written, too (keep). From then on they are there and follow what happens. So for somebody who comes again without having
// changed anything it's the first time once more. atOnce: they are written at the first drawing, for a host that may keep something nobody
// asked for (the app, on a person's own computer): there also somebody who never changed anything sees who is new in a later version.
import { isMadeId } from '../../engine/made-name.js';

const KNOWN = 'panel.known', USED = 'panel.used';
const isText = id => typeof id === 'string';

function fromText(text) {
  try {
    const list = JSON.parse(text);
    if (!Array.isArray(list)) return null;
    const ids = new Set(list.filter(isText));
    return { ids, clean: ids.size === list.length };
  } catch { return null; }
}

export function createKnown(runtime, { atOnce = false } = {}) {
  let known = null, used = null;                       // as of the last drawing
  const lists = new Map();
  function read(key) {
    const last = lists.get(key);
    let text;
    try { text = runtime.getPreference(key, 'null'); } catch { return null; }
    if (last && last.text === text) return last.saved;
    const saved = fromText(text);
    lists.set(key, { text, saved });
    return saved;
  }
  const write = (key, list) => runtime.setPreference(key, JSON.stringify([...list]));
  // The list with these in it as well, saved when that changes one that is saved. before: what is remembered of it, which counts beside
  // what is saved: that can be another window's, or from before something that couldn't be written. first(): what it is as long as there
  // is none.
  function withThem(key, before, first, ids) {
    const saved = read(key), now = new Set([...saved?.ids ?? [], ...before ?? (saved ? [] : first()), ...ids]);
    if (saved ? !saved.clean || now.size !== saved.ids.size : atOnce) write(key, now);
    return now;
  }
  return {
    // Before every drawing: who is on the screen, and whose page is open (null: nobody's). Everybody the host has counts, also one
    // whose design isn't here yet.
    note(onScreen, open = null) {
      const isOurs = id => isText(id) && !isMadeId(id), all = runtime.getCompanions().filter(isOurs), on = onScreen.filter(isOurs);
      known = withThem(KNOWN, known, () => all, [...on, open].filter(id => all.includes(id)));
      used = withThem(USED, used, () => all.filter(id => runtime.getPreference(`companion.${id}`, null)), on);
    },
    // Something was changed in the menu: from now on both lists are there.
    keep() {
      if (known && !read(KNOWN)) write(KNOWN, known);
      if (used && !read(USED)) write(USED, used);
    },
    isNew: id => !isMadeId(id) && !known?.has(id),
    isUsed: id => isMadeId(id) || !!used?.has(id),
  };
}
