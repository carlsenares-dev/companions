// What the page world costs per frame on pages that redraw much, in a headless Chrome: milliseconds for the page's
// changes as they are told (callback), for a look at the page (snapshot) and for discoveries, each per frame, the worst
// single ones, and what one discovery takes by itself (oneScan, the middle one). Nothing is checked: the numbers are for a
// person to read, before and after a change.
//
//   node web/test/redraw-cost.mjs [seconds] [another tree's folder ...]      (3 seconds for each page; this tree first)
//
// The pages: 2,000 elements where nothing changes, where one text changes every frame ("text"), where a list of 200 is
// drawn anew every 100 ms ("list"), both, 200 texts every frame ("grid"), and the list with a new entry at its start and
// one less at its end ("one more"). And two with a long list that is drawn anew every 100 ms: 5,000 rows, whose lines
// are kept ("long"), and 10,000 rows ("rows"), which is too much for a look.
import path from 'node:path';
import { ROOT, serve, launchBrowser, openTarget, sleep } from './harness.mjs';

const [seconds = 3, ...others] = process.argv.slice(2);
const list = n => `<ul id=list>${Array.from({ length: n }, (_, i) => `<li><a href="#">Entry ${i}</a> with <b>some</b> words</li>`).join('')}</ul>`;
const page = rows => `<!doctype html><meta charset=utf-8><title>cost</title><link rel=stylesheet href=fixtures.css><body><main class=column><h1 id=clock>0</h1><p id=tick>0 seconds and some</p>${list(rows)}${Array.from({ length: 465 }, (_, i) => `<div><p>Paragraph ${i} <i>with</i> words</p></div>`).join('')}</main></body>`;

// Runs in the page.
async function measure(mode, ms) {
  const spent = { callback: [], snapshot: [], scan: [], timer: 0 }, set = window.setTimeout.bind(window);
  const { createPageWorld } = await import('/web/page-world.js');
  window.setTimeout = (fn, wait) => set(() => { const t0 = performance.now(); fn(); spent.timer += performance.now() - t0; spent.scan.push(world.stats().ms); }, wait);
  const world = createPageWorld({});
  world.subscribe(() => {}); world.snapshot();
  const list = document.querySelector('#list'), tick = document.querySelector('#tick'), frame = () => new Promise(requestAnimationFrame);
  for (let i = 0; i < 40; i++) { await frame(); world.snapshot(); }
  const scans = world.stats().scans;
  spent.timer = 0; spent.scan.length = 0;
  let n = 0, last = 0, redraws = 0;
  const start = performance.now();
  while (performance.now() - start < ms) {
    const now = await frame();
    n++;
    if (mode === 'text' || mode === 'both') tick.textContent = `${n} frames and some`;
    if (mode === 'grid') for (const li of list.children) li.lastChild.data = ` words ${n % 10}`;
    if (['list', 'both', 'one more', 'long', 'rows'].includes(mode) && now - last >= 100) {
      last = now; redraws++;
      if (mode === 'one more') list.innerHTML = `<li>New ${n}</li>${[...list.children].slice(redraws > 1 ? 1 : 0, -1).map(x => x.outerHTML).join('')}<li>Last ${n}</li>`;
      else list.innerHTML = String(list.innerHTML);
    }
    document.body.offsetHeight;
    const t0 = performance.now(); await null; const t1 = performance.now(); world.snapshot(); const t2 = performance.now();
    spent.callback.push(t1 - t0); spent.snapshot.push(t2 - t1);
  }
  const sum = a => a.reduce((p, q) => p + q, 0);
  return { mode, elements: document.querySelectorAll('*').length, frames: n, scans: world.stats().scans - scans, callback: sum(spent.callback) / n, snapshot: sum(spent.snapshot) / n,
    discovery: spent.timer / n, oneScan: spent.scan.sort((a, b) => a - b)[spent.scan.length >> 1] ?? 0, all: (sum(spent.callback) + sum(spent.snapshot) + spent.timer) / n, worstCallback: Math.max(...spent.callback), worstSnapshot: Math.max(...spent.snapshot) };
}

const browser = await launchBrowser();
try {
  for (const root of [ROOT, ...others.map(dir => path.resolve(dir))]) {
    const server = await serve({ root, csp: "default-src 'self'", rewrite: (pathname, params) => (pathname.endsWith('/article.html') ? page(Number(params.get('rows')) || 200) : null) });
    console.log(root === ROOT ? 'this tree' : root);
    for (const [mode, rows] of [['nothing'], ['text'], ['list'], ['both'], ['grid'], ['one more'], ['long', 5000], ['rows', 10000]]) {
      const t = await openTarget(browser.cdp);
      await t.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
      await t.send('Page.navigate', { url: `${server.base}/web/test/world/article.html${rows ? `?rows=${rows}` : ''}` });
      await sleep(rows ? 1500 : 500);
      const r = await t.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(${measure})(${JSON.stringify(mode)}, ${Number(seconds) * 1000})` });
      console.log(r.exceptionDetails ? r.exceptionDetails.exception?.description : `  ${JSON.stringify(r.result.value, (k, v) => (typeof v === 'number' ? +v.toFixed(3) : v))}`);
      await t.close();
    }
    server.close();
  }
} finally { await browser.close(); }
