// What the web checks share (web/check.mjs, web/check-world.mjs, web/test/floor.mjs): a web server
// for the repository that sends a Content-Security-Policy with every response, a headless Chrome
// with a throwaway profile, and a minimal DevTools protocol client. Needs Node 22+ and Chrome, Edge or Chromium
// (which one: browser.mjs); no packages.
import http from 'node:http';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser } from './browser.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ---------- a web server for the repository ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css', '.map': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

// Serves the repository (or another folder, `root`) on a random local port with `csp` on every response.
// Aliases serve the same file at another URL.
// `rewrite(pathname, params, body)` may return a changed body (a page served with the bundle's tag, say).
export async function serve({ csp, aliases = {}, rewrite = null, root = ROOT }) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://local'), pathname = decodeURIComponent(url.pathname);
    if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    const file = path.join(root, path.normalize(Object.hasOwn(aliases, pathname) ? aliases[pathname] : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403, { 'Content-Security-Policy': csp }).end(); return; }
    let body;
    try { body = await fsp.readFile(file); } catch { res.writeHead(404, { 'Content-Security-Policy': csp }).end(); return; }
    if (rewrite) body = (await rewrite(pathname, url.searchParams, body)) ?? body;
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': csp, 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close() { server.closeAllConnections(); server.close(); },
  };
}

// A test page of web/test/world/ with the bundle's script tag in place of its test host: how a site
// adds the companions. `attributes` become the tag's data-* attributes.
export function withBundle(html, attributes = {}, src = '/web/dist/companions.min.js') {
  const data = Object.entries(attributes).map(([name, value]) => ` data-${name}="${value}"`).join('');
  const tag = `<script defer src="${src}"${data}></script>`;
  const out = String(html).replace(/<script type="module" src="host\.js"><\/script>/, '');
  if (out === String(html)) throw new Error('This page has no test host to replace.');
  return out.replace('</head>', tag + '\n</head>');
}

// ---------- the browser ----------
const PROFILE = `companions-web-${process.pid}-`;   // (whose browser it is: several checks can run on one computer)
const isThere = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
// A check that was killed leaves its profile behind, some 13 MB. Those are removed: whose process is gone, and that are
// older than an hour. `folder` is where to look (the tests' own).
export async function clearProfiles(folder = os.tmpdir()) {
  for (const name of await fsp.readdir(folder).catch(() => [])) {
    const pid = Number(/^companions-web-(\d+)-[^-]+$/.exec(name)?.[1]), where = path.join(folder, name);
    if (!pid || isThere(pid)) continue;
    const made = await fsp.stat(where).catch(() => null);
    if (made?.isDirectory() && Date.now() - made.mtimeMs > 3600000) await fsp.rm(where, { recursive: true, force: true }).catch(() => {});
  }
}
// Starts a headless browser with a fresh profile and connects to it. close() quits it and removes
// the profile. COMPANIONS_NO_SANDBOX=1 adds the no-sandbox flag (only for restricted test runners).
// `more`: further flags (tools/soak/scroll.mjs draws frames as fast as they come).
// They talk over a pipe and not a port: when this process ends, in whatever way, the pipe closes and the browser quits.
// (On a port it went on without anybody, at full speed, when a check was killed.)
// Without sound, like every test browser: what a page plays would come out of the speakers of whoever sits at this computer.
// (--mute-audio alone still opens the speakers, and plays silence; --disable-audio-output doesn't, and a page's sound clock runs on.)
export async function launchBrowser({ more = [] } = {}) {
  await clearProfiles();
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), PROFILE));
  const args = ['--headless=new', '--mute-audio', '--disable-audio-output', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', ...more, 'about:blank'];
  if (process.env.COMPANIONS_NO_SANDBOX) args.unshift('--no-sandbox');
  // (3 and 4: where the browser reads and writes the protocol)
  const browser = spawn(findBrowser(), args, { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  async function close() {
    // (One that is stuck doesn't answer the friendly end, and would go on for hours.)
    for (const signal of ['SIGTERM', 'SIGKILL']) {
      if (browser.exitCode !== null || browser.signalCode !== null) break;
      let timer;
      const exited = new Promise(resolve => { browser.once('exit', resolve); timer = setTimeout(resolve, 3000); });
      browser.kill(signal);
      await exited;
      clearTimeout(timer);
    }
    // Chrome's helpers (its crash reporter, the updater) inherit the pipes and can outlive it: let go
    // of them, or Node waits for them before it exits.
    for (const pipe of browser.stdio) pipe?.destroy();
    browser.unref();
    if (path.basename(profile).startsWith(PROFILE)) await fsp.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
  let timer, log = '';
  try {
    const cdp = connect(browser.stdio[3], browser.stdio[4]);
    browser.stderr.on('data', chunk => { if (log.length < 20000) log += chunk; });
    await Promise.race([cdp.send('Browser.getVersion'), new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("The browser didn't start")), 30000);
      browser.on('error', reject);
      browser.on('exit', code => reject(new Error(`The browser quit (${code})`)));
    })]);
    return { cdp, pid: browser.pid, close };
  } catch (e) {
    await close();
    throw new Error(`${e.message}\n${log}`);
  } finally { clearTimeout(timer); }
}

// A minimal DevTools protocol client over the browser's two pipes, each message ended by a zero:
// send(method, params, sessionId), on(listener) returns off().
function connect(to, from) {
  let nextId = 0, parts = [], closed = false;
  const pending = new Map(), listeners = new Set();
  function hear(text) {
    const msg = JSON.parse(text);
    if (msg.id !== undefined) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
    } else for (const fn of listeners) fn(msg);
  }
  from.setEncoding('utf8');
  from.on('data', chunk => {
    const [first, ...rest] = chunk.split('\0');
    parts.push(first);
    for (const next of rest) { const text = parts.join(''); parts = [next]; hear(text); }
  });
  function gone() {
    closed = true;
    for (const p of pending.values()) p.reject(new Error(`${p.method}: the browser connection closed`));
    pending.clear();
  }
  for (const pipe of [to, from]) { pipe.on('close', gone); pipe.on('error', gone); }
  return {
    send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      if (closed) { reject(new Error(`${method}: the browser connection closed`)); return; }
      const id = ++nextId;
      pending.set(id, { resolve, reject, method });
      to.write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    }),
    on: fn => { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

// A new page with its own session: send() talks to it, on(fn) hears its events as fn(method, params),
// and `logs` collects what it logs ({ level, text }: console calls by their type, uncaught exceptions
// as 'error', and the browser's own entries, CSP violations among them). Each page gets a window of
// its own: a tab behind another is hidden, and hidden pages get no animation frames.
export async function openTarget(cdp) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const offs = [], logs = [];
  const target = {
    targetId, logs,
    send: (method, params) => cdp.send(method, params, sessionId),
    on(fn) {
      const off = cdp.on(msg => { if (msg.sessionId === sessionId && msg.method) fn(msg.method, msg.params); });
      offs.push(off);
      return off;
    },
    async close() {
      for (const off of offs) off();
      await cdp.send('Target.closeTarget', { targetId });
    },
  };
  target.on((method, p) => {
    if (method === 'Runtime.consoleAPICalled') logs.push({ level: p.type, text: p.args.map(a => a.value ?? a.description ?? '').join(' ') });
    if (method === 'Runtime.exceptionThrown') logs.push({ level: 'error', text: p.exceptionDetails.exception?.description || p.exceptionDetails.text });
    if (method === 'Log.entryAdded') logs.push({ level: p.entry.level, text: `${p.entry.source}: ${p.entry.text}` });
  });
  for (const domain of ['Runtime', 'Log', 'Page']) await target.send(`${domain}.enable`);
  // The same on every computer: some ask for less motion (GitHub's Macs, Windows on a server), and there everybody would stand
  // still. A test that is about that asks for it itself, the same way.
  await target.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  return target;
}
