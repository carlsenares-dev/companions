import { launchBrowser, openTarget, serve, sleep } from '../../web/test/harness.mjs';
const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
const browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  for (const [w, h] of [[1920, 1080], [2560, 1440]]) for (const all of [1, 8]) {
    const runs = [];
    for (let pass = 0; pass < 5; pass++) {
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
      runs.push(await evaluate('window.samples'));
      console.log('FRAME', JSON.stringify(result));
      if (result.wrong || result.failed.length) process.exitCode = 1;
    } finally { console.log(page.logs.filter(e => e.level === 'error')); await page.close(); }
    }
    const median = values => values.sort((a, b) => a - b)[2];
    if (!runs.every(rows => rows.length === runs[0].length)) throw new Error('inconsistent frame counts');
    const whole = runs[0].map((row, i) => ({ at: row[2], ms: +median(runs.map(rows => rows[i][1])).toFixed(2), script: +median(runs.map(rows => rows[i][0])).toFixed(2) }));
    console.log('SAME FRAME', w, all, JSON.stringify(whole.sort((a,b) => b.ms - a.ms).slice(0, 10)));
  }
} finally { await browser.close(); server.close(); }
