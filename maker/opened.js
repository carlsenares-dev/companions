// Writes down what came in through a file that somebody opened, for "Less flashing" (engine/opened.js has the list and what it's for).
// Of colors, blocks and hats nothing is written down: nothing of them moves.
//
//   const opened = createOpened(runtime)
//   opened.add(file)       a file as readKept gives it with its source, and with the id it is kept under. Gives a function that takes back what was new of it
//   opened.forget(ids)     what was deleted for good, and with a companion its animations
//   opened.all()           the ids of what is on it, without a companion's animations
import { playName, sceneId } from '../engine/play-pictures.js';
import { OPENED, openedIn } from '../engine/opened.js';

const MOST = 16000;                                            // letters: a host can have a limit for one value (the app: 16 KiB). The oldest go first
const NAMES = {
  // (In its source are also those that nobody has picked yet, or that there was no room for.)
  companion: ({ design, source }) => [design.id, ...new Set([...(design.plays ?? []), ...(source?.plays ?? [])].map(play => playName(design, play)))],
  'companion-skin': ({ skin }) => [skin.id],
  'companion-animation': ({ play }) => [play.id],
  'companion-scene': ({ scene }) => [sceneId(scene.id)],       // (the player's id; an ordinary animation in a drawing can share the file id)
};
// The file one is of.
const SCENE = sceneId('');
const whose = name => { const [id] = name.split('.'); return id.startsWith(SCENE) ? id.slice(SCENE.length) : id; };

export function createOpened(runtime) {
  const read = () => openedIn(runtime.getPreference?.(OPENED));
  function write(list) {
    while (JSON.stringify(list).length > MOST) list.shift();
    runtime.setPreference(OPENED, JSON.stringify(list));
  }
  function without(names) {
    const was = read(), left = was.filter(name => !names.includes(name));
    if (left.length < was.length) write(left);
  }
  return {
    all: () => [...new Set(read().map(whose))],
    add(file) {
      const was = read(), names = (NAMES[file.kind]?.(file) ?? []).filter(name => !was.includes(name));
      if (names.length) write([...was, ...names]);
      return () => without(names);
    },
    forget(ids) { without(read().filter(name => ids.includes(whose(name)))); },
  };
}
