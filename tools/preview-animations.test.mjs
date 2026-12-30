// Animations and skins somebody makes for a companion of ours, on the preview's own page with what it keeps them in (preview/kept.js): a
// headless Chrome with a disposable profile. (There is no page for animations yet, so this is what one would call.)
//   node --test tools/preview-animations.test.mjs
import { colored } from './lib/skin-windows.mjs';            // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { onPage } from './lib/files-from-others.mjs';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';
import { madeId, moved, inPlay } from './lib/play-windows.mjs';
import { writeAnimation, writeSkin } from '../engine/own-file.js';

const [WALK, HOP, SKIN] = [1, 2, 3].map(madeId);
const walk = writeAnimation({ for: 'bit', ...moved(1, WALK, 'walk', 'Big wave') }), hop = writeAnimation({ for: 'bit', ...moved(2, HOP, 'idle', 'Hop') }), sunset = writeSkin({ for: 'bit', skin: colored(3, SKIN, 'Sunset') });

test('what somebody makes, picks and switches on the preview\'s page is there after it\'s loaded again, and goes out as a file', { timeout: 90000 }, async t => {
  const server = await serve({ rewrite: onPage, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" }), browser = await launchBrowser(), page = await openTarget(browser.cdp);
  t.after(async () => { await browser.close(); server.close(); });
  const evaluate = async expression => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (expression, what) => { for (const end = Date.now() + 20000; !await evaluate(expression).catch(() => false); await sleep(50)) if (Date.now() > end) assert.fail(`never: ${what}\n${page.logs.map(l => l.text).join('\n')}`); };
  const ask = (call, ...given) => evaluate(`__companion.${call}(...${JSON.stringify(given)})`), start = async () => { await until('!!window.__companion', 'the page starts'); await evaluate('__companion.animations.ready.then(() => null)'); };
  // (One for now and then that is switched off is laid in, too, for a Show me.)
  const plays = () => evaluate(`(__companion.runtime.inspect.all.bit.design.plays ?? []).map(play => play.id).filter(id => __companion.runtime.getCompanion('bit').does['bit.' + id] !== false).sort()`), list = () => ask('animations.list', 'bit');
  await page.send('Page.navigate', { url: `${server.base}/preview/index.html` });
  await start();

  for (const [text, id] of [[walk, WALK], [hop, HOP], [sunset, SKIN]]) assert.equal((await ask('made.takeIn', text)).id, id);
  assert.deepEqual([await plays(), (await list()).animations.map(({ id, on }) => [id, on])], [[HOP], [[WALK, false], [HOP, true]]], 'one for now and then plays at once, one for walking once it\'s picked');
  assert.equal((await ask('animations.pick', 'bit', 'walk', WALK)).on, true);
  assert.equal((await ask('animations.turn', 'bit', HOP, false)).on, false);
  assert.equal((await ask('skins.wear', 'bit', SKIN)).worn, true);
  // And one that is only begun.
  const { id } = await ask('animations.open', 'bit', { as: 'sleep' });
  assert.equal((await ask('animations.keep', 'bit', id, moved(4, id, 'sleep'), 'Nap')).refused, undefined);
  await evaluate('delete window.__companion');
  await page.send('Page.reload');
  await start();
  const { animations, drafts, missing } = await list();
  assert.deepEqual([animations.map(({ id: one, on }) => [one, on]), drafts.map(({ id: one, name, as }) => [one, name, as]), missing], [[[WALK, true], [HOP, false]], [[id, 'Nap', 'sleep']], []]);
  assert.deepEqual([await plays(), await ask('animations.whose'), await ask('skins.whose'), (await ask('skins.list', 'bit')).skins[0].worn], [[WALK], ['bit'], ['bit'], true]);

  assert.deepEqual(await ask('animations.saveFile', 'bit', WALK), { id: WALK, text: walk, file: 'Big wave.animation.json' });
  assert.deepEqual(await ask('skins.saveFile', 'bit', SKIN), { id: SKIN, text: sunset, file: 'Sunset.skin.json' });
  assert.equal((await ask('animations.saveFile', 'bit', id)).refused.code, 'unfinished');

  // Deleted ones come back from the page's list, one that is only begun, too. (The menu leaves them out.)
  await ask('animations.remove', 'bit', WALK);
  await ask('animations.discard', 'bit', id);
  assert.deepEqual(await plays(), []);
  const rows = (await evaluate('__companion.made.deleted()')).rows.filter(({ kind }) => kind === 'companion-animation');
  assert.deepEqual(rows.map(row => [row.id === WALK ? WALK : id, row.name, row.for, row.source.play.as]).sort(), [[WALK, 'Big wave', 'bit', 'walk'], [id, 'Nap', 'bit', 'sleep']].sort());
  for (const row of rows) assert.equal((await ask('made.restoreDeleted', row)).refused, undefined);
  assert.deepEqual([await plays(), inPlay(await evaluate(`__companion.animations.saveFile('bit', '${WALK}').then(({ text }) => text)`)), (await list()).drafts.map(one => one.name)], [[WALK], 1, ['Nap']]);
  assert.deepEqual(page.logs.filter(({ level }) => level === 'error').map(({ text }) => text), []);
});
