// What has to be there before each companion comes on screen. A made companion has
// everything in its design, but for a hat. For ours the settings name the files, except for
// dances and animations for now and then: those are on until somebody switches them off.
import { colorId } from '../engine/skins.js';
import { LIMITS, isMadeId } from '../engine/made-file.js';
import { isSwitched, PICKED } from '../engine/play-moments.js';
import { playName } from '../engine/play-pictures.js';
import { bindMade } from './made.js';
import { loadSettings } from './storage.js';

// Only to decide the order. Skip the other kinds by their first field (writeMade,
// writeSkin). A file with its fields in another order works too. readKept checks it.
function switchedFor(text, switches) {
  if (typeof text !== 'string' || text.length > LIMITS.file) return null;
  const head = /^\{"format":"([a-z-]+)"(?:,"version":1,"for":"([a-z0-9-]+)")?/.exec(text);
  if (head && (head[1] !== 'companion-animation' || (head[2] && !switches.has(head[2])))) return null;
  try {
    const file = JSON.parse(text);
    if (file?.format === 'companion-animation' && isSwitched(file.play?.as)) return file.for;
  } catch { /* damaged */ }
  return null;
}

export function firstFiles(companions, files, store) {
  const first = new Map(), switches = new Map(), here = new Set(files.map(file => file.id));
  function need(id, file) {
    if (!first.has(id)) first.set(id, new Set());
    first.get(id).add(file);
  }
  for (const id of companions) {
    const isMade = isMadeId(id), { skin, parachute, plays, does, outfit } = loadSettings(store, id);
    if (isMade) need(id, id);
    for (const file of [outfit?.head, colorId(skin), colorId(parachute.color), ...(isMade ? [] : [skin, parachute.color, ...PICKED.map(as => plays?.[as])])]) {
      if (isMadeId(file) && here.has(file)) need(id, file);
    }
    if (!isMade) switches.set(id, does);
  }
  if (switches.size) for (const file of files) {
    const id = switchedFor(file.text, switches);
    if (switches.has(id) && switches.get(id)?.[playName({ id }, file)] !== false) need(id, file.id);
  }
  return first;
}

// The preview and Try it keep their own list of who starts. The menu waits for
// the whole collection, the screen only for the ones it shows.
export function restoreCast(runtime, host, first) {
  const made = bindMade(runtime, host, { first });
  return Promise.all([...first.keys()].map(async id => {
    await made.first(id);
    if (runtime.inspect.all[id] || runtime.getCompanions().includes(id)) {
      try { await runtime.setOnScreen(id, true); } catch (error) { console.error(error); }
    }
  }));
}
