// What the app writes itself, without a page (src-tauri/src/texts.rs): its language is found by the pages' rule,
// and its texts are among everybody's, in every language.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, matchLanguage } from '../../engine/i18n.js';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..'), i18n = resolve(desktop, '../i18n');
const read = file => JSON.parse(readFileSync(file, 'utf8'));

test("the app's rule for the language is the pages' rule", () => {
  // The same cases as in texts.rs.
  const cases = read(join(desktop, 'tests/language-cases.json'));
  for (const [tags, expected] of cases) assert.equal(matchLanguage(tags), expected, JSON.stringify(tags));
  assert.deepEqual(new Set(cases.map(([, code]) => code)), new Set(Object.keys(LANGUAGES)), 'every language is found by one');
});

test('the languages with a table, which the app takes its own from, are the languages there are', () => {
  const tables = readdirSync(i18n).filter(file => file.endsWith('.json')).map(file => file.slice(0, -'.json'.length));
  assert.deepEqual(new Set(['en', ...tables]), new Set(Object.keys(LANGUAGES)));
});

test('every text the app writes itself is in every table', () => {
  const keys = [...readFileSync(join(desktop, 'src-tauri/src/texts/keys.rs'), 'utf8').matchAll(/^ {4}[A-Z_]+ = "([^"]+)";$/gm)].map(m => m[1]);
  assert.ok(keys.length > 20 && keys.includes('menu.tray.quit') && keys.includes('menu.move.ask'), keys.join(', '));
  for (const code of Object.keys(LANGUAGES)) {
    const file = join(i18n, code === 'en' ? 'source/en.json' : code + '.json');
    assert.ok(existsSync(file), file);
    const table = read(file);
    for (const key of keys) assert.ok(typeof table[key] === 'string' && table[key].trim(), `${code} lacks ${key}`);
  }
});
