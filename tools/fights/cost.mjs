import { launchBrowser, openTarget, serve, sleep } from '../../web/test/harness.mjs';
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
const browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  for (const [w, h] of [[1920, 1080], [2560, 1440]]) for (const all of [1, 8]) {
    const page = await openTarget(browser.cdp);
    try {
      await page.send('Page.navigate', { url: server.base + '/tools/fights/measure.html?who=hades&w=' + w + '&h=' + h + '&all=' + all });
      const evaluate = async expression => {
        const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      };
      for (let i = 0; i < 180; i++) {
        await sleep(100);
        if (await evaluate('window.ready')) break;
      }
      const result = JSON.parse(await evaluate('window.measure()'));
      console.log('FRAME', JSON.stringify(result));
      if (result.wrong || result.failed.length) process.exitCode = 1;
    } finally { console.log(page.logs.filter(e => e.level === 'error')); await page.close(); }
  }
} finally { await browser.close(); server.close(); }
