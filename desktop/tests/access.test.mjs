// The settings window's row for the Accessibility permission on macOS (app/access.js): what it
// says and what its button does, before and after a press, and once the permission is given.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { view } from '../app/access.js';
import { STRINGS } from '../../ui/strings.js';

test("the settings window's row: ask, then where to switch it on, then On", () => {
  assert.deepEqual(view(false, false), { on: false, text: 'ask', button: 'allow', quiet: false, open: false });
  assert.deepEqual(view(false, true), { on: false, text: 'asked', button: 'open', quiet: false, open: true },
    'after a press the button opens System Settings, as it says');
  assert.deepEqual(view(true, false), { on: true, text: 'given', button: 'change', quiet: true, open: true });
  assert.deepEqual(view(true, true), view(true, false), 'given: the same however it came');
  for (const key of ['title', 'on', 'ask', 'asked', 'given', 'allow', 'open', 'change']) assert.ok(STRINGS['access.' + key], `the menu's strings have its ${key} text`);
  assert.match(STRINGS['access.asked'], /Accessibility/, 'the name macOS shows');
  assert.match(STRINGS['access.open'], /System Settings/, 'the button says where it goes');
});
