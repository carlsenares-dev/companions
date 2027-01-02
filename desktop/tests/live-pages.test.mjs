// How the live test asks the pages of the running app (live/pages.mjs), on made-up pages: what is sent to one is run there,
// with that page's own window.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { NotTested } from './live/driving.mjs';
import { asking, listeningPages } from './live/pages.mjs';

const pageOf = (label, companions) => ({ __TAURI_INTERNALS__: { metadata: { currentWebview: { label } } }, ...(companions && { __companions: companions }) });
// Pages that listen on the port 9: { its address: its window }, or 'silent' for one that says nothing.
function listening(pages, { targets = Object.keys(pages).map(url => ({ type: 'page', webSocketDebuggerUrl: url })) } = {}) {
  let time = 0;
  class Socket {
    constructor(url) { this.window = pages[url]; setTimeout(() => (this.window ? this.onopen() : this.onerror()), 0); }
    async send(text) {
      const { id, method, params } = JSON.parse(text);
      assert.deepEqual([method, params.awaitPromise, params.returnByValue], ['Runtime.evaluate', true, true]);
      this.onmessage({ data: JSON.stringify({ method: 'Runtime.executionContextCreated' }) });   // (an event is no answer)
      const value = await runInNewContext(params.expression, { window: this.window });
      this.onmessage({ data: JSON.stringify({ id, result: { result: { value } } }) });
    }
    close() {}
  }
  const asked = [], get = async url => { asked.push(url); if (!targets) throw new Error('fetch failed', { cause: new Error('nobody listens') }); return { json: async () => targets }; };
  return { asked, ask: asking(9, { get, Socket, now: () => time, sleep: async ms => { time += ms; } }) };
}

test('the page of the window that is meant answers, also with what it has to wait for', async () => {
  const chosen = [], { ask, asked } = listening({ 'ws://one': pageOf('overlay-0', { mode: 'wild' }), 'ws://two': pageOf('settings', { set: async (...what) => { chosen.push(what.join()); return true; } }) });
  assert.equal(await ask('overlay-0', ({ mode }) => mode), 'wild');
  assert.equal(await ask('settings', ({ set }, ...what) => set(...what), 'bit', 'still'), true);
  assert.equal(await ask('overlay-0', ({ gone }) => gone), null);
  assert.deepEqual([chosen, asked[0]], [['bit,still'], 'http://127.0.0.1:9/json/list']);
});

test('what the page throws is said once, with its name', async () => {
  let times = 0;
  const { ask } = listening({ 'ws://one': pageOf('settings', { set() { times++; throw new Error('no such mode'); } }) });
  await assert.rejects(ask('settings', ({ set }) => set()), e => !(e instanceof NotTested) && e.message === 'the page of settings: no such mode');
  assert.equal(times, 1);
});

test("a page that isn't there or isn't ready is the app's fault, and the error says which there are", async () => {
  const { ask } = listening({ 'ws://one': pageOf('overlay-0'), 'ws://two': undefined }, { targets: [{ type: 'iframe', webSocketDebuggerUrl: 'ws://frame' }, { type: 'page', webSocketDebuggerUrl: 'ws://one' }, { type: 'page', webSocketDebuggerUrl: 'ws://two' }] });
  const wrong = words => e => !(e instanceof NotTested) && e.message === words;
  await assert.rejects(ask('overlay-0', () => 1), wrong("the page of overlay-0 does not answer. There is overlay-0, which isn't ready, one that can't be asked (the connection to it failed)"));
  await assert.rejects(ask('settings', () => 1), wrong("the page of settings does not answer. There is overlay-0, one that can't be asked (the connection to it failed)"));
});

test('where nobody listens, nothing is known of the app', async () => {
  const { ask } = listening({}, { targets: null });
  await assert.rejects(ask('settings', () => 1), e => e instanceof NotTested && e.message === "the app's pages can't be asked: nobody listens");
});

test('on a machine lent for the job the registry has the same, for this program only, and nothing of it afterwards', async () => {
  const POLICIES = String.raw`HKLM\Software\Policies\Microsoft\Edge\WebView2` + '\\', kept = new Map(), calls = [];
  const run = (command, [does, key, , name, ...more]) => {
    calls.push([command, does, name, more.at(-1)]);
    if (does === 'add') kept.set(key, more[3]); else kept.delete(key);
    return { status: 0 };
  };
  const pages = listeningPages({ program: String.raw`D:\a\target\release\companions.exe`, run });
  for (const { env } of [await pages.open(), await pages.open()])
    assert.match(env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, /port=/);
  const { env } = await pages.open();
  assert.deepEqual([...kept], [[POLICIES + 'AdditionalBrowserArguments', env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS], [POLICIES + 'UserDataFolder', env.WEBVIEW2_USER_DATA_FOLDER]]);
  pages.end();
  assert.equal(kept.size, 0);
  assert.ok(calls.every(([command, , name, last]) => command === 'reg' && name === 'companions.exe' && last === '/f'));
  const refused = listeningPages({ program: 'companions.exe', run: () => ({ status: 1, stderr: 'Access is denied.' }) });
  await assert.rejects(refused.open(), /AdditionalBrowserArguments can't be written for companions\.exe: Access is denied\./);
  refused.end();
});

test('each start has a port and a folder of its own, and at the end nothing is left', async () => {
  const pages = listeningPages(), starts = [await pages.open(), await pages.open()];
  const folders = starts.map(({ env }) => env.WEBVIEW2_USER_DATA_FOLDER);
  assert.notEqual(folders[0], folders[1]);
  for (const { env } of starts) assert.match(env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS, /^--remote-debugging-port=\d{4,5}$/);
  fs.mkdirSync(folders[0], { recursive: true });
  pages.end();
  assert.equal(fs.existsSync(path.dirname(folders[0])), false);
});
