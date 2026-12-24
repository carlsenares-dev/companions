// What somebody makes for a companion that is there already, for the settings window: the skins (maker/own-skins.js) or the animations
// (maker/own-animations.js) as the menu gets them, with the same calls. Those that change something count as under way until they are
// answered, under the name of the thing they are about, so that a window that closes waits for them and says what didn't work (closing.js).
// No page in here.
//
//   const skins = tracked(createSkins(…), 'companion-skin', { track, text });      // track: closing.js's; text(key): the menu's words
//   skins.calls          for the menu
//   skins.notKept()      what isn't kept yet of the unfinished ones, in words: ["Sunset: …"]. For when the window closes
//
// (`keep` isn't among those: what it couldn't keep is what notKept says, and it would be said twice.)

const CALLS = ['use', 'rename', 'remove', 'removeForGood', 'restore', 'replace', 'discard', 'undoDiscard'];
// unnamed: the key of the name of one without any. list: which part of its list has the ones that are kept. A call is given its companion, and
// then the id of the one it's about, or null for what the companion has without any: then it's about the one that goes. A kind says
// which one that is, and which calls it has besides.
const KINDS = {
  'companion-skin': { unnamed: 'made.mySkin', list: 'skins', more: {
    wear: ({ skins, missing }, skin) => skin ?? skins.find(one => one.worn)?.id ?? missing?.id,
  } },
  'companion-animation': { unnamed: 'made.myAnimation', list: 'animations', more: {
    turn: (list, animation) => animation,
    pick: ({ animations, missing }, moment, animation) => animation ?? (animations.find(one => one.as === moment && one.on) ?? missing.find(one => one.moment === moment))?.id,
  } },
};

// The key of what something without a name is called. kind: of its file, none for a companion.
export const unnamed = kind => KINDS[kind]?.unnamed ?? 'made.myDrawing';

export function tracked(things, kind, { track, text }) {
  const { list, more } = KINDS[kind], calls = { ...things };
  const names = new Map();                   // "companion id" -> its name, also of one that isn't in the list while it's brought back
  function nameOf(companion, which) {
    const its = things.list(companion), id = which(its), key = `${companion} ${id}`;
    const name = [...its[list], ...its.drafts, ...[its.missing ?? []].flat()].find(one => one.id === id && one.name)?.name;
    if (name) names.set(key, name);
    return names.get(key) ?? text(unnamed(kind));
  }
  for (const [call, about] of Object.entries({ ...Object.fromEntries(CALLS.map(call => [call, (its, id) => id])), ...more }))
    calls[call] = (companion, ...given) => track(nameOf(companion, its => about(its, ...given)), things[call](companion, ...given));
  const notKept = () => things.unsent().map(({ for: companion, id, name, text: why }) => `${name ?? nameOf(companion, () => id)}: ${why ?? text('closing.notYet')}`);
  return { calls, notKept };
}
