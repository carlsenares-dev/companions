// One of the made-up pages in a real browser, for what looks at it there (live.mjs, costs.mjs). Only for a Mac nobody
// works on: they open in front of everything.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser } from '../../../web/test/browser.mjs';
import { sleep } from '../../../web/test/harness.mjs';

export const PAGES = fileURLToPath(new URL('./pages/', import.meta.url));
// The page asks a few times a second which of its looks it has.
const FOLLOW = `<script>setInterval(async () => { const now = await (await fetch('/now')).text(); if (document.body.className !== now) document.body.className = now; }, 150);</script>`;

// `file` of the made-up pages, which takes on the look `look.now` whenever that changes.
export async function served(file, look) {
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/now') return res.end(look.now);
    const pictures = req.url === '/pictures.js';
    res.setHeader('Content-Type', `text/${pictures ? 'javascript' : 'html'}; charset=utf-8`);
    res.end(fs.readFileSync(path.join(PAGES, pictures ? 'pictures.js' : file), 'utf8') + (pictures ? '' : FOLLOW));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/`, close() { server.closeAllConnections(); server.close(); } };
}

export const BROWSERS = {
  async chrome(url) {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-lines-live-'));
    const child = spawn(findBrowser(), ['--mute-audio', '--disable-audio-output', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, '--window-position=40,60', '--window-size=1200,760', url], { stdio: 'ignore' });
    await sleep(6000);
    return { pid: child.pid, async close() { child.kill(); await sleep(1500); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } };
  },
  async safari(url) {
    execFileSync('open', ['-a', 'Safari', url]);
    await sleep(8000);
    const pid = Number(execFileSync('pgrep', ['-x', 'Safari'], { encoding: 'utf8' }).trim().split('\n')[0]);
    return { pid, async close() { process.kill(pid); await sleep(1500); } };
  },
};
