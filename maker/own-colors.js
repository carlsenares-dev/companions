// Shared colors have no unfinished work. Use the same admission, deletion, restore and export as an opened file.
import { EVERYONE, newMadeId } from '../engine/made-name.js';
import { isSolid, writeColor } from '../engine/own-file.js';
import { colorChoice, colorId } from '../engine/skins.js';
import { bindMade } from '../runtime/made.js';
import { loadSettings } from '../runtime/storage.js';
import { t } from '../ui/strings.js';
import { choicesOf } from './choices.js';
import { refuse } from './companions.js';
import { colorName, textsWith } from './editor/kit.js';

const format = 'companion-color', known = new WeakMap();
// As a name by itself: "Light blue".
export function calledColor(hex) {
  const [first, ...rest] = colorName(textsWith(), hex);
  return first.toUpperCase() + rest.join('');
}

export function createColors({ runtime, made, host }) {
  if (known.has(runtime)) return known.get(runtime);
  const files = bindMade(runtime, host), choices = choicesOf(runtime), { all } = runtime.inspect;
  const row = id => made.otherFiles().find(one => one.kind === format && one.id === id);
  const get = id => files.file(id)?.kind === format ? files.file(id).color : null;
  const list = () => ({ colors: files.of(EVERYONE).colors.map(({ color, locked }) => ({ ...color, locked })) });
  const away = new Map();

  async function use(whose, hex) {
    if (!all[whose] || !isSolid(hex)) return refuse('gone');
    const number = choices.press(whose), color = { id: newMadeId(), name: calledColor(hex), colors: [hex.toUpperCase()] };
    const answer = await made.takeIn(writeColor({ color }), { own: true, design: all[whose].design });
    if (answer.refused) return answer;
    if (answer.ask) return refuse('changed');
    if (answer.restored) away.delete(answer.id);
    const skin = answer.preset ? answer.id : colorChoice(answer.id);
    const how = await choices.choose(whose, number, () => [['skin', skin]]);
    if (!how) return refuse('gone');
    return { ...answer, skin, worn: how.skin === 'saved', ...(how.skin === 'refused' && { refused: { code: 'not-worn', text: t('made.skin.no.not-worn') } }) };
  }
  async function remove(_, id) {
    const file = row(id);
    if (!file) return refuse('gone');
    const result = await made.removeFile(file);
    if (result.id) away.set(id, { ...file, rev: result.rev });
    return result;
  }
  async function restore(_, id, rev) {
    const file = away.get(id);
    if (!file || (rev !== undefined && file.rev !== rev)) return refuse('gone');
    const result = await made.restoreDeleted(file);
    if (result.id) away.delete(id);
    return result;
  }
  function wearers() {
    const saved = { get: runtime.getPreference }, worn = new Map();
    for (const who of new Set([...runtime.getCompanions(), ...Object.keys(all)])) {
      const { skin, parachute } = all[who] ? runtime.getCompanion(who) : loadSettings(saved, who);
      for (const id of new Set([colorId(skin), colorId(parachute?.color)])) if (id) worn.set(id, [...worn.get(id) ?? [], who]);
    }
    return worn;
  }
  const saveFile = async (_, id) => {
    const file = row(id);
    return file ? made.saveFile(id, file) : refuse('gone');
  };
  const colors = { ready: files.ready, get, list, use, wearers, remove, restore, saveFile, on: files.on };
  known.set(runtime, colors);
  return colors;
}
