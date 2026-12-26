// Which language 'auto' takes, and what the menu's list of languages says about it (runtime/language.js, ui/languages.js).
//   node --test tools/language.test.mjs
import { openPage } from './lib/pretend-page.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchLanguage } from '../engine/i18n.js';
import { createLanguage } from '../runtime/language.js';
import { languageList } from '../ui/languages.js';

const german = () => ['de-AT', 'en'], from = given => { const { system, systemFrom } = createLanguage({ preferred: german, ...given }); return [system(), systemFrom()]; };

test('the language a page says it’s in goes before the browser’s, and the browser’s counts when it says none there is', () => {
  assert.deepEqual(from({}), ['de', 'system']);
  assert.deepEqual(from({ page: () => ['fr-CA'] }), ['fr', 'page']);
  assert.deepEqual(from({ page: () => [undefined, 'en'] }), ['en', 'page'], 'an English page, on a German computer');
  for (const page of [() => [undefined, ''], () => ['nl', 'zh-TW'], () => null, () => { throw new Error('no page'); }]) assert.deepEqual(from({ page }), ['de', 'system']);
  assert.deepEqual(from({ preferred: () => ['nl'] }), ['en', 'system']);
  assert.deepEqual(from({ preferred: () => { throw new Error('none'); } }), ['en', 'system']);
});

test('nothing that fits is English, or what somebody asks for', () => {
  assert.deepEqual([matchLanguage(['nl']), matchLanguage(), matchLanguage(['nl'], null), matchLanguage(['nl', 'it'], null)], ['en', 'en', null, 'it']);
});

test('the first in the list says whether it follows the page or the system', () => {
  openPage();
  const says = options => languageList({ getOptions: () => ({ language: 'auto', ...options }) }).querySelector('[data-focus="lang:auto"]').textContent;
  assert.equal(says({ systemLanguage: 'de', systemLanguageFrom: 'page' }), 'Like this page (Deutsch)');
  assert.equal(says({ systemLanguage: 'de', systemLanguageFrom: 'system' }), 'Like the system (Deutsch)');
  assert.equal(says({ systemLanguage: 'de' }), 'Like the system (Deutsch)', 'a host with a runtime of its own that says nothing about it');
});
