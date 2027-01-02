// The running app as a test drives it: a command goes in, and the debug log says what came of it. For the live test's
// checks (checks.mjs) and for the measurement beside them (answering.mjs).

// What a check throws when what it needs doesn't come about on this computer: that says nothing about the app.
export class NotTested extends Error {}
// And when this computer can't show what the check looks at, whatever the app does (painted.mjs): that is no gap in the test, so it
// counts as neither passed nor failed, also where everything else has to be tested.
export class NotJudged extends Error {}
// How long after the app held Quit another one counts as a second, and not as the same (a second in panel.rs, and until the log has it).
export const QUIT_AGAIN_AFTER = 1300;

// clock: { now(), sleep(ms) }; running(): the app that runs now (app.mjs startApp()); answered(at): told the place in
// the log of each answer that `ask` got.
export function driving({ clock: { now, sleep }, running, answered = () => {} }) {
  // Waits until `problem()` returns null; throws `what` and the last problem after `ms`.
  async function until(what, problem, ms) {
    const end = now() + ms, app = running();
    for (;;) {
      app.log.read();
      const p = problem();
      if (!p) return;
      if (app.exit) throw new Error(`${what}: the app is gone (${app.exit.why})`);
      if (now() > end) throw new Error(`${what}: after ${Math.round(ms / 1000)} s ${p}`);
      await sleep(50);
    }
  }
  // Has the app do something and waits for the line that answers it: `find(from)` looks for it from
  // that place in the log on.
  async function ask(what, command, find, ms) {
    const app = running(), from = app.log.read();
    app.command(command);
    const refused = () => { const e = app.log.find(x => x.kind === 'command' && x.error, from)?.entry; return e ? `: ${e.error}` : ''; };
    await until(what, () => (find(from) ? null : `the app did not answer${refused()}`), ms);
    const answer = find(from);
    answered(answer.at);
    return { ...answer, from };
  }

  // The settings window opens, as from the tray. The app says itself which window it is
  // (`{"kind":"panel","window":"win:2a"}`).
  async function openSettings(opened = () => {}) {
    const { log } = running();
    const { from, entry } = await ask('the settings window opens', { do: 'openSettings' }, at => log.find(e => e.kind === 'panel' && e.window, at), 20000);
    opened(entry.window);
    await until('its page comes up', () => (log.find(e => e.kind === 'panel' && 'cast' in e, from) ? null : 'it has not'), 30000);
    return entry.window;
  }
  const closeSettings = () => ask('the settings window closes', { do: 'closeSettings' }, from => running().log.find(e => e.kind === 'panel' && e.closed, from), 15000);
  // Has a person's hand do something in the settings window (app/by-hand.js), and returns what its page says about it.
  // A control that isn't there yet, or can't be used yet, gets a few seconds, as a person would wait for it.
  async function byHand(command, patience = 5000) {
    const what = `the settings window: ${command.do} ${command.on ?? command.into ?? ''}`.trim(), end = now() + patience;
    for (;;) {
      const { entry } = await ask(what, command, from => running().log.find(e => e.kind === 'settings_did' && e.does === command.do, from), 20000);
      if (entry.done) return entry;
      if (!/^there is no | is switched off/.test(entry.why) || now() > end) throw new Error(`${what}: ${entry.why}`);
      await sleep(200);
    }
  }
  // Picks the nth choice in the small menu that the control `key` opens. Bringing that control into sight may scroll its page, and a page that
  // scrolls closes the small menu (ui/menu/menu.js), in a window nobody sees perhaps only a while later: then it is opened again.
  async function choose(key, nth) {
    for (let times = 1; ; times++) {
      await byHand({ do: 'press', on: key });
      try { return await byHand({ do: 'press', on: `${key}/${nth}` }, 1000); } catch (e) { if (times === 3 || !e.message.endsWith(`there is no ${key}/${nth}`)) throw e; }
    }
  }
  // Drops a skin (cast.mjs writeSkin()) on the open settings window, and waits until its companion is saved and its
  // page is open there. Returns the companion's id.
  async function dropSkin(skin) {
    const { log } = running(), from = log.read();
    await byHand({ do: 'drop', file: skin.file });
    const saved = () => log.find(e => e.kind === 'made' && e.event === 'saved', from);
    await until('it is saved', () => (saved() ? null : 'the app saved no companion'), 20000);
    for (const end = now() + 10000; ; await sleep(250)) {
      const { title } = await byHand({ do: 'look' });
      if (title === skin.name) return saved().entry.id;
      if (now() > end) throw new Error(`the settings window shows ${title}, not ${skin.name}`);
    }
  }
  // Whether the app held a Quit, in the log after `from`: something isn't saved, and the settings window says what (panel.rs).
  const isHeld = from => Boolean(running().log.find(e => e.kind === 'panel' && e.says_first && e.held === 'quit', from));
  // Quits, and waits until the app has ended as it should. One that is held is asked for once more. Returns what there is to say
  // about that, or nothing.
  async function quit() {
    const app = running();
    if (app.exit) throw new Error(`it was gone already (${app.exit.why})`);
    const from = app.log.read();
    let again = false;
    app.command({ do: 'quit' });
    for (const end = now() + 15000; !app.exit && now() < end;) {
      await sleep(50);
      app.log.read();
      if (again || app.exit || !isHeld(from)) continue;
      again = true;
      await sleep(QUIT_AGAIN_AFTER);
      app.command({ do: 'quit' });
    }
    app.log.read();
    if (!app.exit) throw new Error('it still ran 15 s after Quit');
    if (app.exit.code !== 0) throw new Error(`it ended with ${app.exit.why}`);
    if (!app.log.last('quit')) throw new Error('its log has no "quit" line');
    return again ? "Quit was held, since something wasn't saved, and asked for a second time" : '';
  }
  return { until, ask, openSettings, closeSettings, byHand, choose, dropSkin, isHeld, quit };
}
