import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { setImmediate } from 'node:timers/promises';
import { design, startLive } from './live-runtime.mjs';

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc');
async function forget() {
  for (let i = 0; i < 3; i++) {
    await setImmediate();
    collect();
  }
}

test('completed groups release former members even while the first companion stays', async () => {
  const live = await startLive({
    designs: { bit: design('bit'), duck: design('duck'), clawd: design('clawd') },
    options: { alive: false, companions: ['bit', 'duck', 'clawd'] },
  });
  const { runtime, all, until, cast } = live;
  const idle = () => cast.every(me => me.idle);
  async function meet(a, b) {
    let played = false;
    runtime.commands.runPair(all[a], all[b], async () => { played = true; });
    assert.ok(await until(() => played && idle()), `${a} and ${b} finish their meeting`);
  }
  try {
    assert.ok(await until(idle));
    await meet('bit', 'duck');
    await meet('duck', 'clawd');
    const former = [new WeakRef(all.duck), new WeakRef(all.clawd)];
    await runtime.replaceDesign('duck', design('duck'));
    runtime.removeDesign('clawd');
    assert.ok(await until(idle));
    await forget();
    assert.deepEqual(former.map(ref => ref.deref()?.design.id), [undefined, undefined]);
    assert.ok(cast.includes(all.bit));
  } finally { await live.stop(); }
});

test('destroy releases the last runtime without another runtime being created', async () => {
  async function destroyedRuntime() {
    const live = await startLive({ designs: { bit: design('bit') },
      options: { alive: false, companions: [] } });
    const ref = new WeakRef(live.all);
    await live.stop();
    return ref;
  }
  const all = await destroyedRuntime();
  await forget();
  assert.equal(all.deref(), undefined);
});
