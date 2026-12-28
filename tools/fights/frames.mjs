import { serve, launchBrowser, openTarget, sleep } from '../../web/test/harness.mjs';
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
const browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  for (const [width, height] of [[1920, 1080], [2560, 1440]]) for (const count of [1, 8]) {
    const page = await openTarget(browser.cdp);
    const call = async expression => {
      const r = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: server.base + '/tools/fights/measure.html?who=cupid&w=' + width + '&h=' + height + '&size=5&all=' + count });
    for (let i = 0; !(await call('window.ready === true')); i++) {
      if (i > 200) throw new Error(page.logs.map(l => l.text).join(' '));
      await sleep(100);
    }
    const result = JSON.parse(await call('window.measure()'));
    console.log(JSON.stringify(result));
    if (result.failed.length || result.wrong || result.frames < 500) process.exitCode = 1;
    await page.send('Page.close').catch(() => {});
  }
} finally { await browser.close(); server.close(); }

await import('../cupid-stills.mjs');
