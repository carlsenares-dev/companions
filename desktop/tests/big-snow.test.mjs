// What the big snowballs ask of the app (app/big-snow.js): whether the person is alone, and that no click is theirs while they lie on the glass.
//   node --test desktop/tests/big-snow.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { createBigSnow } from '../app/big-snow.js';
import { servePages, startApp } from './fake-app.mjs';

// One on a clock of its own: go(ms) lets time pass and plays what was to come by then.
function page() {
  let at = 1000, waiting = [];
  const DAY = 1.8e12, asked = [], numbers = [], changes = [];
  const it = createBigSnow({ page: 7, now: () => at, wall: () => DAY + at, ask: question => { asked.push(question.snow); numbers.push(question.seq); }, changed: () => changes.push(it.free()),
    later: (fn, ms) => { waiting.push({ fn, due: at + ms }); return waiting.length; } });
  const go = ms => {
    for (const end = at + ms; ;) {
      const next = waiting.filter(w => w.due <= end).sort((a, b) => a.due - b.due)[0];
      if (!next) { at = end; return; }
      waiting = waiting.filter(w => w !== next);
      at = Math.max(at, next.due);
      next.fn();
    }
  };
  // Every frame for so long, with the app's answer twice a second.
  const frames = (ms, answer) => {
    let said;
    for (let t = 0; t < ms; t += 50) { if (answer !== undefined && t % 500 === 0) it.heard(answer, DAY + at); said = it.alone(); go(50); }
    return said;
  };
  return { it, asked, numbers, changes, go, frames, timers: () => waiting.length, time: () => DAY + at };
}

test('nobody asks the app until somebody wants to know, once a second then, and it ends by itself', () => {
  const { it, asked, go, frames, timers } = page();
  go(60000);
  assert.deepEqual([asked, timers()], [[], 0]);
  assert.equal(it.alone(), null, 'not known yet');
  assert.equal(frames(3000), null, 'and no answer is none');
  assert.deepEqual([...new Set(asked)], ['none']);
  assert.ok(asked.length >= 3 && asked.length <= 4, `asked ${asked.length} times in three seconds`);
  assert.equal(frames(3000, true), true);
  go(5000);
  assert.equal(asked.at(-1), 'over');
  assert.equal(timers(), 0, 'nobody is asked any more');
  const { length } = asked;
  go(60000);
  assert.equal(asked.length, length);
  // The next time begins from nothing, however quickly somebody asks again.
  assert.equal(it.alone(), null);
});

test('only true is true, and only for a second and a half', () => {
  for (const [answer, said] of [[true, true], [false, false], [null, null], [undefined, null], ['true', null], [1, null]]) {
    const { it, go, time } = page();
    it.alone();
    it.heard(answer, time());
    assert.equal(it.alone(), said, String(answer));
    go(1400);
    assert.equal(it.alone(), said, String(answer));
    go(200);
    assert.equal(it.alone(), null, `${answer}, an old answer`);
  }
});

test('an answer that lay somewhere, or that came before a pause, is none', () => {
  const { it, go, time, numbers, frames } = page();
  it.alone();
  const then = time();
  go(1600);
  it.alone();
  it.heard(true, then);
  assert.equal(it.alone(), null, 'the page only came to it now');
  it.heard(true);
  assert.equal(it.alone(), null, 'nobody knows from when');
  it.heard(true, time());
  assert.equal(it.alone(), true);
  it.forget();
  assert.equal(it.alone(), null, 'paused in between');
  it.forget();
  it.heard(true, time());
  assert.equal(it.alone(), null, 'so short a pause that the next answer is there before the next frame');
  it.heard(true, time());
  assert.equal(it.alone(), true);
  // Its questions count up, so that one that was overtaken can be told.
  frames(3000, true);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
});

test('a no is heard, however soon a yes follows, and an older answer never wins over a newer one', () => {
  for (const no of [false, null]) {
    const { it, go, time } = page();
    it.alone();
    it.heard(true, time());
    assert.equal(it.alone(), true);
    // Both come before the page's next frame.
    it.heard(no, time()); go(10); it.heard(true, time());
    assert.equal(it.alone(), no);
    assert.equal(it.alone(), true, 'and then it is so again');
    const then = time();
    go(200);
    it.heard(no, time());
    it.heard(true, then);
    assert.deepEqual([it.alone(), it.alone()], [no, no], 'the older one came later');
  }
  // After the computer's clock was set back, the next look begins anew.
  const { it, go, time } = page();
  it.alone();
  it.heard(true, time() + 3600000);
  go(5000);
  it.alone();
  it.heard(true, time());
  assert.equal(it.alone(), true);
});

test('the app hears at once when they come and go, and clicks go through only while something lies on the glass', () => {
  const { it, asked, changes, frames } = page();
  frames(500, true);
  const told = act => { const from = asked.length; act(); return asked.slice(from); };
  assert.deepEqual(told(() => it.covers('building')), ['comes']);
  assert.equal(it.free(), false);
  assert.deepEqual(told(() => it.covers('glass')), [], 'nothing new for the app');
  assert.deepEqual([it.free(), changes], [true, [true]]);
  frames(3000, true);
  assert.equal(asked.at(-1), 'comes');
  assert.deepEqual(told(() => it.covers(false)), ['none']);
  assert.deepEqual([it.free(), changes], [false, [true, false]]);
  // (A word it doesn't know is none.)
  it.covers('building'); it.covers('something');
  assert.equal(asked.at(-1), 'none');
});

test('whoever covers and asks no more has gone wrong: everything takes clicks again', () => {
  const { it, asked, changes, go, frames } = page();
  frames(500, true);
  it.covers('building'); it.covers('glass');
  go(4000);
  assert.deepEqual([it.free(), changes, asked.at(-1)], [false, [true, false], 'over']);
});

// ---------- in the app's pages ----------
const server = await servePages(), browser = await launchBrowser();
test.after(async () => { await browser.close(); server.close(); });
async function soon(fits, what, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await fits()) return;
  assert.fail(`not in time: ${what}`);
}

test('in an overlay: the weather gets it, the app answers, and with snow on the glass nobody there takes a click', { timeout: 120000 }, async t => {
  const app = await startApp({ browser, server, kept: { files: new Map(), store: { language: 'en', weather: 'snow' }, cast: ['bit'] } });
  t.after(() => app.close());
  const win = await app.openOverlay(0);
  await soon(() => win.evaluate('Boolean(window.__companions.bigSnow)'), 'the page has it');
  await soon(() => win.evaluate("performance.getEntriesByType('resource').some(r => r.name.endsWith('/engine/weather/big.js'))"), 'and the weather that has the big ones');
  const questions = () => app.asked.filter(a => a.command === 'watch_alone' && a.from === 'overlay-0').map(a => a.args.snow);
  const list = () => app.asked.filter(a => a.command === 'set_hit_regions' && a.from === 'overlay-0').at(-1)?.args, parts = () => list()?.regions.length ?? 0;
  await soon(() => parts() > 0, 'bit takes clicks');
  assert.deepEqual(questions(), [], 'nobody asked for anything');
  await win.evaluate('window.asks = setInterval(() => { window.said = window.__companions.bigSnow.alone(); }, 30)');
  await soon(() => questions().includes('none'), 'the app is asked');
  assert.equal(await win.evaluate('window.said'), null);
  win.send({ type: 'alone', alone: true, at: Date.now() });
  await soon(async () => await win.evaluate('window.said') === true, 'its answer is there');
  // A pause in between: what it heard before is forgotten.
  win.send({ type: 'alone', alone: true, at: Date.now() + 1000 });
  win.send({ type: 'pause' });
  await soon(async () => await win.evaluate('window.said') === null, 'nothing is known after a pause');
  win.send({ type: 'resume', stretch: 99 });
  await soon(() => list()?.stretch === 99 && parts() > 0, 'bit takes clicks again after it');
  await win.evaluate("window.__companions.bigSnow.covers('building')");
  await soon(() => questions().includes('comes'), 'the app hears that they come');
  assert.ok(parts() > 0);
  await win.evaluate("window.__companions.bigSnow.covers('glass')");
  await soon(() => parts() === 0, 'clicks go through');
  await sleep(1000);
  assert.equal(parts(), 0, 'and still do after many frames');
  await win.evaluate('window.__companions.bigSnow.covers(false)');
  await soon(() => parts() > 0, 'bit takes clicks again');
  await win.evaluate('clearInterval(window.asks)');
  await soon(() => questions().at(-1) === 'over', 'nobody wants to know any more');
  assert.deepEqual(app.errors, []);
});
