// The live test's own ordinary windows: a small native helper compiled here (windows.swift with
// Xcode's tools, windows.cs with the compiler every Windows has) opens, moves and closes them on
// request, moves the real pointer, and notes how late such a window comes to its turn. Frames are { x, y, width,
// height } in desktop units (points on macOS, physical pixels on Windows) from the main screen's
// top-left corner, and so are the pointer's places.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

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
    // From watch() to watched() the window is drawn anew every 33 ms. Answers { from, to, late }: the time between on
    // that clock, and for each turn how many ms late it came and was drawn: [turn, drawn].
    async watch(window) { await ask({ do: 'watch', id: window.id }); },
    async watched() { const { from, to, late } = await ask({ do: 'watched' }); return { from, to, late }; },
    async minimize(window) { await ask({ do: 'minimize', id: window.id }); },
    async restore(window) { window.frame = (await ask({ do: 'restore', id: window.id })).frame; return window; },
    async fullScreen(window) { const w = await ask({ do: 'fullScreen', id: window.id }); window.frame = w.frame; return w; },
    // Whether what is typed goes to that window now.
    async hasKeyboard(window) { return (await ask({ do: 'hasKeyboard', id: window.id })).keyboard; },
    // The real pointer: moved to a place (a drag while its button is down), its left button pressed or let go, and where
    // it is now ({ x, y }, and `why` when the system says it can't be moved from here).
    async point({ x, y }) { await ask({ do: 'point', x, y }); },
    async button(down) { await ask({ do: 'button', down }); },
    pointer: () => ask({ do: 'pointer' }),
    // Puts the pointer there without a hand's movement, which macOS lets every program do, and answers when, as `drag`.
    async warp({ x, y }) { return (await ask({ do: 'warp', x, y })).clock; },
    // How often the left button went down and up on that window: { down, up }.
    async clicks(window) { const { down, up } = await ask({ do: 'clicks', id: window.id }); return { down, up }; },
    async close(window) { if (held.delete(window)) await ask({ do: 'close', id: window.id }); },
    async closeAll() { for (const w of [...held]) await this.close(w).catch(() => {}); held.clear(); },
    async quit() { if (!gone) await ask({ do: 'quit' }).catch(() => {}); child.kill(); },
  };
}
