// The live test's own ordinary windows: a small native helper compiled here (windows.swift with
// Xcode's tools, windows.cs with the compiler every Windows has) opens, moves and closes them on
// request, moves the real pointer, and notes how late such a window comes to its turn. Frames are { x, y, width,
// height } in desktop units (points on macOS, physical pixels on Windows) from the main screen's
// top-left corner, and so are the pointer's places. The helper also reads and uses the system's own window for saving a
// file that the app opens.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { rateOf } from './processes.mjs';

const HERE = import.meta.dirname, ANSWER_IN = 20000;

export async function openHelper(tmp) {
  const program = path.join(tmp, process.platform === 'win32' ? 'live-test-windows.exe' : 'live-test-windows');
  const shown = { stdio: ['ignore', 'inherit', 'inherit'] };
  if (process.platform === 'darwin') {
    execFileSync('xcrun', ['swiftc', '-O', '-o', program, path.join(HERE, 'windows.swift')], shown);
  } else if (process.platform === 'win32') {
    const compiler = ['FrameworkArm64', 'Framework64', 'Framework'].map(f => path.join(process.env.SystemRoot, 'Microsoft.NET', f, 'v4.0.30319', 'csc.exe')).find(f => fs.existsSync(f));
    if (!compiler) throw new Error("Windows' own C# compiler (csc.exe) isn't there.");
    execFileSync(compiler, ['/nologo', '/target:exe', `/out:${program}`, ...['System.Windows.Forms', 'System.Drawing', 'System.Web.Extensions'].map(r => `/reference:${r}.dll`),
      path.join(HERE, 'windows.cs')], shown);
  } else throw new Error(`The live test has no windows for ${process.platform} yet.`);
  const child = spawn(program, [], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const waiting = new Map();
  let next = 0, gone = null;
  readline.createInterface({ input: child.stdout }).on('line', line => {
    let answer;
    try { answer = JSON.parse(line); } catch { return; }
    waiting.get(answer.n)?.(answer);
    waiting.delete(answer.n);
  });
  child.on('error', e => { gone = e.message; });
  child.on('exit', code => { gone ??= `exit code ${code}`; for (const done of waiting.values()) done({ error: `the helper is gone (${gone})` }); waiting.clear(); });
  child.stdin.on('error', () => {});

  async function ask(what) {
    if (gone) throw new Error(`The test's window helper is gone (${gone}).`);
    const n = ++next;
    const answer = await new Promise(resolve => {
      const timer = setTimeout(() => { waiting.delete(n); resolve({ error: `no answer within ${ANSWER_IN / 1000} s` }); }, ANSWER_IN);
      waiting.set(n, a => { clearTimeout(timer); resolve(a); });
      child.stdin.write(JSON.stringify({ ...what, n }) + '\n');
    });
    if (answer.error) throw new Error(`The test's own window: ${what.do} failed: ${answer.error}`);
    return answer;
  }
  // A window as the test holds it: `key` is its name in the app's world, `frame` where it is.
  const held = new Set();
  return {
    screen: () => ask({ do: 'screen' }),
    async open(frame) {
      const w = await ask({ do: 'open', ...frame });
      const window = { id: w.id, key: `win:${w.id.toString(16)}`, frame: w.frame };
      held.add(window);
      return window;
    },
    async place(window, frame) { window.frame = (await ask({ do: 'place', id: window.id, ...frame })).frame; return window; },
    // As by hand: there, at the size it has. Answers when, on the clock the app's log has with each line (`qpc`), and
    // `clock` what it says now.
    async drag(window, { x, y }) { const { clock } = await ask({ do: 'drag', id: window.id, x, y }); window.frame = { ...window.frame, x, y }; return clock; },
    async clock() { return (await ask({ do: 'clock' })).clock; },
    // How many cycles the processor counts in a second now, for which it is kept at work for one: { hz } or { why }, and
    // what the `registry` says (MHz). Null on a Mac, which tells the time itself.
    async rate() {
      if (process.platform !== 'win32') return null;
      try { const { pieces, registry } = await ask({ do: 'rate' }); return { ...rateOf(pieces), registry }; } catch (e) { return { why: e.message, registry: null }; }
    },
    // From watch() to watched() the window is drawn anew every 33 ms. Answers { from, to, late }: the time between on
    // that clock, and for each turn how many ms late it came and was drawn: [turn, drawn].
    async watch(window) { await ask({ do: 'watch', id: window.id }); },
    async watched() { const { from, to, late } = await ask({ do: 'watched' }); return { from, to, late }; },
    // Fills the window with a plain text (a list of lines), and scrolls it so that `line` of it (from 0) is the first that
    // shows, as far as the text goes: without the pointer or the keyboard. Answers which line that is.
    async write(window, lines) { await ask({ do: 'write', id: window.id, lines }); },
    async scroll(window, line) { return (await ask({ do: 'scroll', id: window.id, line })).first; },
    async minimize(window) { await ask({ do: 'minimize', id: window.id }); },
    async restore(window) { window.frame = (await ask({ do: 'restore', id: window.id })).frame; return window; },
    async fullScreen(window) { const w = await ask({ do: 'fullScreen', id: window.id }); window.frame = w.frame; return w; },
    // Whether what is typed goes to that window now.
    async hasKeyboard(window) { return (await ask({ do: 'hasKeyboard', id: window.id })).keyboard; },
    // The real pointer: moved to a place (a drag while its button is down), its left button pressed or let go, and where
    // it is now ({ x, y }, and `why` when the system lets this program neither move it nor press the button).
    async point({ x, y }) { await ask({ do: 'point', x, y }); },
    async button(down) { await ask({ do: 'button', down }); },
    pointer: () => ask({ do: 'pointer' }),
    // Puts the pointer there without a hand's movement, which macOS lets every program do, and answers when, as `drag`.
    async warp({ x, y }) { return (await ask({ do: 'warp', x, y })).clock; },
    // Touches the mouse, as a hand does that lies on it: for the system somebody is at the computer, and the pointer stays
    // where it is. Answers what the app can know of whoever is there: `idle`, how many ms ago the last input was, [right
    // before, right after]; `animations`, whether the system shows them (if not, its page is told that less motion is
    // wanted); and `why` the system takes no notice of the touch, or null.
    async nudge() { const { idle, animations, why = null } = await ask({ do: 'nudge' }); return { idle, animations, why }; },
    // Has Windows show animations, or none, until somebody logs off. It holds for all of the computer, so only for one that is
    // lent out (unattended.mjs lentOut()). Answers null, or why nothing changed.
    async animate(on) {
      if (process.platform !== 'win32') return 'on a Mac the test only reads it';
      return (await ask({ do: 'animate', on })).why ?? null;
    },
    // Which other program's window is in front of that one at a place, so that a click there never gets to it: its name, or
    // null. Those of the process `apart` (the app's) don't count, and none that lets clicks through there.
    async over(window, { x, y }, apart) { return (await ask({ do: 'over', id: window.id, x, y, apart })).over ?? null; },
    // How often the left button went down and up on that window: { down, up }.
    async clicks(window) { const { down, up } = await ask({ do: 'clicks', id: window.id }); return { down, up }; },
    // The system's windows for saving a file that belong to the process `app`: { open, saw }. Each of `open` has the `name`
    // it proposes, the folder it is `at` as it says it itself, whether it is `above` the window `own` (its key) and `how` that
    // was seen, and what the system asks in front of it, `asks`: { text, buttons, replaces } or null; `replaces`: whether a
    // file may be replaced. `saw` says in words what there was. When the system doesn't let this program look, { open: [], why }.
    savers: (app, own) => ask({ do: 'savers', app, own: parseInt(own.slice(4), 16) })
      .then(({ open = [], saw = '', why = null }) => ({ open: open.map(one => ({ asks: null, at: '', ...one })), saw, why }), e => ({ open: [], saw: '', why: e.message })),
    // Types a folder and a name into it, with the real keyboard. Answers null, or why that wasn't possible. Nothing is saved
    // by that.
    fill: (app, { folder, name }) => ask({ do: 'fill', app, folder, name }).then(a => a.why ?? null, e => e.message),
    // Presses 'save' (after `fill`) or 'cancel' there, or 'yes' or 'no' to what the system asks. Answers null, or why not.
    press: (app, button) => ask({ do: 'press', app, button }).then(a => a.why ?? null, e => e.message),
    // What macOS itself asks in front of everything, as whether an app may into the documents: { text, why }, null when it asks
    // nothing. `refuse`: it is answered with no, and `why` says when that didn't work.
    question: async ({ refuse = false } = {}) => (process.platform !== 'darwin' ? { text: null, why: null }
      : ask({ do: 'question', refuse }).then(({ text = null, why = null }) => ({ text, why }), e => ({ text: null, why: e.message }))),
    async close(window) { if (held.delete(window)) await ask({ do: 'close', id: window.id }); },
    async closeAll() { for (const w of [...held]) await this.close(w).catch(() => {}); held.clear(); },
    async quit() { if (!gone) await ask({ do: 'quit' }).catch(() => {}); child.kill(); },
  };
}
