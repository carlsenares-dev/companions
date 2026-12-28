// What a frame of a big attack costs, in a hidden Chrome that draws without a graphics card.
import { serve, launchBrowser, openTarget, sleep } from '../../web/test/harness.mjs';
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" }), browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  for (const one of process.argv.slice(2)) {
    const page = await openTarget(browser.cdp), call = async expression => { const r = await page.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: `${server.base}/tools/fights/measure.html?${one.replaceAll(',', '&')}` });
    for (let i = 0; !(await call('return window.ready === true;')); i++) { if (i > 300) throw new Error(page.logs.map(l => l.text).join(' ')); await sleep(100); }
    console.log(await call('return await window.measure();'));
  }
} catch (e) { console.log(String(e.stack)); process.exitCode = 1; } finally { browser.close?.(); server.close(); process.exit(); }
