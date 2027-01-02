// The preview starts, whatever became of a person's own companions: a headless Chrome with a disposable profile.
// node --test tools/preview-start.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { launchBrowser, openTarget, serve, sleep } from '../web/test/harness.mjs';
import { newMadeId, writeMade } from '../engine/made-file.js';
import { encodePng, openSkin } from '../maker/skin/index.js';
import { TEST_SKINS } from './skin/test-skins.mjs';

// A move that only they have, and that can't be loaded.
const MOVE = '/engine/abilities/playerbows.js';
const MENU = 'companions-menu';
let broken = false;
const server = await serve({ csp: "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:",
  rewrite: (path, params, body) => (broken && path === MOVE ? "throw new Error('This move is broken.');" : body) });
const browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });

const { design, source } = await openSkin(await encodePng(TEST_SKINS.keeper.draw())), id = newMadeId();
const text = writeMade({ design: { ...design, id, name: 'Kim' }, source });

// Opens the preview with Kim kept and on screen. before: what runs before the page's own scripts.
async function open(before = '', { query = '', inspect } = {}) {
  const page = await openTarget(browser.cdp);
  const evaluate = async expression => {
    const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (location.protocol === 'http:') {
    localStorage.setItem('made.${id}', ${JSON.stringify(`1 ${text}`)});
    localStorage.setItem('onScreen', '["clawd","${id}"]');
    ${before}
  }` });
  await page.send('Page.navigate', { url: `${server.base}/preview/index.html${query}` });
  for (const end = Date.now() + 20000; !await evaluate('!!window.__companion').catch(() => false); await sleep(50)) {
    if (Date.now() > end) assert.fail(`The preview didn't start:\n${page.logs.map(l => l.text).join('\n')}`);
  }
  const seen = await evaluate(inspect ?? `({ onScreen: __companion.runtime.getOptions().companions, saved: JSON.parse(localStorage.getItem('onScreen')),
    kept: localStorage.getItem('made.${id}') !== null, lang: document.querySelector('.companions-menu')?.lang, menu: [...document.querySelectorAll('.companions-menu')].map(one => one.classList[0]).join(),
    warns: !!document.querySelector('#unkept')?.getClientRects().length })`);
  await page.close();
  return seen;
}

test('one that was on screen is there again', { timeout: 60000 }, async () => {
  const { onScreen, menu, warns } = await open();
  assert.deepEqual([onScreen, menu, warns], [['clawd', id], MENU, false]);
});

test('without storage the preview says so and asks before losing a draft or a companion', { timeout: 60000 }, async () => {
  const { source, design } = JSON.parse(readFileSync(new URL('maker/saved-free-1.json', import.meta.url), 'utf8'));
  const seen = await open(`Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });`, {
    inspect: `(async () => {
      const { drafts, made } = __companion, id = 'my-000000000001';
      const warned = () => !!document.querySelector('#unkept')?.getClientRects().length;
      const asks = () => !dispatchEvent(new Event('beforeunload', { cancelable: true }));
      await drafts.ready;
      const before = [warned(), asks()];
      const what = ${JSON.stringify({ source, design, name: 'Nova' })};
      drafts.keep(id, what.source, what.name);
      await drafts.flush();
      const drawing = [drafts.all().length, warned(), asks()];
      await drafts.use(id, what);
      return { before, drawing, used: [made.isMade(id), drafts.all().length, warned(), asks()] };
    })()`,
  });
  assert.deepEqual(seen, { before: [true, false], drawing: [1, true, true], used: [true, 0, true, true] });
});

test('the preview opens in the language named in its address', { timeout: 60000 }, async () => {
  const { onScreen, menu, lang } = await open('', { query: '?lang=de' });
  assert.deepEqual([onScreen, menu, lang], [['clawd', id], MENU, 'de']);
});

test('one whose design can not be loaded stays away, and the page starts', { timeout: 60000 }, async () => {
  broken = true;
  try {
    const { onScreen, menu, kept } = await open();
    assert.deepEqual([onScreen, menu, kept], [['clawd'], MENU, true]);
  } finally { broken = false; }
});

test('the page starts when it can not hear what is kept', { timeout: 60000 }, async () => {
  const { onScreen, saved, menu, kept } = await open(`navigator.locks.request = async () => { throw new DOMException('No.', 'SecurityError'); };`);
  assert.deepEqual([onScreen, menu, kept], [['clawd'], MENU, true]);
  assert.ok(saved.includes(id), 'it is on screen again the next time');
});

test('the four modes and next event appear only on an opted-in preview', async () => {
  const hidden = "!document.querySelector('#mode') && __companion.runtime.inspect.mode === null";
  assert.ok(await open('', { inspect: hidden }));
  assert.ok(await open('', { query: '?mode=unknown', inspect: hidden }));
  const shown = await open('', { query: '?mode=lively', inspect: `(() => {
    const select = document.querySelector('#mode select'), before = select.value;
    select.value = 'ambient';
    select.dispatchEvent(new Event('change'));
    return [before, Array.from(select.options, o => o.value), __companion.runtime.inspect.mode,
      document.querySelector('#mode small').textContent];
  })()` });
  assert.deepEqual(shown, ['lively', ['ambient', 'relaxed', 'lively', 'wild'], 'ambient', 'No event due']);
});
