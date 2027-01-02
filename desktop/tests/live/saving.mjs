// "Save as a file" as a test drives it: the press in the settings window, the system's own window for saving that comes (the
// helper reads it, types into it and presses its buttons: windows.mjs), and what the app's log says came of it.
//
// Whatever the system doesn't let the helper do, or says itself about a place, is "not tested": the app can't help it.
import { isDeepStrictEqual } from 'node:util';
import { NotTested } from './driving.mjs';

// (The button is on its companion's card, one of the kinds in the list on its page.)
const CARD = { do: 'press', on: 'kind:made' }, SAVE = { do: 'press', on: 'made:save' };
const LOOKS_EVERY = 200;

// clock: { now(), sleep(ms) }; running(): the app that runs now (app.mjs); until: driving.mjs; windows: windows.mjs;
// settings(): the key of the settings window; note(text): told what stays open; trace(text): told everything that is seen of
// the system's window and done to it, as it happens, for whoever wants to know afterwards what came of what.
export function saving({ clock: { now, sleep }, running, until, windows, settings, note, trace = () => {} }) {
  let came = false, unable = null;           // whether there ever was such a window, and why none can be looked at here

  // What came of it: the app's line about it from that place in the log on, or null as long as there is none.
  const outcome = from => running().log.find(e => e.kind === 'save_as' && 'done' in e, from)?.entry ?? null;
  const inWords = ({ done, code }) => (done ? `the app says "${done}"` : `the app says ${code}`);
  async function does(what, doing) {
    trace(what);
    const why = await doing();
    trace(why ?? 'done');
    return why;
  }
  const has = async (what, doing) => { const why = await does(what, doing); if (why) throw new NotTested(why); };

  // The system's windows as they are now. What is new there is traced, and what the app's log says of saving.
  let last = { app: null };
  async function looks(app) {
    if (last.app !== app) last = { app, heard: 0, seen: null };
    const all = await windows.savers(app.pid, settings()), upTo = app.log.read();
    if (!isDeepStrictEqual(all, last.seen)) trace(`the system's windows: ${JSON.stringify(all)}`);
    for (const e of app.log.since(last.heard)) if (e.kind === 'save_as') trace(`the app's log: ${JSON.stringify(e)}`);
    Object.assign(last, { heard: upTo, seen: all });
    return all;
  }

  // Looks at the system's windows until `problem(those that are open)` says null, and returns them. What takes longer than
  // `ms` is an error of the `Kind`. (Something the helper doesn't know in its place says nothing about the app.)
  async function sees(what, problem, ms, Kind = Error) {
    const app = running();
    for (const end = now() + ms; ; await sleep(LOOKS_EVERY)) {
      const { open, saw, why } = await looks(app);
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
  // system's window comes. Returns its folder and the place in the log from which on something comes of it.
  async function asksWhere(times = 1) {
    const app = running(), from = app.log.read(), presses = () => app.log.since(from).filter(e => e.kind === 'settings_did' && e.does === 'press' && e.on !== CARD.on);
    const asked = () => app.log.find(e => e.kind === 'save_as' && 'asks' in e, from), what = '"Save as a file"';
    app.command(CARD, ...Array(times).fill(SAVE));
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
      await sees('the name for the file', ([one]) => (one?.name ? null : 'is not there'), 3000).catch(e => { if (e instanceof NotTested) throw e; });
      await sleep(500);
      const [one] = (await looks(app)).open;
      return { at: one?.at ?? '', from: asked().at + 1 };
    } catch (e) {
      if (!came) unable = e.message;
      throw e;
    }
  }
  // Types a place into the system's window. `confirm` presses its "Save" then.
  const fillIn = (folder, name) => has(`types ${name} in ${folder}`, () => windows.fill(running().pid, { folder, name }));
  async function press(button) {
    const asked = button === 'yes' ? (await looks(running())).open[0]?.asks?.text : null;
    await has(`presses "${button}"`, () => windows.press(running().pid, button));
    // (It takes a moment until a question is gone. The system may have something else to say then.)
    if (asked) await sees('after "yes"', ([one]) => (one?.asks?.text === asked ? `it still asks: ${asked}` : null), 5000, NotTested);
  }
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
    let before = null;
    const question = async () => (await sees('whether the system asks first', ([one]) => {
      if (one?.asks) return null;
      if (outcome(from)) throw new Error(`${before ? 'its question went away before anybody answered it' : 'nobody was asked first'}, and ${inWords(outcome(from))}`);
      return before ? 'its question went away before anybody answered it' : 'it asks nothing';
    }, 10000, NotTested))[0].asks;
    // (It is on the screen before all of it is there: it can be read and answered once it stays the same. The helper on macOS gives
    // its parts in another order each time.)
    let asks = await question();
    for (let times = 0; times < 10 && !isDeepStrictEqual(asks, before); times++) {
      before = asks;
      await sleep(500);
      asks = await question();
    }
    if (!asks.replaces) throw new NotTested(`the system says: ${asks.text}`);
    return asks.text;
  }

  // Closes whatever of it is open, and says no to what the system asks there.
  async function closeAll() {
    const app = running();
    for (let times = 0; times < 8; times++) {
      if (app.exit) return;
      const { open, why } = await looks(app);
      if (why) return;
      if (!open.length) {
        // (It is gone from the screen a moment before the app has its answer. Until then the app opens no other one.)
        const waits = () => { app.log.read(); return 'asks' in (app.log.entries.findLast(e => e.kind === 'save_as') ?? {}); };
        for (const end = now() + 5000; waits() && now() < end && !app.exit;) await sleep(100);
        return;
      }
      const button = open[0].asks ? 'no' : 'cancel';
      await does(`clears up: presses "${button}"`, () => windows.press(app.pid, button));
      await sleep(500);
    }
    note("the system's window for saving could not be closed; it goes with the app");
  }
  return { sees, asksWhere, fillIn, press, confirm, outcome, inWords, ended, endsAs, asksFirst, closeAll, unable: () => unable };
}
