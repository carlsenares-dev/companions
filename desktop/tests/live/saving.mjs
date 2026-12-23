// "Save as a file" as a test drives it: the press in the settings window, the system's own window for saving that comes (the
// helper reads it, types into it and presses its buttons: windows.mjs), and what the app's log says came of it.
//
// Whatever the system doesn't let the helper do, or says itself about a place, is "not tested": the app can't help it.
import { NotTested } from './driving.mjs';

const SAVE = { do: 'press', on: 'made:save' };
const LOOKS_EVERY = 200;

// clock: { now(), sleep(ms) }; running(): the app that runs now (app.mjs); until: driving.mjs; windows: windows.mjs;
// settings(): the key of the settings window; note(text): told what stays open.
export function saving({ clock: { now, sleep }, running, until, windows, settings, note }) {
  let came = false, unable = null;           // whether there ever was such a window, and why none can be looked at here

  // What came of it: the app's line about it from that place in the log on, or null as long as there is none.
  const outcome = from => running().log.find(e => e.kind === 'save_as' && 'done' in e, from)?.entry ?? null;
  const inWords = ({ done, code, error }) => (done ? `the app says "${done}"` : `the app says ${code} (${error})`);
  const does = async problem => { const why = await problem; if (why) throw new NotTested(why); };

  // Looks at the system's windows until `problem(those that are open)` says null, and returns them. What takes longer than
  // `ms` is an error of the `Kind`. (Something the helper doesn't know in its place says nothing about the app.)
  async function sees(what, problem, ms, Kind = Error) {
    const app = running();
    for (const end = now() + ms; ; await sleep(LOOKS_EVERY)) {
      const { open, saw, why } = await windows.savers(app.pid, settings());
      app.log.read();
      if (app.exit) throw new Error(`${what}: the app is gone (${app.exit.why})`);
      if (why) throw new NotTested(why);
      const p = problem(open);
      if (!p) return open;
      if (now() <= end) continue;
      const late = `${what}: after ${Math.round(ms / 1000)} s ${p}`;
      throw saw && !open.length ? new NotTested(`${late}, only ${saw}`) : new Kind(late);
    }
  }

  // The person's hand presses "Save as a file" in the settings window, so many `times` one right after the other, and the
  // system's window comes. Returns the name the app has `proposed`, and the place in the log `from` which on something comes
  // of it.
  async function asksWhere(times = 1) {
    const app = running(), from = app.log.read(), presses = () => app.log.since(from).filter(e => e.kind === 'settings_did' && e.does === 'press');
    const asked = () => app.log.find(e => e.kind === 'save_as' && 'proposed' in e, from), what = '"Save as a file"';
    app.command(...Array(times).fill(SAVE));
    await until(what, () => (presses().length < times ? 'the page of the settings window did not answer' : null), 10000);
    const refused = presses().find(e => !e.done);
    if (refused) throw new Error(`${what}: ${refused.why}`);
    await until(what, () => (asked() || outcome(from) ? null : 'the app asks for no window'), 10000);
    if (!asked()) throw new Error(`${what}: no window comes, and ${inWords(outcome(from))}`);
    try {
      await sees("the system's window for saving", list => (list.length ? null : 'it is not there'), 20000);
      came = true;
      // (It writes the proposed name into its field itself at first. What is typed before that would be lost, and "Save" would
      // go to a place nobody meant.)
      const { proposed } = asked().entry;
      await sees('the name for the file', ([one]) => (one?.name && proposed.startsWith(one.name) ? null : 'is not there'), 3000).catch(e => { if (e instanceof NotTested) throw e; });
      await sleep(500);
      return { proposed, from: asked().at + 1 };
    } catch (e) {
      if (!came) unable = e.message;
      throw e;
    }
  }
  // Types a place into the system's window. `confirm` presses its "Save" then.
  const fillIn = (folder, name) => does(windows.fill(running().pid, { folder, name }));
  const press = button => does(windows.press(running().pid, button));
  async function confirm(folder, name) { await fillIn(folder, name); await press('save'); }

  // Waits until the app says what came of it, and returns its line.
  async function ended(from) {
    await sees('what comes of it', ([one]) => {
      if (outcome(from)) return null;
      if (one?.asks) throw new NotTested(`the system says: ${one.asks.text}`);
      return one ? "the system's window is still open" : "the system's window is gone, and the app says nothing";
    }, 15000);
    return outcome(from);
  }
  async function endsAs(done, from) {
    const did = await ended(from);
    if (did.done !== done) throw new Error(`${inWords(did)}, not "${done}"`);
  }
  // After "Save" over a file that is there: the system asks whether it may be replaced. Returns its words.
  async function asksFirst(from) {
    const [{ asks }] = await sees('whether the system asks first', ([one]) => {
      if (one?.asks) return null;
      if (outcome(from)) throw new Error(`nobody was asked first, and ${inWords(outcome(from))}`);
      return 'it asks nothing';
    }, 10000, NotTested);
    if (!asks.replaces) throw new NotTested(`the system says: ${asks.text}`);
    return asks.text;
  }

  // Closes whatever of it is open, and says no to what the system asks there.
  async function closeAll() {
    const app = running();
    for (let times = 0; times < 8; times++) {
      if (app.exit) return;
      const { open, why } = await windows.savers(app.pid, settings());
      if (why || !open.length) return;
      await windows.press(app.pid, open[0].asks ? 'no' : 'cancel');
      await sleep(500);
    }
    note("the system's window for saving could not be closed; it goes with the app");
  }
  return { sees, asksWhere, fillIn, press, confirm, outcome, inWords, ended, endsAs, asksFirst, closeAll, unable: () => unable };
}
