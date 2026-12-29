// Pictures of the page of the fights, from its one file, as text in the output.
//   node tools/page-look.mjs wide|phone
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';

const phone = process.argv[2] === 'phone', only = process.argv[3]?.split(','), file = join(mkdtempSync(join(tmpdir(), 'page-')), 'fights.html');
// (HERE=1: the page as it is in the folder, not built into one file. PICTURES=<folder>: they go there.)
const { HERE, PICTURES } = process.env, server = HERE && await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:" });
const made = HERE ? {} : spawnSync(process.execPath, ['tools/fights/page.mjs', '--out', file], { stdio: 'inherit' });
if (made.status) process.exit(made.status);
const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp);
  const size = phone ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1440, height: 800, deviceScaleFactor: 1.5, mobile: false };
  await page.send('Emulation.setDeviceMetricsOverride', size);
  const call = async expression => {
    const r = await page.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const errors = () => page.logs.filter(l => l.level === 'error' || l.level === 'warning').map(l => l.text).join('\n');
  const until = async (what, most = 60000) => { for (let t = 0; !(await call(`return !!(${what});`)); t += 50) { if (t > most) throw new Error(`Never: ${what}\n${errors()}`); await sleep(50); } };
  async function shot(name) {
    const { data } = await page.send('Page.captureScreenshot', { format: 'jpeg', quality: 82, captureBeyondViewport: false });
    if (PICTURES) { writeFileSync(join(PICTURES, `${name}.jpg`), Buffer.from(data, 'base64')); return; }
    console.log(`@@ ${name}.jpg`);
    for (let i = 0; i < data.length; i += 4000) console.log(data.slice(i, i + 4000));
    console.log('@@');
  }
  const press = async (words, within = 'body') => { await call(`const b = [...document.querySelectorAll(${JSON.stringify(`${within} button`)})].find(b => b.textContent.trim() === ${JSON.stringify(words)}); if (!b) throw new Error('No button ' + ${JSON.stringify(words)}); b.click();`); await sleep(500); };
  const started = Date.now();
  await page.send('Page.navigate', { url: server ? `${server.base}/preview/fights.html` : pathToFileURL(file).href });
  await until('window.fights');
  console.log(`there after ${Date.now() - started} ms`);
  await sleep(1200);
  const at = process.argv[2], steps = {
    async first() { await shot(`${at}-first`); },
    // (The big attack of the first one, some time into it.)
    async big() {
      await press('Big attack'); await press('Start');
      await until('fights.desk.duel?.ultra'); await sleep(1500);
      await shot(`${at}-big`);
      console.log('address', await call('return location.href.split("#")[1];'));
    },
    async people() { await call("document.getElementById('right').click();"); await sleep(1500); await shot(`${at}-people`); await call("document.getElementById('close').click();"); },
    async skins() {
      await call("location.hash = 'left=skin-gardener&right=skin-keeper&do=weapon&by=left&which=mace&on=floor&seed=5';"); await sleep(1500);
      await shot(`${at}-weapon`);
      await press('Start'); await until("[...fights.desk.duel?.f.values() ?? []].some(f => f.attack?.id === 'mace')"); await sleep(500); await press('Pause');
      await shot(`${at}-mace`);
      await press('Pause');
    },
    async giant() { await call("location.hash = 'left=skin-gardener&right=skin-keeper&do=big&by=left&on=floor&seed=5';"); await sleep(800); await press('Start'); await until('fights.desk.duel?.ultra'); await sleep(5000); await shot(`${at}-giant`); },
    async friend() { await call("location.hash = 'left=zeus&right=cat&third=neko&do=friend&winner=right&on=floor&seed=3';"); await sleep(1500); await shot(`${at}-friend`); await press('Start'); await until('fights.desk.duel?.help?.hit'); await shot(`${at}-helps`); },
    async together() { await call("location.hash = 'left=bit&right=zeus&third=byte&do=together&which=bit%2Bbyte&on=floor&seed=3';"); await sleep(1500); await shot(`${at}-together`); await press('Start'); await until('fights.desk.duel?.ultra'); await sleep(2500); await shot(`${at}-overflow`); },
    async window() { await call("location.hash = 'left=clawd&right=ares&do=big&by=left&which=ultrathink&end=hits&on=windows&seed=3';"); await sleep(1500); await shot(`${at}-windows`); await press('Goes past'); await sleep(300); await press('Start'); await until('fights.desk.duel?.ultra'); await sleep(2500); await shot(`${at}-past`); },
    // How large they are: Bit, in pixels of the page, in browser windows of several sizes. And that all of it is to be seen there.
    async sizes() {
      let n = 0;
      for (const [width, height, deviceScaleFactor, what] of phone ? [[390, 844, 3], [844, 390, 3, 'aside'], [932, 430, 3], [667, 331, 2]] : [[1512, 860, 2, 'laptop'], [1512, 773, 2], [1920, 1080, 1, 'large'], [1920, 1080, 2], [1440, 800, 1.5], [1280, 720, 1], [1080, 600, 2, 'small']]) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: phone }); await sleep(300);
        await call(`location.hash = 'left=bit&right=clawd&do=big&by=right&which=ultracode&on=floor&seed=${++n}';`); await sleep(700);
        const [scale, rows] = await call("const r = document.getElementById('scene').getBoundingClientRect(); return [r.width / document.getElementById('scene').offsetWidth, document.querySelector('#left .pic').height, r.width, r.height];");
        console.log(`SIZE ${width} by ${height} at ${deviceScaleFactor}: a square is ${(scale * 3).toFixed(2)} pixels, Bit ${Math.round(scale * 3 * rows)} high (in the app at its usual size 3: ${3 * rows}), page ${await call('return `${document.documentElement.scrollWidth} by ${document.documentElement.scrollHeight}`;')}`);
        if (what) { await shot(`${at}-${what}`); await press('Start'); await until('fights.desk.duel?.ultra'); await sleep(what === 'aside' ? 5200 : 4200); await shot(`${at}-${what}-big`); }
      }
      await page.send('Emulation.setDeviceMetricsOverride', size); await sleep(300);
    },
    // Turned on its side in the middle of a fight, it goes on.
    async turned() {
      if (!phone) return;
      await call("location.hash = 'left=zeus&right=cat&do=fight&on=floor&seed=3';"); await sleep(700); await press('Start'); await until('fights.desk.ms > 500');
      await page.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 3, mobile: true }); await sleep(700);
      const ms = await call('return fights.desk.ms;');
      if (!(ms > 500) || !(await call('return !!fights.desk.duel;'))) throw new Error('The fight is gone');
      await shot(`${at}-turned`);
      await page.send('Emulation.setDeviceMetricsOverride', size); await sleep(300);
    },
    // Every name in the list and on the two buttons, whole.
    async everyName() {
      const cut = "[...document.querySelectorAll('.who > span')].filter(s => s.scrollWidth > s.clientWidth || [...s.children].some(w => w.getClientRects().length > 1)).map(s => s.textContent)";
      const smaller = "[...document.querySelectorAll('#choices .who > span')].filter(s => s.style.fontSize).map(s => `${s.textContent} ${s.style.fontSize}`)", little = [];
      const list = [];
      await call("document.getElementById('right').click();"); await sleep(400);
      list.push(...await call(`return ${cut};`));
      const small = await call("return [...document.querySelectorAll('#list .who > span')].filter(s => s.style.fontSize).map(s => `${s.textContent} ${s.style.fontSize}`);");
      await call("document.getElementById('close').click();");
      const ids = await call("document.getElementById('right').click(); const n = document.querySelectorAll('#list .who:not(#add)').length; document.getElementById('close').click(); return n;");
      for (let k = 0; k < ids; k++) { await call(`document.getElementById('right').click(); document.querySelectorAll('#list .who:not(#add)')[${k}].click();`); list.push(...await call(`return ${cut};`)); little.push(...await call(`return ${smaller};`)); }
      console.log(`NAMES ${at}: ${ids} of them, cut: ${[...new Set(list)].join(', ') || 'none'}; smaller letters in the list: ${small.join(', ') || 'none'}; on the page: ${[...new Set(little)].join(', ') || 'none'}`);
    },
    // (The longest names there are, and everything there can be to choose at once.)
    async names() {
      await call("location.hash = 'left=skin-keeper&right=frankenstein&do=drink&by=left&on=floor&seed=3';"); await sleep(1200); await shot(`${at}-names`);
      await call("location.hash = 'left=aphrodite&right=jack-o-lantern&third=ghost&do=friend&winner=left&on=floor&seed=3';"); await sleep(1200); await shot(`${at}-names-friend`);
      await call("document.getElementById('third').click();"); await sleep(1500); await shot(`${at}-friends`); await call("document.getElementById('close').click();");
    },
    // (Whether Start stays where it is, whatever is chosen.)
    async start() {
      // (Every word on a button with at least a pixel around it, seen by where the letters are.)
      const look = `const go = document.getElementById('go').getBoundingClientRect(), choices = document.getElementById('choices');
        const cut = [...document.querySelectorAll('#middle button, #middle .label')].filter(b => b.offsetParent).filter(b => {
          const box = b.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(b); const r = range.getBoundingClientRect();
          return r.left < box.left + 1.5 || r.right > box.right - 1.5 || r.top < box.top || r.bottom > box.bottom; }).map(b => b.textContent || 'a picture');
        return \`Start at \${Math.round(go.left)} \${Math.round(go.top)}, \${Math.round(go.width)} by \${Math.round(go.height)}, page \${document.documentElement.scrollHeight} of \${innerHeight}, too wide by \${document.documentElement.scrollWidth - innerWidth}, choices \${choices.scrollHeight} of \${choices.clientHeight}, cut: \${cut.join(', ') || 'nothing'}\`;`;
      for (const [width, height, deviceScaleFactor] of phone ? [[390, 844, 2], [375, 667, 2], [360, 740, 3], [844, 390, 3], [667, 331, 2]] : [[1440, 800, 1.5], [1512, 860, 2], [1080, 600, 2]]) {
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: phone }); await sleep(300);
        for (const what of ['left=zeus&right=poseidon&do=fight', 'left=zeus&right=cat&do=fight&third=neko&on=window', 'left=zeus&right=bit&third=byte&do=fight&wins=3&on=floor', 'left=zeus&right=cat&do=big', 'left=clawd&right=ares&do=big&by=left&which=ultrathink&end=hits', 'left=skin-keeper&right=skin-gardener&do=weapon', 'left=skin-keeper&right=skin-gardener&do=charm', 'left=bit&right=zeus&third=byte&do=together', 'left=zeus&right=cat&third=neko&do=friend']) {
          await call(`location.hash = '${what}&seed=3';`); await sleep(250);
          console.log(`START ${width} by ${height} ${what}: ${await call(look)}`);
        }
      }
      await page.send('Emulation.setDeviceMetricsOverride', size); await sleep(300);
    },
    async wins() { await call("location.hash = 'left=zeus&right=bit&third=byte&do=fight&winner=chance&wins=3&on=window&seed=3';"); await sleep(1500); await shot(`${at}-wins`); },
  };
  for (const [name, step] of Object.entries(steps)) if (!only || only.includes(name)) {
    try { await step(); } catch (e) { console.log(`WENT WRONG in ${name}: ${e.message}`); await shot(`${at}-${name}-wrong`); process.exitCode = 1; }
  }
  console.log('failed', JSON.stringify(await call('return fights.failed;')));
  console.log(errors());
} finally { await browser.close(); server?.close(); }
