// Where somebody is in the menu, and how they got there. Plain data for the pages to read, kept only while the menu is there. It opens on
// Everyone.
//
//   page      'everyone', 'add', 'one' (a companion), 'make', 'settings', 'clicks'
//   id, tab   on 'one': whose page, and 'looks' or 'moves'
//   looks     on 'one', on the tab Looks: which kind is open there ('skin', 'hat' …: pages/looks.js). It stays for the next companion somebody goes on
//             to, also by way of Add companions; one that hasn't got that kind has its skins open
//   step      on 'make': null for its first page, else { name, … }, a page inside it with whatever it needs to know
//   kind, query       on 'add' and 'clicks': the kind that is chosen, and what is searched for
//   mode      whose switches the page shows, where that isn't the screen's mode: somebody was led to one of them (off-words.js). null: the screen's
//   pop       the key of the button whose small menu is open, or null
//   trying    what is tried on, { id, skin } or { id, outfit } or { id, parachute }: seen in the big picture, and nothing is saved
//   isList    in a narrow window: the side bar is what is seen, and the page lies behind it
//
// Everything a page can be left with is in the list of ways back: it comes again as it was, at the height it was scrolled to, and with what
// it had worked out (still).
const START = { page: 'everyone', id: null, tab: 'looks', looks: 'skin', step: null, kind: 'all', query: '', mode: null };
const WHERE = Object.keys(START);

export function createPlace() {
  const folds = new Set(), here = new Map();
  let way = [], kept = new Map(), listed = [], isLeft = false;

  function leave() {
    place.end();
    Object.assign(place, { pop: null, trying: null });
    kept = new Map();
    isLeft = true;
  }
  const place = {
    ...START, pop: null, trying: null, isList: true,

    // To a page from the side bar, or as the host asks for it: it begins at its start, and there is nothing to go back to.
    go(page, more = {}) {
      leave();
      way = [];
      Object.assign(place, START, { page, ...(page === 'one' && place.page === 'one' && { looks: place.looks }) }, more, { isList: false });
    },
    // To a page that belongs to this one: Back leads here again. from: { top, focus }, how far the page is scrolled and the control that
    // led there.
    into(page, more = {}, from = {}) {
      way.push({ ...Object.fromEntries(WHERE.map(key => [key, place[key]])), ...from, kept });
      leave();
      Object.assign(place, START, { page, looks: place.looks }, more, { isList: false });
    },
    // Gives where one was, with its `top` and `focus`, or null when there is nothing to go back to (then in a narrow window it's the side
    // bar). isThere(id): whether this companion is still here.
    back(isThere = () => true) {
      leave();
      while (way.length) {
        const was = way.pop();
        if (was.page === 'one' && !isThere(was.id)) continue;
        for (const key of WHERE) if (key !== 'looks' || was.page === 'one') place[key] = was[key];
        kept = was.kept;
        return was;
      }
      place.isList = true;
      return null;
    },
    get hasBack() { return way.length > 0; },
    // Whether somebody is there: on the page of a companion (its id), on 'make' (any page inside it but the one with the apps), or on 'bin',
    // the one inside it with what was deleted.
    isAt: what => (place.page === 'one' ? what === place.id : place.page === 'make' && (what === 'bin' ? place.step?.name === 'bin' : what === 'make' && place.step?.name !== 'apps')),
    // Another tab of the same page, another kind or another search: what was tried on or open is over.
    turn(more) { Object.assign(place, more, { pop: null, trying: null }); },

    // A part of a page that somebody opened (its key) stays open, also on the next companion's page.
    isOpen: key => folds.has(key),
    fold(key, open = !folds.has(key)) { if (open) folds.add(key); else folds.delete(key); },

    // Something a page works out once and that mustn't change under the pointer: it's kept until the page is left, and there again when Back
    // leads to it. (Who is new and who was used before, for example: whoever is put on the screen there stays where it stands.)
    still(key, make) {
      if (!kept.has(key)) kept.set(key, make());
      return kept.get(key);
    },
    // Only for this visit: what must end when the page goes, even if Back can bring it again.
    here(key, make) {
      if (!here.has(key)) here.set(key, make());
      return here.get(key);
    },
    end() { for (const one of here.values()) one.end(); here.clear(); },
    // The same for the side bar: these ids are on the screen, in their order. One that was switched off, or that has its Undo there
    // (`gone`), keeps its place until the page is left; one that is being deleted (isGoing) until it's one of `gone`. The others come at the
    // end. (So there can be some in it who aren't here any more.)
    list(on, gone = [], isGoing = () => false) {
      const all = [...on, ...gone];
      if (isLeft) listed = listed.filter(id => all.includes(id) || isGoing(id));
      isLeft = false;
      listed = [...listed, ...all.filter(id => !listed.includes(id))];
      return listed;
    },
  };
  return place;
}
