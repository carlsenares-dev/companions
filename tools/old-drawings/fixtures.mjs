import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EVERYONE, readDraft, readKept, THING } from '../../engine/made-file.js';
import { world } from '../lib/skin-hosts.mjs';

export const companions = ['legs', 'no-legs', 'floats', 'player', 'picture', 'roomy', 'poses'];
export const things = ['skin', 'animation', 'hat', 'color', 'block'];
export const draftIds = {
  'unfinished-companion': 'my-000000000051',
  'unfinished-pointer': 'my-000000000052',
  'unfinished-with-companion': 'my-000000000001',
  'unfinished-companion-gone': 'my-000000000053',
  'unfinished-newer': 'my-000000000054',
  'unfinished-skin': 'my-000000000055',
  'unfinished-animation': 'my-000000000056',
  'unfinished-hat': 'my-000000000057',
};
export const fixture = (name, suffix = 'json') => readFileSync(new URL(`${name}.${suffix}`, import.meta.url), 'utf8');
export const designOf = name => readKept(fixture(name), { source: true }).design;
export const hooks = { kept() {}, changed() {}, release() {} };
export const assertOpened = answer => {
  assert.equal(answer.refused, undefined);
  return answer;
};

export async function filesIn(t, host, { kept = [], drafts = [] } = {}) {
  const disk = world(host);
  t.after(() => { for (const window of [...disk.windows]) window.close(); });
  let window = host === 'preview' ? await disk.open() : null;
  for (const name of kept) {
    const text = fixture(name), read = readKept(text);
    assert.equal(read.locked, false, name);
    const { id } = read[THING[read.kind]];
    if (window) await window.host.save(id, text, 0);
    else disk.made().set(id, text);
  }
  for (const name of drafts) {
    const text = fixture(name);
    if (window) await window.host.drafts.save(draftIds[name], text, 0);
    else disk.drafts().set(draftIds[name], text);
  }
  if (window) window.close();
  window = await disk.open();
  await Promise.all([window.made.ready, window.drafts.ready]);
  return { disk, window };
}

export function thingAt(window, name, draft = false) {
  const read = draft ? readDraft(fixture(`unfinished-${name}`)).source : readKept(fixture(name));
  const { id } = draft ? read : read[THING[read.kind]], whose = read.for;
  const things = window[`${name}s`];
  const list = name === 'hat' ? EVERYONE : whose;
  const open = name === 'hat' ? () => things.open('bit', { hat: id }) :
    ['skin', 'animation'].includes(name) ? () => things.open(whose, { [name]: id }) : null;
  return { list, read, id, things, open, saveFile: () => things.saveFile(list, id) };
}

export async function savedText(disk, saveFile) {
  const answer = assertOpened(await saveFile());
  if (!disk.app) return answer.text;
  assert.equal(answer.saved, true);
  return disk.app.savedAs.at(-1);
}
