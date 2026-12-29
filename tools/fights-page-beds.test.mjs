import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, play } from './lib/page-fight.mjs';
const { read, rowsFor, settled, thingsFor, write } = await import('../preview/fights/choices.js');

const pair = { left: 'skin-gardener', right: 'skin-keeper', do: 'beds' };
const requests = {
  any: null, dynamite: 'dynamite', fireball: 'fire ball', jump: 'leapt', blastjump: 'rode the blast',
  drink: 'drank', fruit: 'ate', bow: 'shot', rod: 'shot', fall: null,
};

test('beds are offered for two skins and the rows survive a shared address', () => {
  assert.ok(thingsFor(designs, pair).some(q => q.id === 'beds'));
  const mixed = { ...pair, right: 'bit' };
  assert.ok(thingsFor(designs, mixed).every(q => q.id !== 'beds'));
  assert.equal(settled(designs, mixed).do, 'fight');
  for (const desk of ['wide', 'narrow']) {
    const c = settled(designs, { ...pair, brings: 'fall', covers: 'glass', third: 'bit' }, desk);
    assert.deepEqual(settled(designs, read(write(designs, c)), desk), c);
    assert.equal(c.on, 'window');
    assert.equal(c.third, null);
    assert.deepEqual(Object.keys(rowsFor(designs, c)), ['brings', 'covers']);
    assert.deepEqual(rowsFor(designs, c).brings.map(o => o.id), Object.keys(requests));
    assert.deepEqual(rowsFor(designs, c).brings.filter(o => o.disabled).map(o => o.id), ['dynamite', 'blastjump']);
    for (const brings of ['dynamite', 'blastjump']) {
      const explosive = settled(designs, { ...c, brings }, desk);
      assert.equal(explosive.covers, 'any');
      assert.equal(explosive.on, 'floor');
      assert.deepEqual(rowsFor(designs, explosive).covers.filter(o => o.disabled).map(o => o.id), ['glass']);
    }
    const other = settled(designs, { ...c, do: 'weapon' }, desk);
    assert.deepEqual([other.brings, other.covers], ['any', 'any']);
    assert.ok(!write(designs, other).includes('brings='));
  }
});

for (const desk of ['wide', 'narrow']) {
  for (const [brings, what] of Object.entries(requests)) test(`${desk}: ${brings}, 20 fights`, { timeout: 180000 }, async () => {
    const drawn = new Set();
    for (let n = 1; n <= 20; n++) {
      const saw = await play({ ...pair, brings }, { desk, seed: String(n) });
      const at = `${desk}: ${write(designs, saw.c)}`;
      assert.deepEqual(saw.errors, [], at);
      assert.equal(saw.beds?.on, brings === 'fall' ? 'browser:top' : 'floor', at);
      assert.ok(saw.result && !saw.result.off, at);
      assert.equal(saw.asked.ends, null, at);
      assert.equal(saw.asked.kinds, null, at);
      const picked = saw.asked.brings?.[0];
      drawn.add(picked);
      if (brings === 'any') {
        assert.equal(saw.asked.brings, null, at);
        continue;
      }
      const event = saw.beds.told.find(e => e.what === (brings === 'fall' ? picked === 'save' ? 'saved' : 'fell' : what)
        && (what !== 'shot' || e.kind === brings) && (what !== 'drank' || e.name === picked));
      assert.ok(event?.t <= 16000, `${at}: ${picked} after ${event?.t ?? 'no event'} ms; ${saw.beds.told.map(e => e.what).join(', ')}`);
    }
    if (brings === 'drink') assert.deepEqual([...drawn].sort(), ['leap', 'speed', 'unseen']);
    if (brings === 'fall') assert.deepEqual([...drawn].sort(), ['fall', 'save']);
  });
}

test('the chosen cover goes on both beds', { timeout: 120000 }, async () => {
  for (const { id: covers } of rowsFor(designs, settled(designs, pair)).covers.slice(1)) {
    const saw = await play({ ...pair, covers });
    assert.deepEqual(saw.errors, [], covers);
    assert.deepEqual(saw.beds?.kinds, [covers, covers], covers);
    assert.ok(saw.result && !saw.result.off, covers);
  }
});
