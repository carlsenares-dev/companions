// How this page comes to agree with the app, whatever got lost on the way between them or came too late. The app tells the page what happens
// as it happens, and the page says what came of it: that is for the look of it. Besides, each sign of life of the page is answered with
// what is true for it now (`Truth` in src-tauri/src/overlay/transfer.rs), and what is another way here is set right by that. Only what was
// so at the last answer, too: anything else may just be on its way.

// here(): what is so on this page, in the app's words: { cast, trips, grab, stretch }. `cast` is null while something that changes it
// waits for its turn, `trips` has the number of everybody's question who is on the way out, and `stretch` is null while paused.
// `mend` sets one thing right: runs(stretch), stays(question), letsGo(grab), appear(id), vanish(id). `said`: each of those, for the log.
export function createAgreement({ here, mend, said = () => {} }) {
  let before = new Set();

  // What is another way here: [what to do about it, with what].
  function differences({ cast, trip, grab, paused, stretch }) {
    const own = here(), runs = paused ? null : stretch, out = [];
    if (own.stretch !== runs) out.push(['runs', runs]);
    for (const question of own.trips) if (question !== trip) out.push(['stays', question]);
    if (own.grab !== null && own.grab !== grab) out.push(['letsGo', own.grab]);
    if (own.cast) {
      for (const id of cast) if (!own.cast.includes(id)) out.push(['appear', id]);
      for (const id of own.cast) if (!cast.includes(id)) out.push(['vanish', id]);
    }
    return out;
  }

  // The answer to a sign of life, one after the other.
  return function hears(truth) {
    const known = before;
    before = new Set();
    for (const [what, about] of differences(truth)) {
      const name = `${what} ${about}`;
      if (!known.has(name)) { before.add(name); continue; }
      said(what, about);
      mend[what](about);
    }
  };
}
