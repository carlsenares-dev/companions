// Makes the pictures in gallery/ from the code: a pose sheet per companion, the skins, the
// props, and every animation as a strip of frames. It opens preview/gallery.html in headless
// Chrome (or Edge or Chromium), which draws everything with the real engine on a fake clock, and
// saves the pictures that changed. Needs Node 22 or newer and a Chromium browser, nothing else.
//
//   node tools/gallery.mjs           update gallery/
//   node tools/gallery.mjs --check   only say whether gallery/ is up to date (exit code 1 if not)
//   node tools/gallery.mjs --only duck,snail --out <folder>
//                                    a preview of just those companions (listed in index.json or
//                                    not yet) in <folder>; gallery/ stays as it is
//
// Set CHROME to a browser's path if it isn't found on its own, GALLERY_TIMEOUT to the seconds
// everything may take (600), and COMPANIONS_NO_SANDBOX=1, only in a restricted test runner, to start
// the browser without its sandbox.

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'gallery');
const CHECK = process.argv.includes('--check');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only'), PREVIEW_OUT = arg('--out');
const TIMEOUT = (Number(process.env.GALLERY_TIMEOUT) || 600) * 1000;

// ---------- a small web server for the repository ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.css': 'text/css', '.md': 'text/markdown', '.svg': 'image/svg+xml' };

function serve() {
  const server = http.createServer(async (req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.join(ROOT, path.normalize(rel));
    if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
    try {
      const body = await fsp.readFile(file);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---------- the browser ----------
function findBrowser() {
  if (process.env.CHROME) return process.env.CHROME;
  const env = process.env, candidates = {
    win32: [
      `${env.PROGRAMFILES}\\Google\\Chrome\\Application\\chrome.exe`,
      `${env['PROGRAMFILES(X86)']}\\Google\\Chrome\\Application\\chrome.exe`,
      `${env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
      `${env['PROGRAMFILES(X86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
      `${env.PROGRAMFILES}\\Microsoft\\Edge\\Application\\msedge.exe`,
    ],
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ],
  }[process.platform] || (env.PATH || '').split(path.delimiter).flatMap(dir =>
    ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map(name => path.join(dir, name)));
  const found = candidates.find(p => p && fs.existsSync(p));
  if (!found) throw new Error('No Chrome, Edge or Chromium found. Set CHROME to its path.');
  return found;
}

// Starts the browser headless and returns it with the address of its DevTools connection.
async function launch(profile) {
  const browser = spawn(findBrowser(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const wsUrl = await new Promise((resolve, reject) => {
    let log = '';
    const timer = setTimeout(() => reject(new Error(`The browser didn't start:\n${log}`)), 30000);
    browser.stderr.on('data', chunk => {
      log += chunk;
      const m = log.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    browser.on('exit', code => { clearTimeout(timer); reject(new Error(`The browser quit (${code}):\n${log}`)); });
  });
  return { browser, wsUrl };
}

// A minimal Chrome DevTools Protocol client over the WebSocket built into Node.
async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('Could not connect to the browser')); });
  let nextId = 0;
  const pending = new Map(), listeners = new Set();
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.id !== undefined) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`)); else p.resolve(msg.result);
    } else for (const fn of listeners) fn(msg);
  };
  return {
    send: (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject, method });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    }),
    on: fn => listeners.add(fn),
    close: () => ws.close(),
  };
}

// Opens the gallery page and returns the pictures it drew.
const started = Date.now();
async function takePictures(cdp, pageUrl) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  let failPage;
  const pageFailed = new Promise((_, reject) => { failPage = reject; });
  pageFailed.catch(() => {});
  cdp.on(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      failPage(new Error(`The gallery page failed: ${d.exception?.description || d.text}`));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'log') {
      const text = msg.params.args.map(a => a.value ?? '').join(' ');
      // GALLERY_PROGRESS=1 lists each picture as it's drawn, with the seconds since the start.
      if (text.startsWith('gallery: ') && process.env.GALLERY_PROGRESS) process.stderr.write(`${((Date.now() - started) / 1000).toFixed(1)}s  ${text.slice(9)}\n`);
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      failPage(new Error(`The gallery page reported: ${msg.params.args.map(a => a.value ?? a.description).join(' ')}`));
    }
  });
  let loaded;
  const load = new Promise(resolve => { loaded = resolve; });
  cdp.on(msg => { if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') loaded(); });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pageUrl });
  await Promise.race([load, pageFailed]);
  const run = send('Runtime.evaluate', { expression: 'window.galleryReady.then(g => g.export())', awaitPromise: true, returnByValue: true });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error(`The gallery took longer than ${TIMEOUT / 1000} s`)), TIMEOUT).unref());
  const result = await Promise.race([run, pageFailed, timeout]);
  if (result.exceptionDetails) {
    const d = result.exceptionDetails;
    throw new Error(`The gallery page failed: ${d.exception?.description || d.text}`);
  }
  const sheets = result.result.value;
  // The pictures that changed, one message each.
  for (const [i, s] of sheets.entries()) {
    if (s.status === 'same') continue;
    const r = await send('Runtime.evaluate', { expression: `window.galleryReady.then(g => g.png(${i}))`, awaitPromise: true, returnByValue: true });
    s.png = r.result.value;
  }
  return sheets;
}

// ---------- the index ----------
function readme(sheets) {
  const lines = [
    '# Gallery',
    '',
    'Pictures of every companion, skin, prop and animation, made from the code by `node tools/gallery.mjs`.',
    'Don\'t edit them by hand: change the code and run the tool again. Animations are strips of frames,',
    'left to right, with the time of each frame in its corner.',
    'Mac and Windows draw soft edges and blended fills a hair differently; the gallery counts that small rendering noise as the same picture.',
  ];
  let group = null;
  for (const s of sheets) {
    if (s.group !== group) { group = s.group; lines.push('', `## ${group}`); }
    lines.push('', `### ${s.title}`, '', s.about, '', `![${s.title}](${s.file})`);
  }
  return lines.join('\n') + '\n';
}

function pngsIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => f.endsWith('.png'));
}

// ---------- main ----------
async function main() {
  const server = await serve();
  const profile = await fsp.mkdtemp(path.join(os.tmpdir(), 'companions-gallery-'));
  let browser, cdp;
  try {
    const started = Date.now();
    const launched = await launch(profile);
    browser = launched.browser;
    cdp = await connect(launched.wsUrl);
    const page = `http://127.0.0.1:${server.address().port}/preview/gallery.html`;
    if (ONLY) {
      if (!PREVIEW_OUT) throw new Error('--only needs --out <folder> for the pictures');
      const sheets = await takePictures(cdp, `${page}?only=${encodeURIComponent(ONLY)}`);
      for (const s of sheets) {
        const file = path.resolve(PREVIEW_OUT, s.file);
        await fsp.mkdir(path.dirname(file), { recursive: true });
        await fsp.writeFile(file, Buffer.from(s.png, 'base64'));
        console.log(file);
      }
      return;
    }
    const sheets = await takePictures(cdp, page);
    const keep = new Set(sheets.map(s => s.file));
    const stale = pngsIn(OUT).filter(f => !keep.has(f));
    const changed = sheets.filter(s => s.status !== 'same');
    const index = readme(sheets), indexPath = path.join(OUT, 'README.md');
    const indexChanged = !fs.existsSync(indexPath) || fs.readFileSync(indexPath, 'utf8') !== index;

    for (const s of changed) console.log(`${s.status === 'new' ? 'new    ' : 'changed'}  gallery/${s.file}`);
    for (const f of stale) console.log(`removed  gallery/${f}`);
    if (indexChanged) console.log('changed  gallery/README.md');
    const upToDate = !changed.length && !stale.length && !indexChanged;
    const seconds = ((Date.now() - started) / 1000).toFixed(1);

    if (CHECK) {
      const noise = sheets.filter(s => s.renderingNoise).length;
      if (noise) console.log(`${noise} pictures differ only by rendering noise.`);
      console.log(upToDate ? `gallery/ is up to date (${sheets.length} pictures, ${seconds} s).`
        : 'gallery/ is out of date: run node tools/gallery.mjs');
      process.exitCode = upToDate ? 0 : 1;
      return;
    }
    for (const s of changed) {
      const file = path.join(OUT, s.file);
      await fsp.mkdir(path.dirname(file), { recursive: true });
      await fsp.writeFile(file, Buffer.from(s.png, 'base64'));
    }
    for (const f of stale) await fsp.rm(path.join(OUT, f));
    if (indexChanged) { await fsp.mkdir(OUT, { recursive: true }); await fsp.writeFile(indexPath, index); }
    console.log(upToDate ? `Nothing changed (${sheets.length} pictures, ${seconds} s).`
      : `Done: ${sheets.length} pictures, ${changed.length} new or changed, ${stale.length} removed (${seconds} s).`);
  } finally {
    cdp?.close();
    browser?.kill();
    server.close();
    // The browser may hold its profile for a moment after it quits.
    await new Promise(r => setTimeout(r, 300));
    await fsp.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}

main().catch(err => { console.error(err.message); process.exitCode = 2; });
