// LICENSES.txt (tools/licenses.mjs): it holds every license text there is, and the website's build
// puts it next to the script (the desktop's: desktop/tests/stage.test.mjs). Needs `npm ci` in web/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { licenses } from './licenses.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-licenses-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
};

test('it holds LICENSE, NOTICE.md and the license text of every companion that has one', () => {
  const all = licenses(), files = fs.globSync('companions/*/LICENSE.txt', { cwd: ROOT }).map(f => f.split(path.sep).join('/'));
  assert.ok(files.includes('companions/duke/LICENSE.txt'));
  for (const file of ['LICENSE', 'NOTICE.md', ...files]) {
    assert.ok(all.includes(`\n${file}\n`), `${file} is named above its text`);
    assert.ok(all.includes(fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n').trim()), `the text of ${file}`);
  }
});

test('every place that names the license of the code names the one in LICENSE', () => {
  const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8'), ID = 'AGPL-3.0-only';
  assert.match(read('LICENSE'), /^\s*GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/);
  for (const file of ['web/package.json', 'desktop/package.json']) assert.equal(JSON.parse(read(file)).license, ID, file);
  assert.ok(read('desktop/src-tauri/Cargo.toml').includes(`\nlicense = "${ID}"\n`));
  assert.ok(read('README.md').includes(`(${ID})`));
  assert.ok(read('NOTICE.md').includes('[GNU Affero General Public License v3.0 only](LICENSE)'));
});

test('a new text comes along on its own, a build adds its own parts, and a missing text stops the build', t => {
  const root = temp(t), write = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  write('LICENSE', 'the code\r\nits second line\r\n');
  write('NOTICE.md', 'Rex: [its notice](companions/rex/LICENSE.txt)');
  write('companions/index.json', '["rex"]');
  write('companions/rex/design.json', '{}');
  assert.throws(() => licenses({ root }), /companions\/rex\/LICENSE\.txt/);
  write('companions/rex/LICENSE.txt', 'keep this notice');
  const all = licenses({ root, more: [{ title: 'a part', text: 'its terms' }] });
  const at = ['the code\nits second line', 'Rex: ', 'keep this notice', 'a part', 'its terms'].map(text => all.indexOf(text));
  assert.ok(at.every((place, i) => place > (at[i - 1] ?? 0)), `all there, in this order: ${at}`);
});

test("the website's build puts it next to the script, whose first line names it", t => {
  const out = path.join(temp(t), 'companions.min.js');
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', out], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  assert.equal(fs.readFileSync(path.join(path.dirname(out), 'LICENSES.txt'), 'utf8'), licenses());
  assert.match(fs.readFileSync(out, 'utf8').split('\n')[0], /^\/\*!.*AGPL-3\.0-only.*source: https:\/\/github\.com\/carlsenares-dev\/companions .*LICENSES\.txt/, 'and says whose it is and where its source is');
});

test("the website's build stops when the script would have its name", t => {
  for (const name of ['LICENSES.txt', 'licenses.txt']) {
    const folder = temp(t), build = spawnSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, name)], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(build.status, 1, name);
    assert.match(build.stderr, /give the script another name/);
    assert.deepEqual(fs.readdirSync(folder), [], 'nothing written');
  }
});
