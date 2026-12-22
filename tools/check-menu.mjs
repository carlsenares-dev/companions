// Checks the settings menu in the engines people see it in: WebKit (the Mac app's windows; macOS
// with Xcode's tools) and Chrome (Windows, most websites; CHROME can name its path). An engine this
// computer doesn't have is skipped, and with none the check fails. Each script in tools/webkit runs
// inside the menu, on a page of its own (menu.html) or on the preview:
//   scroll   menu-scroll.js: the list, the page and its rows stay where they were scrolled to
//   nav      menu-nav.js: finding, choosing and undoing things in the menu
//   steps    menu-steps.js: what those two do in the menu (steps.js) fails when it had no effect
//   made     menu-made.js, on the preview: a player skin's file becomes a companion, which is changed, deleted and
//            brought back
//   node tools/check-menu.mjs [scroll] [nav] [steps] [made] [--engine webkit|chrome]
//     [--root <another checkout, whose menu is checked instead>]
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';

const run = promisify(execFile), LIMIT = { timeout: 180000 };
const here = resolve(fileURLToPath(import.meta.url), '../..');
const { values, positionals } = parseArgs({ options: { root: { type: 'string' }, engine: { type: 'string' } }, allowPositionals: true });
const root = values.root ? resolve(values.root) : here;
// `checks`: how many each one makes. Fewer mean that a loop found nothing to look at or a part ended
// early, which wouldn't fail by itself. `page`: where it runs, menu.html unless it says.
const PAGE = '/tools/webkit/menu.html', PREVIEW = '/preview/index.html', SCRIPTS = {
  scroll: { file: '/tools/webkit/menu-scroll.js', checks: 27 },
  nav: { file: '/tools/webkit/menu-nav.js', checks: 80 },
  steps: { file: '/tools/webkit/menu-steps.js', checks: 13 },
  made: { file: '/tools/webkit/menu-made.js', checks: 61, page: PREVIEW },
};
const chosen = positionals.length ? positionals : Object.keys(SCRIPTS);
const unknown = chosen.filter(name => !Object.hasOwn(SCRIPTS, name));
if (unknown.length) { console.error(`No check called ${unknown.join(', ')}: ${Object.keys(SCRIPTS).join(', ')}.`); process.exit(2); }
const CHROME = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome'].find(path => path && existsSync(path));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };

// The repo's files, and what a script found: its page in Chrome posts that to the script's address.
const fromChrome = new Map();   // a script's address -> its waiting check
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replaceAll('\\', '/');
  if (request.method === 'POST') {
    let body = '';
    for await (const part of request.setEncoding('utf8')) body += part;
    response.writeHead(204).end();
    fromChrome.get(path)?.(body);
    return;
  }
  try {
    let body = await readFile(join(path.startsWith('/tools/webkit/') ? here : root, path));
    // (The preview is as it is, only with the script's way in.)
    if (path === PREVIEW) body += '<script type="module" src="/tools/webkit/preview.js"></script>';
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;

const work = await mkdtemp(join(tmpdir(), 'check-menu-'));
let viewer = null;   // the WebKit view, built once for all scripts
const ENGINES = {
  WebKit: process.platform === 'darwin' && (async (script, page) => {
    viewer ??= run('swiftc', [join(here, 'tools/webkit/page.swift'), '-o', join(work, 'page')], LIMIT);
    await viewer;
    return (await run(join(work, 'page'), [page, join(here, script)], LIMIT)).stdout;
  }),
  // In real time: with Chrome's virtual clock (livecheck.mjs) the page ends before its frames do.
  Chrome: CHROME && (async (script, page) => {
    const result = new Promise(done => fromChrome.set(script, done));
    const child = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--lang=en-US',
      ...(process.env.COMPANIONS_NO_SANDBOX ? ['--no-sandbox'] : []), `--user-data-dir=${await mkdtemp(join(work, 'profile-'))}`, '--window-size=1040,840',
      `${page}?run=${script}`], { stdio: 'ignore' });
    const closed = new Promise(done => child.on('close', done));
    let timer;
    try {
      return await Promise.race([result,
        new Promise((_, fail) => { child.on('error', fail); timer = setTimeout(() => fail(new Error('no result from the page in time')), LIMIT.timeout); })]);
    } finally { clearTimeout(timer); child.kill(); await closed; }
  }),
};
const engines = Object.keys(ENGINES).filter(engine => !values.engine || engine.toLowerCase() === values.engine.toLowerCase());
if (!engines.length) { console.error(`No engine called ${values.engine}: ${Object.keys(ENGINES).join(', ')}.`); process.exit(2); }
async function check(engine, name) {
  if (!ENGINES[engine]) return { title: engine, lines: ['skipped: not on this computer'] };
  const title = `${engine}: ${name}`;
  try {
    const { file, checks, page = PAGE } = SCRIPTS[name], results = JSON.parse(await ENGINES[engine](file, origin + page));
    if (results.length !== checks) results.push({ what: 'all of its checks ran', saw: `${results.length} of ${checks} (check-menu.mjs has the number)`, ok: false });
    return { title, ran: true, ok: results.every(r => r.ok), lines: results.map(({ what, saw, ok }) => `${ok ? 'ok  ' : 'FAIL'} ${what}: ${saw}`) };
  } catch (error) {
    return { title, ran: true, ok: false, lines: [`FAIL ${error.stderr || error.message}`] };
  }
}
const checks = await Promise.all(engines.flatMap(engine => (ENGINES[engine] ? chosen : chosen.slice(0, 1)).map(name => check(engine, name))));
server.close();
await rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
for (const { title, lines } of checks) console.log(`${title}\n  ${lines.join('\n  ')}`);
const ran = checks.filter(c => c.ran);
if (!ran.length) console.error('Neither WebKit nor Chrome was found.');
process.exit(ran.length && ran.every(c => c.ok) ? 0 : 1);
