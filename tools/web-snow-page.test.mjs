// The snow of the website's script on a real page, where that is about more than the snow itself (web-snow.test.mjs): the options beside it, and what
// is left once the companions are stopped. The script is built with two companions and runs in a browser out of sight.
//   node --test tools/web-snow-page.test.mjs
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { buildWith } from './lib/build-with.mjs';

const HTML = `<!doctype html><meta charset="utf-8"><title>Snow and the page</title>
<style>body { margin: 0; padding-top: 420px; } #ledge { margin: auto; width: 1000px; height: 100px; background: #39434c; }</style>
<script defer src="/c.js" data-autostart="false" data-settings-button="false"></script>
<div id="ledge" data-companions-surface></div>`;
// Before each of them, in the page. soon(promise): what it says, or 'waits' when it says nothing for five seconds. covered(): how much of the ledge has something on it, 0 to 1 (the two take some 0.15).
const BEGINS = `const C = Companions, soon = one => Promise.race([one, new Promise(done => setTimeout(done, 5000, 'waits'))]);
  const both = async () => { while (!['frog', 'fox'].every(id => C.regions().some(one => one.id === id && one.free))) await new Promise(requestAnimationFrame); };
  const PLACE = { with: 'fox', size: 'tiny', place: { on: '#ledge', x: 500 } }, fight = () => C.ours.play('frog', { with: 'fox', what: 'fight' });
  const covered = () => { const canvas = document.querySelector('companions-overlay').shadowRoot.querySelector('canvas'), by = canvas.width / innerWidth, long = Math.round(1000 * by);
    const { data } = canvas.getContext('2d').getImageData(Math.round(100 * by), Math.round(417 * by), long, 1); let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 128; return n / long; };
  await C.start({ companions: ['frog', 'fox'], size: 4, activity: 'background', gatherings: 'never', spots: { frog: { on: '#ledge', at: 0.38 }, fox: { on: '#ledge', at: 0.63 } } });
  await both();`;

test('snow and the page it is on', async t => {
  const { parts } = buildWith(t, [], ['frog', 'fox']), root = path.dirname(parts);
  writeFileSync(path.join(root, 'index.html'), HTML);
  const server = await serve({ root, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" });
  t.after(() => server.close());
  const browser = await launchBrowser();
  t.after(() => browser.close());
  // A fresh page. held: the files of which nothing comes, as a pattern. Returns what the script says, and the page.
  async function runs(t, script, { held = null } = {}) {
    const page = await openTarget(browser.cdp);
    t.after(() => page.close());
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    const paused = held && new Promise(done => {
      const off = page.on(method => { if (method === 'Fetch.requestPaused') { off(); done(); } });
    });
    if (held) await page.send('Fetch.enable', { patterns: [{ urlPattern: held }] });
    const loaded = new Promise(done => { const off = page.on(what => { if (what === 'Page.loadEventFired') { off(); done(); } }); });
    await page.send('Page.navigate', { url: `${server.base}/index.html` });
    await loaded;
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => { ${BEGINS} ${script} })()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return { page, paused, says: result.value };
  }
  const answers = (name, script, expected, options) => t.test(name, { timeout: 60000 }, async t => { assert.deepEqual((await runs(t, script, options)).says, expected); });

  await answers('the short form starts, and answers in a picture with snow', 'return [await C.snow(), covered() > 0.3];', [true, true]);
  await answers('a stop asks for no snow file', `const stopped = await C.snow(false);
    return [stopped, performance.getEntriesByType('resource').some(r => r.name.includes('/snow-'))];`, [true, false]);
  await answers('a stop never waits for the file, even with a start pending', `const first = await soon(C.snow(false));
    const said = [], pending = C.ours.snow({ tell: type => said.push(type) });
    return [first, await soon(C.snow(false)), await soon(pending), said];`, [true, true, false, ['stopped']], { held: '*/snow-*.js' });
  await answers('only a boolean or no argument, without disturbing snow on its way', `
    C.pause();
    const pending = C.snow(), bad = [[undefined], [null], ['false'], [1], [0], [{}], [true, {}], [false, undefined]];
    const refused = await Promise.all(bad.map(args => C.snow(...args).then(() => false, e => e instanceof TypeError && e.message.includes('snow(false)'))));
    C.resume();
    return [refused.every(Boolean), await soon(pending), covered() > 0.3];`, [true, true, true]);
  await answers('the old names cannot build or play, even with snow', `
    const placed = await C.showMe('frog', 'snowman', PLACE);
    await C.snow();
    return ['snowman' in C, placed, await C.showMe('frog', 'weather', { with: 'fox', what: 'fight' }),
      C.shows('frog').some(({key}) => ['weather', 'snowman'].includes(key))];`, [false, false, false, false]);
  await answers('a public switch cannot silence weather play', `
    let refused = false;
    try { C.forNow('frog', { does: { weather: false } }); } catch (e) { refused = /weather/.test(e.message); }
    C.ours.forNow('frog', { does: { weather: false } });
    return refused;`, true);
  await answers('loading ahead leaves a dry page dry and leaves snow in place', `
    const files = name => performance.getEntriesByType('resource').filter(r => r.name.includes('/' + name + '-')).length;
    await C.ours.bringSnow();
    const dry = [files('snow'), files('directed-scene'), covered() < 0.3];
    await C.snow();
    await C.ours.bringSnowman(); await C.ours.bringSnow();
    return [...dry, files('directed-scene'), covered() > 0.3];`, [1, 0, true, 1, true]);

  await answers('nothing of the weather is among the options, with snow or without', `const before = 'weather' in C.getOptions(); return [before, await C.snow(true), 'weather' in C.getOptions()];`, [false, true, false]);
  // (Switched off, it would have melted within ten seconds.)
  await answers('the options as they were given back, or a weather among them, leave the snow as it is', `await C.snow(true); const before = covered();
    C.setOptions(C.getOptions()); C.setOptions({ weather: { kind: 'off' } }); await new Promise(done => setTimeout(done, 11000)); const after = covered();
    return [before > 0.3 || before, after > before * 0.7 || [before, after], C.getOptions().size];`, [true, true, 4]);
  await answers('nor does a weather among them bring any, or stay in the browser', `C.setOptions({ weather: { kind: 'snow' }, size: 5 });
    return [C.getOptions().size, await fight(), Object.keys(localStorage).filter(key => /weather|snow/i.test(key))];`, [5, false, []]);
  for (const end of ['destroy', 'reset']) await answers(`${end} settles both starts before the snow file arrives`, `
    const pending = [C.snow(), C.snow(true)];
    await C.${end}();
    return [await soon(Promise.all(pending)), await C.snow(false)];`, [[false, false], true], { held: '*/snow-*.js' });
  // (Which of the two files it waits for: the one for all that is directed, or the scene's.)
  for (const held of ['*/directed-*.js', '*/directed-scene-*.js']) await answers(`whoever waits for a snowman whose file (${held}) doesn't come is told no when the companions are stopped`,
    `const stands = C.ours.build('frog', PLACE), before = await Promise.race([stands, new Promise(done => setTimeout(done, 500, 'waits'))]); await C.destroy(); return [before, await soon(stands)];`, ['waits', false], { held });
  for (const held of ['*/directed-*.js', '*/directed-scene-*.js']) await answers(`removing a build waiting for ${held} gives snow its turn before the download finishes`,
    `const stands = C.ours.build('frog', PLACE), busy = await C.snow(true);
    await new Promise(done => setTimeout(done, 500));
    const removal = C.ours.endSnowman(), snow = C.snow();
    return [busy, await soon(removal), await soon(stands), await soon(snow)];`, [false, true, false, true], { held });
  // Release the real import only after both the stop and a fresh start.
  // Both importers can receive the same module, but only the new one can use it.
  for (const held of ['*/snow-*.js', '*/directed-*.js', '*/directed-scene-*.js']) {
    await t.test(`stop then start again during ${held}`, { timeout: 60000 }, async t => {
      const snow = held === '*/snow-*.js';
      const { page, paused } = await runs(t, `
        window.notes = [[], []];
        window.ask = i => {
          const tell = type => notes[i].push(type);
          return ${snow ? 'C.ours.snow({ tell })' : "C.ours.build('frog', { ...PLACE, heap: { lies: true }, tell })"};
        };
        window.first = ask(0);`, { held });
      await paused;
      async function evaluate(script) {
        const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: `(async () => { ${script} })()`, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      }
      await evaluate(`const C = Companions;
        window.stopping = ${snow ? 'C.snow(false)' : 'C.ours.endSnowman()'};
        window.second = ask(1); window.third = ask(1);`);
      assert.deepEqual(await evaluate('return [await first, await stopping, notes];'), [false, true, [['stopped'], []]]);
      await page.send('Fetch.disable');
      assert.deepEqual(await evaluate('return [await second, await third, notes];'),
        [true, snow, [['stopped'], snow ? ['lies'] : ['hill', 'stands']]]);
    });
  }
  await answers('only a drawn hill replaces the painting, and a size change takes the placed man away', `
    const notes = [];
    let left;
    const lost = new Promise(done => { left = done; });
    C.setOptions({ motion: 'still' });
    // (The fox begins on the floor, for the ledge is the frog's. Still can put it up there, also right where he is to stand, and in Still nobody steps aside.)
    await both();
    const { x, width } = C.regions().find(one => one.id === 'fox'), isClear = Math.abs(x + width / 2 - 600) > 150;
    C.pause();
    const pending = C.ours.build('frog', { ...PLACE, place: { on: '#ledge', x: isClear ? 500 : 800 }, heap: { lies: true }, tell(type) {
      notes.push(type);
      if (type === 'lost') left(true);
    } });
    await new Promise(done => setTimeout(done, 500));
    const paused = notes.slice();
    C.resume();
    const stood = await pending;
    C.setOptions({ size: 5 });
    return [paused, stood, await soon(lost), notes];`, [[], true, true, ['hill', 'stands', 'lost']]);
  await answers('a rejected build gives snow its turn', `const rejected = await C.ours.build('frog', { ...PLACE, size: 'bad' }).catch(e => /size/.test(e.message));
    return [rejected, await soon(C.snow(true))];`, [true, true]);
  await answers('and stopped in the middle of the building it is no as well', `const stands = C.ours.build('frog', PLACE); await new Promise(done => setTimeout(done, 1500)); await C.destroy(); return soon(stands);`, false);
  await answers('private options that make no sense are none, and a snowman can be built once that snow is gone', `const lies = [await C.ours.snow(null), await C.snow(false), await C.ours.snow('lots'), await C.snow(false)]; await both();
    return [...lies, await C.ours.build('frog', PLACE)];`, [true, true, true, true, true]);
  await answers('a snowman can still be built after reading the snow options threw', `const why = await C.ours.snow({ get helpings() { throw new Error('no helpings'); } }).catch(e => e.message);
    return [why, await C.ours.build('frog', PLACE)];`, ['no helpings', true]);
  await t.test('stopped while there is snow, nothing of them is kept', { timeout: 60000 }, async t => {
    const { page } = await runs(t, `await C.snow(true); await both(); await C.destroy(); await new Promise(done => setTimeout(done, 500)); return null;`);
    const { result: { objectId } } = await page.send('Runtime.evaluate', { expression: 'HTMLElement.prototype' });          // (among those that have it are the prototypes of all the kinds of elements)
    const { objects } = await page.send('Runtime.queryObjects', { prototypeObjectId: objectId });          // (whatever nobody holds on to is taken away first)
    const { result } = await page.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: `function () { return this.filter(one => !Object.hasOwn(one, 'constructor') && one.localName === 'companions-overlay').length; }`, returnByValue: true });
    assert.equal(result.value, 0, 'the layer they were drawn on');
  });
});
