// Sixteen moments of some moves beside each other, as text.
const TREE = `${process.cwd()}/`;
const { launchBrowser, openTarget, serve } = await import(`${TREE}web/test/harness.mjs`);
const wanted = { clawd: ['fight.ultra'], zeus: ['fight.ultra'], poseidon: ['fight.ultra'], docker: ['boxinbox'], qubit: ['fight.duel'], aphrodite: ['pests:bug', 'attack.enchantress.eros'], matryoshka: ['playwooden'], notion: ['notiondrag'], teams: ['teamsjoin'],
  'jack-o-lantern': ['vinedrop'], hermes: ['crossroads'], vscode: ['multicursor'], corner: ['cornerdrift', 'cornertrip'], krampus: ['chaindrop', 'goatleap'], hamster: ['facewash'], otter: ['slide'], koro: ['chewcud'], ...JSON.parse(process.env.WANTED ?? '{}') };
setTimeout(() => { console.log('ended: too long'); process.exit(124); }, 400000).unref();
const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:", root: process.cwd() }), browser = await launchBrowser({ more: ['--force-device-scale-factor=1', '--mute-audio'] });
const waiting = Object.entries(wanted);
async function open() {
  const page = await openTarget(browser.cdp), loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: `${server.base}/tools/stills/film.html` }); await loaded;
  return async code => { const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { expression: `window.stillsReady.then(stills => ${code})`, awaitPromise: true, returnByValue: true }); if (e) throw new Error(e.exception?.description || e.text); return result.value; };
}
try {
  await Promise.all([0, 1, 2].map(async () => {
    const ask = await open();
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [id, keys] = next, from = Date.now(), all = [];
      try {
        const { scale } = await ask(`stills.scaleOf(${JSON.stringify(id)})`);
        for (const key of keys) { const answer = await ask(`stills.film(${JSON.stringify(id)}, ${JSON.stringify(key)}, ${JSON.stringify({ scale, moments: 16 })})`); all.push({ key, times: answer.times, picture: answer.moments, at: answer.at }); console.log(id, key, answer.played, answer.reason ?? '', 'at', answer.at, 'of', JSON.stringify(answer.times)); }
        const data = await ask(`stills.sheet(${JSON.stringify(all)})`); console.log(`PICTURE moments-${id}.png\n${data.match(/.{1,2000}/g).map(line => `P:${line}`).join('\n')}\nEND moments-${id}.png`);
      } catch (error) { console.log(id, error.message.slice(0, 300)); }
      console.log(id, ((Date.now() - from) / 1000).toFixed(1), 's');
    }
  }));
} finally { await Promise.race([browser.close(), new Promise(done => setTimeout(done, 3000))]); server.close(); }
process.exit(0);
