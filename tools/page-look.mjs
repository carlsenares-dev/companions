// Pictures of the page of the fights, from its one file, as text in the output.
//   node tools/page-look.mjs wide|phone
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser, openTarget, sleep } from '../web/test/harness.mjs';

const phone = process.argv[2] === 'phone', only = process.argv[3]?.split(','), file = join(mkdtempSync(join(tmpdir(), 'page-')), 'fights.html');
const made = spawnSync(process.execPath, ['tools/fights/page.mjs', '--out', file], { stdio: 'inherit' });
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
    console.log(`@@ ${name}.jpg`);
    for (let i = 0; i < data.length; i += 4000) console.log(data.slice(i, i + 4000));
    console.log('@@');
  }
  const press = async (words, within = 'body') => { await call(`const b = [...document.querySelectorAll(${JSON.stringify(`${within} button`)})].find(b => b.textContent.trim() === ${JSON.stringify(words)}); if (!b) throw new Error('No button ' + ${JSON.stringify(words)}); b.click();`); await sleep(500); };
  const started = Date.now();
  await page.send('Page.navigate', { url: pathToFileURL(file).href });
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
    // (The longest names there are, and everything there can be to choose at once.)
    async names() {
      await call("location.hash = 'left=skin-keeper&right=frankenstein&do=drink&by=left&on=floor&seed=3';"); await sleep(1200); await shot(`${at}-names`);
      await call("location.hash = 'left=aphrodite&right=jack-o-lantern&third=ghost&do=friend&winner=left&on=floor&seed=3';"); await sleep(1200); await shot(`${at}-names-friend`);
      await call("document.getElementById('third').click();"); await sleep(1500); await shot(`${at}-friends`); await call("document.getElementById('close').click();");
    },
    // (Whether Start stays where it is, whatever is chosen.)
    async start() {
      const places = [];
      for (const what of ['left=zeus&right=poseidon&do=fight', 'left=zeus&right=cat&do=fight&third=neko&on=window', 'left=zeus&right=cat&do=big', 'left=skin-keeper&right=skin-gardener&do=weapon', 'left=skin-keeper&right=skin-gardener&do=charm', 'left=bit&right=zeus&third=byte&do=together', 'left=zeus&right=cat&third=neko&do=friend']) {
        await call(`location.hash = '${what}&seed=3';`); await sleep(400);
        places.push(await call("const r = document.getElementById('go').getBoundingClientRect(), wide = document.documentElement.scrollWidth - innerWidth; const cut = [...document.querySelectorAll('#choices button, #choices .label')].filter(b => b.offsetParent && b.scrollWidth > b.clientWidth + 1).map(b => b.textContent); return `${Math.round(r.left)} ${Math.round(r.top)} ${Math.round(r.width)} by ${Math.round(r.height)}, page ${document.documentElement.scrollHeight} of ${innerHeight}, too wide by ${wide}, cut: ${cut.join(', ') || 'nothing'}`;"));
        console.log(`START ${at} ${what}: ${places.at(-1)}`);
      }
    },
    async wins() { await call("location.hash = 'left=zeus&right=bit&third=byte&do=fight&winner=chance&wins=3&on=window&seed=3';"); await sleep(1500); await shot(`${at}-wins`); },
  };
  for (const [name, step] of Object.entries(steps)) if (!only || only.includes(name)) {
    try { await step(); } catch (e) { console.log(`WENT WRONG in ${name}: ${e.message}`); await shot(`${at}-${name}-wrong`); process.exitCode = 1; }
  }
  console.log('failed', JSON.stringify(await call('return fights.failed;')));
  console.log(errors());
} finally { await browser.close(); }
