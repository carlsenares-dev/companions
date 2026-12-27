// Exercise each assertion with a broken delivery, restoring the original between runs.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const move = 'engine/abilities/express.js', design = 'companions/hermes/design.json';
function check(name, pattern, was, becomes, expected = 1, file = move) {
  const clean = readFileSync(file, 'utf8');
  assert.ok(clean.includes(was), name);
  try {
    writeFileSync(file, clean.replace(was, becomes));
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=' + pattern, 'tools/ultra-hermes.test.mjs'], { encoding: 'utf8', timeout: 50000, maxBuffer: 8 * 1024 * 1024 });
    const caught = r.stdout?.match(/^not ok \d+ - .*$/gm) || [];
    console.log(name, caught.length, caught[0]);
    if (r.status !== 1 || caught.length !== expected || !/ERR_ASSERTION|Expected values to be strictly|Expected values to be reference-equal|Expected values to be strictly deep-equal/.test(r.stdout)) {
      console.log(r.stdout?.slice(-1700), r.stderr?.slice(-500));
      process.exitCode = 1;
    }
  } finally { writeFileSync(file, clean); }
}
check('double blow', 'all deliveries at once', 'letter.taken = strike', 'strike(letter.foe); letter.taken = strike', 14);
check('interrupted pose', 'cut short', 'letter.release(true);\n    restore();', 'letter.release(true);\n    if (ms === END) restore();');
check('unsigned delivery', 'only an accepted', 'strike(letter.foe) && !letter.gone', '(strike(letter.foe), true)');
check('moved spectator', 'a bystander leaving', 'gen !== foe.gen || ', '');
check('missing owner', 'herald changes colors', "kind: 'express', owner: me", "kind: 'express', owner: null");
check('missed hat', 'parcel stops above', 'if (foe.rig) {', 'if (false) {');
check('wing below floor', 'answering parcel', 'dir * lerp(-Math.PI / 2, 0.14, part(y, 3 * size, 34 * size))', '-dir * Math.PI / 2');
check('cost', 'peak screen calls', 'if (!k) return;', 'if (!k) return; for (let i=0; i<6000; i++) env.ctx.fillRect(0,0,1,1);');
check('lost favor', 'duel favors Hermes', '"god": true', '"god": false', 1, design);
const { collect } = await import('./strings.mjs');
const { entries } = await collect();
const recorded = JSON.parse(readFileSync('i18n/source/en.json', 'utf8'));
assert.equal(entries.get('ability.express').text, recorded['ability.express']);
console.log('English catalog matches', recorded['ability.express']);

// Build the same page twice, once without the special delivery.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
const build = () => {
  const folder = mkdtempSync(join(tmpdir(), 'bit-'));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', join(folder, 'c.js')], {stdio:'ignore'});
  const parts = join(folder, 'companions');
  const file = readdirSync(parts).find(name => /^fights-.*\.js$/.test(name));
  const text = readFileSync(join(parts, file));
  console.log('Shared fight file', file, gzipSync(text).length, 'bytes gzip');
  return text;
};
const withMove = build(), original = readFileSync(design, 'utf8');
try {
  const old = original.replace(', "ultra": "express"', '');
  assert.notEqual(old, original);
  writeFileSync(design, old);
  assert.ok(withMove.equals(build()));
  console.log('Shared fight file byte-identical with and without Special delivery');
} finally { writeFileSync(design, original); }
