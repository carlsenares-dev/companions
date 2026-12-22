// Checks the live preview (maker/stage-link.js) in the engines people see it in: WebKit (the Mac app's
// windows; macOS with Xcode's tools) and Chrome (Windows; CHROME can name its path). An engine this computer
// doesn't have is skipped, and with none the check fails. Nothing shows on the screen. The parts are in
// tools/webkit/stage.js:
//   walk     the tour of three companions in three sizes: they get about and stay in the picture
//   change   a design that changes all the time, hats, backgrounds, moves that are asked for, other sizes
//   fail     designs that throw or are refused: named, and the one before comes back
//   stuck    a frame that stops answering is loaded again
//   rights   the app's functions, other addresses, messages from strangers
//   rest     covered, out of sight, and with less motion set in the system
//   close    opened and closed twenty times
//   node tools/check-stage.mjs [part ...] [--engine WebKit|Chrome]
// Two files of the frame are changed on the way to the browser: the check of the designs lets those through
// that throw (webkit/stage-check.js), and the app's functions are put in first (webkit/stage-app.js).
// The rest is as it ships.
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const root = resolve(fileURLToPath(import.meta.url), '../..'), LIMIT = 240000, run = promisify(execFile);
const PAGE = '/tools/webkit/stage.html', SCRIPT = '/tools/webkit/stage.js', PARTS = ['walk', 'change', 'fail', 'stuck', 'rights', 'rest', 'close'];
const { values, positionals } = parseArgs({ options: { engine: { type: 'string' } }, allowPositionals: true });
const unknown = positionals.filter(part => !PARTS.includes(part));
if (unknown.length) { console.error(`No part called ${unknown.join(', ')}: ${PARTS.join(', ')}.`); process.exit(2); }
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(path => path && existsSync(path));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

let handIn;
const fromChrome = new Promise(done => { handIn = done; });
async function file(path) {
  if (path === '/maker/stage-check.js') return readFile(join(root, 'tools/webkit/stage-check.js'));
  const body = await readFile(join(root, path === '/maker/stage-check.shipped.js' ? '/maker/stage-check.js' : path));
  if (path !== '/maker/stage.html') return body;
  const lock = '<script src="stage-lock.js">', page = body.toString();
  if (page.split(lock).length !== 2) throw new Error(`stage.html has no ${lock}`);
  return page.replace(lock, `<script src="/tools/webkit/stage-app.js"></script>${lock}`);
}
const server = createServer(async (request, response) => {
  if (request.method === 'POST') {
    let body = '';
    for await (const part of request.setEncoding('utf8')) body += part;
    response.writeHead(204).end();
    handIn(body);
    return;
  }
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replaceAll('\\', '/');
  try {
    const body = await file(path);
    // (Open to every origin: that the frame reaches none is its own policy's doing.)
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const page = `http://127.0.0.1:${server.address().port}${PAGE}?${new URLSearchParams(positionals.map(part => ['part', part]))}`;

const ENGINES = {
  WebKit: process.platform === 'darwin' && (async work => {
    await run('swiftc', [join(root, 'tools/webkit/page.swift'), '-o', join(work, 'page')]);
    return (await run(join(work, 'page'), [page, join(root, SCRIPT)], { timeout: LIMIT })).stdout;
  }),
  Chrome: CHROME && (async work => {
    const child = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), `--user-data-dir=${join(work, 'profile')}`,
      '--window-size=1040,840', `${page}&run=${SCRIPT}`], { stdio: 'ignore' });
    const closed = new Promise(done => { child.on('close', done); child.on('error', done); });
    let timer;
    try {
      return await Promise.race([fromChrome, new Promise((_, fail) => {
        child.on('error', fail);
        timer = setTimeout(() => fail(new Error('no result from the page in time')), LIMIT);
      })]);
    } finally { clearTimeout(timer); child.kill(); await closed; }
  }),
};
let ran = 0, bad = 0;
for (const [engine, look] of Object.entries(ENGINES)) {
  if (values.engine && values.engine !== engine) continue;
  console.log(engine);
  if (!look) { console.log('  skipped: not on this computer'); continue; }
  const work = await mkdtemp(join(tmpdir(), 'check-stage-'));
  ran++;
  try {
    const results = JSON.parse(await look(work));
    if (!results.length) throw new Error('no results');
    for (const { what, ok, ...seen } of results) { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok && !seen.ms ? '' : `: ${JSON.stringify(seen)}`}`); if (!ok) bad++; }
  } catch (error) { bad++; console.log(`  FAIL ${error.stderr || error.message}`); }
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
server.close(); server.closeAllConnections();
if (!ran) console.error('Neither WebKit nor Chrome was found.');
process.exitCode = ran && !bad ? 0 : 1;
