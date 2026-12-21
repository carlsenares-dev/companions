// Checks in WebKit (the engine of the Mac app's windows) and in Chrome that companions can come, change
// and go while the runtime runs, and that one that fails takes nobody along. The thorough checks are
// Node's (made-designs.test.mjs, runtime-guard.test.mjs); this one is the real canvas and clock.
//   node tools/check-made-designs.mjs
// WebKit needs macOS with Xcode's tools, Chrome is found in its usual places or in CHROME. An engine
// that isn't on this computer is skipped. Nothing shows on the screen.
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const root = resolve(fileURLToPath(import.meta.url), '../..'), LIMIT = 120000, run = promisify(execFile);
const PAGE = '/tools/webkit/made-designs.html', SCRIPT = '/tools/webkit/made-designs.js';
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(path => path && existsSync(path));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
let handIn;
const fromChrome = new Promise(done => { handIn = done; });
const server = createServer(async (request, response) => {
  if (request.method === 'POST') {
    let body = '';
    for await (const part of request.setEncoding('utf8')) body += part;
    response.writeHead(204).end();
    handIn(body);
    return;
  }
  let body = null;
  try { body = await readFile(join(root, normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)))); } catch { /* not there */ }
  if (body) response.writeHead(200, { 'Content-Type': TYPES[extname(request.url.split('?')[0])] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  else response.writeHead(404).end();
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const page = `http://127.0.0.1:${server.address().port}${PAGE}`;

const ENGINES = {
  WebKit: process.platform === 'darwin' && (async work => {
    await run('swiftc', [join(root, 'tools/webkit/page.swift'), '-o', join(work, 'page')]);
    return (await run(join(work, 'page'), [page, join(root, SCRIPT)], { timeout: LIMIT })).stdout;
  }),
  Chrome: CHROME && (async work => {
    const child = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), `--user-data-dir=${join(work, 'profile')}`,
      '--window-size=1040,840', `${page}?run=${SCRIPT}`], { stdio: 'ignore' });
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
  console.log(engine);
  if (!look) { console.log('  skipped: not on this computer'); continue; }
  const work = await mkdtemp(join(tmpdir(), 'made-designs-'));
  ran++;
  try {
    const results = JSON.parse(await look(work));
    if (!results.length) throw new Error('no results');
    for (const { what, ok, ...seen } of results) { console.log(ok ? `  ok   ${what}` : `  FAIL ${what}: ${JSON.stringify(seen)}`); if (!ok) bad++; }
  } catch (error) { bad++; console.log(`  FAIL ${error.stderr || error.message}`); }
  await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
server.close();
if (!ran) console.error('Neither WebKit nor Chrome was found.');
process.exitCode = ran && !bad ? 0 : 1;
