// The exchange after the password prompt. The file manager and renames see only these folders. What macOS's
// own do with the same script is in src-tauri/src/macos/installing_outside.rs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const script = readFileSync(new URL('../src-tauri/src/macos/exchange.js', import.meta.url), 'utf8');

function desktop(change = {}, swaps = true, during = () => {}) {
  const running = { device: '1', inode: '9007199254740992', version: '1.0.0', id: 'test.app' };
  const folders = { target: { ...running, ...change }, next: { ...running, inode: '20', version: '2.0.0' } };
  const moves = [];
  const dict = entries => ({ objectForKey: key => entries[key] });
  const $ = {
    NSFileType: 'type', NSFileTypeDirectory: 'directory', NSFileSystemNumber: 'device', NSFileSystemFileNumber: 'inode',
    NSFileManager: { defaultManager: {
      attributesOfItemAtPathError(path) {
        const { device, inode } = folders[path];
        return dict({ type: 'directory', device: { stringValue: device }, inode: { stringValue: inode } });
      },
      removeItemAtPathError(path) { delete folders[path]; },
    } },
    NSDictionary: { dictionaryWithContentsOfFile(path) {
      const { id, version } = folders[path.split('/')[0]];
      return dict({ CFBundleIdentifier: id, CFBundleShortVersionString: version });
    } },
    renamex_np(from, to, how) {
      if (!moves.length) during(folders);
      moves.push([from, to]);
      if (how === 2) {
        if (!swaps) return -1;
        [folders[from], folders[to]] = [folders[to], folders[from]];
      } else {
        assert.equal(how, 4);
        if (folders[to]) return -1;
        folders[to] = folders[from];
        delete folders[from];
      }
      return 0;
    },
  };
  const run = runInNewContext(script + '\nrun', { $, ObjC: { import() {}, unwrap: v => v } });
  return { folders, moves, install: () => run(['target', 'next', '1', running.inode, '1.0.0', '20', '2.0.0', running.id]) };
}

test('a change during authorization prevents even the first rename', () => {
  for (const change of [{ device: '2' }, { inode: '9007199254740993' }, { version: '3.0.0' }, { id: 'another.app' }]) {
    const { install, moves } = desktop(change);
    assert.throws(install, /destination changed/);
    assert.deepEqual(moves, []);
  }
});

test('a different bundle displaced by the exchange goes back intact', () => {
  const { install, folders } = desktop({}, true, files => { files.target.version = '3.0.0'; });
  assert.throws(install, /displaced copy changed/);
  assert.equal(folders.target.version, '3.0.0');
  assert.equal(folders.next.version, '2.0.0');
});

test('the authorized exchange accepts the original bundle', () => {
  const { install, folders } = desktop();
  install();
  assert.equal(folders.target.version, '2.0.0');
  assert.deepEqual(Object.keys(folders), ['target']);
});

test('an unavailable authorized swap never moves the installed bundle aside', () => {
  const { install, folders, moves } = desktop({}, false);
  assert.throws(install, /Cannot exchange the apps/);
  assert.deepEqual(moves, [['next', 'target']]);
  assert.equal(folders.target.version, '1.0.0');
  assert.equal(folders.next.version, '2.0.0');
});
