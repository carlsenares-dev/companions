// The menu, the editor and the companions run in whatever browser is there: on a Mac the app uses the system's own, and that is
// as old as the system (macOS 13). A function that came later stops the page where it's called, and no other test sees it:
// Node and the browsers here are newer. So the code that runs in a page is read for those that Safari 16.4 doesn't have.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../', import.meta.url), FOLDERS = ['ui', 'maker', 'engine', 'runtime', 'web', 'preview', 'desktop/app'];
const TOO_NEW = {
  'Object.groupBy, Map.groupBy (17.4)': /\b(?:Object|Map)\.groupBy\b/,
  'Promise.withResolvers (17.4), Promise.try (18.2)': /\bPromise\.(?:withResolvers|try)\b/,
  'the sets\u2019 union, intersection, \u2026 (17)': /\.(?:union|intersection|symmetricDifference|isSubsetOf|isSupersetOf|isDisjointFrom)\(/,
  'functions of iterators (18.4)': /\.(?:keys|values|entries)\(\)\s*\.(?:map|filter|flatMap|find|some|every|reduce|forEach|toArray|take|drop)\(|\bIterator\.(?:from|prototype)\b/,
  'URL.canParse (17), URL.parse (18)': /\bURL\.(?:canParse|parse)\(/,
  'RegExp.escape (18.2)': /\bRegExp\.escape\b/,
  'Uint8Array\u2019s toBase64, toHex and back (18.2)': /\.(?:toBase64|toHex)\(|\bUint8Array\.from(?:Base64|Hex)\b/,
};
const code = folder => readdirSync(new URL(`${folder}/`, root), { recursive: true, withFileTypes: true })
  .filter(one => one.isFile() && one.name.endsWith('.js') && !/\/(?:node_modules|dist|test)(?:\/|$)/.test(one.parentPath))
  .map(one => `${one.parentPath}/${one.name}`);
const found = text => Object.keys(TOO_NEW).filter(name => TOO_NEW[name].test(text.replace(/^\s*\/\/.*$/gm, '')));

test('nothing that runs in a page needs a newer Safari than 16.4', () => {
  const wrong = [];
  let read = 0;
  for (const folder of FOLDERS) for (const file of code(folder)) { read++; for (const name of found(readFileSync(file, 'utf8'))) wrong.push(`${file.slice(root.pathname.length)}: ${name}`); }
  assert.ok(read > 200, `${read} files were read`);
  assert.deepEqual(wrong, []);
});

test('it finds them', () => {
  for (const text of ['Object.groupBy(list, one => one)', 'const { promise } = Promise.withResolvers();', 'a.union(b)', '[...map.keys().map(one => one)]', 'URL.canParse(text)', 'RegExp.escape(text)', 'bytes.toBase64()'])
    assert.equal(found(text).length, 1, text);
  assert.deepEqual(found('  // Object.groupBy would do\n[...map.keys()].map(one => one); toBase64(bytes);'), []);
});
