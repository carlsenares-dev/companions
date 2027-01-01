// What somebody makes for companions that are there already, for the settings window: the skins (maker/own-skins.js), the animations
// (maker/own-animations.js), those with things in them (maker/own-scenes.js), the objects (maker/own-objects.js) or the hats (maker/own-hats.js) as the menu gets them, with the same calls. Those that change something count as under way until they are
// answered, under the name of the thing they are about, so that a window that closes waits for them and says what didn't work (closing.js).
// No page in here.
//
//   const skins = tracked(createSkins(…), { kind: 'companion-skin', list: 'skins', unnamed: 'made.mySkin' }, { track, text });
//   // list: which part of its list has the ones that are kept (KINDS in engine/made-file.js), unnamed: the key of the name of one without any
//   // (ui/made-words.js), track: closing.js's, text(key): the menu's words
//   skins.calls          for the menu
//   skins.notKept()      the unfinished ones that aren't kept yet, as this page knows it right now: [{ about: "Sunset", why, of }] (closing.js)
//
// (`keep` isn't among those: what it couldn't keep is what notKept says, and it would be said twice.)

const CALLS = ['use', 'rename', 'remove', 'removeForGood', 'restore', 'replace', 'discard', 'undoDiscard'];
// A call is given its companion, and then the id of the one it's about, or the visit of an editor that has it open (it has the id the thing has
// now), or null for what the companion has without any: then it's about the one that goes. A kind says which one that is, and which calls it has besides.
const MORE = {
  'companion-skin': {
    wear: ({ skins, missing }, skin) => skin ?? skins.find(one => one.worn)?.id ?? missing?.id,
  },
  'companion-animation': {
    turn: (list, animation) => animation,
    copy: (list, animation) => animation,
    order: () => null,
    pointer: () => null,
    readyMove: () => null,
    pick: ({ animations, missing }, moment, animation) => animation ?? (animations.find(one => one.as === moment && one.on) ?? missing.find(one => one.moment === moment))?.id,
  },
  'companion-scene': {
    turn: (list, scene) => scene,
  },
  'companion-block': {
    copy: (list, block) => block,
  },
  'companion-hat': {
    copy: (list, hat) => hat,
  },
};

export function tracked(things, { kind, list, unnamed }, { track, text }) {
  const calls = { ...things };
  const names = new Map();                   // "companion id" -> its name, also of one that isn't in the list while it's brought back
  // Which one it is ("companion id"; null: none), and its name.
  function oneOf(companion, which) {
    const its = things.list(companion), one = which(its), id = one?.id ?? one, of = id ? `${companion} ${id}` : null;
    const name = [...its[list], ...its.drafts ?? [], ...[its.missing ?? []].flat()].find(one => one.id === id && one.name)?.name;
    if (name) names.set(of, name);
    return { of, about: names.get(of) ?? text(unnamed) };
  }
  for (const [call, which] of Object.entries({ ...Object.fromEntries(CALLS.map(call => [call, (its, id) => id])), ...MORE[kind] })) if (things[call]) calls[call] = (companion, ...given) => {
    const { about, of } = oneOf(companion, its => which(its, ...given));
    return track(about, things[call](companion, ...given), of);
  };
  const notKept = () => (things.unsent?.() ?? []).map(({ for: companion, id, name, text: why }) => { const { about, of } = oneOf(companion, () => id); return { about: name ?? about, why, of }; });
  return { calls, notKept };
}
