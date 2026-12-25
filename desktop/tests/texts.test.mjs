// What the app writes itself, without a page (src-tauri/src/texts.rs): its language is found by the pages' rule,
// and its texts are among everybody's, in every language. And what others write for it: macOS and the Windows
// installer know the same languages.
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

test('macOS knows which languages the app has', () => {
  const plist = readFileSync(join(desktop, 'src-tauri/Info.plist'), 'utf8');
  const listed = plist.match(/<key>CFBundleLocalizations<\/key>\s*<array>(.*?)<\/array>/s)?.[1] ?? '';
  assert.deepEqual([...listed.matchAll(/<string>(.*?)<\/string>/g)].map(m => m[1]).sort(), Object.keys(LANGUAGES).sort());
});

test("the Windows installer has the app's languages, English for any other, and asks nobody for one", () => {
  // By NSIS's names for them. Tauri has its installer's sentences in each of these.
  const names = { en: 'English', de: 'German', es: 'Spanish', fr: 'French', it: 'Italian', ja: 'Japanese', ko: 'Korean', 'pt-BR': 'PortugueseBR',
    ru: 'Russian', 'zh-Hans': 'SimpChinese' };
  const { languages, displayLanguageSelector } = read(join(desktop, 'src-tauri/tauri.conf.json')).bundle.windows.nsis;
  assert.deepEqual([...languages].sort(), Object.keys(LANGUAGES).map(code => names[code]).sort());
  assert.equal(languages[0], 'English', 'the first one is for a Windows in any other language');
  assert.equal(displayLanguageSelector, false);
});

test("the app's additions to the Windows installer say nothing, and keep its language for the uninstaller", () => {
  const hooks = readFileSync(join(desktop, 'src-tauri/windows/hooks.nsh'), 'utf8').replace(/^\s*;.*$/gm, '');
  assert.doesNotMatch(hooks, /MessageBox|DetailPrint|LangString|Abort/, 'a sentence would need every language');
  // Without it the uninstaller of a silently installed copy asks for a language first (MUI_UNGETLANGUAGE).
  assert.match(hooks, /!macro NSIS_HOOK_POSTINSTALL\s+WriteRegStr HKCU "\$\{MANUPRODUCTKEY\}" "Installer Language" \$LANGUAGE\s+!macroend/);
});
