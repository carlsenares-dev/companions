// The preview as somebody has it open, with skins and animations they make for Bit and Clawd: loaded again it has all of it, and a second tab hears
// of the files at once. The real page in a headless Chrome with a disposable profile, and the browser's own storage.
//   node --test tools/own-preview-from-outside.test.mjs
import { BIT, CLAWD, call, cleanly, colored, drawn, fileOf, idFor, inHex, seen, skinFile, sleep } from '../desktop/tests/own-outside.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { onPage } from './lib/files-from-others.mjs';
import { after, before, test } from 'node:test';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { readKept } from '../engine/made-file.js';

let server, browser;
before(async () => { server = await serve({ rewrite: onPage, csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:" }); browser = await launchBrowser(); });
after(async () => { await browser?.close(); server?.close(); });

// (What is asked of the page goes to __companion there: call() and seen() say __companions, as in the app.)
async function tab() {
  const target = await openTarget(browser.cdp);
  const evaluate = async expression => {
    const { result, exceptionDetails: e } = await target.send('Runtime.evaluate', { expression: expression.replaceAll('__companions', '__companion'), awaitPromise: true, returnByValue: true });
    if (e) throw new Error(e.exception?.description ?? e.text);
    return result.value;
  };
  const until = async (expression, what = expression, ms = 20000) => { for (const end = Date.now() + ms; !await evaluate(expression).catch(() => false); await sleep(40)) if (Date.now() > end) assert.fail(`never: ${what}`); };
  const go = async () => {
    await target.send('Page.navigate', { url: 'about:blank' });
    await target.send('Page.navigate', { url: `${server.base}/preview/index.html` });
    await until('!!window.__companion?.animations && !!window.__companion.skins', 'the preview starts');
    await evaluate('Promise.all([__companion.skins.ready, __companion.animations.ready]).then(() => null)');
  };
  return { evaluate, until, go, close: () => target.close() };
}
const scene = (name, run) => test(name, { timeout: 120000 }, cleanly(async () => {
  const pages = [], open = async () => { const page = await tab(); pages.push(page); await page.go(); return page; };
  try {
    const first = await open();
    await first.evaluate('localStorage.clear()');
    await first.go();
    await run(first, open);
  } finally { for (const page of pages) await page.close(); }
}));
const does = async (page, what, name, ...args) => { const answer = await call(page, what, name, ...args); assert.equal(answer?.refused, undefined, `${what}.${name}: ${JSON.stringify(answer?.refused)}`); return answer; };
async function uses(page, what, companion, n, name, as = 'walk') {
  const { id } = await does(page, what, 'open', companion, { as }), out = what === 'skins' ? { skin: colored(n, id, { companion }) } : drawn(n, { companion, as, id });
  await does(page, what, 'keep', companion, id, out.skin ?? out, name);
  await does(page, what, 'use', companion, id, { ...out, name });
  return id;
}
// (What is chosen and isn't here is called by its name only as long as the page that saw it go is open.)
const lists = async page => (await Promise.all([BIT, CLAWD].flatMap(id => ['skins', 'animations'].map(what => call(page, what, 'list', id))))).map(({ missing, ...rest }) => ({ ...rest, missing: [missing ?? []].flat().map(({ name, ...it }) => it) }));
const has = async page => ({ seen: [await seen(page, BIT), await seen(page, CLAWD)], lists: await lists(page), whose: [(await call(page, 'skins', 'whose')).sort(), (await call(page, 'animations', 'whose')).sort()] });
// (Known: what was done less than a second before the page is loaded again can be lost.)
const rests = () => sleep(1500);

scene('Loaded again, the preview has every skin and animation, what is worn, picked and switched, what is unfinished and what was deleted.', async page => {
  const ids = {};
  for (const [i, companion] of [BIT, CLAWD].entries()) {
    ids[companion] = { skin: await uses(page, 'skins', companion, 901 + 10 * i, 'Dawn'), walk: await uses(page, 'animations', companion, 902 + 10 * i, 'Tiptoe'), idle: await uses(page, 'animations', companion, 903 + 10 * i, 'Bow', 'idle') };
    await does(page, 'animations', 'turn', companion, ids[companion].idle, false);
  }
  const second = await uses(page, 'skins', BIT, 921, 'Dusk'), gone = await uses(page, 'animations', BIT, 922, 'March');
  await does(page, 'skins', 'wear', BIT, ids[BIT].skin);
  await does(page, 'skins', 'rename', BIT, second, 'Evening');
  await does(page, 'animations', 'remove', BIT, gone);
  await does(page, 'animations', 'open', BIT, { animation: ids[BIT].walk });
  await does(page, 'animations', 'keep', BIT, ids[BIT].walk, drawn(931, { as: 'walk', id: ids[BIT].walk }), 'Tiptoe');
  await rests();
  const before = await has(page), [bit] = before.seen;
  assert.deepEqual([bit.skin, bit.off, before.whose], [ids[BIT].skin, [ids[BIT].idle], [[BIT, CLAWD], [BIT, CLAWD]]]);
  // (March was the last one picked, so nothing is played for walking as long as it's away.)
  assert.ok(bit.all.includes(inHex(901)) && !bit.all.includes(inHex(902)) && !bit.all.includes(inHex(922)));
  assert.equal(bit.plays.walk, gone);
  await page.go();
  assert.deepEqual(await has(page), before);
  const { rows } = await call(page, 'drafts', 'deleted'), row = rows.filter(one => one.id === gone);
  assert.deepEqual(row.map(({ kind, name, for: whose }) => [kind, name, whose]), [['companion-animation', 'March', BIT]]);
  await does(page, 'drafts', 'restoreDeleted', row[0]);
  assert.equal((await seen(page, BIT)).plays.walk, gone, 'it is picked, as it was');
  await rests();
  const after = await has(page);
  await page.go();
  assert.deepEqual(await has(page), after);
});

scene('A second tab hears of each skin and animation that is used, renamed, replaced, deleted or brought back in the first one, and has what is chosen once it’s loaded again.', async (page, open) => {
  const other = await open(), agree = async when => {
    let last = [];
    for (const end = Date.now() + 5000; Date.now() < end; await sleep(40)) {
      last = await Promise.all([page, other].map(async one => (await lists(one)).map(({ skins, animations, drafts }) => [skins ?? animations, drafts].map(rows => rows.map(({ id, name, as }) => `${id} ${name} ${as ?? ''}`)))));
      if (JSON.stringify(last[0]) === JSON.stringify(last[1])) return;
    }
    assert.deepEqual(last[1], last[0], when);
  };
  for (const what of ['skins', 'animations']) {
    const id = await uses(page, what, BIT, 901, 'Dawn');
    await agree('used');
    assert.equal((await call(other, what, 'list', BIT))[what].length, 1);
    await does(page, what, 'rename', BIT, id, 'Dusk');
    await agree('renamed');
    const { rev } = await does(page, what, 'remove', BIT, id);
    await agree('deleted');
    await does(page, what, 'restore', BIT, id, rev);
    await agree('brought back');
    const text = what === 'skins' ? skinFile(941, id, 'Storm') : fileOf(941, { id, name: 'Storm', as: 'walk' }), taken = await does(page, 'made', 'takeIn', text, { how: 'both', like: id });
    await does(page, what, 'replace', BIT, id, taken.id);
    await agree('replaced');
    await rests();
    await other.go();
    const [mine, its] = [await seen(page, BIT), await seen(other, BIT)];
    assert.equal(what === 'skins' ? its.skin : its.plays.walk, taken.id);
    assert.deepEqual(its, mine);
  }
});

scene('The preview gives the file of one to the page, to the letter as it’s kept, and takes it in again in a browser that has nothing.', async page => {
  const files = [];
  for (const what of ['skins', 'animations']) {
    const id = await uses(page, what, BIT, 951, 'Big wave'), answer = await does(page, what, 'saveFile', BIT, id);
    assert.deepEqual([answer.id, answer.file], [id, what === 'skins' ? 'Big wave.skin.json' : 'Big wave.animation.json']);
    assert.ok(await page.evaluate(`Object.values(localStorage).some(entry => entry.endsWith(${JSON.stringify(answer.text)}))`));
    assert.equal((readKept(answer.text).skin ?? readKept(answer.text).play).id, id);
    files.push([what, id, answer.text]);
  }
  await page.evaluate('localStorage.clear()');
  await page.go();
  assert.deepEqual(await call(page, 'skins', 'whose'), []);
  for (const [what, id, text] of files) {
    assert.equal((await does(page, 'made', 'takeIn', text)).id, id);
    await (what === 'skins' ? does(page, 'skins', 'wear', BIT, id) : does(page, 'animations', 'pick', BIT, 'walk', id));
    assert.equal((await does(page, what, 'saveFile', BIT, id)).text, text);
  }
  const bit = await seen(page, BIT);
  assert.deepEqual([bit.skin, bit.plays.walk], [files[0][1], files[1][1]]);
});
