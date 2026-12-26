// Where the live test has files saved (live/places.mjs), and what the system notes about a crash or a hang
// (live/reports.mjs), on real folders of the test's own.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { bytesOf, placesIn } from './live/places.mjs';
import { reportsAbout } from './live/reports.mjs';

function folderFor(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'live-places-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  return folder;
}

test('each folder is empty at first, and its files are read to the byte', t => {
  const places = placesIn(path.join(folderFor(t), 'saved')), folder = places.fresh('one');
  assert.deepEqual(places.names(folder), []);
  assert.throws(() => places.fresh('one'), /EEXIST/);
  places.write(folder, 'b.json', 'b');
  fs.writeFileSync(path.join(folder, 'a.json'), Buffer.from([0x7b, 0xc3, 0xa9, 0xff, 0x0d, 0x0a]));
  assert.deepEqual(places.names(folder), ['a.json', 'b.json']);
  assert.equal(places.read(folder, 'a.json'), '{\xc3\xa9\xff\r\n');
  assert.equal(places.read(folder, 'c.json'), null);
  assert.equal(bytesOf(folder), null);
});

test('a locked folder takes no new file, but what is in it can be read and written to, and at the end none is locked', t => {
  const places = placesIn(path.join(folderFor(t), 'saved')), folder = places.fresh('one'), adds = () => fs.writeFileSync(path.join(folder, 'new'), '');
  places.write(folder, 'old', 'before');
  if (!places.lock(folder)) { t.skip('an administrator may write anywhere'); return; }
  try {
    assert.throws(adds, /EACCES|EPERM/);
    places.write(folder, 'old', 'after');
  } finally { places.end(); }
  assert.deepEqual(places.names(folder), ['old']);
  assert.equal(places.read(folder, 'old'), 'after');
  adds();
  assert.deepEqual(places.names(folder), ['new', 'old']);
});

test('a file that ended up in one of the usual folders is found and taken away, and whatever was there before stays', t => {
  const folder = folderFor(t), base = path.join(folder, 'saved'), [home, other] = ['home', 'other'].map(name => path.join(folder, name));
  for (const one of [home, other]) { fs.mkdirSync(one); fs.writeFileSync(path.join(one, 'Pebble.companion.json'), 'theirs'); }
  const places = placesIn(base, { usual: [home, path.join(folder, 'not there')] }), starts = ['Pebble.companion', '.companions-12-'];
  const own = places.fresh('own');
  for (const at of [other, own, 'Documents', '']) places.opensIn(at);
  assert.deepEqual(places.lookedIn(), [home, path.join(folder, 'not there'), other]);
  assert.deepEqual(places.strays(starts), []);
  for (const [at, name] of [[home, 'Pebble.companion (2).json'], [home, 'letter.txt'], [other, '.companions-12-1.tmp'], [other, '.companions-123-1.tmp'], [own, 'Pebble.companion.json']]) places.write(at, name, 'new');
  fs.mkdirSync(path.join(home, 'Pebble.companions'));
  assert.deepEqual(places.strays(starts), [{ folder: home, name: 'Pebble.companion (2).json' }, { folder: other, name: '.companions-12-1.tmp' }]);
  assert.deepEqual(places.clearStrays(starts), [path.join(home, 'Pebble.companion (2).json'), path.join(other, '.companions-12-1.tmp')]);
  assert.deepEqual(places.strays(starts), []);
  assert.deepEqual([home, other, own].map(places.names), [['Pebble.companion.json', 'Pebble.companions', 'letter.txt'], ['.companions-123-1.tmp', 'Pebble.companion.json'], ['Pebble.companion.json']]);
  assert.equal(places.read(home, 'Pebble.companion.json'), 'theirs');
});

test("in somebody's documents nothing of theirs is touched, and nothing of the test's stays", t => {
  const folder = folderFor(t), base = path.join(folder, 'saved'), documents = path.join(folder, 'Documents');
  assert.equal(placesIn(base).documents, null);
  assert.equal(placesIn(base, { documents }).documents, null, 'there is no such folder');
  fs.mkdirSync(documents);
  const places = placesIn(base, { documents }), { name } = places.documents;
  for (const one of ['theirs.json', '.companions-12-1.tmp', '.companions-123-1.tmp', name]) fs.writeFileSync(path.join(documents, one), '');
  assert.equal(placesIn(base, { documents }).documents, null, 'a file with that name is there already');
  places.clearDocuments(12);
  assert.deepEqual(fs.readdirSync(documents).sort(), ['.companions-123-1.tmp', 'theirs.json']);
});

test('only reports about that program count, and only new ones', t => {
  const folder = folderFor(t), since = Date.now() - 60000;
  const named = (system, program, names) => {
    const folders = [path.join(folder, system), path.join(folder, 'not there')];
    fs.mkdirSync(folders[0]);
    for (const name of names) fs.writeFileSync(path.join(folders[0], name), '');
    fs.utimesSync(path.join(folders[0], names[0]), new Date(since - 1000), new Date(since - 1000));
    return reportsAbout(program, since, { system, folders }).sort();
  };
  assert.deepEqual(named('darwin', '/x/Contents/MacOS/companions', ['companions-2030-01-01-100000.ips', 'companions-2030-01-01-120000.ips', 'companions_2030-01-01-120001_Mac.hang', 'companionsd-2030-01-01-120000.ips', 'other-2030-01-01-120000.ips']),
    ['companions-2030-01-01-120000.ips', 'companions_2030-01-01-120001_Mac.hang']);
  assert.deepEqual(named('win32', 'x/companions.exe', ['AppCrash_companions.exe_1', 'AppHang_companions.exe_2', 'AppCrash_companions.exe_3', 'AppCrash_other.exe_4', 'Critical_x_5']),
    ['AppCrash_companions.exe_3', 'AppHang_companions.exe_2']);
});
