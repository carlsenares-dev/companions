// Checks in WebKit, the engine of the Mac app's windows, that the settings menu keeps its list, its
// page and its rows where they were scrolled to when it redraws. macOS with Xcode's tools only.
//   node tools/check-menu-scroll.mjs [--root <another checkout, whose menu is checked instead>]
import { execFileSync, execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

if (process.platform !== 'darwin') { console.log('skipped: WebKit is checked on macOS only'); process.exit(0); }
const here = resolve(fileURLToPath(import.meta.url), '../..'), at = process.argv.indexOf('--root');
const root = at > 0 ? resolve(process.argv[at + 1]) : here;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css' };
const server = createServer(async (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname));
  try {
    const body = await readFile(join(path.startsWith('/tools/webkit/') ? here : root, path));
    response.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const work = await mkdtemp(join(tmpdir(), 'menu-scroll-'));
let failed = true;
try {
  execFileSync('swiftc', [join(here, 'tools/webkit/page.swift'), '-o', join(work, 'page')], { stdio: ['ignore', 'ignore', 'inherit'] });
  const { stdout } = await promisify(execFile)(join(work, 'page'),
    [`http://127.0.0.1:${server.address().port}/tools/webkit/menu.html`, join(here, 'tools/webkit/menu-scroll.js')], { timeout: 45000 });
  const results = JSON.parse(stdout);
  for (const { what, before, after, ok } of results) console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${before} -> ${after}`);
  failed = !results.length || results.some(r => !r.ok);
} catch (error) { console.error(error.stderr || error.message); }
server.close();
await rm(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
