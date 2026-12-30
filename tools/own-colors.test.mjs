import { settle } from './lib/skin-windows.mjs';
import { design } from './live-runtime.mjs';
import { world } from './lib/skin-hosts.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { EVERYONE, readKept } from '../engine/made-file.js';
import { writeColor } from '../engine/own-file.js';
import { bindMade } from '../runtime/made.js';
import { firstFiles } from '../runtime/first-files.js';
import { colorChoice } from '../engine/skins.js';

const id = 'my-000000000001', other = 'my-000000000002', hex = '#FF6FA8';
const text = more => writeColor({ color: { id, colors: [hex], ...more } });

test('first files include skin and chute colors even on a made companion', () => {
  const who = 'my-000000000003', settings = { skin: colorChoice(id), parachute: { color: colorChoice(other) } };
  const first = firstFiles([who, 'bit'], [{ id }, { id: other }], { get: () => JSON.stringify(settings) });
  assert.deepEqual(first.get(who), new Set([who, id, other]));
  assert.deepEqual(first.get('bit'), new Set([id, other]));
});

for (const host of ['app', 'preview']) test(host + ' keeps one for everybody and follows two windows', async () => {
  const w = world(host);
  try {
    const a = await w.open(), b = await w.open();
    const first = await a.colors.use('bit', hex);
    assert.equal(first.worn, true);
    assert.equal(first.skin, colorChoice(first.id));
    await settle();
    assert.equal(b.runtime.colors[0].id, first.id);
    assert.equal((await b.colors.use('ghost', hex.toLowerCase())).skin, first.skin);
    assert.equal((await b.made.takeIn(text())).id, first.id);
    assert.equal((await b.colors.use('ghost', '#D8343f')).skin, 'red');
    assert.equal(w.made().size, 1);
    await settle();
    a.runtime.setCompanion('bit', { parachute: { color: first.skin } });
    a.runtime.later.set('cat', {});
    a.runtime.setPreference('companion.cat', JSON.stringify({ parachute: { color: first.skin } }));
    assert.deepEqual(a.colors.wearers().get(first.id).sort(), ['bit', 'cat']);
    const gone = await a.colors.remove(EVERYONE, first.id);
    await settle();
    assert.deepEqual(b.runtime.colors, []);
    assert.equal(a.runtime.getCompanion('bit').skin, first.skin);
    assert.equal((await a.colors.restore(EVERYONE, first.id, gone.rev)).id, first.id);
    await settle();
    assert.equal(b.runtime.colors[0].id, first.id);
    assert.equal(w.drafts().size, 0);
    // A replacement outside the editor must reach both windows under the same saved choice.
    const { rev } = a.made.otherFiles().find(one => one.id === first.id);
    await bindMade(a.runtime, a.host).save(first.id, text({ id: first.id, colors: ['#3366BB'] }), rev);
    await settle();
    for (const window of [a, b]) assert.equal(window.runtime.colors[0].colors[0], '#3366BB');
    await a.colors.use('bit', hex);
    const locked = '  ' + text({ moves: 'slide', sparkle: true, colors: [hex, '#112233'] }) + '\n';
    const taken = await a.made.takeIn(locked);
    assert.equal(taken.id, id);
    assert.equal(readKept(locked).locked, true);
    assert.deepEqual(a.colors.get(id).colors, [hex]);
    const file = await a.colors.saveFile(EVERYONE, id);
    assert.equal(w.app ? w.app.savedAs.at(-1) : file.text, locked);
  } finally { for (const window of [...w.windows]) window.close(); }
});

for (const host of ['app', 'preview']) test(host + ' making a deleted color again restores its id for everyone, even after restart', async () => {
  const w = world(host);
  try {
    const first = await w.open();
    const pink = await first.colors.use('bit', hex);
    await first.colors.use('ghost', hex);
    await first.colors.remove(EVERYONE, pink.id);
    // App settings live outside this file store. Keep the saved choice through the restart.
    const next = await w.restart();
    next.runtime.setCompanion('ghost', { skin: pink.skin });
    const answer = await next.colors.use('bit', hex.toLowerCase());
    assert.equal(answer.id, pink.id);
    assert.equal(next.chosen('bit'), pink.skin);
    assert.deepEqual(next.colors.wearers().get(pink.id).sort(), ['bit', 'ghost']);
    assert.deepEqual((await next.drafts.deleted()).rows, []);
    assert.deepEqual([...w.made().keys()], [pink.id]);
  } finally { for (const window of [...w.windows]) window.close(); }
});

test('an opened color needs its own dot if one design turns the preset off', async () => {
  const from = await world('preview').open(), to = await world('preview').open();
  try {
    await from.runtime.addDesign(design('origami'));
    const red = await from.colors.use('origami', '#D8343F');
    assert.equal(red.skin, colorChoice(red.id));
    const file = await from.colors.saveFile(EVERYONE, red.id);
    to.runtime.later.set('origami', design('origami'));
    const kept = await to.made.takeIn(file.text);
    assert.equal(kept.id, red.id);
    assert.equal(to.colors.get(red.id).colors[0], '#D8343F');
    const blue = await to.made.takeIn(text({ colors: ['#3D86E0'] }));
    assert.equal(blue.same, true);
    assert.equal(blue.id, 'blue');
    assert.equal(to.colors.list().colors.length, 1);
  } finally { from.close(); to.close(); }
});

test('same before full, including imports and bringing back', async () => {
  const w = world('preview');
  try {
    const { colors, made, drafts } = await w.open();
    await made.takeIn(text());
    await colors.remove(EVERYONE, id);
    for (let n = 0; n < 50; n++) assert.ok((await colors.use('bit', '#' + String(n).padStart(6, '0'))).worn);
    assert.equal((await colors.use('bit', '#000001')).same, true);
    assert.equal((await colors.use('bit', '#D8343F')).skin, 'red');
    assert.equal((await colors.use('bit', hex)).refused.code, 'too-many');
    assert.equal((await made.takeIn(text({ id: other }))).refused.code, 'too-many');
    assert.equal((await drafts.restoreDeleted((await drafts.deleted()).rows[0])).refused.code, 'too-many');
    assert.equal(w.made().size, 50);
  } finally { for (const window of [...w.windows]) window.close(); }
});
