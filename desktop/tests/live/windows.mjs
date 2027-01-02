// The live test's own ordinary windows: a small native helper compiled here (windows.swift with
// Xcode's tools, windows.cs with the compiler every Windows has) opens, moves and closes them on
// request, moves the real pointer, and notes how late such a window comes to its turn. Frames are { x, y, width,
// height } in desktop units (points on macOS, physical pixels on Windows) from the main screen's
// top-left corner, and so are the pointer's places. The helper also reads and uses the system's own window for saving a
// file that the app opens. Each helper is a program of its own: who needs another program's window opens a second one.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { rateOf } from './processes.mjs';

const HERE = import.meta.dirname, ANSWER_IN = 20000, GONE_IN = 3000;
// What over() says of a place where the window isn't, and no other one either (as both helpers write it).
export const NOTHING_OF_IT = 'nothing of it is there';

// Reduce motion, in macOS' settings for Accessibility. A program that runs already may not hear of the change, the helper neither, so
// one that starts now is asked whether it counts.
function macShows(on) {
  execFileSync('/usr/bin/defaults', ['write', 'com.apple.universalaccess', 'reduceMotion', '-bool', String(!on)], { stdio: ['ignore', 'ignore', 'pipe'] });
  const less = execFileSync('/usr/bin/osascript', ['-l', 'JavaScript', '-e', "ObjC.import('AppKit'); $.NSWorkspace.sharedWorkspace.accessibilityDisplayShouldReduceMotion"], { encoding: 'utf8' });
  return less.trim() === String(!on) ? null : `macOS took the setting and goes on as before (less motion: ${less.trim()})`;
}

export const HELPER = process.platform === 'win32' ? 'live-test-windows.exe' : 'live-test-windows';
// Compiles the helper to that file. `quiet`: nothing the compiler says is shown, as it names folders.
export function compileHelper(program, { quiet = false } = {}) {
  const shown = { stdio: ['ignore', ...Array(2).fill(quiet ? 'ignore' : 'inherit')] };
  if (process.platform === 'darwin') {
    execFileSync('xcrun', ['swiftc', '-O', '-o', program, path.join(HERE, 'windows.swift')], shown);
  } else if (process.platform === 'win32') {
    const compiler = ['FrameworkArm64', 'Framework64', 'Framework'].map(f => path.join(process.env.SystemRoot, 'Microsoft.NET', f, 'v4.0.30319', 'csc.exe')).find(f => fs.existsSync(f));
    if (!compiler) throw new Error("Windows' own C# compiler (csc.exe) isn't there.");
    execFileSync(compiler, ['/nologo', '/target:exe', `/out:${program}`, ...['System.Windows.Forms', 'System.Drawing', 'System.Web.Extensions'].map(r => `/reference:${r}.dll`),
      path.join(HERE, 'windows.cs')], shown);
  } else throw new Error(`The live test has no windows for ${process.platform} yet.`);
}

// What a look at the computer says, in one form on both systems: `power` with null for what isn't known, the first screen first.
const lookOf = ({ t, wall, idle, front, display, screens, power, thermal }) => ({ t, wall, idle, front, display, thermal,
  power: { ac: power.ac, charging: power.charging, percent: power.percent, saver: power.saver },
  screens: screens.map(({ x, y, width, height, scale, primary }) => ({ x, y, width, height, scale, primary })).sort((a, b) => b.primary - a.primary || a.x - b.x || a.y - b.y) });

// `args`: 'per-monitor' for one that sees the screen's own pixels after Windows' scale was changed (windows.cs). `program`: one that
// is compiled already; `quiet`: as in compileHelper(), and for what the helper says when it fails.
export async function openHelper(tmp, { args = [], program = path.join(tmp, HELPER), quiet = false } = {}) {
  if (!fs.existsSync(program)) compileHelper(program, { quiet });
  const child = spawn(program, args, { stdio: ['pipe', 'pipe', quiet ? 'ignore' : 'inherit'], windowsHide: true });
  const waiting = new Map();
  let next = 0, gone = null;
  readline.createInterface({ input: child.stdout }).on('line', line => {
    let answer;
    try { answer = JSON.parse(line); } catch { return; }
    waiting.get(answer.n)?.(answer);
    waiting.delete(answer.n);
  });
  const isGone = why => { gone ??= why; for (const done of waiting.values()) done({ error: `the helper is gone (${gone})` }); waiting.clear(); };
  child.on('error', e => isGone(e.message));
  // (It ends by itself when this process does, unless something holds it up: an open menu, a hang.)
  const along = () => child.kill('SIGKILL');
  process.once('exit', along);
  const ended = new Promise(resolve => { child.once('exit', resolve); child.once('error', resolve); });
  child.on('exit', () => process.off('exit', along));
  child.on('exit', code => isGone(`exit code ${code}`));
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
  function hold(w) {
    const window = { id: w.id, key: `win:${w.id.toString(16)}`, frame: w.frame };
    held.add(window);
    return window;
  }
  return {
    pid: child.pid,
    screen: () => ask({ do: 'screen' }),
    open: async frame => hold(await ask({ do: 'open', ...frame })),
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
    // ---------- what goes on at the computer (figures-play.mjs) ----------
    // None of these opens a window or touches anything. One look: { t: ms on the clock of the app's log, wall: the same as a date, idle: ms since
    // the last input, front: whether the person's own desktop is in front (and no lock screen), display: whether the screen is on, screens: [{ x, y,
    // width, height, scale, primary }], power: { ac, charging, percent, saver }, thermal: 0 when the computer isn't too hot, on macOS }, each
    // null when the system doesn't say; besides `perMs`, how many ticks of that clock are a millisecond, and `animations`.
    async look() { const told = await ask({ do: 'look' }); return { ...lookOf(told), perMs: told.perMs, animations: told.animations }; },
    // From guard() on the helper takes such a look every second by itself, whatever this program does meanwhile; guarded() ends that and
    // gives them all.
    async guard() { await ask({ do: 'guard' }); },
    async guarded() { return (await ask({ do: 'guarded' })).looks.map(lookOf); },
    // The screen stays on and the computer awake as long as the helper runs; no setting is changed for that. Answers null, or why not.
    // (On macOS: caffeinate, in unattended.mjs.)
    async awake() { return process.platform === 'win32' ? (await ask({ do: 'awake' })).why ?? null : null; },
    // Only on Windows: what each process has used so far, at one moment: { t, wall, took (ms), worked: the cycles of all of them together since this was asked
    // first, all: the time all cores had (seconds), processes }, those as processes.mjs onWindows() takes them. It has the names of those only that are looked for there.
    usage: () => ask({ do: 'usage' }),
    // Only on macOS: what each of those processes has in memory now, its physical footprint, which is what Activity Monitor calls Memory: Map(pid → bytes), without
    // those that macOS says nothing of.
    async memory(pids) { const { memory } = await ask({ do: 'memory', pids }); return new Map(pids.map((pid, i) => [pid, memory[i]]).filter(([, bytes]) => typeof bytes === 'number')); },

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
    // (`moves`: with a real movement of the mouse, down by a pixel.)
    async point({ x, y, moves }) { await ask({ do: 'point', x, y, ...(moves && { moves }) }); },
    async taskbar() { return (await ask({ do: 'taskbar' })).top; },
    async button(down) { await ask({ do: 'button', down }); },
    pointer: () => ask({ do: 'pointer' }),
    // Puts the pointer there without a hand's movement, which macOS lets every program do, and answers when, as `drag`.
    async warp({ x, y }) { return (await ask({ do: 'warp', x, y })).clock; },
    // Touches the mouse, as a hand does that lies on it: for the system somebody is at the computer, and the pointer stays
    // where it is. Answers what the app can know of whoever is there: `idle`, how many ms ago the last input was, [right
    // before, right after]; `animations`, whether the system shows them (if not, its page is told that less motion is
    // wanted); and `why` the system takes no notice of the touch, or null.
    async nudge() { const { idle, animations, why = null } = await ask({ do: 'nudge' }); return { idle, animations, why }; },
    // Has the system show animations, or none: Windows until somebody logs off, macOS from then on, for each program that starts
    // after it. It holds for all of the computer, so only for one that is lent out (unattended.mjs lentOut()). Answers null, or
    // why nothing changed.
    async animate(on) {
      if (process.platform === 'darwin') return macShows(on);
      return (await ask({ do: 'animate', on })).why ?? null;
    },
    // Which other program's window is in front of that one at a place, so that a click there never gets to it: its name, or
    // null; NOTHING_OF_IT where there is only the desktop, since that window isn't there. Those of the process `apart` (the
    // app's) don't count, and none that lets clicks through there.
    async over(window, { x, y }, apart) { return (await ask({ do: 'over', id: window.id, x, y, apart })).over ?? null; },
    // How often the left button went down and up on that window: { down, up }.
    async clicks(window) { const { down, up } = await ask({ do: 'clicks', id: window.id }); return { down, up }; },

    // ---------- what becomes of a press (presses.mjs) ----------
    // A small window that floats over all ordinary ones, whichever program is in front.
    palette: async frame => hold(await ask({ do: 'palette', ...frame })),
    // Where it is by now, whoever moved it or changed its size, and on Windows for how many `dpi` it is drawn.
    async frame(window) { const { frame, dpi = null } = await ask({ do: 'frame', id: window.id }); window.frame = frame; return { ...frame, dpi }; },
    // What the mouse brought to that window or to anything in it, its title bar and edges too: presses of the left button (`down`),
    // of the right one, and turns of the wheel.
    async got(window) { const { down, anywhere = down, right, rightUp, wheel } = await ask({ do: 'clicks', id: window.id }); return { down: anywhere, right, rightUp, wheel }; },
    // The window has an empty text with the cursor in it, and `typed` says what is in that by now: { text, lost: how often the
    // window (or its program) stopped being the one that gets the keys, keyboard: whether they go into that text now }.
    async field(window) { await ask({ do: 'field', id: window.id }); },
    async typed(window) { const { text, lost, keyboard } = await ask({ do: 'typed', id: window.id }); return { text, lost, keyboard }; },
    // The program in front ({ front: its process, name }) and the windows on the screen, the one in front first: { id, pid, layer,
    // frame } (the frame on macOS only).
    async who() { const { front, name, order } = await ask({ do: 'who' }); return { front, name, order }; },
    // ---------- what the app is to macOS (checks.mjs, the part `dock`) ----------
    // The app with that process: its `kind`, 'regular' (in the Dock and in Cmd+Tab) or 'accessory' (a menu bar app), whether it is
    // the `active` one or `hidden`, and whether the menu bar is its own (`menuBar`).
    async app(app) { const { kind, active, hidden, menuBar } = await ask({ do: 'app', app }); return { kind, active, hidden, menuBar }; },
    // Hides it, as Cmd+H does and Hide Others in another app; and opens it while it runs, as from the Finder.
    async hide(app) { await ask({ do: 'hide', app }); },
    async reopen(app) { await ask({ do: 'reopen', app }); },
    // `icons`: how many it has in the Dock. 'click' clicks its icon there and 'quit' chooses Quit in the icon's menu. `why`: this
    // computer doesn't let the test do that, else null. Throws when the icon or its Quit isn't there.
    async dock(app, what) { const { icons = 0, why = null } = await ask({ do: 'dock', app, what }); return { icons, why }; },
    // Switches Stage Manager on or off for all of the computer, so only for one that is lent out (unattended.mjs lentOut()).
    // Answers null, or why not.
    async stageManager(on) {
      try { execFileSync('/usr/bin/defaults', ['write', 'com.apple.WindowManager', 'GloballyEnabled', '-bool', String(on)], { stdio: ['ignore', 'ignore', 'pipe'] }); return null; } catch (e) { return e.message; }
    },
    // The shape the pointer has now, whoever gave it, in a word.
    async shape() { return (await ask({ do: 'shape' })).shape; },
    // These take the helper for as long as they last, so what is watched meanwhile needs one of its own. `from` and `to` are on the
    // clock of the app's log. A text with the real keyboard, a letter every so many ms, or `why` the system doesn't let it; so many
    // notches of the wheel; two presses of the right button, `gap` ms apart.
    type: (text, every) => ask({ do: 'type', text, every }),
    wheel: (times, every) => ask({ do: 'wheel', times, every }),
    async rightTwice(gap) { await ask({ do: 'rightTwice', gap }); },
    // The pointer rests at `from` for so many ms, is at `to` at once, and `wait` ms later the button is pressed there. Answers how long
    // that really was.
    async leap(from, to, { rest, wait }) { return (await ask({ do: 'leap', x: from.x, y: from.y, toX: to.x, toY: to.y, rest, wait })).waited; },
    // A press at `from` that is dragged to `to`.
    async haul(from, to) { await ask({ do: 'haul', x: from.x, y: from.y, toX: to.x, toY: to.y }); },
    // A menu of that window drops down with its corner there; and it closes again. Both answer how many items were `chosen` so far, the
    // second also whether the menu had `closed` by itself before (null: the system doesn't say).
    async menu(window, { x, y }) { return (await ask({ do: 'menu', id: window.id, x, y })).chosen; },
    async menuOver() { const { chosen, closed = null } = await ask({ do: 'menuOver' }); return { chosen, closed }; },
    // Has Windows show everything so many steps larger than it recommends for this screen (100, 125, 150 %), for all of the
    // computer. Answers null, or why not.
    async scale(steps) { return (await ask({ do: 'scale', steps })).why ?? null; },
    // Whether Windows' taskbar hides itself, for all of the computer. Answers null, or why not.
    async hideTaskbar(on) { return (await ask({ do: 'hideTaskbar', on })).why ?? null; },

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
    // Afterwards it is gone: no file of it is in use any more.
    async quit() {
      const within = () => Promise.race([ended, sleep(GONE_IN, null, { ref: false })]);
      if (!gone) { ask({ do: 'quit' }).catch(() => {}); await within(); }
      if (gone) return;
      child.kill('SIGKILL');
      await within();
    },
  };
}
