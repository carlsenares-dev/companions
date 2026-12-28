// The snow of the website's script on a real page, where that is about more than the snow itself (web-snow.test.mjs): the options beside it, and what
// is left once the companions are stopped. The script is built with two companions and runs in a browser out of sight.
//   node --test tools/web-snow-page.test.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchBrowser, openTarget, serve } from './test/harness.mjs';
import { buildWith } from '../tools/lib/build-with.mjs';

const HTML = `<!doctype html><meta charset="utf-8"><title>Snow and the page</title>
<style>body { margin: 0; padding-top: 420px; } #ledge { margin: auto; width: 1000px; height: 100px; background: #39434c; }</style>
<script defer src="/c.js" data-autostart="false" data-settings-button="false"></script>
<div id="ledge" data-companions-surface></div>`;
// Before each of them, in the page. soon(promise): what it says, or 'waits' when it says nothing for five seconds. covered(): how much of the ledge has something on it, 0 to 1 (the two take some 0.15).
const BEGINS = `const C = Companions, soon = one => Promise.race([one, new Promise(done => setTimeout(done, 5000, 'waits'))]);
  const both = async () => { while (!['frog', 'fox'].every(id => C.regions().some(one => one.id === id && one.free))) await new Promise(requestAnimationFrame); };
  const PLACE = { with: 'fox', size: 'tiny', place: { on: '#ledge', x: 500 } }, fight = () => C.ours.play('frog', { with: 'fox', what: 'fight' });
  const covered = () => { const canvas = document.querySelector('companions-overlay').shadowRoot.querySelector('canvas'), by = canvas.width / innerWidth, long = Math.round(1000 * by);
    const { data } = canvas.getContext('2d').getImageData(Math.round(100 * by), Math.round(417 * by), long, 1); let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 128; return n / long; };
  await C.start({ companions: ['frog', 'fox'], size: 4, activity: 'background', gatherings: 'never', spots: { frog: { on: '#ledge', at: 0.38 }, fox: { on: '#ledge', at: 0.63 } } });
  await both();`;

const ends = [], t = { after: f => { ends.push(async () => { try { await f(); } catch {} }); } };
const SCRIPT = `
    const notes = [];
    let left;
    const lost = new Promise(done => { left = done; });
    const was = where(); C.setOptions({ motion: 'still' }); const then = where();
    // (The fox begins on the floor, for the ledge is the frog's. Still can put it up there, also right where he is to stand, and in Still nobody steps aside.)
    await both();
    const { x, width } = C.regions().find(one => one.id === 'fox'), isClear = Math.abs(x + width / 2 - 600) > 150;
    C.pause();
    const pending = C.ours.build('frog', { ...PLACE, place: { on: '#ledge', x: isClear ? 500 : 800 }, heap: { lies: true }, tell(type) {
      notes.push(type);
      if (type === 'lost') left(true);
    } });
    await new Promise(done => setTimeout(done, 500));
    const paused = notes.slice();
    C.resume();
    const resumed = where(), stood = await pending, end = where();
    if (!stood) return { was, then, resumed, end, notes };
    C.setOptions({ size: 5 });
    return [paused, stood, await soon(lost), notes];`;
{
  const { parts } = buildWith(t, [], ['frog', 'fox']), root = path.dirname(parts);
  writeFileSync(path.join(root, 'index.html'), HTML);
  const server = await serve({ root, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  // A fresh page. held: the files of which nothing comes, as a pattern. Returns what the script says, and the page.
  async function runs(t, script, { held = null } = {}) {
    const page = await openTarget(browser.cdp);
    await page.send('Storage.clearDataForOrigin', { origin: server.base, storageTypes: 'all' });
    t.after(() => page.close());
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const paused = held && new Promise(done => {
      const off = page.on(method => { if (method === 'Fetch.requestPaused') { off(); done(); } });
    });
    if (held) await page.send('Fetch.enable', { patterns: [{ urlPattern: held }] });
    const loaded = new Promise(done => { const off = page.on(what => { if (what === 'Page.loadEventFired') { off(); done(); } }); });
    await page.send('Page.navigate', { url: `${server.base}/index.html` });
    await loaded;
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => { ${BEGINS} ${script} })()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return { page, paused, says: result.value };
  }

  const t0 = Date.now(); let bad = 0, n = 0;
  for (; n < 100 && Date.now() - t0 < 25 * 60000; n++) {
    const { says, page } = await runs(t, `const where = () => C.regions().map(r => [r.id, r.free, r.x ?? r.l, r.y ?? r.t, r.width ?? r.w, r.height ?? r.h].join(' '));` + SCRIPT);
    const good = JSON.stringify(says) === JSON.stringify([[], true, true, ['hill', 'stands', 'lost']]);
    if (n === 0) console.log('first', JSON.stringify(says));
    if (!good) { bad++; console.log(`FAIL  round ${n}`, JSON.stringify(says)); }
    await page.close().catch(() => {});
  }
  console.log(`${bad} of ${n} checks failed`);
  for (const end of ends.reverse()) await end();
  process.exit(bad ? 1 : 0);
}
