// Live preview or host-contract check, using Chrome's virtual time. No dependencies.
// node tools/livecheck.mjs [milliseconds=180000] [natural|exercise|contract] [ids]
// node tools/livecheck.mjs [milliseconds] contract [new|old]    with which settings menu (ui/menu-new.js, menu-old.js); the new one by itself
// `ids` (comma-separated) puts only those companions on screen, which is much quicker and lighter
// than everyone; the ones the exercise (check-preview.js) uses by name always come along.
// Every random number on the page comes from one seed, which it prints: SEED=<that> plays the same again.
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { findBrowser } from '../web/test/browser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = Number(process.argv[2] || 180000), mode = process.argv[3] || 'natural';
const everyone = JSON.parse(await fs.readFile(path.join(ROOT, 'companions/index.json'), 'utf8'));
const isContract = mode === 'contract', menu = (isContract && process.argv[4]) || 'new';
if (!['new', 'old'].includes(menu)) { console.error(`There is no menu called ${menu}: new or old.`); process.exit(1); }
const only = isContract ? undefined : process.argv[4]?.split(',').map(id => id.trim()).filter(Boolean);
let ids = everyone;
if (only) {
  const unknown = only.filter(id => !everyone.includes(id));
  if (unknown.length) { console.error(`Not in companions/index.json: ${unknown.join(', ')}`); process.exit(1); }
  // `all.duck` or `all['recycle-bin']` in the exercise script.
  const script = await fs.readFile(path.join(ROOT, 'tools/check-preview.js'), 'utf8');
  const exercised = [...script.matchAll(/\ball(?:\.([\w$]+)|\['([\w-]+)'\])/g)].map(m => m[1] || m[2]);
  ids = everyone.filter(id => only.includes(id) || exercised.includes(id));
}
const seed = /^\d{1,9}$/.test(process.env.SEED ?? '') ? Number(process.env.SEED) : Math.floor(Math.random() * 1e9);
// What goes wrong, with where in the code (Chrome's log keeps one line of each message) and for whom.
const inject = `<script>
{
  let a = ${seed};   // mulberry32
  Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const { error } = console;
  console.error = (...list) => error.call(console, ...list.map(v => (v instanceof Error ? String(v.stack || v).replaceAll(location.origin, '').replace(/\\s*\\n\\s*/g, ' | ') : v)));
  // Chrome's clock runs ahead whenever nothing is being fetched, also while it still reads the page's code, and
  // the whole time could be over before anybody is there. So one request stays open until the preview is up.
  fetch('/until-up').catch(() => {});
  Object.defineProperty(window, '__companion', { configurable: true, set(preview) {
    Object.defineProperty(window, '__companion', { value: preview, configurable: true, writable: true });
    preview.runtime.on('change', change => { if (change.type === 'failed') console.error('TAKEN OFF', change.id); });
    fetch('/up').catch(() => {});
  } });
}
addEventListener('error', e => console.error('PAGE ERROR', e.message, e.filename, e.lineno));
addEventListener('unhandledrejection', e => console.error('PAGE REJECTION', String(e.reason?.stack || e.reason)));
localStorage.setItem('onScreen', JSON.stringify(${JSON.stringify(ids)}));
[30000, 90000, 170000, 230000].forEach(t => setTimeout(() => console.log('HEARTBEAT', t), t));
// Who is on screen, for the count below (the runtime's members: not the menu's markup).
setInterval(() => { const ids = window.__companion?.runtime.getOptions().companions; if (ids) document.documentElement.dataset.onScreen = ids.length; }, 500);
</script>` + (mode === 'exercise' ? '<script type="module">import { exercisePreview } from "/tools/check-preview.js"; exercisePreview();</script>' : '');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png' };
let isUp;
const up = new Promise(done => { isUp = done; });
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://local');
    if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
    // (Never for longer than two minutes: a page that can't start has to end too.)
    if (url.pathname === '/until-up') { const free = () => { if (!res.headersSent) res.writeHead(204).end(); }; up.then(free); setTimeout(free, 120000).unref(); return; }
    if (url.pathname === '/up') { isUp(); res.writeHead(204).end(); return; }
    const file = path.resolve(ROOT, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname));
    if (!file.startsWith(ROOT + path.sep)) throw Error('outside root');
    let body = await fs.readFile(file);
    if (file === path.join(ROOT, 'preview/index.html')) body = Buffer.from(String(body).replace('<head>', '<head>' + inject));
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'companions-live-'));
const chrome = findBrowser();
const page = isContract ? `/tools/check-runtime.html?menu=${menu}` : '/preview/?timer';
// (English, whatever this computer's languages: the same page in every check.)
const args = ['--headless=new', '--mute-audio', '--disable-audio-output', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--lang=en-US',
  `--user-data-dir=${profile}`, '--enable-logging=stderr', '--v=0', '--window-size=1200,1600',
  `--virtual-time-budget=${budget}`, '--dump-dom', `http://127.0.0.1:${server.address().port}${page}`];
if (process.env.COMPANIONS_NO_SANDBOX) args.unshift('--no-sandbox');
const child = spawn(chrome, args);
let dom = '', errors = '';
child.stdout.on('data', d => { dom += d; });
child.stderr.on('data', d => { errors += d; });
// Real time, only to stop a hung browser: with every companion on screen a slow laptop needs minutes.
const timeout = setTimeout(() => { child.kill(); console.error('Browser check timed out'); }, 900000);
try {
  await new Promise((resolve, reject) => { child.on('close', resolve); child.on('error', reject); });
  const consoleLines = errors.split('\n').filter(l => /CONSOLE|Uncaught/i.test(l));
  const failures = consoleLines.filter(l => !/HEARTBEAT|EXERCISE|CONTRACT PASS/.test(l));
  const count = Number(dom.match(/data-on-screen="(\d+)"/)?.[1] ?? 0);
  const passed = isContract ? dom.includes('data-check="pass"') : count === ids.length;
  console.log(`${mode}: ${budget} ms; ${isContract ? `${passed ? 'contract passed' : 'contract failed'} with the ${menu} menu` : `${count}/${ids.length} on screen, seed ${seed}`}`);
  console.log(consoleLines.join('\n') || 'no page console output');
  console.log(failures.length ? `${failures.length} page errors` : 'no JavaScript console errors');
  if (!passed || failures.length) { process.exitCode = 1; if (isContract) console.log(dom.match(/<pre>[\s\S]*?<\/pre>/)?.[0] || dom.slice(-1000)); }
} finally {
  clearTimeout(timeout); child.kill(); server.close();
  if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('companions-live-')) {
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
}
