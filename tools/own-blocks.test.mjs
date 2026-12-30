import { settle } from './lib/skin-windows.mjs';
import { world } from './lib/skin-hosts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { readFileSync } from 'node:fs';
import { blockChoice } from '../engine/made-name.js';
import { EVERYONE, readKept } from '../engine/made-file.js';
import { writeBlock } from '../engine/own-file.js';
import { firstFiles } from '../runtime/first-files.js';
import { bindMade } from '../runtime/made.js';

const text = readFileSync(new URL('./blocks/stripe.json', import.meta.url), 'utf8');
const { block } = JSON.parse(text), { id } = block, choice = blockChoice(id);

test('the first frame does not wait for a block', () => {
  const who = 'my-000000000003';
  assert.deepEqual(firstFiles([who], [{ id }, { id: who }], { get: () => JSON.stringify({ block: choice }) }).get(who), new Set([who]));
});

for (const host of ['app', 'preview']) test(host + ' imports one block for both windows and follows replacement, deletion and undo', async t => {
  const w = world(host), a = await w.open(), b = await w.open();
  t.after(() => { for (const window of [...w.windows]) window.close(); });
  const { blocks, runtime, made } = a;
  for (const broken of [text.replace('everyone', 'bit'), text.replace('bbbbbbbbbb', '.........'), text.replace('#b5483a', 'red')]) {
    assert.equal(readKept(broken).problem, 'refused');
    assert.equal((await made.takeIn(broken)).refused.code, 'refused');
  }
  assert.equal((await made.takeIn(text)).id, id);
  await settle();
  for (const page of [a, b]) assert.deepEqual(page.runtime.blocks, [block]);
  runtime.setCompanion('bit', { block: choice });
  runtime.later.set('cat', {});
  runtime.setPreference('companion.cat', JSON.stringify({ block: choice }));
  runtime.later.set('ghost2', {});
  runtime.setPreference('companion.ghost2', JSON.stringify({ block: id }));
  assert.deepEqual(blocks.users().get(id).sort(), ['bit', 'cat']);
  const rev = made.otherFiles().find(one => one.id === id).rev;
  const changed = text.replace('#b5483a', '#abcdef');
  await bindMade(runtime, a.host).save(id, changed, rev);
  await settle();
  for (const page of [a, b]) assert.equal(page.runtime.blocks[0].colors.a, '#abcdef');
  const gone = await blocks.remove(EVERYONE, id);
  await settle();
  assert.deepEqual(b.runtime.blocks, []);
  assert.equal(runtime.getCompanion('bit').block, choice);
  assert.equal((await blocks.restore(EVERYONE, id, gone.rev)).id, id);
  await settle();
  assert.equal(b.runtime.blocks[0].colors.a, '#abcdef');
  const copy = await blocks.copy(EVERYONE, id);
  assert.notEqual(copy.id, id);
  assert.equal(copy.name, 'Stripe 2');
  assert.equal(runtime.getCompanion('bit').block, choice);
  assert.deepEqual(blocks.get(copy.id).rows, block.rows);
  const locked = '  ' + writeBlock({ block: { ...block, extra: true, id: 'my-000000000002' } });
  const answer = await made.takeIn(locked);
  assert.equal(answer.id, 'my-000000000002');
  assert.equal((await blocks.copy(EVERYONE, answer.id)).refused.code, 'newer');
  const file = await blocks.saveFile(EVERYONE, answer.id);
  assert.equal(w.app ? w.app.savedAs.at(-1) : file.text, locked);
});

test('fifty blocks, including copies and ones restored from Recently deleted', async t => {
  const w = world('preview'), { blocks, made, drafts, close } = await w.open();
  t.after(close);
  const add = n => made.takeIn(writeBlock({ block: { ...block, id: 'my-' + String(n).padStart(12, '0') } }));
  for (let n = 1; n <= 50; n++) assert.ok((await add(n)).id);
  assert.equal((await add(51)).refused.code, 'too-many');
  assert.equal((await blocks.copy(EVERYONE, id)).refused.code, 'too-many');
  await blocks.remove(EVERYONE, id);
  const [gone] = (await drafts.deleted()).rows;
  assert.ok((await add(51)).id);
  assert.equal((await drafts.restoreDeleted(gone)).refused.code, 'too-many');
  assert.equal(blocks.list().blocks.length, 50);
});
