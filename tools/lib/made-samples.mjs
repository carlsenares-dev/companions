// One file of each kind a person can make, for tests that go through all of them.
import { colored } from './skin-windows.mjs';               // (first: it brings what the engine needs of a page while it loads)
import { readFileSync } from 'node:fs';
import { moved } from './play-windows.mjs';
import { EVERYONE, KINDS, writeMade } from '../../engine/made-file.js';
import { writeAnimation, writeBlock, writeColor, writeHat, writeSkin } from '../../engine/own-file.js';

const DRAWN = JSON.parse(readFileSync(new URL('../maker/saved-free-1.json', import.meta.url), 'utf8'));

// Of each kind: a file's text under this id and name, and what keeps them in a window: { list(), rename(id, name), remove(id), isIn(id) }.
// list(): the ids it lists. isIn(id): whether it's among those that can be saved as files. whose: in whose list they are.
const things = (window, its, kind, whose = 'bit') => ({
  list: () => its.list('bit')[KINDS[kind].list].map(({ id }) => id),
  rename: its.rename && ((id, name) => its.rename(whose, id, name)),
  remove: id => its.remove(whose, id),
  isIn: id => window.made.otherFiles().some(one => one.id === id && one.kind === kind && one.for === whose),
});
export const SAMPLES = {
  companion: {
    text: (id, name) => writeMade({ design: { ...DRAWN.design, id, name }, source: DRAWN.source, built: true }),
    keeper: ({ made, runtime }) => ({ list: () => Object.keys(runtime.inspect.all).filter(made.isMade), rename: (id, name) => made.change(id, { name }), remove: id => made.remove(id), isIn: id => made.canSave(id) }),
  },
  'companion-skin': {
    text: (id, name) => writeSkin({ for: 'bit', skin: colored(1, id, name) }),
    keeper: window => things(window, window.skins, 'companion-skin'),
  },
  'companion-animation': {
    text: (id, name) => writeAnimation({ for: 'bit', ...moved(1, id, 'walk', name) }),
    keeper: window => things(window, window.animations, 'companion-animation'),
  },
  'companion-hat': {
    text: (id, name) => writeHat({ for: EVERYONE, hat: { id, name, colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaa', '..bbbb..'] } }),
    keeper: window => things(window, window.hats, 'companion-hat', EVERYONE),
  },
  'companion-color': {
    text: (id, name) => writeColor({ color: { id, name, colors: ['#ff6Fa8'] } }),
    keeper: window => things(window, window.colors, 'companion-color', EVERYONE),
  },
  'companion-block': {
    text: (id, name) => writeBlock({ block: { id, name, colors: { a: '#225511' }, rows: Array(7).fill('aaaaaaaaaa') } }),
    keeper: window => things(window, window.blocks, 'companion-block', EVERYONE),
  },
};
