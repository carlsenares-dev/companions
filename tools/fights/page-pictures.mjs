// Build and open the standalone page, then check a change of choice on the source page.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { launchBrowser, openTarget, serve, sleep } from '../../web/test/harness.mjs';

const { values: { out } } = parseArgs({ options: { out: { type: 'string' } } });
assert.ok(out, 'Give an output folder with --out');
await mkdir(out, { recursive: true });
const html = resolve(out, 'fights.html');
execFileSync(process.execPath, [fileURLToPath(new URL('./page.mjs', import.meta.url)), '--out', html], { stdio: 'inherit' });

const hash = '#left=skin-gardener&right=skin-keeper&do=beds&brings=fireball&covers=stone&seed=1';
const browser = await launchBrowser();
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });

async function open(url, width, height, mobile = false) {
  const page = await openTarget(browser.cdp);
  const call = async expression => {
    const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await page.send('Page.navigate', { url: url + hash });
  for (let i = 0; !(await call('window.fights?.choice?.do === "beds"')); i++) {
    assert.ok(i < 240, `Page did not load: ${JSON.stringify(page.logs)}`);
    await sleep(50);
  }
  await call('fights.desk.step()');
  return { page, call };
}
const clean = async ({ page, call }) => {
  assert.deepEqual(await call('fights.failed'), []);
  assert.deepEqual(page.logs.filter(e => e.level === 'error'), []);
  await page.close();
};

try {
  for (const [name, width, height, mobile] of [['laptop', 1440, 800, false], ['phone', 390, 844, true]]) {
    const view = await open(pathToFileURL(html).href, width, height, mobile);
    const layout = await view.call(`(() => {
      const buttons = [...document.querySelectorAll('#things button, #ways button, #run button')];
      return {
        bad: buttons.filter(b => {
          const r = b.getBoundingClientRect();
          return r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight || b.scrollWidth > b.clientWidth;
        }).map(b => b.textContent),
        overflow: document.documentElement.scrollWidth > innerWidth,
        labels: [...document.querySelectorAll('#ways .label')].map(e => e.textContent),
        glass: document.querySelector('#ways button[aria-label=Glass]').disabled,
      };
    })()`);
    const { data } = await view.page.send('Page.captureScreenshot', { format: 'png' });
    const path = resolve(out, `beds-${name}.png`);
    await writeFile(path, Buffer.from(data, 'base64'));
    console.log(path);
    assert.deepEqual(layout, { bad: [], overflow: false, labels: ['What comes', 'Covers'], glass: false }, name);
    await clean(view);
  }

  const view = await open(server.base + '/preview/fights.html', 1440, 800);
  const switched = await view.call(`(async () => {
    const { RULES } = await import('/engine/abilities/playerbedfight.js');
    const { DRAWN } = await import('/engine/abilities/playerfight.js');
    const { props } = await import('/engine/stage.js');
    const { desk } = fights;
    const playerProps = () => [...props].map(p => p.kind).filter(k => ['playercover', 'bedfight', 'foothold', 'dynamite', 'fireball'].includes(k));
    const rules = () => [RULES.brings, RULES.kinds, RULES.ends, DRAWN.beds];
    const start = async () => { await desk.start(fights.choice); desk.paused = true; };
    await start();
    for (let i = 0; i < 900 && !playerProps().includes('playercover'); i++) await desk.step();
    const before = { rules: rules(), props: playerProps() };
    document.querySelector('#things button[aria-pressed=false]').click();
    await desk.step();
    const after = { rules: rules(), props: playerProps(), duel: !!desk.duel, choice: fights.choice.do };
    [...document.querySelectorAll('#things button')].find(b => b.textContent === 'Beds').click();
    await start();
    for (let i = 0; i < 900 && !desk.duel; i++) await desk.step();
    const duel = desk.duel;
    for (let i = 0; i < 6000 && desk.duel; i++) await desk.step();
    return { before, after, end: { rules: rules(), played: !!duel, finished: !!duel?.result && !duel.result.off && !desk.duel } };
  })()`);
  assert.deepEqual(switched.before.rules, [['fireball'], ['stone', 'stone'], null, true]);
  assert.ok(switched.before.props.includes('playercover'));
  assert.deepEqual(switched.after, { rules: [null, null, null, null], props: [], duel: false, choice: 'fight' });
  assert.deepEqual(switched.end, { rules: [null, null, null, null], played: true, finished: true });
  await clean(view);
} finally {
  await browser.close();
  server.close();
}
