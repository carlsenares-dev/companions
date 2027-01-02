// Runs a check of a page in the engines people see it in: WebKit (the Mac app's windows; macOS with Xcode's tools) and Chrome
// (Windows; CHROME can name its path). An engine this computer doesn't have is skipped, and with none the check fails. Nothing
// shows on the screen. (tools/check-stage.mjs, tools/check-scene.mjs)
//
//   await checkInEngines({ name, page, script, parts, more, asks, limit, file, shown })
//     name     what its folders are called while it runs
//     page     the address of a page in this repo that gets everything ready and sets window.ready; in Chrome it runs the script itself
//     script   what runs in it, and returns a JSON list of { what, ok, ...what was seen }
//     parts    the names somebody can give, to have only those: the page finds them in its address (?part=walk&part=change)
//     more     those that run only when they are named
//     asks     further words somebody can give, as --who bit,fox: the page finds them in its address, too (?who=bit,fox)
//     limit    ms for each engine
//     file     (path, read) → what is sent for a file, or undefined for the file as it is. read(path): that one's text
//     shown    (results) → the text to print for them, for a script that looks and doesn't check; else a line for each
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { browserHere, startBrowser } from '../../web/test/browser.mjs';
import { saysMemory } from './webkit-page.mjs';

const root = resolve(fileURLToPath(import.meta.url), '../../..'), run = promisify(execFile);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

export async function checkInEngines({ name, page, script, parts, more = [], asks = [], limit = 240000, file = () => undefined, shown }) {
  const options = Object.fromEntries(['engine', ...asks].map(word => [word, { type: 'string' }]));
  const { values, positionals } = parseArgs({ options, allowPositionals: true }), all = [...parts, ...more];
  const unknown = positionals.filter(part => !all.includes(part));
  if (unknown.length) { console.error(`No part called ${unknown.join(', ')}: ${all.join(', ')}.`); process.exit(2); }
  const CHROME = browserHere(), read = path => readFile(join(root, path), 'utf8');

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
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replaceAll('\\', '/');
    try {
      const body = await file(path, read) ?? await readFile(join(root, path));
      // (Open to every origin: that a frame reaches none is its own policy's doing.)
      response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const asked = [...(positionals.length ? positionals : parts).map(part => ['part', part]), ...asks.filter(word => values[word]).map(word => [word, values[word]])];
  const address = `http://127.0.0.1:${server.address().port}${page}?${new URLSearchParams(asked)}`;

  const ENGINES = {
    WebKit: process.platform === 'darwin' && (async work => {
      await run('swiftc', [join(root, 'tools/webkit/page.swift'), '-o', join(work, 'page')]);
      return saysMemory(await run(join(work, 'page'), [address, join(root, script)], { timeout: limit, maxBuffer: 1 << 26 }));
    }),
    Chrome: CHROME && (async work => {
      const child = startBrowser([`--user-data-dir=${join(work, 'profile')}`,
        '--window-size=1040,840', `${address}&run=${script}`], { stdio: 'ignore' });
      const closed = new Promise(done => { child.on('close', done); child.on('error', done); });
      let timer;
      try {
        return await Promise.race([fromChrome, new Promise((_, fail) => {
          child.on('error', fail);
          timer = setTimeout(() => fail(new Error('no result from the page in time')), limit);
        })]);
      } finally { clearTimeout(timer); child.kill(); await closed; }
    }),
  };
  let ran = 0, bad = 0;
  for (const [engine, look] of Object.entries(ENGINES)) {
    if (values.engine && values.engine !== engine) continue;
    console.log(engine);
    if (!look) { console.log('  skipped: not on this computer'); continue; }
    const work = await mkdtemp(join(tmpdir(), `${name}-`));
    ran++;
    try {
      const results = JSON.parse(await look(work));
      if (!results.length) throw new Error('no results');
      if (shown) console.log(shown(results));
      else for (const { what, ok, ...seen } of results) { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${what}${ok && !seen.ms ? '' : `: ${JSON.stringify(seen)}`}`); if (!ok) bad++; }
    } catch (error) { bad++; console.log(`  FAIL ${error.stderr || error.message}`); }
    await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
  server.close(); server.closeAllConnections();
  if (!ran) console.error('Neither WebKit nor Chrome was found.');
  process.exitCode = ran && !bad ? 0 : 1;
}
