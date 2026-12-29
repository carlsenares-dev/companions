// The checks' hidden browser (web/test/harness.mjs) goes with the check that started it, also when that one is killed and
// can't clean up any more. Left alone it would go on at full speed, where nobody sees it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const harness = new URL('../web/test/harness.mjs', import.meta.url).href;
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
async function until(ok, ms) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise(r => setTimeout(r, 100))) if (ok()) return true;
  return ok();
}
// A check that opens a page and stays there until it is told to end.
const CHECK = `
  import { launchBrowser, openTarget } from ${JSON.stringify(harness)};
  const browser = await launchBrowser(), page = await openTarget(browser.cdp);
  const { result } = await page.send('Runtime.evaluate', { expression: '"\u00e4".repeat(300000)', returnByValue: true });
  console.log(browser.pid, result.value.length);
  process.stdin.once('data', async () => { await browser.close(); process.stdin.destroy(); });
`;
async function started() {
  const check = spawn(process.execPath, ['--input-type=module', '-e', CHECK], { stdio: ['pipe', 'pipe', 'inherit'] });
  const said = await new Promise((resolve, reject) => { check.stdout.once('data', d => resolve(String(d))); check.once('exit', code => reject(new Error(`the check quit (${code})`))); });
  const [pid, length] = said.trim().split(' ').map(Number);
  assert.equal(length, 300000);
  assert.ok(alive(pid), 'the browser runs');
  return { check, pid };
}

test('a check that is killed takes its browser along', async () => {
  const { check, pid } = await started();
  check.kill('SIGKILL');
  assert.ok(await until(() => !alive(pid), 15000), 'the browser still runs 15 s later');
});

test('a check that ends closes its browser and ends itself', async () => {
  const { check, pid } = await started();
  const ended = new Promise(resolve => check.once('exit', resolve));
  check.stdin.write('end');
  assert.equal(await ended, 0);
  assert.ok(!alive(pid), 'the browser is gone');
});

// (Frozen, it can't answer the friendly end, like one that is stuck. Windows can't freeze a process, and ends one for good at once.)
test('a check that ends takes along a browser that is stuck', { skip: process.platform === 'win32' }, async () => {
  const { check, pid } = await started();
  try {
    process.kill(pid, 'SIGSTOP');
    const ended = new Promise(resolve => check.once('exit', resolve));
    check.stdin.write('end');
    assert.equal(await ended, 0);
    assert.ok(await until(() => !alive(pid), 2000), 'the browser is gone');
  } finally { if (alive(pid)) process.kill(pid, 'SIGKILL'); }
});
