import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('NSIS refuses Windows builds below the minimum documented for the x64 installer', () => {
  const { bundle } = JSON.parse(read('../src-tauri/tauri.conf.json'));
  const hooks = read(`../src-tauri/${bundle.windows.nsis.installerHooks}`);
  const check = hooks.match(/^Section "-Windows version"\r?\n([\s\S]*?)^SectionEnd/m)?.[1];
  assert.ok(check, 'a mandatory installer section runs before the WebView2 section');
  const floor = check.match(/\$\{IfNot\} \$\{AtLeastBuild\} (\d+)/)?.[1];
  assert.equal(floor, '16299');
  const requirement = `Windows 10 version 1709 (build ${floor}) or later`;
  assert.match(check, /\$\{IfNot\} \$\{AtLeastBuild\} 16299\s+; ERROR_OLD_WIN_VERSION\s+SetErrorLevel 1150\s+Quit\s+\$\{EndIf\}/);
  for (const path of ['../../README.md', '../README.md']) {
    assert.ok(read(path).includes(requirement), path);
  }
});
