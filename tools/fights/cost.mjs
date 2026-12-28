import { serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';
import { execFileSync } from 'node:child_process';
execFileSync(process.execPath, ['tools/fights/times.mjs', 'anubis'], { stdio: 'inherit' });
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
try {
  const browser = await launchBrowser();
  try {
    for (const [w, h] of [[1920,1080], [2560,1440]]) for (const all of [1,8]) {
      const page = await openTarget(browser.cdp);
      try {
        const load = new Promise(resolve => page.on(method => { if (method === 'Page.loadEventFired') resolve(); }));
        await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
        await page.send('Page.navigate', { url: server.base + '/tools/fights/measure.html?who=anubis&w=' + w + '&h=' + h + '&all=' + all });
        await load;
        const out = await page.send('Runtime.evaluate', {expression:"import('/tools/fights/measure.js').then(() => window.measure())", awaitPromise:true, returnByValue:true});
        if (!out.result.value) throw Error(out.exceptionDetails?.exception?.description || 'No timings');
        console.log(out.result.value);
        const row = JSON.parse(out.result.value);
        if (row.failed.length || row.wrong || row.frames < 500) process.exitCode = 1;
      } catch (e) { console.log(String(e), page.logs.slice(-5)); process.exitCode = 1; }
      finally { await page.close(); }
    }
  } finally { await browser.close(); }
} finally { server.close(); }
