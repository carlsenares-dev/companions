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
// everything may take (1200), and COMPANIONS_NO_SANDBOX=1, only in a restricted test runner, to start
// the browser without its sandbox.

import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../web/test/harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'gallery');
const CHECK = process.argv.includes('--check');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only'), PREVIEW_OUT = arg('--out');
const TIMEOUT = (Number(process.env.GALLERY_TIMEOUT) || 1200) * 1000, STILL = 180000;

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

// ---------- the pictures ----------
// Opens the gallery page and returns the pictures it drew.
const started = Date.now();
async function takePictures(cdp, pageUrl) {
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  let failPage;
  const pageFailed = new Promise((_, reject) => { failPage = reject; });
  pageFailed.catch(() => {});
  // A page that crashed or stands still never answers: that is said soon, with the last thing it did.
  let last = 'none', heardAt = Date.now();
  const watch = setInterval(() => { if (Date.now() - heardAt > STILL) failPage(new Error(`The gallery page has stood still for ${STILL / 1000} s (the last picture: ${last})`)); }, 1000);
  watch.unref();
  cdp.on(msg => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Inspector.targetCrashed') failPage(new Error(`The gallery page crashed, most likely for want of memory (the last picture: ${last})`));
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      failPage(new Error(`The gallery page failed: ${d.exception?.description || d.text}`));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'log') {
      const text = msg.params.args.map(a => a.value ?? '').join(' ');
      if (text.startsWith('@pest ')) console.log(text);
      // GALLERY_PROGRESS=1 lists each picture as it's drawn, with the seconds since the start.
      if (text.startsWith('gallery: ')) {
        last = text.slice(9); heardAt = Date.now();
        if (process.env.GALLERY_PROGRESS) process.stderr.write(`${((heardAt - started) / 1000).toFixed(1)}s  ${last}\n`);
      }
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      failPage(new Error(`The gallery page reported: ${msg.params.args.map(a => a.value ?? a.description).join(' ')}`));
    }
  });
  let loaded;
  const load = new Promise(resolve => { loaded = resolve; });
  cdp.on(msg => { if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') loaded(); });
  await send('Runtime.enable');
  await send('Inspector.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1200, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: pageUrl });
  await Promise.race([load, pageFailed]);
  const run = send('Runtime.evaluate', { expression: 'window.galleryReady.then(g => g.list())', awaitPromise: true, returnByValue: true });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error(`The gallery took longer than ${TIMEOUT / 1000} s`)), TIMEOUT).unref());
  const result = await Promise.race([run, pageFailed, timeout]);
  clearInterval(watch);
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
  let browser;
  try {
    const started = Date.now();
    browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
    const { cdp } = browser;
    const page = `http://127.0.0.1:${server.address().port}/preview/gallery.html?save`;
    if (ONLY) {
      if (!PREVIEW_OUT) throw new Error('--only needs --out <folder> for the pictures');
      const query = new URLSearchParams({ only: ONLY });
      if (arg('--attack')) {
        const { selected, targets } = await import('./fights/targets.mjs');
        query.set('attacks', JSON.stringify(selected(arg('--attack')).map(name => [name, ...targets[name]])));
      }
      const sheets = await takePictures(cdp, `${page}&${query}`);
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
    await browser?.close();
    server.close();
  }
}

main().catch(err => { console.error(err.message); process.exitCode = 2; });
