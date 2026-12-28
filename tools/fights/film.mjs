// Films of a fight, and strips of pictures of one, from the desk in desk.html: always the same fight for the same seed.
//   node tools/fights/film.mjs strip ares,artemis 1 --out <folder>       its pages: ares-artemis-1-a.jpg, -b.jpg, ...
//   node tools/fights/film.mjs film ares,artemis 1,2 --out <folder>      ares-artemis-1.h264, ares-artemis-2.h264
//   node tools/fights/film.mjs tell bit,clawd 1,2,3                      only says what each of them did in it
//   node tools/fights/film.mjs moves bit,clawd 1 --list shove,kick --fate hit --out <folder>    single moves of the first one, a row of pictures each
// --beds 1: two player skins (skin-gardener,skin-keeper) with their beds, --beds 0: without. --on floor:0.4,floor:0.6: on the floor.
// --ultra ultrathink: no whole fight, only that ultra of the first one, as in its Show me.
// --extra charm: what the first one has with it beside its weapons, for a player skin (armor, quick, high, unseen, charm); without it that is drawn.
// A film shows the whole desk, or with --close 1100 the part around the two, at least so wide. --bitrate 3000000: a smaller one.
// Without --out they are printed, as text, between "@@ name" and "@@": for a computer whose only way back is its log.
// Which two, and from where they begin: PAIRS, or --on browser:0.2,writer:0.5 (a window, and how far along its top).
// --every 300 (ms between two pictures), --from 0, --until 60000 (ms). --big hits, or --big misses: the end of a fight of two gods, on the whole desk
// (the first one wins; the other's big attack goes past first, or doesn't).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serve, launchBrowser, openTarget, sleep } from '../../web/test/harness.mjs';

const PAIRS = { 'ares,artemis': 'browser:0.16,browser:0.8', 'bit,chrome': 'writer:0.42,browser:0.7', 'clawd,cerberus': 'browser:0.2,browser:0.75',
  'snowman,jack-o-lantern': 'browser:0.6,writer:0.5', 'bee,dino': 'writer:0.4,browser:0.5' };
const [what, ids, seeds, ...rest] = process.argv.slice(2), options = {};
for (let i = 0; i < rest.length; i += 2) options[rest[i].replace(/^--/, '')] = rest[i + 1];
const on = options.on ?? PAIRS[ids] ?? 'browser:0.3,browser:0.75', size = { cols: 4, rows: 6, w: 400, h: 224, every: Number(options.every ?? 300), from: Number(options.from ?? 0), until: Number(options.until ?? 60000) };
if (options.out) await mkdir(options.out, { recursive: true });
async function put(name, data) {
  if (options.out) { await writeFile(path.join(options.out, name), Buffer.from(data, 'base64')); console.log(name); return; }
  console.log(`@@ ${name}`);
  for (let i = 0; i < data.length; i += 4000) console.log(data.slice(i, i + 4000));
  console.log('@@');
}

const server = await serve({ csp: "default-src 'self' data: blob:; style-src 'self' 'unsafe-inline'" });
const browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  for (const seed of seeds.split(',')) {
    const page = await openTarget(browser.cdp), name = `${ids.replace(',', '-')}-${seed}`;
    const call = async expression => {
      const r = await page.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: `${server.base}/tools/fights/desk.html?ids=${ids}&on=${on}&seed=${seed}&big=${options.big ?? ''}&ultra=${options.ultra ?? ''}&extra=${options.extra ?? ''}&beds=${options.beds ?? ''}` });
    for (let i = 0; !(await call('return window.ready === true;')); i++) {
      if (i > 300) throw new Error(`The desk never got ready: ${page.logs.map(l => l.text).join(' ')}`);
      await sleep(100);
    }
    await call('desk.hide(true);');
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    await call(`desk.hide(false); await desk.desk(${JSON.stringify(`data:image/png;base64,${data}`)});`);
    if (what === 'moves') {
      for (const fate of (options.fate ?? 'hit,out').split(',')) {
        const picture = await call(`return desk.moves(${JSON.stringify({ list: options.list.split(','), fate, gap: Number(options.gap ?? 20), every: Number(options.every ?? 100), cols: Number(options.cols ?? 10) })});`);
        await put(`${ids.replace(',', '-')}-moves-${fate}.jpg`, picture.slice(picture.indexOf(',') + 1));
      }
    } else if (what === 'film') {
      const { data: film, ...told } = await call(`return desk.film({ close: ${Number(options.close ?? 0)}, bitrate: ${Number(options.bitrate ?? 9e6)} });`);
      console.log(name, JSON.stringify(told));
      await put(`${name}.h264`, film);
    } else if (what === 'tell') await call('await desk.whole();');
    else for (const letter of 'abcdefgh') {
      const picture = await call(`return desk.page(${JSON.stringify(size)});`);
      if (!picture) break;
      await put(`${name}-${letter}.jpg`, picture.slice(picture.indexOf(',') + 1));
    }
    console.log(name, JSON.stringify(await call('return desk.tell();')));
    if (what === 'tell') { const { chops, attacks, last } = await call('return desk.reach();'); for (const c of [...attacks, ...chops].sort((a, b) => a.t - b.t)) console.log(name, JSON.stringify(c)); console.log(name, 'last', JSON.stringify(last)); }
    for (const l of page.logs.filter(l => l.level === 'error')) { console.log('error', l.text); process.exitCode = 1; }
    await page.send('Page.close').catch(() => {});
  }
} finally { await browser.close(); server.close(); }
