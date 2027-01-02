// How this page comes to agree with the app, whatever got lost on the way between them or came too late. The app tells the page what happens
// as it happens, and the page says what came of it: that is for the look of it. Besides, each sign of life of the page is answered with
// what is true for it now (`Truth` in src-tauri/src/overlay/transfer.rs), and what is another way here is set right by that. Only what was
// so at the last answer, too: anything else may just be on its way, or be from before something happened here. So the second of the two has to be
// one that the page asked for after it had the first.

// here(): what is so on this page, in the app's words: { cast, unsure, trips, grab, stretch }. `unsure` are those of whom something still
// waits for its turn here, or of whom the page said something that the app may not know yet: nothing is done about them. `trips` has the
// number of everybody's question who is on the way out, and `stretch` is null while paused.
// `mend` sets one thing right: runs(stretch), stays(question), letsGo(grab), appear(id), vanish(id). `said`: each of those, for the log.
export function createAgreement({ here, mend, said = () => {} }) {
  let before = new Set(), answers = 0;

  // What is another way here: [what to do about it, with what].
  function differences({ cast, trip, grab, paused, stretch }) {
    const own = here(), runs = paused ? null : stretch, out = [], sure = id => !own.unsure.includes(id);
    if (own.stretch !== runs) out.push(['runs', runs]);
    for (const question of own.trips) if (question !== trip) out.push(['stays', question]);
    if (own.grab !== null && own.grab !== grab) out.push(['letsGo', own.grab]);
    for (const id of cast) if (sure(id) && !own.cast.includes(id)) out.push(['appear', id]);
    for (const id of own.cast) if (sure(id) && !cast.includes(id)) out.push(['vanish', id]);
    return out;
  }

  // The page gives a sign of life now. What comes back hears the answer, if there is one.
  return function asks() {
    const asked = answers;
    return truth => {
      if (asked !== answers) return;                         // (another answer has come since: this one can be as old as that one)
      answers++;
      const known = before;
      before = new Set();
      for (const [what, about] of differences(truth)) {
        const name = `${what} ${about}`;
        if (!known.has(name)) { before.add(name); continue; }
        said(what, about);
        mend[what](about);
      }
    };
  };
}
