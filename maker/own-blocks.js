// Blocks belong to everyone. Deleting a file never changes who chose it.
import { blockId } from '../engine/made-name.js';
import { EVERYONE, numbered } from '../engine/made-name.js';
import { writeBlock } from '../engine/own-file.js';
import { bindMade, MOST_OF } from '../runtime/made.js';
import { loadSettings } from '../runtime/storage.js';
import { t } from '../ui/strings.js';
import { refuse } from './companions.js';

const format = 'companion-block', known = new WeakMap();

export function createBlocks({ runtime, made, host }) {
  if (known.has(runtime)) return known.get(runtime);
  const files = bindMade(runtime, host), { all } = runtime.inspect, away = new Map();
  const row = id => made.otherFiles().find(one => one.kind === format && one.id === id);
  const get = id => files.file(id)?.block ?? null;
  const home = () => Object.keys(all).find(id => all[id].design.blocks) ?? null;
  const pictures = new WeakMap();
  function allBlocks() {
    const list = files.of(EVERYONE).blocks;
    if (!pictures.has(list)) pictures.set(list, Object.freeze(list.map(file => file.block)));
    return pictures.get(list);
  }
  const list = () => ({ blocks: files.of(EVERYONE).blocks.map(({ block, locked }) => ({ id: block.id, name: block.name, locked })) });
  const noMore = () => files.all(format).length >= MOST_OF[format] ? t('made.take.no.too-many-blocks') : null;

  function users() {
    const saved = { get: runtime.getPreference }, byBlock = new Map();
    for (const who of new Set([...runtime.getCompanions(), ...Object.keys(all)])) {
      const settings = all[who] ? runtime.getCompanion(who) : loadSettings(saved, who);
      const id = blockId(settings.block);
      if (id) byBlock.set(id, [...byBlock.get(id) ?? [], who]);
    }
    return byBlock;
  }
  async function copy(_, id) {
    const file = files.file(id);
    if (!file?.block) return refuse('gone');
    if (file.locked) return refuse('newer');
    const { block } = file, base = block.name.replace(/ \d+$/, ''), taken = new Set(list().blocks.map(one => one.name));
    let name = block.name;
    for (let n = 2; taken.has(name); n++) name = numbered(base, n) || numbered(t('made.myBlock'), n);
    const answer = await made.takeIn(writeBlock({ block: { ...block, name } }), { own: true, how: 'both' });
    return { ...answer, name };
  }
  async function remove(_, id) {
    const file = row(id);
    if (!file) return refuse('gone');
    const answer = await made.removeFile(file);
    if (answer.id) away.set(id, { ...file, rev: answer.rev });
    return answer;
  }
  async function restore(_, id, rev) {
    const file = away.get(id);
    if (!file || file.rev !== rev) return refuse('gone');
    const answer = await made.restoreDeleted(file);
    if (answer.id) away.delete(id);
    return answer;
  }
  async function saveFile(_, id) {
    const file = row(id);
    return file ? made.saveFile(id, file) : refuse('gone');
  }
  const blocks = { ready: files.ready, get, home, all: allBlocks, list, noMore, users, copy, remove, restore, saveFile, on: files.on };
  known.set(runtime, blocks);
  return blocks;
}
