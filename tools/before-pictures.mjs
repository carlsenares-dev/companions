import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

if (process.env.FORMER) {
  registerHooks({
    load(url, context, next) {
      for (const file of ['picture-file', 'picture-reader', 'skin/file']) if (url.endsWith('/maker/' + file + '.js')) {
        return { shortCircuit: true, format: 'module', source: readFileSync('tools/former-' + file.replace('/', '-') + '.js', 'utf8') };
      }
      return next(url, context);
    }
  });
} else {
  for (const [file, name] of [['picture-file', 'pictures and skins check'], ['picture-file', 'after a minute a new decoder'], ['picture-reader', 'a large picture never'], ['ways-in', 'nothing to draw: one line']]) {
    const result = spawnSync(process.execPath, ['--import', './tools/before-pictures.mjs', '--test', '--test-reporter=tap', '--test-name-pattern=' + name, 'tools/' + file + '.test.mjs'], { encoding: 'utf8', env: { ...process.env, FORMER: '1' } });
    console.log(result.stdout, result.stderr);
    assert.equal(result.status, 1);
    assert.ok(result.stdout.includes('not ok 1 - ' + name));
    assert.match(result.stdout, /ERR_ASSERTION/);
  }
}
