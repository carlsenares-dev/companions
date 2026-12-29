// The settings window's row for the Accessibility permission on macOS (app/access.js): what it
// says and what its button does, before and after a press, once the permission is given, and when
// it is lost again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mountAccess, view } from '../app/access.js';
import { STRINGS } from '../../ui/strings.js';

test("the settings window's row: ask, then where to switch it on, then only that it is allowed", () => {
  assert.deepEqual(view(false, false, false), { on: false, text: 'ask', button: 'allow', quiet: false, open: false });
  assert.deepEqual(view(false, true, false), { on: false, text: 'asked', button: 'open', quiet: false, open: true },
    'after a press the button opens System Settings, as it says');
  assert.deepEqual(view(true, false, false), { on: true, text: null, button: 'change', quiet: true, open: true });
  for (const [asked, listed] of [[true, false], [false, true], [true, true]]) assert.deepEqual(view(true, asked, listed), view(true, false, false), 'given: the same however it came');
  for (const key of ['title', 'on', 'off', 'ask', 'asked', 'again', 'allow', 'open', 'change']) assert.ok(STRINGS['access.' + key], `the menu's strings have its ${key} text`);
  for (const key of ['asked', 'again']) assert.match(STRINGS['access.' + key], /Accessibility/, 'the name macOS shows');
  assert.match(STRINGS['access.open'], /System Settings/, 'the button says where it goes');
  assert.match(STRINGS['access.ask'], /only see where things are, never what they say/, 'before somebody allows it, what is looked at');
});

test('an entry in the list that does not count: the first press asks macOS, which adds one where there is none', () => {
  assert.deepEqual(view(false, false, true), { on: false, text: 'again', button: 'open', quiet: false, open: false });
  assert.deepEqual(view(false, true, true), { on: false, text: 'again', button: 'open', quiet: false, open: true });
  // Somebody who only hasn't switched it on yet reads that first; the rest is only for when it is on.
  assert.match(STRINGS['access.again'], /^Switch on Companions .*, or if it’s on already, remove it/);
});

// The row in a page with only what it uses. `dialog` is what macOS does when it is asked.
function open(t, { given = false, before = false, dialog = true } = {}) {
  const parts = new Map(), heard = [], asks = [];
  const part = name => parts.get(name) ?? parts.set(name, { classes: new Set(), classList: { toggle(one, on) { part(name).classes[on ? 'add' : 'delete'](one); }, add() {}, remove() {} }, addEventListener(type, f) { this[type] = f; } }).get(name);
  const root = { querySelector: selector => part(selector.match(/data-ui="(\w+)"/)?.[1] ?? 'row') };
  const kept = { setInterval: globalThis.setInterval, addEventListener: globalThis.addEventListener, document: globalThis.document };
  const app = { given, dialog }; let check;
  Object.assign(globalThis, { setInterval: f => { check = f; }, addEventListener() {}, document: { addEventListener() {} } });
  t.after(() => Object.assign(globalThis, kept));
  mountAccess(root, { given, before, state: async () => app.given, ask: async open => { asks.push(open); return open || app.given ? null : app.dialog; },
    text: key => key, sign: '', changed: now => heard.push(now), report: e => { throw e; } });
  const settle = () => new Promise(done => setImmediate(done));
  return { heard, asks, says: () => [part('text').hidden ? null : part('text').textContent, part('button').textContent], state: () => [part('is').textContent, part('state').classes.has('on')],
    press: async () => { part('button').click(); await settle(); },
    turns: async now => { app.given = now; await check(); await settle(); }, app };
}

test('never given: macOS shows its dialog, and the row says where to switch it on', async t => {
  const row = open(t);
  assert.deepEqual(row.says(), ['ask', 'allow']);
  await row.press();
  assert.deepEqual([row.says(), row.asks], [['asked', 'open'], [false]]);
  await row.press();
  assert.deepEqual([row.says(), row.asks], [['again', 'open'], [false, true]], 'pressed again: System Settings right away, and what helps where it is on already');
});

test('no dialog came: the row also says what to do when it is switched on there already', async t => {
  const row = open(t, { dialog: false });
  assert.deepEqual([row.says(), row.state()], [['ask', 'allow'], ['off', false]]);
  await row.press();
  assert.deepEqual([row.says(), row.asks], [['again', 'open'], [false]]);
  await row.turns(true);
  assert.deepEqual([row.says(), row.state(), row.heard], [[null, 'change'], ['on', true], [false, true]], 'allowed: that, and no sentence');
});

test('given before and lost: said at once, whatever macOS shows, and again for each loss', async t => {
  const row = open(t, { before: true });
  assert.deepEqual(row.says(), ['again', 'open']);
  await row.press();
  assert.deepEqual([row.says(), row.asks], [['again', 'open'], [false]], 'macOS is asked first: it may have no entry');
  for (let loss = 0; loss < 3; loss++) {
    await row.turns(true);
    assert.deepEqual(row.says(), [null, 'change']);
    await row.turns(false);
    assert.deepEqual(row.says(), ['again', 'open']);
    row.asks.length = 0;
    await row.press(); await row.press();
    assert.deepEqual([row.says(), row.asks], [['again', 'open'], [false, true]]);
  }
});
