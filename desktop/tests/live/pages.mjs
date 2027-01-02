// The running app's pages, asked what they know and told what a click in the menu would tell them: each has a
// `window.__companions` for that with COMPANIONS_DEBUG=log (desktop/README.md, Debug switches). On Windows only: there the web
// views (WebView2) listen on a port of this computer to whoever speaks the DevTools protocol, when the app is started with the
// variables from here. The web views of macOS have no such port.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { NotTested } from './driving.mjs';

const PATIENCE = 20000;   // ms: a page that isn't there or isn't ready yet gets this long
const ANSWERS = 5000;     // ms: and this long for one answer

// A port nobody listens on right now.
const freePort = () => new Promise((resolve, reject) => {
  const server = createServer().once('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
});

// What `expression` comes to in the page that listens at `url`. (Not bound by the page's rules for scripts.)
function evaluate(url, expression, Socket) {
  return new Promise((resolve, reject) => {
    const socket = new Socket(url), timer = setTimeout(() => over(reject, new Error(`no answer within ${ANSWERS / 1000} s`)), ANSWERS);
    function over(done, value) { clearTimeout(timer); done(value); socket.close(); }
    socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
    socket.onmessage = ({ data }) => {
      const { id, result, error } = JSON.parse(data), wrong = error ?? result?.exceptionDetails;
      if (id !== 1) return;
      if (wrong) over(reject, new Error(wrong.message ?? wrong.exception?.description ?? wrong.text)); else over(resolve, result.result.value);
    };
    socket.onerror = () => over(reject, new Error('the connection to it failed'));
  });
}

// ask(label, what, ...args) for the app that listens on `port`: what `what(companions, ...args)` gives in the page of the window
// `label` ('overlay-0', 'settings'). `companions` is the page's window.__companions, and `what` a function that uses nothing from
// around it, since only its text gets there. Throws what the page threw; NotTested when nobody listens on the port.
export function asking(port, { get = fetch, Socket = WebSocket, sleep = wait, now = Date.now } = {}) {
  return async function ask(label, what, ...args) {
    const expression = `(async () => {
      const label = window.__TAURI_INTERNALS__?.metadata?.currentWebview?.label ?? null, companions = window.__companions;
      if (label !== ${JSON.stringify(label)} || !companions) return { label };
      try { return { label, answer: (await (${what})(companions, ...${JSON.stringify(args)})) ?? null }; } catch (e) { return { label, threw: String(e?.message ?? e) }; }
    })()`;
    for (const end = now() + PATIENCE; ; await sleep(250)) {
      const there = [];
      let nobody = null;
      try {
        const targets = await (await get(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(ANSWERS) })).json();
        for (const { type, webSocketDebuggerUrl } of targets) {
          if (type !== 'page') continue;       // (the frame with the big picture in the settings window is one of its own)
          let said;
          try { said = await evaluate(webSocketDebuggerUrl, expression, Socket); } catch (e) { there.push(`one that can't be asked (${e.message})`); continue; }
          if (said.threw) throw Object.assign(new Error(`the page of ${label}: ${said.threw}`), { fromPage: true });
          if ('answer' in said) return said.answer;
          there.push(said.label === label ? `${label}, which isn't ready` : said.label ?? 'one without a name');
        }
      } catch (e) {
        if (e.fromPage) throw e;
        nobody = e.cause?.message ?? e.message;
      }
      if (now() <= end) continue;
      if (nobody) throw new NotTested(`the app's pages can't be asked: ${nobody}`);
      throw new Error(`the page of ${label} does not answer. There is ${there.join(', ') || 'no page at all'}`);
    }
  };
}

// open(): for one start of the app, { env: what it is started with, ask }. end(): takes away what the web views kept.
// Each start gets a folder of its own for that: web views share a browser process by their folder, and one with other
// arguments than its own is refused, so the one of the start before must not be met.
// `program`: the app's file, on a machine that is only lent for this one job (unattended.mjs lentOut). Everything runs as
// administrator there, and then WebView2 leaves these variables aside and goes by the computer's registry alone
// (learn.microsoft.com/microsoft-edge/webview2/concepts/security). So they are written there as well, for this program.
const POLICIES = 'HKLM\\Software\\Policies\\Microsoft\\Edge\\WebView2\\';
export function listeningPages({ program = null, run = spawnSync } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-live-pages-')), name = program && path.win32.basename(program);
  let starts = 0;
  const policy = (what, does, ...more) => run('reg', [does, POLICIES + what, '/v', name, ...more, '/f'], { encoding: 'utf8' });
  function write(what, value) {
    const { status, stderr, error } = policy(what, 'add', '/t', 'REG_SZ', '/d', value);
    if (status !== 0) throw new Error(`${what} can't be written for ${name}: ${error?.message ?? stderr}`);
  }
  return {
    async open() {
      const port = await freePort(), listens = `--remote-debugging-port=${port}`, its = path.join(folder, String(++starts));
      if (name) { write('AdditionalBrowserArguments', listens); write('UserDataFolder', its); }
      return { env: { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: listens, WEBVIEW2_USER_DATA_FOLDER: its }, ask: asking(port) };
    },
    end() {
      if (name && starts) for (const what of ['AdditionalBrowserArguments', 'UserDataFolder']) policy(what, 'delete');
      fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}
