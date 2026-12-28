import { serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';
import { setTimeout as pause } from 'node:timers/promises';
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
const browser = await launchBrowser();
try {
  for (const [w,h] of [[1920,1080],[2560,1440]]) for (const all of [1,8]) {
    const page = await openTarget(browser.cdp);
    try {
      const url = server.base + '/tools/fights/measure.html?' + new URLSearchParams({who:'athena', w, h, all});
      await page.send('Emulation.setDeviceMetricsOverride', { width:w, height:h, deviceScaleFactor:1, mobile:false });
      await page.send('Page.navigate', {url});
      for (let i=0;i<200;i++) {
        await pause(100);
        if ((await page.send('Runtime.evaluate',{expression:'window.ready'})).result.value) break;
      }
      const result = await page.send('Runtime.evaluate',{expression:'window.measure()',awaitPromise:true,returnByValue:true});
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      console.log('FRAME',result.result.value);
    } finally { console.log(page.logs.slice(-5)); await page.close(); }
  }
} finally { await browser.close(); server.close(); }
